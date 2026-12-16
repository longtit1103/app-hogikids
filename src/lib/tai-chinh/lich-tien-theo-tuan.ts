/**
 * Gộp lịch tiền 60 ngày thành các khối 7 ngày tính từ HÔM NAY (bản mẫu: "Tuần 15–21/12" bắt đầu thứ Ba hôm
 * nay), kèm quỹ dự kiến sau từng khoản. THUẦN — chỉ hiển thị, không tính lại số của dự báo:
 * `quySau` là luỹ kế từ `quyHomNay` theo ĐÚNG thứ tự `ghepDuBao` (ngày tăng, cùng ngày giữ thứ tự đầu vào),
 * nên dòng cuối mỗi ngày trùng điểm của đường `duBao`. Khoản mang ngày hôm nay dồn vào đầu chuỗi như dự báo.
 * Sổ tiết kiệm đáo hạn chỉ GHI ĐỂ BIẾT: chèn theo ngày (sau khoản quỹ cùng ngày), `quySau = null`, KHÔNG cộng.
 */
import type { KhoanTietKiemDaoHan } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { KhoaNgay, KhoanDuKien, LoaiKhoanDuKien } from "@/lib/so-quy/du-bao-quy-types";

export type DongLich = {
  ngay: KhoaNgay;
  moTa: string;
  loai: LoaiKhoanDuKien | "TIET_KIEM";
  /** Có dấu: âm = tiền ra. Dòng tiết kiệm dương (tiền nhận lại) nhưng không vào dự báo. */
  soTien: number;
  /** Quỹ dự kiến sau khoản này; null = dòng không tính vào dự báo (tiết kiệm). */
  quySau: number | null;
};

export type NhomTuan = { nhan: string; dong: DongLich[] };

/** `yyyy-MM-dd` → số ngày kể từ mốc UTC (tránh lệch múi giờ máy). */
function soNgayUtc(ngay: KhoaNgay): number {
  const [y, m, d] = ngay.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
}

function congNgay(ngay: KhoaNgay, soNgay: number): { d: string; m: string } {
  const t = new Date((soNgayUtc(ngay) + soNgay) * 86_400_000);
  return { d: String(t.getUTCDate()).padStart(2, "0"), m: String(t.getUTCMonth() + 1).padStart(2, "0") };
}

function nhanTuan(homNay: KhoaNgay, chiSoTuan: number): string {
  const dau = congNgay(homNay, chiSoTuan * 7);
  const cuoi = congNgay(homNay, chiSoTuan * 7 + 6);
  return dau.m === cuoi.m ? `Tuần ${dau.d}–${cuoi.d}/${cuoi.m}` : `Tuần ${dau.d}/${dau.m}–${cuoi.d}/${cuoi.m}`;
}

export function lichTienTheoTuan(
  khoan: readonly KhoanDuKien[],
  tietKiem: readonly KhoanTietKiemDaoHan[],
  quyHomNay: number,
  homNay: KhoaNgay,
): NhomTuan[] {
  type Muc = { ngay: KhoaNgay; thuTu: number; goc: number; dong: Omit<DongLich, "quySau"> };
  const muc: Muc[] = [
    ...khoan.map((k, i) => ({
      ngay: k.ngay,
      thuTu: 0,
      goc: i,
      dong: { ngay: k.ngay, moTa: k.moTa, loai: k.loai, soTien: k.soTien },
    })),
    ...tietKiem.map((t, i) => ({
      ngay: t.ngay,
      thuTu: 1,
      goc: i,
      dong: { ngay: t.ngay, moTa: t.moTa, loai: "TIET_KIEM" as const, soTien: t.soTien },
    })),
  ].sort((a, b) => (a.ngay < b.ngay ? -1 : a.ngay > b.ngay ? 1 : 0) || a.thuTu - b.thuTu || a.goc - b.goc);

  const theoTuan = new Map<number, DongLich[]>();
  let quy = quyHomNay;
  for (const m of muc) {
    let quySau: number | null = null;
    if (m.dong.loai !== "TIET_KIEM") {
      quy += m.dong.soTien;
      quySau = quy;
    }
    const tuan = Math.max(0, Math.floor((soNgayUtc(m.ngay) - soNgayUtc(homNay)) / 7));
    const ds = theoTuan.get(tuan) ?? [];
    ds.push({ ...m.dong, quySau });
    theoTuan.set(tuan, ds);
  }
  return [...theoTuan.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([tuan, dong]) => ({ nhan: nhanTuan(homNay, tuan), dong }));
}
