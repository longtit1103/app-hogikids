/**
 * Mô hình dòng của thác "Từ doanh thu đến lợi nhuận" (B3) — chép `rB3` của bản mẫu một kênh: thang chung 100% =
 * giá bán trước voucher, thanh của bước trừ "treo" ở [còn lại sau bước, còn lại trước bước]. Thuần (không React) để
 * test từng dòng; giao diện chỉ vẽ.
 * Tỉ lệ "trên mỗi 100 đ" làm tròn 1 lẻ trên DOANH THU (`lam1`); chênh điểm cột "cùng kỳ" tính trên số đã làm tròn.
 */
import { pt1, le1 } from "@/components/kenh/mot-kenh/dinh-dang-kenh";
import { chiSoKenh, lam1 } from "@/lib/kenh/chi-so-kenh";
import { chenhDiem, PHAN_100 } from "@/lib/kenh/chenh-diem-va-mau-kenh";
import type { DongKenh } from "@/lib/kenh/kieu-du-lieu-kenh";
import type { KhoaTuDienKenh } from "@/lib/tai-chinh/tu-dien-thuat-ngu";

/** Nội dung ô "cùng kỳ". */
export type CotCungKy =
  | { loai: "phan-tram"; nay: number; truoc: number }
  | { loai: "ti-le"; chu: string; d: number | null; tangLaXau: boolean }
  | { loai: "trung-tinh"; chu: string }
  | { loai: "gach" };

export type DongThac = {
  khoa: string;
  dau: "−" | "=" | null;
  nhan: string;
  hoi: KhoaTuDienKenh;
  so: number;
  /** Màu thanh: màu CSS hoặc `soc` (voucher shop chịu). */
  mau: string;
  x0: number;
  x1: number;
  dam: boolean;
  /** Dòng cuối "= Lợi nhuận kênh" (nền xanh, âm ⇒ đỏ). */
  ln: boolean;
  am: boolean;
  /** Hàng GHI CHÚ (voucher sàn hỗ trợ): không cộng, không trừ, không thanh. */
  ghiChu: boolean;
  /** Cột "trên mỗi 100 đ"; `null` ⇒ để trống. */
  m100: string | null;
  /** Điện thoại: hậu tố sau số m100 ("trên 100 đ" / "đ làm mốc"). */
  hau: "tren-100" | "lam-moc" | null;
  ck: CotCungKy;
  dongPhu: string | null;
  /** Hàng bung được dòng con (Chi phí khác). */
  bung: boolean;
  /** Hiện link "xem từng khoản ↓" (Phí sàn có số). */
  lienKetPhiSan: boolean;
  /** Dòng phụ quảng cáo khi có tín dụng TikTok: số sàn báo + tín dụng. */
  tinDung: { sanBao: number; tinDung: number } | null;
  /** Điểm nối thanh với hàng trên / hàng dưới (% thang) — vạch đứt. */
  vao: number | null;
  ra: number | null;
};

export const MAU_SOC = "soc";
const MAU_PHI_DON_HOAN = "#d8c27a";

const tiLe100 = (so: number, doanhThu: number): number | null => (doanhThu > 0 ? lam1((so / doanhThu) * 100) : null);

export function dongThacKenh(nay: DongKenh, truoc: DongKenh): DongThac[] {
  const a = chiSoKenh(nay);
  const b = chiSoKenh(truoc);
  const R0 = a.giaBanTruocVoucher;
  const p = (v: number): number => (R0 > 0 ? Math.max(0, (v / R0) * 100) : 0);
  const dtP = p(a.doanhThu);
  const mau = Object.fromEntries(PHAN_100.map((x) => [x.khoa, x.mau])) as Record<string, string>;

  const goc = (o: Partial<DongThac> & Pick<DongThac, "khoa" | "nhan" | "hoi" | "so" | "mau" | "x0" | "x1" | "ck">): DongThac => ({
    dau: null, dam: false, ln: false, am: false, ghiChu: false, m100: null, hau: null, dongPhu: null,
    bung: false, lienKetPhiSan: false, tinDung: null, vao: null, ra: null, ...o,
  });

  const dong: DongThac[] = [];
  dong.push(goc({ khoa: "gia-ban", nhan: "Giá bán trước voucher", hoi: "gia-ban-truoc-voucher", so: R0, mau: "#d9d9d9", x0: 0, x1: 100, ck: { loai: "phan-tram", nay: R0, truoc: b.giaBanTruocVoucher } }));

  dong.push(goc({
    khoa: "voucher-shop", dau: "−", nhan: "Voucher shop chịu", hoi: "kenh-voucher-shop", so: a.voucher, mau: MAU_SOC, x0: dtP, x1: 100,
    m100: a.voucher > 0 ? `${pt1(a.tiLeVoucher)} giá bán` : "—",
    ck: a.voucher > 0
      ? { loai: "ti-le", chu: pt1(b.tiLeVoucher), d: chenhDiem(a.tiLeVoucher, b.tiLeVoucher, true), tangLaXau: true }
      : { loai: "gach" },
  }));

  if (a.voucherSan > 0 || b.voucherSan > 0) {
    dong.push(goc({
      khoa: "voucher-san", nhan: "Voucher sàn hỗ trợ", hoi: "voucher-san", so: a.voucherSan, mau: "", x0: dtP, x1: dtP, ghiChu: true,
      dongPhu: "Sàn trả thay khách — không trừ vào doanh thu",
      m100: a.voucherSan > 0 ? `${pt1(a.tiLeVoucherSan)} giá bán` : "—",
      ck: { loai: "trung-tinh", chu: b.voucherSan > 0 ? pt1(b.tiLeVoucherSan) : "—" },
    }));
  }

  dong.push(goc({
    khoa: "doanh-thu", dau: "=", nhan: "Doanh thu", hoi: "kenh-doanh-thu", so: a.doanhThu, mau: "var(--tq-chu-dam)", x0: 0, x1: dtP, dam: true,
    m100: "100", hau: "lam-moc", ck: { loai: "phan-tram", nay: a.doanhThu, truoc: b.doanhThu },
  }));

  let conLai = dtP;
  const chi = (khoa: string, nhan: string, hoi: KhoaTuDienKenh, soNay: number, soTruoc: number, mauThanh: string, them: Partial<DongThac> = {}): void => {
    const w = p(soNay);
    const v1 = tiLe100(soNay, a.doanhThu);
    const v0 = tiLe100(soTruoc, b.doanhThu);
    dong.push(goc({
      khoa, dau: "−", nhan, hoi, so: soNay, mau: mauThanh, x0: conLai - w, x1: conLai,
      m100: soNay > 0 && v1 != null ? le1(v1) : "—", hau: "tren-100",
      ck: soNay > 0 || soTruoc > 0
        ? { loai: "ti-le", chu: v0 == null ? "—" : le1(v0), d: chenhDiem(v1, v0, true), tangLaXau: true }
        : { loai: "gach" },
      ...them,
    }));
    conLai -= w;
  };

  chi("gia-von", "Giá vốn", "kenh-gia-von", a.giaVon, b.giaVon, mau.giaVon);
  chi("phi-san", "Phí sàn", "kenh-phi-san", a.phiSan, b.phiSan, mau.phiSan, { lienKetPhiSan: a.phiSan > 0 });
  chi("quang-cao", "Quảng cáo", "kenh-quang-cao", a.quangCao, b.quangCao, mau.quangCao, {
    tinDung: a.tinDungTang > 0 ? { sanBao: a.quangCaoSanBao, tinDung: a.tinDungTang } : null,
  });
  chi("chi-phi-khac", "Chi phí khác", "kenh-chi-phi-khac-thac", a.chiPhiKhac, b.chiPhiKhac, mau.khac, { bung: nay.chiPhiKhacChiTiet.length > 0 && a.chiPhiKhac > 0 });
  chi("phi-don-hoan", "Phí sàn đơn hoàn/huỷ", "phi-don-hoan", a.phiDonHoan, b.phiDonHoan, MAU_PHI_DON_HOAN);

  const am = a.loiNhuan < 0;
  const l1 = a.moi100 ? a.moi100.conLai : null;
  const l0 = b.moi100 ? b.moi100.conLai : null;
  dong.push(goc({
    khoa: "loi-nhuan", dau: "=", nhan: "Lợi nhuận kênh", hoi: "loi-nhuan-kenh", so: a.loiNhuan,
    mau: am ? "var(--tq-xau-chu)" : "var(--tq-loi-nhuan)", x0: 0, x1: p(Math.abs(a.loiNhuan)), dam: true, ln: true, am,
    m100: l1 == null ? "—" : le1(l1), hau: "tren-100",
    ck: l1 == null ? { loai: "gach" } : { loai: "ti-le", chu: l0 == null ? "—" : le1(l0), d: chenhDiem(l1, l0, true), tangLaXau: false },
  }));

  // Điểm nối: vào = mép phải thanh; ra = mép trái thanh của bước trừ, mép phải thanh của bước cộng.
  return dong.map((r, i) => ({
    ...r,
    vao: i === 0 ? null : r.x1,
    ra: i === dong.length - 1 ? null : r.dau === "−" ? r.x0 : r.x1,
  }));
}
