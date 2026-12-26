/**
 * Bốn số của một nguồn so với kỳ trước, và câu ghi chú dưới hàng số. Hàm thuần.
 *
 * Mỗi ô so trên SỐ NGÀY của luồng dữ liệu nuôi nó, nên số để so có thể khác số đang hiện; câu ghi chú phải gọi đúng ô nào
 * so trên đoạn nào.
 */
import { CAU_CHUA_CO_SO } from "@/components/marketing/nguon-shop/loi-nhan-so-san";
import { huyHieuNeuCo } from "@/components/marketing/nguon-shop/the-so-marketing";
import type { KhoaNguonShop } from "@/components/marketing/nguon-shop/tu-dien-nguon-shop";

export type ChiSoNguon = {
  khoa: KhoaNguonShop;
  nhan: string;
  /** Số hiện trên thẻ. */
  nay: number | null;
  /** Cặp số đem so và câu tả đoạn đã so. `null` = không có gì để so. */
  soSanh: { nay: number | null; truoc: number | null; nhan: string } | null;
};

export function huyHieuCua({ nay, soSanh }: ChiSoNguon) {
  return nay === null || !soSanh ? null : huyHieuNeuCo(soSanh.nay, soSanh.truoc, true);
}

export function cauGhiChu(chiSo: readonly ChiSoNguon[], ky: { khongCoSo: boolean; thieu: boolean; kyTruocThieu: boolean }): string {
  const coSo = chiSo.filter((c) => c.nay !== null);
  if (ky.khongCoSo && coSo.length === 0) return CAU_CHUA_CO_SO;
  const cau = [ky.khongCoSo ? "TikTok chưa có doanh số của kỳ này." : "Số do TikTok báo."];
  if (!ky.khongCoSo && ky.thieu) cau.push("Thiếu số của một số ngày trong kỳ này nên có ô để trống (—).");

  const theoDoan = new Map<string, string[]>();
  let soHuyHieu = 0;
  for (const c of chiSo) {
    if (!c.soSanh || !huyHieuCua(c)) continue;
    theoDoan.set(c.soSanh.nhan, [...(theoDoan.get(c.soSanh.nhan) ?? []), c.nhan]);
    soHuyHieu++;
  }
  if (soHuyHieu === 0) {
    if (ky.kyTruocThieu) cau.push("Chưa đủ số kỳ trước để so.");
  } else if (theoDoan.size === 1 && soHuyHieu === coSo.length) {
    cau.push(...theoDoan.keys());
  } else {
    for (const [doan, ten] of theoDoan) cau.push(`${ten.join(", ")}: ${doan.charAt(0).toLowerCase()}${doan.slice(1)}`);
  }
  return cau.join(" ");
}
