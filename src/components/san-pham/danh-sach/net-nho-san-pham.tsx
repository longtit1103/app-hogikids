/** Nét nhỏ 30 ngày (64×20) dưới số "Đã bán" và ô vuông chữ cái đầu của sản phẩm. Không nạp ảnh ngoài. */
import { cn } from "@/lib/utils";

export function NetNho({ gia, className }: { gia: readonly number[]; className?: string }) {
  if (gia.length < 2) return null;
  const w = 64;
  const h = 20;
  const max = Math.max(1, ...gia);
  const n = gia.length - 1;
  const diem = gia.map((v, i) => `${(1 + (i * (w - 2)) / n).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`).join(" ");
  return (
    <svg className={cn("block", className)} viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden focusable="false">
      <polyline points={diem} fill="none" stroke="#2c6ecb" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Màu ô vuông theo thứ tự danh mục (5 màu xoay vòng). */
const MAU_ANH = ["bg-[#e3eefc] text-[#1d4f91]", "bg-[#fbe3da] text-[#8a3a1f]", "bg-[#e1f1e8] text-[#1d5a3b]", "bg-[#ece6f7] text-[#4b3280]", "bg-[#fff1d6] text-[#7a4f01]"];

export function AnhSanPham({ ten, chiSoDanhMuc }: { ten: string; chiSoDanhMuc: number }) {
  return (
    <span aria-hidden className={cn("inline-grid size-11 flex-none place-items-center rounded-[10px] text-lg font-bold select-none", MAU_ANH[Math.max(0, chiSoDanhMuc) % MAU_ANH.length])}>
      {ten.trim().charAt(0).toUpperCase()}
    </span>
  );
}
