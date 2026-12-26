"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import type { ActionResult } from "@/lib/actions/action-result";

type KetQua<T> = ActionResult<T> | { ok: true; code: string; data: T };

/**
 * Một lượt gọi action ghi của khối Nhà cung cấp, xử lý kết quả giống nhau ở mọi hộp thoại: danh sách đã đổi ⇒ báo +
 * đóng + tải lại (chưa ghi gì); lỗi gắn được vào ô thì để hộp thoại tự hiện; thành công ⇒ đóng + tải lại.
 */
export function useGuiLenMayChu(dong: () => void) {
  const router = useRouter();
  const [dangGui, setDangGui] = useState(false);

  async function gui<T>(
    goi: () => Promise<KetQua<T>>,
    xong: (data: T, code: string | undefined) => void,
    loiTaiO?: (truong: string, cau: string) => boolean,
  ) {
    setDangGui(true);
    try {
      const res = await goi();
      if (!res.ok) {
        if (res.code === "DANH_SACH_DA_DOI") {
          toast.error(res.error);
          dong();
          router.refresh();
        } else if (!(res.field && loiTaiO?.(res.field, res.error))) {
          toast.error(res.error);
        }
        return;
      }
      xong(res.data, "code" in res ? res.code : undefined);
      dong();
      router.refresh();
    } catch {
      toast.error("Ghi thất bại — kiểm tra kết nối rồi thử lại");
    } finally {
      setDangGui(false);
    }
  }

  return { dangGui, gui };
}
