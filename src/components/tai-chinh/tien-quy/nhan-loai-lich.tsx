import type { DongLich } from "@/lib/tai-chinh/lich-tien-theo-tuan";

/** Huy hiệu loại khoản của lịch tiền (nhãn + màu chép bản mẫu). */
const NHAN: Record<DongLich["loai"], { chu: string; mau: string }> = {
  KY_TRA_NO: { chu: "Kỳ vay", mau: "bg-[#fff1d6] text-[#7a4f01]" },
  DINH_KY: { chu: "Định kỳ", mau: "bg-[#ece6f7] text-[#4b3280]" },
  TRA_THE: { chu: "Thẻ", mau: "bg-[#ffe8cc] text-[#7a3e00]" },
  DA_GHI: { chu: "Đã ghi", mau: "bg-[#ececec] text-[#303030]" },
  TIET_KIEM: { chu: "Tiết kiệm", mau: "bg-[#e8e8e8] text-[#303030]" },
};

export function NhanLoaiLich({ loai }: { loai: DongLich["loai"] }) {
  const n = NHAN[loai];
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-px text-xs font-medium whitespace-nowrap ${n.mau}`}>{n.chu}</span>
  );
}
