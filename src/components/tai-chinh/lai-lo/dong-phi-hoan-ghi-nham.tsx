/**
 * Câu cảnh báo dưới bảng Lãi/Lỗ: phí đơn hoàn Pancake ghi nhầm nên bảng đang trừ thừa. Chỉ là chữ — không dòng nào của
 * bảng, thẻ số hay Excel cộng lại số này.
 */
import Link from "next/link";

import { formatVnd } from "@/lib/format";
import type { DuLieuLaiLo } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";

export function DongPhiHoanGhiNham({ du }: { du: DuLieuLaiLo["phiHoanGhiNham"] }) {
  if (du === null || du.soDon === 0) return null;
  return (
    <p data-testid="lai-lo-phi-hoan-ghi-nham" className="rounded-xl bg-[#fff3d6] px-4 py-3 text-[13px] leading-relaxed text-[#6b4a00]">
      Dòng &quot;Phí sàn đơn hoàn/hủy&quot; đang trừ thừa <b className="whitespace-nowrap">{formatVnd(du.soTien)}</b> ở{" "}
      {du.soDon} đơn TikTok: Pancake ghi nhầm tiền hàng bị trừ lại thành phí sàn.{" "}
      {du.href !== null && (
        <Link href={du.href} className="underline underline-offset-2 print:hidden">
          Xem từng đơn
        </Link>
      )}
    </p>
  );
}
