import { Prisma } from "@/generated/prisma/client";

import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import {
  donViCuaKy,
  dungCotDon,
  type BieuDoDonHang,
  type DonViCot,
  type KyNgay,
  type SoDonTheoNhom,
} from "@/lib/orders/cot-bieu-do-don-hang";
import type { BoLocDonHang } from "@/lib/orders/don-hang-kieu-du-lieu";
import { prisma } from "@/lib/prisma";

import type { QuyenGiaVon } from "./che-gia-von-types";
import { soNguyenAnToan } from "./orders-lai-tung-don-doi-dong";
import { cteDon, kepBoLocTheoQuyen, whereDon } from "./orders-lai-tung-don-sql";

/** Bảng trắng đơn vị gộp — tuần của Postgres bắt đầu thứ Hai, khớp `dauCot`. */
const DON_VI_SQL: Record<DonViCot, Prisma.Sql> = {
  ngay: Prisma.sql`'day'`,
  tuan: Prisma.sql`'week'`,
  thang: Prisma.sql`'month'`,
};

/**
 * Số đơn hợp lệ / hoàn / hủy theo ngày, tuần hoặc tháng ĐẶT đơn (giờ VN) cho biểu đồ trang Đơn hàng.
 *
 * Cùng tập đơn với đếm tab trạng thái: cùng CTE `don`, cùng `whereDon(…, false)` (mọi bộ lọc TRỪ trạng thái), cùng phép
 * kẹp chip theo quyền ⇒ tổng các cột = số trên tab. `ordered_at` là giờ UTC không múi giờ nên phải đổi qua UTC rồi sang
 * giờ VN trước khi cắt ngày. Gộp ở database, chỉ trả mỗi cột một dòng.
 */
export async function getBieuDoDonHang(boLocVao: BoLocDonHang, quyen: QuyenGiaVon, now: Date): Promise<BieuDoDonHang> {
  const boLoc = kepBoLocTheoQuyen(boLocVao, quyen);
  const ky: KyNgay =
    boLoc.ky.loai === "khoang"
      ? { tu: formatNgayVn(boLoc.ky.from, "yyyy-MM-dd"), den: formatNgayVn(boLoc.ky.to, "yyyy-MM-dd") }
      : null;
  const donVi = donViCuaKy(ky);

  const hang = await prisma.$queryRaw<{ dau: string; hop_le: unknown; hoan: unknown; huy: unknown }[]>(Prisma.sql`
    ${cteDon(boLoc, quyen, now, false)}
    SELECT
      to_char(date_trunc(${DON_VI_SQL[donVi]}, (ordered_at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh'), 'YYYY-MM-DD') AS dau,
      COUNT(*) FILTER (WHERE hop_le)::bigint AS hop_le,
      COUNT(*) FILTER (WHERE status = 'RETURNED')::bigint AS hoan,
      COUNT(*) FILTER (WHERE status = 'CANCELLED')::bigint AS huy
    FROM don
    ${whereDon(boLoc, quyen, false)}
    GROUP BY 1
  `);

  const dem = new Map<string, SoDonTheoNhom>(
    hang.map((h) => [
      h.dau,
      {
        hopLe: soNguyenAnToan(h.hop_le, "bieu_do_hop_le"),
        hoan: soNguyenAnToan(h.hoan, "bieu_do_hoan"),
        huy: soNguyenAnToan(h.huy, "bieu_do_huy"),
      },
    ]),
  );
  return { donVi, cot: dungCotDon(ky, donVi, dem, formatNgayVn(now, "yyyy-MM-dd")) };
}
