/**
 * Ngăn chi tiết một KOC trong kỳ đang chọn. SERVER-ONLY.
 *
 * Đọc cả tập đơn của kỳ rồi mới lọc theo KOC: đơn nhiều KOC chỉ thuộc một người, và số ở ngăn phải trùng dòng của KOC đó
 * trong bảng. Số quyết toán chỉ đọc khi có quyền giá vốn. `koc: ""` = nhóm TikTok không báo tên.
 */
import type { DateRange } from "@/lib/date-range";
import type { ChiTietKoc, DonNguon } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import type { QuyenGiaVon } from "@/lib/queries/che-gia-von-types";
import { docDonKoc } from "@/lib/reports/marketing/koc/doc-don-koc";
import { docQuyetToanKoc } from "@/lib/reports/marketing/koc/doc-quyet-toan-koc";
import { docKhoangPhuKoc } from "@/lib/reports/marketing/koc/khoang-phu-koc";
import { giaiKyKoc, giaiKySoSanhNhom, tongHopTheoQuyen } from "@/lib/reports/marketing/koc/ky-va-tong-hop-koc";

/** Bị hoàn nhiều trước, rồi bán nhiều. Sản phẩm chỉ có trong đơn hủy không lên bảng. */
function sanPhamCuaKoc(ds: readonly DonNguon[]): ChiTietKoc["sanPham"] {
  const gom = new Map<string, { ten: string; daBan: number; biHoan: number }>();
  const lay = (ten: string) => {
    const d = gom.get(ten) ?? { ten, daBan: 0, biHoan: 0 };
    gom.set(ten, d);
    return d;
  };
  for (const d of ds) {
    if (d.ketCuc === "hop-le") for (const s of d.sanPham) lay(s.ten).daBan += s.soLuong;
    // Đếm theo ĐƠN: hai dòng cùng sản phẩm trong một đơn hoàn là một lần hoàn.
    if (d.ketCuc === "hoan") for (const ten of new Set(d.sanPham.map((s) => s.ten))) lay(ten).biHoan += 1;
  }
  return [...gom.values()].sort((a, b) => b.biHoan - a.biHoan || b.daBan - a.daBan || (a.ten < b.ten ? -1 : 1));
}

/** `truoc` cùng số ngày với bảng (`giaiKySoSanhNhom`); `null` = không so được; KOC chưa bán ở kỳ trước ⇒ các số 0. */
export async function docChiTietKoc(koc: string, rangeGoc: DateRange, now: Date, quyen: QuyenGiaVon): Promise<ChiTietKoc | null> {
  const ky = giaiKyKoc(rangeGoc, now);
  const phu = await docKhoangPhuKoc(now);
  const soSanh = giaiKySoSanhNhom(ky, phu, now);
  const [donNay, donTruoc] = await Promise.all([
    docDonKoc(ky.nay, quyen, phu),
    soSanh ? docDonKoc(ky.truoc, quyen, phu) : null,
  ]);
  const don = donNay.filter((d) => d.koc === koc);
  const [nay] = tongHopTheoQuyen(don, quyen).koc;
  if (!nay) return null;
  const quyetToan = quyen.coQuyenGiaVon ? await docQuyetToanKoc(don.map((d) => d.maDon)) : null;
  return {
    koc,
    nay,
    truoc: soSanh && donTruoc && tongHopTheoQuyen(donTruoc.filter((d) => d.koc === koc && d.ngay <= soSanh.den), quyen).tong,
    sanPham: sanPhamCuaKoc(don),
    don: don.map((d) => ({ ...d, quyetToan: quyetToan?.get(d.maDon) ?? null })),
  };
}
