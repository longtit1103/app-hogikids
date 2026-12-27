/**
 * Vỏ thẻ của hai bảng (sản phẩm / từng cỡ-màu): đang chờ server thì mờ + `aria-busy`; câu "chưa bán" ở đầu bảng.
 */
import type { ReactNode } from "react";

import { CAU_CHUA_BAN } from "@/components/san-pham/danh-sach/trang-trong-san-pham";
import { cn } from "@/lib/utils";

export function KhungBangSanPham({ dangChoServer, children }: { dangChoServer: boolean; children: ReactNode }) {
  return (
    <div
      aria-busy={dangChoServer}
      className={cn("@container/bang min-w-0 overflow-clip rounded-xl bg-tq-the shadow-tq-the transition-opacity", dangChoServer && "opacity-60")}
    >
      {children}
    </div>
  );
}

export function CauChuaBan() {
  return (
    <p role="status" className="m-0 border-b border-[#ececec] px-4 py-2.5 text-[13px] text-tq-chu-phu">
      {CAU_CHUA_BAN}
    </p>
  );
}
