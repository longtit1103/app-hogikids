/**
 * Phần dùng chung của hai loader trang Kênh: giải kỳ (kỳ tính, kỳ so sánh, kỳ biểu đồ), sinh chi phí định kỳ cho
 * mọi tháng chạm tới, và bọc khối stream thành `KetQuaKhoi` không bao giờ reject.
 */
import type { DateRange } from "@/lib/date-range";
import { clampRangeEndToNow, khoangServerThuocTinh, serializeDateRange } from "@/lib/date-range";
import { ensureRecurringExpensesForMonths, monthStartsInRange } from "@/lib/expenses/ensure-recurring-expenses";
import type { KetQuaKhoi, ThamSoKy, ThongTinKy } from "@/lib/kenh/kieu-du-lieu-kenh";
import { boLoiChoSuspense } from "@/lib/tai-chinh/bo-loi-cho-suspense";
import { kySoSanh, nhanKySoSanh, rangeBieuDo } from "@/lib/trang-chu/so-sanh-ky";

export type KyTrangKenh = {
  kyTinh: DateRange;
  kySoSanh: DateRange;
  /** Kỳ biểu đồ A2/B6 — 7 ngày khi kỳ gốc 1 ngày, còn lại = kỳ tính. */
  kyBieuDo: DateRange;
  /** Kỳ biểu đồ khác kỳ tính ⇒ chuỗi ngày phải đọc riêng. */
  motNgay: boolean;
  thongTin: ThongTinKy;
};

/** `rangeGoc` = kỳ CHƯA kẹp của bộ chọn (các hàm kỳ tự kẹp). `nhanKy` = tên preset đang chọn (null khi "Tùy chọn"). */
export function giaiKyTrangKenh(rangeGoc: DateRange, now: Date, thamSoKy: ThamSoKy, nhanKy: string | null = null): KyTrangKenh {
  const kyTinh = clampRangeEndToNow(rangeGoc, now);
  const kySS = kySoSanh(rangeGoc, now);
  const bieuDo = rangeBieuDo(rangeGoc, now);
  return {
    kyTinh,
    kySoSanh: kySS,
    kyBieuDo: bieuDo.range,
    motNgay: bieuDo.motNgay,
    thongTin: {
      kyTinh: serializeDateRange(kyTinh),
      kySoSanh: serializeDateRange(kySS),
      nhanKySoSanh: nhanKySoSanh(rangeGoc, now),
      motNgay: bieuDo.motNgay,
      khoangServer: khoangServerThuocTinh(kyTinh),
      thamSo: { ...thamSoKy },
      nhanKy,
    },
  };
}

/**
 * Sinh chi phí định kỳ cho MỌI tháng chạm kỳ tính, kỳ so sánh và kỳ biểu đồ TRƯỚC khi đọc số — thiếu bước này
 * tháng chưa ai mở bị hụt chi phí định kỳ ⇒ lợi nhuận cao ảo. GHI DB (idempotent).
 */
export async function sinhChiPhiDinhKyChoKy(ky: KyTrangKenh): Promise<void> {
  const thang = new Map<number, Date>();
  for (const r of [ky.kyTinh, ky.kySoSanh, ky.kyBieuDo]) for (const m of monthStartsInRange(r)) thang.set(m.getTime(), m);
  await ensureRecurringExpensesForMonths([...thang.values()]);
}

/** Khối nặng cho `<Suspense>`: lỗi ⇒ log server + `{ ok: false }`, không lộ chi tiết lỗi xuống client. */
export function boKhoi<T>(p: Promise<T>, nhan: string): Promise<KetQuaKhoi<T>> {
  return boLoiChoSuspense<KetQuaKhoi<T>>(
    p.then((duLieu) => ({ ok: true as const, duLieu })),
    { ok: false, loi: "Không tải được khối này. Thử tải lại trang." },
    `kenh: ${nhan}`
  );
}
