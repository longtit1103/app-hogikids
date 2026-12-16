/**
 * A2 phải — "Đáng chú ý": câu tự viết theo luật cố định (`nhanXetKenh`), mỗi câu một chấm mức + cả dòng là link
 * `/kenh/:id` giữ kỳ. Mức đọc được cả khi không thấy màu (`sr-only`). Rỗng ⇒ một câu báo "không bất thường".
 */
import Link from "next/link";

import { HoiKenh, KHOI, TieuDeKhoi } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import { NhanMoi } from "@/components/tai-chinh/nhan-moi";
import type { ThamSoKy } from "@/lib/kenh/kieu-du-lieu-kenh";
import type { MucNhanXet, NhanXetKenh } from "@/lib/kenh/nhan-xet-kenh";
import { hrefMotKenh } from "@/lib/kenh/tham-so-kenh";
import { cn } from "@/lib/utils";

const TEN_MUC: Record<MucNhanXet, string> = { xau: "Cần xử lý", "luu-y": "Lưu ý", tot: "Điểm tốt" };
const MAU_CHAM: Record<MucNhanXet, string> = { xau: "bg-[#c64545]", "luu-y": "bg-[#e8a55a]", tot: "bg-[#29845a]" };

export function DangChuY({ nhanXet, kyThamSo, homNay, className }: { nhanXet: NhanXetKenh[]; kyThamSo: ThamSoKy; homNay: Date; className?: string }) {
  return (
    <section aria-label="Đáng chú ý" className={cn(KHOI, className)}>
      <TieuDeKhoi>
        Đáng chú ý
        <HoiKenh khoa="dang-chu-y" nhan="Đáng chú ý" />
        <NhanMoi homNay={homNay} />
      </TieuDeKhoi>
      {nhanXet.length === 0 ? (
        <p className="m-0 px-1.5 py-4 text-[13.5px] text-tq-chu-phu">Không có gì bất thường trong kỳ này.</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {nhanXet.map((n) => (
            <li key={`${n.kenhId}-${n.uuTien}`} className="border-t border-[#f0f0f0] first:border-t-0">
              <Link
                href={hrefMotKenh(n.kenhId, kyThamSo)}
                className="grid min-h-11 grid-cols-[10px_minmax(0,1fr)] items-start gap-x-3 rounded-lg px-1.5 py-3 text-inherit no-underline hover:bg-[#f7f7f7]"
              >
                <i aria-hidden className={cn("mt-1.5 size-2.5 rounded-full", MAU_CHAM[n.muc])} />
                <span>
                  <span className="sr-only">{TEN_MUC[n.muc]}: </span>
                  <span className="text-sm leading-normal text-tq-chu-dam">{n.cau}</span>
                  <span className="mt-0.5 block text-[12.5px] text-[#1d4f91] underline underline-offset-2">Xem kênh ›</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
