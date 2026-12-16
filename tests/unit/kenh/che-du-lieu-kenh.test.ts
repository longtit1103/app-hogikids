/**
 * Bản che trang Kênh (spec §2): đưa dữ liệu CHỦ SHOP đầy đủ vào hàm che ⇒ kết quả (đã chờ mọi khối stream) không
 * còn khoá nào về giá vốn/lợi nhuận/lãi, không phụ thuộc con số nhạy cảm nào, đúng tập khoá cho phép.
 */
import { describe, expect, it } from "vitest";

import { cheDongDon, cheDongKenh, cheDuLieuMotKenh, cheDuLieuSoKenh, timDongTruoc } from "@/lib/kenh/che-du-lieu-kenh";
import type { DuLieuMotKenh, DuLieuSoKenh, KetQuaKhoi } from "@/lib/kenh/kieu-du-lieu-kenh";

import { CA_BIEN_MOT_KENH, CA_BIEN_SO_KENH, duLieuMotKenhMau, duLieuSoKenhMau, type KenhMau } from "../../fixtures/kenh/du-lieu-trang-kenh-mau";

/** Khoá cấm (không phân biệt hoa thường) — mọi biến thể giá vốn / lợi nhuận / lãi / chi phí khác. */
const KHOA_CAM = /giavon|loinhuan|lai|cogs|netprofit|grossprofit|chiphikhac|phidonhoan|moi100|tongchiphi|caunoi|costprice/i;
/** Cờ phân biệt hai bản (luôn `false` ở bản che) — khoá duy nhất được phép mang chữ "GiaVon". */
const KHOA_CO_QUYEN = "coQuyenGiaVon";

/** Chờ mọi Promise lồng (khối stream) để soi trọn những gì sẽ tới client. */
async function choHet(x: unknown): Promise<unknown> {
  const v = await x;
  if (Array.isArray(v)) return Promise.all(v.map(choHet));
  if (v instanceof Date) return v.toISOString();
  if (v && typeof v === "object") {
    const ra: Record<string, unknown> = {};
    for (const [k, con] of Object.entries(v)) ra[k] = await choHet(con);
    return ra;
  }
  return v;
}

function moiKhoa(x: unknown, ra = new Set<string>()): Set<string> {
  if (Array.isArray(x)) x.forEach((c) => moiKhoa(c, ra));
  else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) {
    ra.add(k);
    moiKhoa(v, ra);
  }
  return ra;
}

function moiSo(x: unknown, ra = new Set<number>()): Set<number> {
  if (typeof x === "number") ra.add(x);
  else if (Array.isArray(x)) x.forEach((c) => moiSo(c, ra));
  else if (x && typeof x === "object") Object.values(x).forEach((v) => moiSo(v, ra));
  return ra;
}

/**
 * Bản "gắn số gác": thay MỌI số dưới khoá nhạy cảm (giá vốn, lợi nhuận, lãi, chi phí khác, cầu nối…) bằng số gác
 * không thể trùng ngẫu nhiên (9 tỉ trở lên). Bản che dựng từ bản này phải (1) không chứa số gác nào và (2) trùng
 * từng byte bản che dựng từ dữ liệu gốc ⇒ bản che KHÔNG phụ thuộc số nhạy cảm (mạnh hơn dò từng số: không vấp
 * trùng hợp kiểu chi phí khác = một khoản phí sàn).
 */
async function ganSoGac<T>(x: T, gac: Set<number>, duoiKhoaCam = false): Promise<T> {
  const v: unknown = await x;
  if (typeof v === "number") {
    if (!duoiKhoaCam) return v as T;
    const so = 9_000_000_000 + gac.size * 13 + 1;
    gac.add(so);
    return so as T;
  }
  if (Array.isArray(v)) return (await Promise.all(v.map((c) => ganSoGac(c, gac, duoiKhoaCam)))) as T;
  if (v instanceof Date || v === null || typeof v !== "object") return v as T;
  const ra: Record<string, unknown> = {};
  for (const [k, con] of Object.entries(v)) {
    const cam = duoiKhoaCam || (k !== KHOA_CO_QUYEN && KHOA_CAM.test(k));
    const daDoi = await ganSoGac(con, gac, cam);
    ra[k] = con instanceof Promise ? Promise.resolve(daDoi) : daDoi;
  }
  return ra as T;
}

async function kiemSach<D extends DuLieuSoKenh | DuLieuMotKenh>(chu: D, che: (d: D) => unknown) {
  const ra = await choHet(che(chu));
  const khoaLo = [...moiKhoa(ra)].filter((k) => k !== KHOA_CO_QUYEN && KHOA_CAM.test(k));
  expect(khoaLo).toEqual([]);
  const gac = new Set<number>();
  const banGac = await ganSoGac(chu, gac);
  expect(gac.size).toBeGreaterThan(0);
  const raGac = await choHet(che(banGac));
  expect([...moiSo(raGac)].filter((s) => gac.has(s))).toEqual([]);
  expect(raGac).toEqual(ra);
  return ra as Record<string, unknown>;
}

describe("cheDuLieuSoKenh", () => {
  it("không khoá / số nhạy cảm; đúng tập khoá cấp đầu; không có cầu nối", async () => {
    const chu = duLieuSoKenhMau();
    const ra = await kiemSach(chu, cheDuLieuSoKenh);
    expect(Object.keys(ra).sort()).toEqual(
      ["chuoiNgay", "coKenhDangBat", "coQuyenGiaVon", "kenhChuaPhatSinh", "kenhNay", "kenhTruoc", "ky", "quyenThaoTac", "thamSo"].sort()
    );
    expect(ra.coQuyenGiaVon).toBe(false);
  });

  it("mọi ca biên vẫn sạch (kênh lỗ, kênh chỉ có chi phí, khối lỗi)", async () => {
    for (const [ten, tao] of Object.entries(CA_BIEN_SO_KENH)) {
      const chu = tao();
      await kiemSach(chu, cheDuLieuSoKenh).catch((e: unknown) => {
        throw new Error(`${ten}: ${String(e)}`);
      });
    }
  });

  it("xep=loi-nhuan ⇒ doanh-thu; xep khác giữ nguyên", () => {
    const chu = duLieuSoKenhMau();
    expect(cheDuLieuSoKenh(chu).thamSo.xep).toBe("doanh-thu");
    expect(cheDuLieuSoKenh({ ...chu, thamSo: { ...chu.thamSo, xep: "so-don" } }).thamSo.xep).toBe("so-don");
  });

  it("khối stream lỗi giữ nguyên trạng thái lỗi", async () => {
    const kq = (await cheDuLieuSoKenh(CA_BIEN_SO_KENH.khoiLoi()).chuoiNgay) as KetQuaKhoi<unknown>;
    expect(kq.ok).toBe(false);
  });

  it("dòng che đúng 14 trường được phép", () => {
    const d = cheDongKenh(duLieuSoKenhMau().kenhNay[0]);
    expect(Object.keys(d).sort()).toEqual(
      ["daTat", "doanhThu", "id", "mau", "phiSan", "quangCao", "quangCaoSanBao", "soDon", "soDonHoanHuy", "ten", "thuTu", "tinDungTang", "voucher", "voucherSan"].sort()
    );
  });
});

describe("timDongTruoc", () => {
  it("thiếu kỳ trước ⇒ dòng 0 đúng loại (che không có loiNhuan, chủ shop có)", () => {
    const chu = duLieuSoKenhMau().kenhNay[0];
    const rongChu = timDongTruoc([], chu);
    expect(rongChu).toMatchObject({ id: chu.id, doanhThu: 0, loiNhuan: 0 });
    const rongChe = timDongTruoc([], cheDongKenh(chu));
    expect(rongChe).toMatchObject({ id: chu.id, doanhThu: 0 });
    expect("loiNhuan" in rongChe).toBe(false);
    expect(timDongTruoc(duLieuSoKenhMau().kenhTruoc, chu).doanhThu).toBeGreaterThan(0);
  });
});

describe("cheDuLieuMotKenh", () => {
  it.each(["shopee", "tiktok", "direct", "website"] as KenhMau[])("%s: không khoá / số nhạy cảm", async (id) => {
    const chu = duLieuMotKenhMau(id);
    const ra = await kiemSach(chu, cheDuLieuMotKenh);
    expect(ra.coQuyenGiaVon).toBe(false);
  });

  it("mọi ca biên vẫn sạch", async () => {
    for (const [ten, tao] of Object.entries(CA_BIEN_MOT_KENH)) {
      const chu = tao();
      await kiemSach(chu, cheDuLieuMotKenh).catch((e: unknown) => {
        throw new Error(`${ten}: ${String(e)}`);
      });
    }
  });

  it("sản phẩm che: chỉ xếp theo bán chạy, đúng 5 trường", async () => {
    const kq = await cheDuLieuMotKenh(duLieuMotKenhMau("shopee")).sanPham;
    if (!kq.ok) throw new Error("khối sản phẩm phải ok");
    const sl = kq.duLieu.dong.map((r) => r.soLuong);
    expect(sl).toEqual([...sl].sort((a, b) => b - a));
    expect(Object.keys(kq.duLieu.dong[0]).sort()).toEqual(["doanhThu", "productId", "sku", "soLuong", "ten"]);
    expect(Object.keys(kq.duLieu).sort()).toEqual(["demChip", "dong", "hrefXemTatCa"]);
  });

  it("đơn che: bỏ lãi đơn, giữ đúng trường OrderListRow", () => {
    const don = duLieuMotKenhMau("shopee").donHang.dong[0];
    const che = cheDongDon(don);
    expect("laiTruocQuangCao" in che).toBe(false);
    expect(Object.keys(che).length).toBe(Object.keys(don).length - 1);
  });
});
