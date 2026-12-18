/**
 * D4 — nhận xét tự động: mỗi câu một dòng, chấm màu theo mức độ (cảnh báo cam · tốt xanh · thông tin xanh dương) và
 * nút "Xem" áp đúng bộ lọc liên quan (`locLienQuan`). Chữ câu do lớp thuần dựng sẵn — component không tự suy số.
 * Câu về kho (`loai: "kho"`) luôn tính mọi kênh ⇒ khi đang lọc kênh có chữ nhỏ "mọi kênh".
 */
import { ChuMoiKenh } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import type { NhanXetHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import type { LocLienQuan, MucDoNhanXet } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { cn } from "@/lib/utils";

const MAU_CHAM: Record<MucDoNhanXet, string> = { "canh-bao": "bg-[#e8a55a]", tot: "bg-[#29845a]", "thong-tin": "bg-[#2c6ecb]" };

export function NhanXetSanPham({ nhanXet, dangLocKenh, onXem }: { nhanXet: readonly NhanXetHienThi[]; dangLocKenh: boolean; onXem: (loc: LocLienQuan) => void }) {
  if (nhanXet.length === 0) return null;
  return (
    <div className="min-w-0 rounded-xl bg-tq-the px-3 py-1.5 shadow-tq-the">
      <ul className="m-0 list-none p-0">
        {nhanXet.map((x, i) => (
          <li key={`${i}-${x.chu}`} className="grid min-h-11 grid-cols-[10px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-0.5 border-t border-[#ececec] px-1 py-2.5 first:border-t-0">
            <span aria-hidden className={cn("mt-1.5 size-2.5 rounded-full", MAU_CHAM[x.mucDo])} />
            <span className="min-w-0 text-sm leading-normal [overflow-wrap:anywhere] text-tq-chu-dam">
              {x.chu}
              {x.loai === "kho" && dangLocKenh ? <ChuMoiKenh className="ml-1.5 align-[1px]" /> : null}
            </span>
            <button
              type="button"
              onClick={() => onXem(x.locLienQuan)}
              className="inline-flex min-h-6 min-w-6 items-center px-1 text-[13px] font-medium text-[#2c6ecb] underline max-md:min-h-11 max-md:min-w-11 max-md:justify-center"
            >
              Xem
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
