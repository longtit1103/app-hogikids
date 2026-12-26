/**
 * Câu thông tin dưới bảng Lãi/Lỗ: phần lãi của đơn TikTok khách chỉ trả một phần mà bảng CHƯA gồm (Pancake ghi cả đơn
 * là hoàn). Chỉ là chữ — không dòng nào của bảng, thẻ số hay Excel cộng số này.
 */
import Link from "next/link";

import { formatVnd } from "@/lib/format";
import type { DuLieuLaiLo } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";

export function DongHoanMotPhan({ du }: { du: DuLieuLaiLo["hoanMotPhan"] }) {
  if (du === null || du.soDon === 0) return null;
  return (
    <p data-testid="lai-lo-hoan-mot-phan" className="rounded-xl bg-tq-the px-4 py-3 text-[13px] leading-relaxed text-tq-chu shadow-tq-the">
      Bảng trên chưa gồm khoảng <b className="whitespace-nowrap text-tq-chu-dam">{formatVnd(Math.abs(du.soTien))}</b>{" "}
      {du.soTien < 0 ? "lỗ" : "lãi"} từ {du.soDon} đơn TikTok khách chỉ trả một phần. Đây là số ước tính: giá vốn chia theo
      phần tiền khách giữ lại.
      {du.soDonThieuGiaVon > 0 && ` ${du.soDonThieuGiaVon} đơn chưa có giá vốn nên số thật thấp hơn.`}{" "}
      {du.href !== null && (
        <Link href={du.href} className="text-[#0b57d0] underline underline-offset-2 print:hidden">
          Xem từng đơn
        </Link>
      )}
    </p>
  );
}
