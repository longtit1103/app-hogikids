"use client";

import { DoanChon, LuoiChip } from "@/components/tai-chinh/ghi-nhanh/nhom-chon-chip-doan";
import {
  CASH_MOVEMENT_KIND_META,
  type CashMovementKindGhiTay,
} from "@/lib/cash-movements/cash-movement-kinds";

export type ChieuTienForm = "VAO" | "RA";

/** Loại khoản chọn được theo chiều — đúng danh sách `loaiChoChon` của form (không thêm/bớt). */
export type LoaiTheoChieu = { vao: CashMovementKindGhiTay[]; ra: CashMovementKindGhiTay[] };

/** Chiều của một loại trong danh sách chọn được; loại không có trong danh sách ⇒ `macDinh`. */
export function chieuCuaLoai(
  kind: CashMovementKindGhiTay | "",
  loai: LoaiTheoChieu,
  macDinh: ChieuTienForm = "VAO",
): ChieuTienForm {
  if (kind && loai.vao.includes(kind)) return "VAO";
  if (kind && loai.ra.includes(kind)) return "RA";
  return macDinh;
}

/**
 * Chọn chiều ("Tiền vào | Tiền ra") rồi chip loại khoản của chiều đó. Chỉ là phần nhìn: form cha giữ state,
 * lọc loại theo quyền / cổng nợ phải trả và xử lý lỗi — chip nào hiện đúng bằng ô chọn cũ.
 */
export function CashMovementChonLoai({
  loai,
  chieu,
  onChieuChange,
  value,
  onChange,
}: {
  loai: LoaiTheoChieu;
  chieu: ChieuTienForm;
  onChieuChange: (c: ChieuTienForm) => void;
  value: CashMovementKindGhiTay | "";
  onChange: (k: CashMovementKindGhiTay) => void;
}) {
  const dsChip = (chieu === "VAO" ? loai.vao : loai.ra).map((k) => ({
    value: k,
    nhan: CASH_MOVEMENT_KIND_META[k].label,
  }));
  return (
    <div className="flex flex-col gap-3">
      <DoanChon
        nhanNhom="Chiều tiền"
        lua={[
          { value: "VAO", nhan: "Tiền vào" },
          { value: "RA", nhan: "Tiền ra" },
        ]}
        value={chieu}
        onChange={onChieuChange}
        thuocTinhGiaTri="chieu"
      />
      <div className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">Loại khoản</span>
        <LuoiChip nhanNhom="Loại khoản" lua={dsChip} value={value} onChange={onChange} thuocTinhGiaTri="loai" />
      </div>
    </div>
  );
}
