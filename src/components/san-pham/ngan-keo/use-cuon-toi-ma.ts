/**
 * Ngăn kéo mở từ một dòng cỡ/màu: khi chi tiết đã tải, cuộn hàng `[data-ma]` vào giữa và nháy viền. KHÔNG đụng tiêu điểm
 * bàn phím. Giảm chuyển động ⇒ cuộn tức thì, viền đứng yên rồi tắt.
 */
import { useEffect, type RefObject } from "react";

import type { MaDich } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";

const VIEN = "inset 0 0 0 3px #2c6ecb";
const KHONG_VIEN = "inset 0 0 0 3px transparent";
const THOI_GIAN_MS = 2100;

function nhayVien(e: HTMLElement, giamChuyenDong: boolean) {
  if (!giamChuyenDong && typeof e.animate === "function") {
    e.animate([VIEN, KHONG_VIEN, VIEN, KHONG_VIEN, VIEN].map((boxShadow) => ({ boxShadow })), { duration: THOI_GIAN_MS });
    return;
  }
  e.style.boxShadow = VIEN;
  setTimeout(() => {
    e.style.boxShadow = "";
  }, THOI_GIAN_MS);
}

type Tuy = {
  khung: RefObject<HTMLElement | null>;
  maDich: MaDich | null | undefined;
  /** Sản phẩm đang hiện trong ngăn kéo (`null` = đang đóng). */
  hien: string | null;
  /** Chi tiết của `hien` đã vẽ xong. */
  sanSang: boolean;
  xong: (() => void) | undefined;
};

export function useCuonToiMa({ khung, maDich, hien, sanSang, xong }: Tuy): void {
  useEffect(() => {
    if (!maDich || hien === null) return;
    // Đã sang sản phẩm khác trước khi kịp cuộn: bỏ mã đích, không để lần mở sau bị kéo theo.
    if (maDich.sp !== hien) {
      xong?.();
      return;
    }
    if (!sanSang) return;
    const hang = [...(khung.current?.querySelectorAll<HTMLElement>("[data-ma]") ?? [])].find((e) => e.dataset.ma === maDich.variantId);
    if (hang) {
      const giam = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      hang.scrollIntoView?.({ block: "center", behavior: giam ? "auto" : "smooth" });
      nhayVien(hang, giam);
    }
    xong?.();
  }, [khung, maDich, hien, sanSang, xong]);
}
