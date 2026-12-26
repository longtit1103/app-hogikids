/**
 * Bộ số NGẪU NHIÊN có hạt giống (tất định) cho test golden: thay `nay`/`truoc` của từng kênh trong `DL.KENH` của
 * sandbox bản mẫu rồi so hàm bản mẫu với hàm TS trên CÙNG bộ số — phủ nhiều ca hơn một bộ số duy nhất (lỗ, không
 * quảng cáo, hoàn/huỷ cao, phí sàn tăng…). Doanh thu kỳ nào cũng > 0 (ca doanh thu 0 test riêng).
 */
import type { KenhBanMau, SoKyBanMau } from "./bo-so-ban-mau-kenh";

/** mulberry32 — PRNG nhỏ, tất định theo hạt giống. */
export function taoNgauNhien(hatGiong: number): () => number {
  let a = hatGiong >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const nghin = (x: number): number => Math.round(x / 1000) * 1000;

export function soKyNgauNhien(r: () => number): SoKyBanMau {
  const doanhThu = nghin(1_000_000 + r() * 120_000_000);
  const coQc = r() > 0.3;
  const quangCao = coQc ? nghin(doanhThu * r() * 0.25) : 0;
  const tinDungTang = coQc && r() > 0.6 ? nghin(quangCao * r() * 0.2) : 0;
  return {
    doanhThu,
    voucher: nghin(doanhThu * r() * 0.12),
    voucherSan: r() > 0.3 ? nghin(doanhThu * r() * 0.08) : 0,
    soDon: 1 + Math.floor(r() * 600),
    phiSan: nghin(doanhThu * r() * 0.22),
    giaVon: nghin(doanhThu * (0.3 + r() * 0.4)),
    quangCao,
    quangCaoSanBao: quangCao + tinDungTang,
    tinDungTang,
    chiPhiKhac: nghin(doanhThu * r() * 0.05),
    phiDonHoan: nghin(doanhThu * r() * 0.015),
    donHoan: Math.floor(r() * 40),
    donHuy: Math.floor(r() * 60),
    tienHoan: nghin(r() * 5_000_000),
    tienHuy: nghin(r() * 7_000_000),
  };
}

/** Ghi đè số hai kỳ của mọi kênh trong mảng `KENH` (của sandbox hoặc bản chép) bằng bộ số mới. */
export function ganKichBan(kenh: Pick<KenhBanMau, "nay" | "truoc">[], r: () => number): void {
  for (const k of kenh) {
    k.nay = soKyNgauNhien(r);
    k.truoc = soKyNgauNhien(r);
  }
}
