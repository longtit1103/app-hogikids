import { readFile } from "node:fs/promises";
import path from "node:path";
import { crc32, deflateSync } from "node:zlib";

import { describe, expect, it } from "vitest";

import { dungIconPng, type LogoChuShop } from "@/lib/branding/app-icon";
import { boCoXoayExif, docHuongXoayExif } from "@/lib/branding/jpeg-exif-orientation";

import { giaiPngRgba8 } from "../../helpers/decode-png-rgba8";
import { dungJpegMoPhongMayAnhThat, dungTiffExif, EXIF_SIG } from "../../helpers/dung-jpeg-mo-phong-may-anh-that";

/**
 * `boCoXoayExif` gỡ cờ Orientation khỏi ảnh nhúng vào renderer của icon PWA — app tự bù chiều bằng
 * CSS, renderer (librsvg trong `sharp`, đến next 16.5.1) từ sharp 0.35.6 lại tự xoay theo cờ ⇒ giữ cờ
 * là xoay hai lần; từ next 16.5.2 mặc định dựng bằng resvg, vẫn gỡ cờ để chỉ còn một nguồn xoay.
 * File này khoá: chỉ ĐÚNG giá trị thẻ IFD0 đổi thành 1, không byte nào khác đổi (điểm ảnh, IFD1,
 * độ dài), không sửa buffer gốc, và các ca không có gì để gỡ thì trả lại chính buffer.
 * Chiều xoay cuối cùng đọc từ pixel thật ở `icon-huong-xoay-mau-goc.test.ts`.
 */

function soByteKhac(a: Uint8Array, b: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return n;
}

describe("boCoXoayExif — JPEG cấu trúc máy thật (MM/II · IFD1 mang Orientation khác)", () => {
  it.each([
    ...([2, 3, 4, 5, 6, 7, 8] as const).map((huong) => ({ be: true, huong })),
    ...([2, 3, 4, 5, 6, 7, 8] as const).map((huong) => ({ be: false, huong })),
  ])("be=$be orientation $huong ⇒ đọc lại = 1, chỉ đổi đúng byte giá trị thẻ", ({ be, huong }) => {
    const goc = Buffer.from(
      dungJpegMoPhongMayAnhThat({ be, orientation: huong, ifd1Orientation: ((huong % 8) + 1) as number }),
    );
    const banGocChup = Buffer.from(goc);

    const ra = boCoXoayExif(goc);

    expect(docHuongXoayExif(ra)).toBe(1);
    expect(ra.length).toBe(goc.length);
    // Giá trị SHORT `huong` → 1: chỉ byte thấp khác (byte cao của 1..8 luôn 0).
    expect(soByteKhac(goc, ra)).toBe(1);
    // Không sửa buffer của người gọi (logo đọc từ đĩa còn dùng để so/ghi log).
    expect(goc.equals(banGocChup)).toBe(true);
    expect(docHuongXoayExif(goc)).toBe(huong);
  });
});

describe("boCoXoayExif — không có gì để gỡ ⇒ trả lại CHÍNH buffer", () => {
  it.each([
    ["Orientation = 1", Buffer.from(dungJpegMoPhongMayAnhThat({ be: true, orientation: 1 }))],
    ["JPEG không khai Exif", Buffer.from(dungJpegMoPhongMayAnhThat({ be: false, orientation: undefined }))],
    ["không phải JPEG (PNG)", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])],
    ["rỗng", Buffer.alloc(0)],
    ["JPEG cắt cụt giữa APP1", Buffer.from(dungJpegMoPhongMayAnhThat({ be: true, orientation: 6 })).subarray(0, 12)],
  ])("%s", (_ten, bytes) => {
    expect(boCoXoayExif(bytes)).toBe(bytes);
  });
});

describe("boCoXoayExif — file JPG THẬT do Pillow ghi", () => {
  it("logo-mau-exif-xoay-90.jpg (Orientation=6) ⇒ 1, cùng độ dài, khác đúng 1 byte", async () => {
    const goc = await readFile(path.join(process.cwd(), "tests/fixtures/branding/logo-mau-exif-xoay-90.jpg"));
    const ra = boCoXoayExif(goc);
    expect(docHuongXoayExif(ra)).toBe(1);
    expect(ra.length).toBe(goc.length);
    expect(soByteKhac(goc, ra)).toBe(1);
  });
});

/** APP1 Exif hoàn chỉnh (marker + length + "Exif\0\0" + TIFF) khai `huong` ở IFD0. */
function app1Exif(huong: number, be: boolean): Buffer {
  const data = [...EXIF_SIG, ...dungTiffExif({ be, orientation: huong })];
  return Buffer.from([0xff, 0xe1, (data.length + 2) >> 8, (data.length + 2) & 0xff, ...data]);
}

/**
 * JPEG nhiều đoạn Exif: SOI · APP0 · APP1(XMP) · APP1(Exif a) · … · SOF0 · EOI. `truocXmp` đặt
 * các đoạn Exif NGAY SAU SOI (trước cả APP0/XMP), ngược lại chèn sau XMP, ngay trước SOF0.
 */
function dungJpegNhieuDoanExif(huongCacDoan: number[], opts: { truocXmp?: boolean; be?: boolean[] } = {}): Buffer {
  const nen = Buffer.from(dungJpegMoPhongMayAnhThat({ be: true, orientation: undefined }));
  const cacDoan = Buffer.concat(huongCacDoan.map((h, i) => app1Exif(h, opts.be?.[i] ?? true)));
  const viTriChen = opts.truocXmp ? 2 : nen.indexOf(Buffer.from([0xff, 0xc0]));
  return Buffer.concat([nen.subarray(0, viTriChen), cacDoan, nen.subarray(viTriChen)]);
}

describe("boCoXoayExif — JPEG nhiều đoạn Exif APP1: gỡ cờ ở MỌI đoạn", () => {
  it.each([
    ["6 rồi 3", [6, 3]],
    ["3 rồi 6", [3, 6]],
    ["1 rồi 6", [1, 6]],
    ["6 rồi 1", [6, 1]],
    ["8 · 6 · 3 (ba đoạn)", [8, 6, 3]],
  ])("%s ⇒ mọi đoạn về 1, chỉ đổi đúng byte giá trị thẻ khác 1", (_ten, huong) => {
    for (const truocXmp of [false, true]) {
      const goc = dungJpegNhieuDoanExif(huong, { truocXmp });
      const banGocChup = Buffer.from(goc);
      const mong = dungJpegNhieuDoanExif(huong.map(() => 1), { truocXmp });

      const ra = boCoXoayExif(goc);

      expect(ra.equals(mong)).toBe(true);
      expect(soByteKhac(goc, ra)).toBe(huong.filter((h) => h !== 1).length);
      expect(goc.equals(banGocChup)).toBe(true); // không sửa buffer của người gọi
      expect(docHuongXoayExif(ra)).toBe(1);
      expect(boCoXoayExif(ra)).toBe(ra); // không còn thẻ nào khác 1
    }
  });

  it("đoạn Exif khác byte order (MM rồi II) đều được gỡ", () => {
    const goc = dungJpegNhieuDoanExif([6, 3], { be: [true, false] });
    const ra = boCoXoayExif(goc);
    expect(ra.equals(dungJpegNhieuDoanExif([1, 1], { be: [true, false] }))).toBe(true);
  });

  it("docHuongXoayExif vẫn lấy thẻ ĐẦU TIÊN (nguồn xoay CSS)", () => {
    expect(docHuongXoayExif(dungJpegNhieuDoanExif([6, 3]))).toBe(6);
    expect(docHuongXoayExif(dungJpegNhieuDoanExif([1, 6]))).toBe(1);
  });

  it("không ném và không đọc vượt biên với mọi độ dài cắt cụt", () => {
    const goc = dungJpegNhieuDoanExif([6, 3]);
    for (let n = 0; n <= goc.length; n++) {
      const cut = goc.subarray(0, n);
      expect(() => boCoXoayExif(cut)).not.toThrow();
    }
  });

  it("đoạn Exif sau SOS (trong dữ liệu nén) KHÔNG bị coi là header", () => {
    const nen = Buffer.from(dungJpegMoPhongMayAnhThat({ be: true, orientation: 6 }));
    // SOS (độ dài 2 = không thành phần) rồi một chuỗi giống APP1 Exif nằm trong dữ liệu nén.
    const sauSos = Buffer.concat([Buffer.from([0xff, 0xda, 0x00, 0x02]), app1Exif(3, true)]);
    const viTriEoi = nen.length - 2;
    const goc = Buffer.concat([nen.subarray(0, viTriEoi), sauSos, nen.subarray(viTriEoi)]);
    const ra = boCoXoayExif(goc);
    expect(soByteKhac(goc, ra)).toBe(1); // chỉ đoạn trước SOS
  });

  it("render thật: Exif 6 rồi Exif 3 ⇒ icon xoay đúng như Orientation 6 (không như 8)", async () => {
    const base = await readFile(path.join(process.cwd(), "tests/fixtures/branding/logo-4-goc-mau.jpg"));
    const goc = Buffer.concat([base.subarray(0, 2), app1Exif(6, false), app1Exif(3, false), base.subarray(2)]);
    expect(await bonGocIcon({ bytes: goc, mime: "image/jpeg" })).toEqual({
      tl: "xanhduong",
      tr: "do",
      bl: "vang",
      br: "xanhla",
    }); // bảng Orientation 6 (PIL.ImageOps.exif_transpose) — xem icon-huong-xoay-mau-goc.test.ts
  }, 30_000);

  it("render thật: Exif 1 rồi Exif 6 ⇒ icon KHÔNG xoay (CSS không xoay, renderer cũng không)", async () => {
    const base = await readFile(path.join(process.cwd(), "tests/fixtures/branding/logo-4-goc-mau.jpg"));
    const goc = Buffer.concat([base.subarray(0, 2), app1Exif(1, false), app1Exif(6, false), base.subarray(2)]);
    expect(await bonGocIcon({ bytes: goc, mime: "image/jpeg" })).toEqual({
      tl: "do",
      tr: "xanhla",
      bl: "xanhduong",
      br: "vang",
    });
  }, 30_000);
});

const MAU_4_GOC: Record<string, readonly [number, number, number]> = {
  do: [255, 0, 0],
  xanhla: [0, 255, 0],
  xanhduong: [0, 0, 255],
  vang: [255, 255, 0],
};

function tenMauGanNhat(r: number, g: number, b: number): string {
  return Object.entries(MAU_4_GOC).sort(
    ([, a], [, c]) => (r - a[0]) ** 2 + (g - a[1]) ** 2 + (b - a[2]) ** 2 - ((r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2),
  )[0][0];
}

/** Dựng icon thật từ logo, đọc màu 4 góc khung logo (đúng hình học `icon-huong-xoay-mau-goc.test.ts`). */
async function bonGocIcon(logo: LogoChuShop) {
  const kichThuoc = 192;
  const le = Math.round(kichThuoc * 0.2);
  const eps = 8;
  const res = await dungIconPng(kichThuoc, { docLogo: async () => logo });
  const anh = giaiPngRgba8(new Uint8Array(await res.arrayBuffer()));
  const goc = (x: number, y: number) => tenMauGanNhat(...(anh.layMau(x, y).slice(0, 3) as [number, number, number]));
  return {
    tl: goc(le + eps, le + eps),
    tr: goc(kichThuoc - le - eps, le + eps),
    bl: goc(le + eps, kichThuoc - le - eps),
    br: goc(kichThuoc - le - eps, kichThuoc - le - eps),
  };
}

const CHU_KY_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Một chunk PNG hợp lệ: length · type · data · CRC32(type+data). */
function chunkPng(loai: string, data: Buffer): Buffer {
  const dau = Buffer.alloc(4);
  dau.writeUInt32BE(data.length, 0);
  const loaiVaData = Buffer.concat([Buffer.from(loai, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(loaiVaData), 0);
  return Buffer.concat([dau, loaiVaData, crc]);
}

/** PNG RGBA8 32×32 bốn góc bốn màu (đỏ/xanh lá/xanh dương/vàng), chèn `chunkThem` ngay sau IHDR. */
function dungPng4Goc(chunkThem: Buffer[] = []): { png: Buffer; cacChunk: Buffer[] } {
  const w = 32;
  const h = 32;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8 bit · RGBA · deflate · filter 0 · không interlace
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const m = y < h / 2 ? (x < w / 2 ? MAU_4_GOC.do : MAU_4_GOC.xanhla) : x < w / 2 ? MAU_4_GOC.xanhduong : MAU_4_GOC.vang;
      raw.set([...m, 255], y * (1 + w * 4) + 1 + x * 4);
    }
  }
  const cacChunk = [
    chunkPng("IHDR", ihdr),
    ...chunkThem,
    chunkPng("IDAT", deflateSync(raw)),
    chunkPng("IEND", Buffer.alloc(0)),
  ];
  return { png: Buffer.concat([CHU_KY_PNG, ...cacChunk]), cacChunk };
}

/** Khối TIFF (không có "Exif\0\0" — PNG eXIf chứa TIFF trần) khai Orientation `huong`. */
function chunkExifPng(huong: number): Buffer {
  return chunkPng("eXIf", Buffer.from(dungTiffExif({ be: true, orientation: huong })));
}

describe("boCoXoayExif — PNG có chunk eXIf: bỏ chunk, giữ nguyên byte phần còn lại", () => {
  it("eXIf bị cắt nguyên chunk; các chunk khác giữ nguyên từng byte; vẫn giải mã được", () => {
    const exif = chunkExifPng(6);
    const { png, cacChunk } = dungPng4Goc([exif]);
    const banGocChup = Buffer.from(png);

    const ra = boCoXoayExif(png);

    expect(ra.length).toBe(png.length - exif.length);
    expect(ra.equals(Buffer.concat([CHU_KY_PNG, ...cacChunk.filter((c) => !c.equals(exif))]))).toBe(true);
    expect(ra.includes(Buffer.from("eXIf"))).toBe(false);
    expect(png.equals(banGocChup)).toBe(true); // không sửa buffer của người gọi
    const anh = giaiPngRgba8(new Uint8Array(ra));
    expect([anh.rong, anh.cao]).toEqual([32, 32]);
    expect(anh.layMau(2, 2).slice(0, 3)).toEqual([255, 0, 0]);
    expect(anh.layMau(29, 29).slice(0, 3)).toEqual([255, 255, 0]);
  });

  it("nhiều chunk eXIf (kể cả Orientation 1) đều bị bỏ", () => {
    const { png, cacChunk } = dungPng4Goc([chunkExifPng(6), chunkExifPng(1), chunkExifPng(3)]);
    const ra = boCoXoayExif(png);
    expect(ra.includes(Buffer.from("eXIf"))).toBe(false);
    expect(ra.equals(Buffer.concat([CHU_KY_PNG, ...cacChunk.filter((c) => !c.subarray(4, 8).equals(Buffer.from("eXIf")))]))).toBe(true);
  });

  it("PNG không có eXIf ⇒ trả CHÍNH buffer", () => {
    const { png } = dungPng4Goc();
    expect(boCoXoayExif(png)).toBe(png);
  });

  it("docHuongXoayExif của PNG vẫn là 1 (CSS không xoay PNG)", () => {
    expect(docHuongXoayExif(dungPng4Goc([chunkExifPng(6)]).png)).toBe(1);
  });

  it("PNG cắt cụt ở mọi độ dài ⇒ không ném, kết quả không dài hơn đầu vào", () => {
    const { png } = dungPng4Goc([chunkExifPng(6)]);
    for (let n = 0; n <= png.length; n++) {
      const cut = png.subarray(0, n);
      let ra: Buffer | undefined;
      expect(() => {
        ra = boCoXoayExif(cut);
      }).not.toThrow();
      expect(ra!.length).toBeLessThanOrEqual(cut.length);
    }
  });

  it("chunk length khai quá lớn ⇒ không ném, trả lại nguyên buffer", () => {
    const { png } = dungPng4Goc();
    const hong = Buffer.from(png);
    hong.writeUInt32BE(0xfffffff0, 8); // length của IHDR
    expect(() => boCoXoayExif(hong)).not.toThrow();
    expect(boCoXoayExif(hong)).toBe(hong);
  });

  it("render thật: PNG có eXIf Orientation 6 ⇒ icon giống PNG không eXIf (renderer không tự xoay)", async () => {
    const khongExif = await bonGocIcon({ bytes: dungPng4Goc().png, mime: "image/png" });
    const coExif = await bonGocIcon({ bytes: dungPng4Goc([chunkExifPng(6)]).png, mime: "image/png" });
    expect(khongExif).toEqual({ tl: "do", tr: "xanhla", bl: "xanhduong", br: "vang" });
    expect(coExif).toEqual(khongExif);
  }, 30_000);
});
