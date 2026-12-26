// src/lib/branding/jpeg-exif-orientation.ts

/**
 * Đọc thẻ Exif Orientation (0x0112) của JPEG, KHÔNG giải mã ảnh. Logo chụp bằng điện thoại thường
 * gắn cờ này (máy giữ nguyên điểm ảnh theo hướng cầm máy, chỉ đổi cờ). Renderer của `next/og` có tự
 * xoay theo cờ hay không TUỲ BỘ DỰNG bên dưới (đến next 16.5.1 là `sharp`/librsvg, từ 16.5.2 mặc định
 * resvg), nên `app-icon.tsx` tự bù chiều bằng CSS
 * (`cssXoayTheoExif`, từ thẻ Exif ĐẦU TIÊN của JPEG) và gỡ cờ khỏi ảnh nhúng (`boCoXoayExif`: JPEG ghi
 * Orientation=1 ở MỌI đoạn Exif, PNG bỏ chunk `eXIf`) để chỉ còn một nguồn xoay.
 *
 * MỌI bước đọc đều bounds-check TRƯỚC khi đọc byte: header hỏng/cắt cụt/không phải JPEG luôn trả
 * về mặc định `1` (không xoay), KHÔNG BAO GIỜ ném, KHÔNG BAO GIỜ đọc vượt `bytes.length`.
 */

export type HuongXoayExif = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** Không có EXIF / không tìm thấy Orientation / dữ liệu hỏng ⇒ coi như ảnh đã đúng chiều. */
const HUONG_MAC_DINH: HuongXoayExif = 1;

function laHuongXoayHopLe(n: number): n is HuongXoayExif {
  return Number.isInteger(n) && n >= 1 && n <= 8;
}

const DAU_HIEU_EXIF = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // ASCII "Exif" + 2 byte 0
const TAG_ORIENTATION = 0x0112;
const KIEU_SHORT = 3; // Orientation luôn khai kiểu SHORT trong mọi encoder thật gặp được

// Chặn `count` IFD giả mạo (vd 0xffff) khiến vòng lặp quét xa hơn cần thiết — ảnh thật không bao
// giờ có quá vài chục thẻ trong IFD0. Không phải lỗ hổng (đã bounds-check từng bước) — chỉ đỡ phí.
const SO_THE_IFD_TOI_DA = 512;

/** Thẻ Orientation tìm được: giá trị + VỊ TRÍ byte của giá trị SHORT + byte order của khối TIFF. */
type TheHuongXoay = { huong: HuongXoayExif; viTri: number; littleEndian: boolean };

/** Đọc Orientation trong đoạn APP1 (Exif) đã xác định vị trí `[start, end)` trong `bytes`. */
function docOrientationTuApp1(bytes: Uint8Array, view: DataView, start: number, end: number): TheHuongXoay | null {
  if (end - start < 14) return null; // "Exif\0\0" (6) + header TIFF tối thiểu (8)
  for (let k = 0; k < DAU_HIEU_EXIF.length; k++) {
    if (bytes[start + k] !== DAU_HIEU_EXIF[k]) return null;
  }
  const tiff = start + 6;
  const leTiff = bytes[tiff] === 0x49 && bytes[tiff + 1] === 0x49; // "II" — little-endian
  const beTiff = bytes[tiff] === 0x4d && bytes[tiff + 1] === 0x4d; // "MM" — big-endian
  if (!leTiff && !beTiff) return null;
  if (view.getUint16(tiff + 2, leTiff) !== 0x002a) return null; // hằng số TIFF bắt buộc
  const ifdOffset = view.getUint32(tiff + 4, leTiff);
  const ifdStart = tiff + ifdOffset;
  // IFD0 không thể nằm trong 8 byte đầu (chính header TIFF) — offset < 8 là dữ liệu giả.
  if (ifdOffset < 8 || ifdStart + 2 > end) return null;

  const soThe = Math.min(view.getUint16(ifdStart, leTiff), SO_THE_IFD_TOI_DA);
  for (let n = 0; n < soThe; n++) {
    const entry = ifdStart + 2 + n * 12;
    if (entry + 12 > end) return null;
    if (view.getUint16(entry, leTiff) !== TAG_ORIENTATION) continue;
    if (view.getUint16(entry + 2, leTiff) !== KIEU_SHORT) return null; // kiểu khác ⇒ dữ liệu giả/hỏng
    // Trường value/offset (4 byte) — SHORT (2 byte) nằm ở 2 byte ĐẦU, đúng cho cả hai byte order.
    const gia = view.getUint16(entry + 8, leTiff);
    return laHuongXoayHopLe(gia) ? { huong: gia, viTri: entry + 8, littleEndian: leTiff } : null;
  }
  return null;
}

/**
 * Quét header JPEG (tới SOS) và gọi `moi` cho từng thẻ Orientation hợp lệ của TỪNG đoạn Exif APP1,
 * theo thứ tự xuất hiện. `moi` trả `true` ⇒ dừng sớm. Header hỏng/cắt cụt ⇒ dừng êm, không ném.
 */
function duyetTheHuongXoay(bytes: Uint8Array, moi: (the: TheHuongXoay) => boolean | void): void {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let i = 2;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) return;
    const marker = bytes[i + 1];
    if (marker === 0xff) {
      i += 1; // byte đệm giữa hai marker — thử lại từ vị trí kế
      continue;
    }
    if (marker === 0xd9) return; // EOI — hết ảnh
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2; // TEM/RST0-7 — marker đứng một mình, không có trường length
      continue;
    }
    const segLen = view.getUint16(i + 2, false); // độ dài segment LUÔN big-endian trong JPEG
    if (segLen < 2 || i + 2 + segLen > bytes.length) return;
    if (marker === 0xe1) {
      const the = docOrientationTuApp1(bytes, view, i + 4, i + 2 + segLen);
      // APP1 không phải Exif (vd XMP) hoặc không có Orientation ⇒ bỏ qua, đi tiếp: ảnh có thể mang
      // NHIỀU đoạn Exif, và renderer có thể đọc đoạn nào cũng được.
      if (the !== null && moi(the) === true) return;
    }
    if (marker === 0xda) return; // SOS — hết phần header, vào dữ liệu nén
    i += 2 + segLen;
  }
}

/** Thẻ Orientation hợp lệ ĐẦU TIÊN (nguồn xoay CSS); không có/hỏng ⇒ `null`. */
function timTheHuongXoay(bytes: Uint8Array): TheHuongXoay | null {
  let dauTien: TheHuongXoay | null = null;
  duyetTheHuongXoay(bytes, (the) => {
    dauTien = the;
    return true;
  });
  return dauTien;
}

/** `bytes` là JPEG (đã qua `hasValidMagicBytes`) → Orientation (1–8), mặc định 1. */
export function docHuongXoayExif(bytes: Uint8Array): HuongXoayExif {
  return timTheHuongXoay(bytes)?.huong ?? HUONG_MAC_DINH;
}

const CHU_KY_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const LOAI_EXIF_PNG = [0x65, 0x58, 0x49, 0x66]; // ASCII "eXIf"
const LOAI_IEND_PNG = [0x49, 0x45, 0x4e, 0x44]; // ASCII "IEND"

function khopBon(bytes: Uint8Array, viTri: number, mau: number[]): boolean {
  return mau.every((b, k) => bytes[viTri + k] === b);
}

/** Bản sao PNG đã bỏ nguyên chunk `eXIf` (length 4 + type 4 + data + CRC 4); không có ⇒ chính `bytes`. */
function boChunkExifPng(bytes: Buffer): Buffer {
  const cacKhoangBo: Array<[number, number]> = [];
  let i = CHU_KY_PNG.length;
  while (i + 12 <= bytes.length) {
    const doDaiData = bytes.readUInt32BE(i);
    const cuoi = i + 12 + doDaiData; // length + type + data + CRC
    if (cuoi > bytes.length) break; // chunk cắt cụt/length giả ⇒ dừng quét, giữ nguyên phần còn lại
    if (khopBon(bytes, i + 4, LOAI_EXIF_PNG)) cacKhoangBo.push([i, cuoi]);
    if (khopBon(bytes, i + 4, LOAI_IEND_PNG)) break;
    i = cuoi;
  }
  if (cacKhoangBo.length === 0) return bytes;
  const cacManh: Buffer[] = [];
  let tu = 0;
  for (const [batDau, ketThuc] of cacKhoangBo) {
    cacManh.push(bytes.subarray(tu, batDau));
    tu = ketThuc;
  }
  cacManh.push(bytes.subarray(tu));
  return Buffer.concat(cacManh);
}

/**
 * Bản ảnh để NHÚNG vào renderer, đã gỡ mọi cờ xoay EXIF — điểm ảnh, kích thước, mọi dữ liệu khác giữ
 * nguyên từng byte, không sửa `bytes` gốc. Không có gì để gỡ / không nhận ra định dạng ⇒ trả lại
 * CHÍNH `bytes` (không sao chép).
 *  - JPEG: ghi Orientation=1 ở MỌI đoạn Exif APP1 có thẻ khác 1 (không chỉ đoạn đầu — ảnh có thể mang
 *    nhiều đoạn Exif, đoạn nào renderer đọc cũng không được ra cờ xoay).
 *  - PNG: bỏ chunk `eXIf`. `docHuongXoayExif` trả 1 cho PNG (CSS không xoay) nên renderer cũng không
 *    được xoay; (đo thời `sharp`, trước next 16.5.2) sharp 0.35.6 xoay PNG theo `eXIf`, sharp 0.35.5 thì
 *    không — bỏ chunk để kết quả không phụ thuộc bản.
 *
 * Vì sao cần: `app-icon.tsx` tự bù chiều bằng `cssXoayTheoExif`, nên renderer phải vẽ ĐÚNG điểm ảnh
 * lưu trong file. Đến next 16.5.1, `next/og` chạy Node rasterize SVG của Satori bằng `sharp` → librsvg,
 * và librsvg 2.63.4 (sharp 0.35.6) bắt đầu tự xoay `<image>` theo cờ EXIF (2.63.2 / sharp 0.35.5 thì
 * không) — giữ cờ là xoay HAI LẦN (đo 14/12/2026: Orientation 6 ra hình xoay 180°). Từ next 16.5.2
 * `ImageResponse` mặc định dựng bằng resvg (không qua `sharp`); các ca dựng thật vẫn khoá chiều xoay
 * đúng. Gỡ cờ trước khi nhúng ⇒ chỉ còn một nguồn xoay (CSS), đúng với mọi bộ dựng.
 */
export function boCoXoayExif(bytes: Buffer): Buffer {
  if (khopBon(bytes, 0, CHU_KY_PNG)) return boChunkExifPng(bytes);
  const cacThe: TheHuongXoay[] = [];
  duyetTheHuongXoay(bytes, (the) => {
    if (the.huong !== 1) cacThe.push(the);
  });
  if (cacThe.length === 0) return bytes;
  const banSao = Buffer.from(bytes);
  const view = new DataView(banSao.buffer, banSao.byteOffset, banSao.byteLength);
  for (const the of cacThe) view.setUint16(the.viTri, 1, the.littleEndian);
  return banSao;
}

/**
 * CSS `transform` bù cờ Orientation — Satori hỗ trợ `rotate`/`scaleX`/`scaleY` (không hỗ trợ
 * biến đổi 3D). `1` (đa số ảnh, và MỌI ảnh không phải JPEG) ⇒ `undefined`, khỏi thêm style thừa.
 */
const TRANSFORM_THEO_HUONG: Record<HuongXoayExif, string | undefined> = {
  1: undefined,
  2: "scaleX(-1)",
  3: "rotate(180deg)",
  4: "scaleY(-1)",
  5: "rotate(-90deg) scaleX(-1)",
  6: "rotate(90deg)",
  7: "rotate(90deg) scaleX(-1)",
  8: "rotate(-90deg)",
};

export function cssXoayTheoExif(huong: HuongXoayExif): string | undefined {
  return TRANSFORM_THEO_HUONG[huong];
}
