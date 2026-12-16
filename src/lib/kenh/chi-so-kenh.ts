/**
 * Chỉ số dẫn xuất của trang Kênh — CHÉP luật bản mẫu chủ shop duyệt 16/12 (`du-lieu-ban-mau-kenh.js`: `tinh`,
 * `tong`, `dongGop`; `ban-mau-kenh.html`: `tongHoa`, `veDongGop`, `veThanXH`). Chênh điểm, ô A4, màu chữ ở
 * `chenh-diem-va-mau-kenh.ts`. Test golden chạy chính tệp `.js` bản mẫu và so với các hàm ở đây.
 *
 * Bản che dùng CHUNG hàm: `chiSoChung` chỉ đọc trường được phép (`DongKenhCheTruong`), `chiSoKenh` thêm phần
 * lợi nhuận lên trên — không nhân bản công thức. Không hàm nào trả lại nguyên đối tượng đầu vào (pick từng
 * trường), nên đưa dòng chủ shop vào `chiSoChung` cũng không kéo theo giá vốn/lợi nhuận.
 *
 * Mọi tỉ lệ chia DOANH THU (đã trừ voucher shop chịu); doanh thu ≤ 0 ⇒ `null` (UI in "—", không NaN).
 * Thuần: không Prisma/Next.
 */
import type { DongKenh, DongKenhCheTruong, ThuTuXep, ThuTuXepChe } from "@/lib/kenh/kieu-du-lieu-kenh";
import { NGUONG_KET_LUAN_DONG_GOP } from "@/lib/kenh/nguong-kenh";

/** Làm tròn 1 chữ số lẻ — đúng `lam1` bản mẫu. */
export const lam1 = (x: number): number => Math.round(x * 10) / 10;

const tiLeTren = (tu: number, mau: number): number | null => (mau > 0 ? (tu / mau) * 100 : null);

/** "Mỗi 100 đ doanh thu": 4 phần làm tròn 1 lẻ, `conLai = 100 − tổng` ⇒ năm phần cộng đúng 100,0. */
export type Moi100 = { giaVon: number; phiSan: number; quangCao: number; khac: number; conLai: number };

export function moi100(p: { doanhThu: number; giaVon: number; phiSan: number; quangCao: number; khac: number }): Moi100 | null {
  if (!(p.doanhThu > 0)) return null;
  const giaVon = lam1((p.giaVon / p.doanhThu) * 100);
  const phiSan = lam1((p.phiSan / p.doanhThu) * 100);
  const quangCao = lam1((p.quangCao / p.doanhThu) * 100);
  const khac = lam1((p.khac / p.doanhThu) * 100);
  return { giaVon, phiSan, quangCao, khac, conLai: lam1(100 - giaVon - phiSan - quangCao - khac) };
}

/** Chỉ số KHÔNG cần lợi nhuận — dùng cho cả bản che. */
export type ChiSoKenhChung = {
  id: string;
  ten: string;
  mau: string;
  daTat: boolean;
  thuTu: number;
  doanhThu: number;
  voucher: number;
  voucherSan: number;
  phiSan: number;
  quangCao: number;
  quangCaoSanBao: number;
  tinDungTang: number;
  soDon: number;
  soDonHoanHuy: number;
  /** doanhThu + voucher. */
  giaBanTruocVoucher: number;
  /** voucher / giá bán × 100. */
  tiLeVoucher: number | null;
  /** voucherSan / giá bán × 100 (cùng mẫu số tiLeVoucher để so được). */
  tiLeVoucherSan: number | null;
  tiLePhiSan: number | null;
  tiLeQuangCao: number | null;
  /** Giá trị đơn trung bình = doanhThu / soDon. */
  giaTriDon: number | null;
  /** Quảng cáo mỗi đơn; `null` khi không quảng cáo (⇒ "Không chạy quảng cáo"). */
  qcMoiDon: number | null;
  /** Mỗi 1 đ quảng cáo đi kèm bao nhiêu đ doanh thu. */
  doanhThuTrenQc: number | null;
  /** soDon + soDonHoanHuy. */
  tongDonDat: number;
  tiLeHoanHuy: number | null;
};

/** Chỉ số đầy đủ — bản chủ shop. */
export type ChiSoKenh = ChiSoKenhChung & {
  giaVon: number;
  chiPhiKhac: number;
  phiDonHoan: number;
  loiNhuan: number;
  /** "Chi phí khác" ở A4/mỗi 100 đ = chiPhiKhac + phiDonHoan. */
  khac: number;
  tiLeLoiNhuan: number | null;
  moi100: Moi100 | null;
  laiMoiDon: number | null;
};

export function chiSoChung(d: DongKenhCheTruong): ChiSoKenhChung {
  const giaBan = d.doanhThu + d.voucher;
  const tongDonDat = d.soDon + d.soDonHoanHuy;
  return {
    id: d.id,
    ten: d.ten,
    mau: d.mau,
    daTat: d.daTat,
    thuTu: d.thuTu,
    doanhThu: d.doanhThu,
    voucher: d.voucher,
    voucherSan: d.voucherSan,
    phiSan: d.phiSan,
    quangCao: d.quangCao,
    quangCaoSanBao: d.quangCaoSanBao,
    tinDungTang: d.tinDungTang,
    soDon: d.soDon,
    soDonHoanHuy: d.soDonHoanHuy,
    giaBanTruocVoucher: giaBan,
    tiLeVoucher: tiLeTren(d.voucher, giaBan),
    tiLeVoucherSan: tiLeTren(d.voucherSan, giaBan),
    tiLePhiSan: tiLeTren(d.phiSan, d.doanhThu),
    tiLeQuangCao: tiLeTren(d.quangCao, d.doanhThu),
    giaTriDon: d.soDon ? d.doanhThu / d.soDon : null,
    qcMoiDon: d.soDon && d.quangCao > 0 ? d.quangCao / d.soDon : null,
    doanhThuTrenQc: d.quangCao > 0 ? d.doanhThu / d.quangCao : null,
    tongDonDat,
    tiLeHoanHuy: tongDonDat ? (d.soDonHoanHuy / tongDonDat) * 100 : null,
  };
}

export function chiSoKenh(d: DongKenh): ChiSoKenh {
  const khac = d.chiPhiKhac + d.phiDonHoan;
  return {
    ...chiSoChung(d),
    giaVon: d.giaVon,
    chiPhiKhac: d.chiPhiKhac,
    phiDonHoan: d.phiDonHoan,
    loiNhuan: d.loiNhuan,
    khac,
    tiLeLoiNhuan: tiLeTren(d.loiNhuan, d.doanhThu),
    moi100: moi100({ doanhThu: d.doanhThu, giaVon: d.giaVon, phiSan: d.phiSan, quangCao: d.quangCao, khac }),
    laiMoiDon: d.soDon ? d.loiNhuan / d.soDon : null,
  };
}

// ─── Tổng các kênh (hàng "Tổng", thẻ A2) ─────────────────────────────────────────────────────────────────

/** Dòng 0 của một kênh — kênh không phát sinh ở kỳ so sánh (hoặc kỳ tính ở trang một kênh). */
export function dongKenhRong(k: Pick<DongKenh, "id" | "ten" | "mau" | "daTat" | "thuTu">): DongKenh {
  return {
    id: k.id, ten: k.ten, mau: k.mau, daTat: k.daTat, thuTu: k.thuTu,
    doanhThu: 0, voucher: 0, voucherSan: 0, phiSan: 0, quangCao: 0, quangCaoSanBao: 0, tinDungTang: 0, soDon: 0, soDonHoanHuy: 0,
    giaVon: 0, chiPhiKhac: 0, phiDonHoan: 0, loiNhuan: 0, chiPhiKhacChiTiet: [],
  };
}

const DINH_DANH_TONG = { id: "tong", ten: "Tổng các kênh", mau: "", daTat: false, thuTu: 0 } as const;

const TRUONG_CONG_CHUNG = [
  "doanhThu", "voucher", "voucherSan", "phiSan", "quangCao", "quangCaoSanBao", "tinDungTang", "soDon", "soDonHoanHuy",
] as const;

function congChung(ds: readonly DongKenhCheTruong[]): DongKenhCheTruong {
  const tong: DongKenhCheTruong = { ...DINH_DANH_TONG, doanhThu: 0, voucher: 0, voucherSan: 0, phiSan: 0, quangCao: 0, quangCaoSanBao: 0, tinDungTang: 0, soDon: 0, soDonHoanHuy: 0 };
  for (const d of ds) for (const k of TRUONG_CONG_CHUNG) tong[k] += d[k];
  return tong;
}

/** Tổng các kênh (bản che): Σ trường của mọi kênh có phát sinh rồi tính tỉ lệ trên tổng. */
export function tongCacKenhChe(ds: readonly DongKenhCheTruong[]): ChiSoKenhChung {
  return chiSoChung(congChung(ds));
}

export type TongCacKenh = ChiSoKenh & {
  /** Σ lợi nhuận kênh (= loiNhuan của hàng tổng). */
  loiNhuanCacKenh: number;
  /** giaVon + phiSan + quangCao + khac. */
  tongChiPhi: number;
  /** Mọi thứ kênh lấy mất ngoài giá vốn: phiSan + quangCao + khac. */
  chiPhiBan: number;
};

/** Tổng các kênh (= `tong()` + `tongHoa` bản mẫu) — KHÔNG lấy số cả shop `t`. */
export function tongCacKenh(ds: readonly DongKenh[]): TongCacKenh {
  const dong: DongKenh = {
    ...congChung(ds),
    giaVon: ds.reduce((s, d) => s + d.giaVon, 0),
    chiPhiKhac: ds.reduce((s, d) => s + d.chiPhiKhac, 0),
    phiDonHoan: ds.reduce((s, d) => s + d.phiDonHoan, 0),
    loiNhuan: ds.reduce((s, d) => s + d.loiNhuan, 0),
    chiPhiKhacChiTiet: [],
  };
  const c = chiSoKenh(dong);
  return { ...c, loiNhuanCacKenh: c.loiNhuan, tongChiPhi: c.giaVon + c.phiSan + c.quangCao + c.khac, chiPhiBan: c.phiSan + c.quangCao + c.khac };
}

// ─── Đóng góp (A5 trái) ──────────────────────────────────────────────────────────────────────────────────

export type DongGopDoanhThu = { id: string; ten: string; mau: string; phanDoanhThu: number };

/** Phần doanh thu của từng kênh (bản che chỉ có thanh này). */
export function dongGopDoanhThu(ds: readonly DongKenhCheTruong[]): DongGopDoanhThu[] {
  const tong = ds.reduce((s, d) => s + d.doanhThu, 0);
  return ds.map((d) => ({ id: d.id, ten: d.ten, mau: d.mau, phanDoanhThu: tong ? (d.doanhThu / tong) * 100 : 0 }));
}

export type DongGopKenh = DongGopDoanhThu & {
  loiNhuan: number;
  /** Kênh lỗ ⇒ không có đoạn trên thanh Lợi nhuận; bảng ghi "lỗ <số>". */
  lo: boolean;
  /** max(0, lãi kênh) / Σ lãi các kênh LÃI × 100 (spec §4). */
  phanLoiNhuan: number;
  /** phanLoiNhuan − phanDoanhThu (điểm). */
  chenh: number;
};

export type KetQuaDongGop = {
  dong: DongGopKenh[];
  /** Có kênh lỗ ⇒ câu chú "Thanh chỉ gồm kênh có lãi". */
  coKenhLo: boolean;
  /** Kênh hụt nhiều nhất khi chenh ≤ NGUONG_KET_LUAN_DONG_GOP ⇒ "<tên> mang X doanh thu nhưng chỉ Y lợi nhuận." */
  ketLuan: DongGopKenh | null;
};

export function dongGopKenh(ds: readonly DongKenh[]): KetQuaDongGop {
  const tongLai = ds.reduce((s, d) => s + Math.max(0, d.loiNhuan), 0);
  const dong = dongGopDoanhThu(ds).map((g, i): DongGopKenh => {
    const loiNhuan = ds[i].loiNhuan;
    const phanLoiNhuan = tongLai > 0 ? (Math.max(0, loiNhuan) / tongLai) * 100 : 0;
    return { ...g, loiNhuan, lo: loiNhuan < 0, phanLoiNhuan, chenh: phanLoiNhuan - g.phanDoanhThu };
  });
  const hut = [...dong].sort((p, q) => p.chenh - q.chenh)[0];
  return { dong, coKenhLo: dong.some((d) => d.lo), ketLuan: hut && hut.chenh <= NGUONG_KET_LUAN_DONG_GOP ? hut : null };
}

// ─── Xếp hạng (A3) ───────────────────────────────────────────────────────────────────────────────────────

const TRUONG_XEP = { "loi-nhuan": "loiNhuan", "doanh-thu": "doanhThu", "so-don": "soDon" } as const;

/** Sắp giảm dần theo `xep`; hoà ⇒ `thuTu` (sortOrder) tăng dần. Trả mảng MỚI. */
export function sapXepKenh<T extends DongKenhCheTruong>(ds: readonly T[], xep: ThuTuXepChe): T[];
export function sapXepKenh<T extends DongKenhCheTruong & { loiNhuan: number }>(ds: readonly T[], xep: ThuTuXep): T[];
export function sapXepKenh<T extends DongKenhCheTruong & { loiNhuan?: number }>(ds: readonly T[], xep: ThuTuXep): T[] {
  const truong = TRUONG_XEP[xep];
  return [...ds].sort((a, b) => (b[truong] ?? 0) - (a[truong] ?? 0) || a.thuTu - b.thuTu);
}
