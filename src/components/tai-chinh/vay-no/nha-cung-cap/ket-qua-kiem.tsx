import { MAU_TOT, MAU_VANG, MAU_XAU } from "./lop-ncc";

const MAU = { tot: MAU_TOT, vang: MAU_VANG, xau: MAU_XAU };

/** Dải kết quả kiểm ở cuối hộp thoại: khớp (xanh) / còn thiếu thông tin (vàng) / không ghi được (đỏ). */
export function KetQuaKiem({ loai, children }: { loai: keyof typeof MAU; children: React.ReactNode }) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[10px] px-3.5 py-3 text-sm ${MAU[loai]}`}
      data-testid="ket-qua-kiem"
      role="status"
    >
      {children}
    </div>
  );
}
