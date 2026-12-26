/**
 * Gắn mỗi đơn TikTok vào ĐÚNG MỘT nhóm nguồn. Hàm thuần.
 *
 * Bất biến: chỉ nói "không qua KOC" khi ngày đơn nằm trong khoảng dữ liệu KOC đã phủ. Dữ liệu KOC về muộn một đêm nên
 * đơn hôm nay chưa có dòng KOC nghĩa là "chưa rõ", không phải "không qua KOC". Ngược lại, có bằng chứng qua KOC (dòng
 * TikTok báo, hoặc Pancake ghi hoa hồng) thì tin bằng chứng bất kể ngày.
 */
import type { DongAffiliate, KhoangPhuKoc, NhomNguon } from "@/lib/marketing/koc/kieu-du-lieu-koc";

const NHOM_THEO_LOAI: ReadonlyMap<string | null, NhomNguon> = new Map<string | null, NhomNguon>([
  ["VIDEO", "koc-video"],
  ["LIVE", "koc-live"],
  ["SHOP", "koc-gian-hang"],
  ["LINKSHARE", "koc-link"],
]);

/** Dòng `a` thắng `b`? Giá trị lớn hơn (thiếu giá trị đứng sau cả 0), rồi KOC có tên, rồi tên nhỏ hơn, rồi loại nội dung. */
function thang(a: DongAffiliate, b: DongAffiliate): boolean {
  const ga = a.giaTri ?? -Infinity;
  const gb = b.giaTri ?? -Infinity;
  if (ga !== gb) return ga > gb;
  if (a.koc !== b.koc) {
    if (a.koc === "" || b.koc === "") return b.koc === "";
    return a.koc < b.koc;
  }
  return (a.loaiNoiDung ?? "") < (b.loaiNoiDung ?? "");
}

/** Đơn có nhiều KOC được gán CẢ ĐƠN cho dòng giá trị lớn nhất, để cộng các KOC lại không đếm một đơn hai lần. */
export function ganNhomDon(
  don: { maDon: string; ngay: string; hoaHong: number },
  dong: readonly DongAffiliate[],
  phu: KhoangPhuKoc,
): { nhom: NhomNguon; koc: string | null; nhieuKoc: boolean } {
  const cuaDon = dong.filter((d) => d.donId === don.maDon);
  if (cuaDon.length > 0) {
    const chinh = cuaDon.reduce((a, b) => (thang(b, a) ? b : a));
    return {
      nhom: NHOM_THEO_LOAI.get(chinh.loaiNoiDung) ?? "koc-khac",
      koc: chinh.koc,
      nhieuKoc: cuaDon.some((d) => d.koc !== chinh.koc),
    };
  }
  if (don.hoaHong !== 0) return { nhom: "koc-khac", koc: "", nhieuKoc: false };
  const daPhu = phu.den !== null && don.ngay >= phu.tu && don.ngay <= phu.den;
  return { nhom: daPhu ? "khong-koc" : "chua-ro", koc: null, nhieuKoc: false };
}
