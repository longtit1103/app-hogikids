import type { CashMovementKindGhiTay } from "@/lib/cash-movements/cash-movement-kinds";
import { formatVnd } from "@/lib/format";
import type { LuaChonDongTienNo } from "@/lib/no-phai-tra/lua-chon-dong-tien-no";
import { tranKhongGhiTen } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";

import type { LuaChonHoSo } from "./ho-so-no-select";

/**
 * Hồ sơ nợ chọn được cho form "Nhập quỹ / rút quỹ" — CÙNG luật với server (`kiemHoSoNo` ở
 * `ho-so-dong-tien-no.ts`) để chủ shop không chọn xong mới bị từ chối:
 *  - thẻ ĐÃ ĐÓNG không nhận dòng MỚI (nạp ví bằng thẻ, trả thẻ) — trừ "Trả thẻ" (`CARD_PAY`) khi thẻ còn nợ
 *    ước tính > 0 (`chiTraThe`, ads về muộn gán thẻ đóng): chỉ liệt kê thẻ đó khi loại là `CARD_PAY`;
 *  - `SUPPLIER_PAY` không trả vào phiếu ĐÃ HUỶ; `SUPPLIER_REFUND` thì được (cách thu hồi tiền).
 * Hồ sơ của chính dòng đang sửa LUÔN giữ lại — không thì mở form Sửa mà ô chọn trống trơn.
 * Thuần (không React) để test được không cần render.
 */

export type DongDangSuaNo = {
  kind: string;
  cardId: string | null;
  phieuNhapId: string | null;
  nhaCungCapId?: string | null;
  amount?: number;
} | null;

/**
 * `kind` = loại đang chọn trên form. Vắng ⇒ không lọc theo loại (thẻ đóng-còn-nợ vẫn hiện; server là cổng cuối).
 */
export function locTheChoForm(
  no: LuaChonDongTienNo,
  dangSua: DongDangSuaNo,
  kind?: CashMovementKindGhiTay | "",
): LuaChonHoSo[] {
  const anTheChiTra = kind !== undefined && kind !== "CARD_PAY";
  return no.the
    .filter((t) => t.id === dangSua?.cardId || (!t.dong && !(anTheChiTra && t.chiTraThe)))
    .map((t) => ({ id: t.id, nhan: t.dong ? `${t.ten} (đã đóng)` : t.ten }));
}

export function locPhieuChoForm(
  no: LuaChonDongTienNo,
  kind: CashMovementKindGhiTay | "",
  dangSua: DongDangSuaNo,
): LuaChonHoSo[] {
  const vonLaTraPhieu = (id: string) => dangSua?.kind === "SUPPLIER_PAY" && dangSua.phieuNhapId === id;
  return no.phieu
    .filter((p) => kind !== "SUPPLIER_PAY" || !p.daHuy || vonLaTraPhieu(p.id))
    .map((p) => {
      if (p.daHuy) return { id: p.id, nhan: `${p.maPhieu} — đã huỷ, cần thu hồi ${formatVnd(Math.max(0, -p.conNo))}` };
      if (p.conNo < 0) return { id: p.id, nhan: `${p.maPhieu} — trả thừa ${formatVnd(-p.conNo)}` };
      return { id: p.id, nhan: `${p.maPhieu} — còn nợ ${formatVnd(p.conNo)}` };
    });
}

/**
 * Ô "Trả cho" khi phiếu đang chọn đã chia nợ theo từng nơi; `null` = phiếu chưa chia, không hỏi. `batBuoc` cùng luật
 * server (`kiemNoiCuaPhieu` ⇒ `tranKhongGhiTen`), nên phụ thuộc cả số tiền đang gõ.
 */
export function locNoiChoForm(
  no: LuaChonDongTienNo,
  kind: CashMovementKindGhiTay | "",
  phieuNhapId: string,
  dangSua: DongDangSuaNo,
  soTien: number,
): { noi: LuaChonHoSo[]; batBuoc: boolean } | null {
  const chia = no.phieu.find((p) => p.id === phieuNhapId)?.phanChia;
  if (!chia) return null;
  const dongCu =
    dangSua?.phieuNhapId === phieuNhapId && (dangSua.nhaCungCapId ?? null) === null
      ? { kind: dangSua.kind, amount: dangSua.amount ?? 0 }
      : null;
  const laNoPhieu = kind === "SUPPLIER_PAY" || kind === "SUPPLIER_REFUND";
  const tran = laNoPhieu ? tranKhongGhiTen(kind, chia, dongCu) : 0;
  return {
    noi: chia.noi.map((n) => ({
      id: n.id,
      nhan: n.conNo < 0 ? `${n.ten} — trả dư ${formatVnd(-n.conNo)}` : `${n.ten} — còn nợ ${formatVnd(n.conNo)}`,
    })),
    // Trần 0 ⇒ bắt chọn ngay khi chưa gõ số.
    batBuoc: laNoPhieu && (tran <= 0 || soTien > tran),
  };
}

export function locViChoForm(no: LuaChonDongTienNo): LuaChonHoSo[] {
  return no.vi.map((v) => ({ id: v.id, nhan: v.nenTang === "SHOPEE_ADS" ? "Ví Shopee Ads" : v.nenTang }));
}
