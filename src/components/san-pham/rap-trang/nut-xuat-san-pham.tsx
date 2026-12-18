"use client";
/**
 * Nút "Xuất Excel" của trang Sản phẩm. Bộ lọc/sắp xếp/kênh của trang nằm trên URL (do trình duyệt cập nhật bằng
 * replaceState, không qua server) nên nút ĐỌC URL ngay lúc bấm rồi tải `/api/export/san-pham` với đúng chuỗi query đó —
 * file = đúng tập đang xem (mọi trang). Route tự giải kỳ + kiểm quyền `xuat-du-lieu`; nút chỉ là đường vào.
 */
import { Download } from "lucide-react";

export function NutXuatSanPham() {
  return (
    <a
      href="/api/export/san-pham"
      download
      onClick={(e) => {
        e.currentTarget.href = `/api/export/san-pham${window.location.search}`;
      }}
      className="inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3 py-1.5 text-sm text-muted-foreground transition hover:bg-surface-soft hover:text-ink"
    >
      <Download className="size-4" aria-hidden />
      Xuất Excel
    </a>
  );
}
