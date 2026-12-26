"use client";

/**
 * Ngữ cảnh "+ Ghi" của trang Tài chính: khối nào cũng mở được form ghi tiền ĐANG CÓ (F1–F4) qua một lời gọi
 * `moForm(...)`, không tự import form/action. Provider thật (giữ form đang mở, đọc `DuLieuGhiNhanh`) nằm ở
 * `ghi-nhanh/ghi-nhanh-provider.tsx` và đặt giá trị qua `NguCanhGhiNhanh.Provider`.
 *
 * Thiếu provider ⇒ `duocMo` luôn false, `moForm` không làm gì (KHÔNG ném): component của từng tab dựng/test
 * được một mình, nút mở form tự ẩn.
 */
import { createContext, useContext } from "react";

import type { CashMovementKindGhiTay } from "@/lib/cash-movements/cash-movement-kinds";

export type YeuCauMoForm =
  | { loai: "chi-phi" }
  | { loai: "tien"; chieu: "VAO" | "RA"; kind?: CashMovementKindGhiTay; cardId?: string; soTien?: number }
  | { loai: "tra-tien-hang" }
  | { loai: "chot-so-du" };

export type GiaTriGhiNhanh = {
  moForm(y: YeuCauMoForm): void;
  duocMo(loai: YeuCauMoForm["loai"]): boolean;
};

const KHONG_CO_PROVIDER: GiaTriGhiNhanh = {
  moForm: () => {},
  duocMo: () => false,
};

export const NguCanhGhiNhanh = createContext<GiaTriGhiNhanh>(KHONG_CO_PROVIDER);

export function useGhiNhanh(): GiaTriGhiNhanh {
  return useContext(NguCanhGhiNhanh);
}
