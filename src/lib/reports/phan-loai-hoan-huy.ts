import { Prisma } from "@/generated/prisma/client";

/**
 * Mảnh SQL phân loại một đơn hoàn/hủy thành `hoan` · `huy` · `khong_ro` — MỘT bản cho mọi nơi đếm, để hai màn không bao
 * giờ nói hai số hoàn khác nhau cho cùng một kỳ. Bảng `"Order"` phải mang bí danh `o`.
 *
 * Chỉ có nghĩa với đơn trạng thái RETURNED/CANCELLED — người gọi tự lọc. Đi đúng đường của `mapStatus()`
 * (`pancake-mapping.ts`): mã số trước, rồi tên trạng thái.
 */
export const SQL_NHOM_HOAN_HUY: Prisma.Sql = Prisma.sql`CASE
        WHEN o.raw->>'status' IN ('4', '5') THEN 'hoan'
        WHEN o.raw->>'status' IN ('6', '7') THEN 'huy'
        -- Fallback theo TÊN, đúng thứ tự mapStatus: mã số thua thì mới xét status_name.
        -- btrim + lower khớp phép chuẩn hoá .trim().toLowerCase() của mapStatus.
        WHEN lower(btrim(o.raw->>'status_name')) IN ('returning', 'returned') THEN 'hoan'
        WHEN lower(btrim(o.raw->>'status_name')) IN ('canceled', 'cancelled') THEN 'huy'
        ELSE 'khong_ro'
      END`;
