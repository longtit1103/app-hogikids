/** Phần chung của tab KOC và ngăn chi tiết: giải kỳ, và gộp đơn theo quyền. Không đọc DB. */
import { clampRangeEndToNow, type DateRange } from "@/lib/date-range";
import type { DonNguon, KhoangPhuKoc, TongHopKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { kySoSanhNhom } from "@/lib/marketing/koc/so-sanh-nhom-koc";
import { tongHopKoc } from "@/lib/marketing/koc/tong-hop-koc";
import type { QuyenGiaVon } from "@/lib/queries/che-gia-von-types";
import { NGAY_DAU_DU_LIEU_KOC } from "@/lib/reports/marketing/koc/khoang-phu-koc";
import { khoaNgayPnl } from "@/lib/reports/pnl";
import { kySoSanh } from "@/lib/trang-chu/so-sanh-ky";

/** `soSanhNhomDuoc: false` khi kỳ so sánh có ngày trước lúc dữ liệu KOC ghép đủ: tổng vẫn so được, từng nhóm thì không. */
export function giaiKyKoc(rangeGoc: DateRange, now: Date): { nay: DateRange; truoc: DateRange; soSanhNhomDuoc: boolean } {
  const truoc = kySoSanh(rangeGoc, now);
  return { nay: clampRangeEndToNow(rangeGoc, now), truoc, soSanhNhomDuoc: khoaNgayPnl(truoc.from) >= NGAY_DAU_DU_LIEU_KOC };
}

/** Phần kỳ trước để so từng nhóm, từng KOC — MỘT chỗ giải cho cả bảng lẫn ngăn, để hai nơi nói cùng một số "trước". */
export function giaiKySoSanhNhom(ky: { nay: DateRange; truoc: DateRange }, phu: KhoangPhuKoc, now: Date) {
  const chuoi = (r: DateRange) => ({ tu: khoaNgayPnl(r.from), den: khoaNgayPnl(r.to) });
  return kySoSanhNhom(chuoi(ky.nay), chuoi(ky.truoc), phu, khoaNgayPnl(now));
}

/**
 * `tongHopKoc` suy "bị che" từ chính các đơn, nên tập RỖNG luôn ra lãi 0. Người thiếu quyền phải nhận `null` cả ở kỳ không
 * có đơn, nếu không trang hiện "lãi 0 đ" như một con số thật.
 */
export function tongHopTheoQuyen(ds: readonly DonNguon[], quyen: QuyenGiaVon): TongHopKoc {
  const th = tongHopKoc(ds);
  if (quyen.coQuyenGiaVon) return th;
  const che = <T extends object>(x: T) => ({ ...x, tien: null });
  return { ...th, tong: che(th.tong), nhom: th.nhom.map(che), koc: th.koc.map(che) };
}
