/**
 * Dữ liệu cả tab KOC cho kỳ đang chọn và kỳ so sánh. SERVER-ONLY.
 *
 * `rangeGoc` = kỳ CHƯA kẹp của bộ chọn: hàm kỳ so sánh cần kỳ gốc để biết "tháng này" với "tháng trước". GHI DB: sinh chi
 * phí định kỳ của mọi tháng hai kỳ chạm tới TRƯỚC khi đọc quảng cáo, cùng cách mục Kênh làm, để hai trang ra một số.
 */
import type { DateRange } from "@/lib/date-range";
import { ensureRecurringExpensesForMonths, monthStartsInRange } from "@/lib/expenses/ensure-recurring-expenses";
import { canXemLaiKoc, phuThuocMotKoc } from "@/lib/marketing/koc/can-xem-lai-koc";
import type { DongCanXemLai, DonNguon, DuLieuTabKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import type { QuyenGiaVon } from "@/lib/queries/che-gia-von-types";
import { docDonKoc } from "@/lib/reports/marketing/koc/doc-don-koc";
import { docQuyetToanKoc } from "@/lib/reports/marketing/koc/doc-quyet-toan-koc";
import { docKhoangPhuKoc } from "@/lib/reports/marketing/koc/khoang-phu-koc";
import { giaiKyKoc, giaiKySoSanhNhom, tongHopTheoQuyen } from "@/lib/reports/marketing/koc/ky-va-tong-hop-koc";
import { calcPnl } from "@/lib/reports/pnl";
import { nhanKySoSanh } from "@/lib/trang-chu/so-sanh-ky";

/**
 * Điền `tiktokVanTra`: đơn hoàn mà TikTok quyết toán vẫn trả tiền. Lãi tính đơn hoàn là doanh thu 0 nên không thấy khoản này;
 * không nêu ra thì danh sách có thể khiến chủ shop gỡ nhầm một KOC. Một truy vấn cho đơn hoàn của MỌI KOC trong danh sách.
 */
async function dienTiktokVanTra(ds: DongCanXemLai[], don: readonly DonNguon[]): Promise<DongCanXemLai[]> {
  const ten = new Set<string | null>(ds.map((k) => k.koc));
  const donHoan = don.filter((d) => d.ketCuc === "hoan" && ten.has(d.koc));
  const quyetToan = await docQuyetToanKoc(donHoan.map((d) => d.maDon));
  const theoKoc = new Map<string | null, { don: number; tien: number }>();
  for (const d of donHoan) {
    const q = quyetToan.get(d.maDon);
    if (!q || q.doanhThu <= 0 || q.rong <= 0) continue;
    const co = theoKoc.get(d.koc) ?? { don: 0, tien: 0 };
    theoKoc.set(d.koc, { don: co.don + 1, tien: co.tien + q.rong });
  }
  return ds.map((k) => ({ ...k, tiktokVanTra: theoKoc.get(k.koc) ?? null }));
}

export async function docDuLieuTabKoc(rangeGoc: DateRange, now: Date, quyen: QuyenGiaVon): Promise<DuLieuTabKoc> {
  const ky = giaiKyKoc(rangeGoc, now);
  await ensureRecurringExpensesForMonths([...monthStartsInRange(ky.nay), ...monthStartsInRange(ky.truoc)]);
  const khoangPhu = await docKhoangPhuKoc(now);
  const soSanhNhom = giaiKySoSanhNhom(ky, khoangPhu, now);
  const [donNay, donTruoc, pnl] = await Promise.all([
    docDonKoc(ky.nay, quyen, khoangPhu),
    docDonKoc(ky.truoc, quyen, khoangPhu),
    calcPnl(ky.nay, { channelId: "tiktok" }),
  ]);
  const nay = tongHopTheoQuyen(donNay, quyen);
  const tiLeHoanChung = nay.tong.don === 0 ? null : nay.tong.hoan / nay.tong.don;
  const canXemLai = canXemLaiKoc(nay.koc, tiLeHoanChung);
  return {
    nay,
    truoc: tongHopTheoQuyen(donTruoc, quyen),
    nhanKySoSanh: nhanKySoSanh(rangeGoc, now),
    soSanhNhomDuoc: ky.soSanhNhomDuoc,
    truocCungSoNgay: soSanhNhom && tongHopTheoQuyen(donTruoc.filter((d) => d.ngay <= soSanhNhom.den), quyen),
    rutKySoSanh: soSanhNhom?.rutKy ?? null,
    khoangPhu,
    // Chỉ lấy đúng số quảng cáo: các số lãi, giá vốn khác của `calcPnl` không được rời khỏi hàm này.
    chiQuangCao: pnl.ads,
    tinDungTang: pnl.adsTinDungTang,
    tiLeHoanChung,
    canXemLai: quyen.coQuyenGiaVon ? await dienTiktokVanTra(canXemLai, donNay) : canXemLai,
    phuThuoc: phuThuocMotKoc(nay.koc),
  };
}
