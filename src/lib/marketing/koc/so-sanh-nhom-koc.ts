/**
 * Phần kỳ trước dùng để so TỪNG NHÓM và TỪNG KOC. Hàm thuần.
 *
 * Dữ liệu KOC luôn về trễ ít nhất một đêm, nên kỳ có hôm nay chỉ mới biết nguồn của các ngày đầu. Đem số đó so với TRỌN kỳ
 * trước là báo giảm giả (mùng 2, bán đều, mà "KOC qua video ▼ 50%"). Vì vậy chỉ lấy ở kỳ trước đúng số ngày đầu mà kỳ này
 * đã được phủ. Tổng TikTok không phụ thuộc dữ liệu KOC nên không đi qua đây, vẫn so trọn kỳ.
 */
import type { KhoangPhuKoc, RutKySoSanh } from "@/lib/marketing/koc/kieu-du-lieu-koc";

type Ky = { tu: string; den: string };

const NGAY_MS = 24 * 3600 * 1000;
const moc = (ngay: string) => Date.parse(`${ngay}T00:00:00Z`);
const congNgay = (ngay: string, n: number) => new Date(moc(ngay) + n * NGAY_MS).toISOString().slice(0, 10);
const demNgay = ({ tu, den }: Ky) => Math.round((moc(den) - moc(tu)) / NGAY_MS) + 1;

/**
 * `den` = ngày cuối của kỳ trước được đem so. `rutKy: null` = so trọn kỳ trước.
 * Cả hàm trả `null` = không so được: kỳ trước có ngày chưa có dữ liệu KOC, hoặc chưa ngày nào của kỳ này được phủ. Kỳ này
 * bắt đầu trước ngày đầu có dữ liệu thì kỳ trước càng sớm hơn nữa, nên cũng rơi vào ca thứ nhất.
 */
export function kySoSanhNhom(
  nay: Ky,
  truoc: Ky,
  phu: Pick<KhoangPhuKoc, "tu" | "den">,
  homNay: string,
): { den: string; rutKy: RutKySoSanh | null } | null {
  if (phu.den === null || truoc.tu < phu.tu || nay.tu > phu.den) return null;
  if (nay.den <= phu.den) return { den: truoc.den, rutKy: null };
  const soNgay = demNgay({ tu: nay.tu, den: phu.den });
  // Kỳ trước ngắn hơn (tháng 2 so với tháng 3): đã dùng hết ngày của nó thì không có gì để báo là bớt.
  if (soNgay >= demNgay(truoc)) return { den: truoc.den, rutKy: null };
  return {
    den: congNgay(truoc.tu, soNgay - 1),
    rutKy: { soNgay, thieuTu: congNgay(phu.den, 1), thieuDen: nay.den, chiHomNay: congNgay(phu.den, 1) === homNay && nay.den === homNay },
  };
}

const ngayThang = (ngay: string) => ngay.split("-").slice(1).reverse().join("/");

export function cauRutKySoSanh({ soNgay, thieuTu, thieuDen, chiHomNay }: RutKySoSanh): string {
  const thieu = chiHomNay ? "hôm nay" : thieuTu === thieuDen ? `ngày ${ngayThang(thieuTu)}` : `từ ${ngayThang(thieuTu)} tới ${ngayThang(thieuDen)}`;
  return `Nhóm KOC so với ${soNgay} ngày đầu của kỳ trước, vì ${thieu} chưa có dữ liệu KOC.`;
}
