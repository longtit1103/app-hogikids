/**
 * Danh sách TỪNG dòng hàng của đơn hợp lệ không gắn được với biến thể nào (`OrderItem.variantId` rỗng) trong kỳ — phần
 * chi tiết của ghi chú tổng ở trang Sản phẩm. Dùng lại đúng mảnh SQL của câu gộp (`DON_HOP_LE`, `trongKhoang`,
 * `DOANH_THU_DONG`) nên Σ danh sách = ghi chú cùng kỳ, cùng kênh. Chỉ ĐỌC; dòng được ghép mã thì tự rời danh sách.
 *
 * Thiếu quyền xem đơn ⇒ câu SQL không chọn mã đơn lẫn id đơn, kết quả không có trường `don`.
 */
import { Prisma } from "@/generated/prisma/client";
import type { DateRange } from "@/lib/date-range";
import { hrefDonHang } from "@/lib/orders/doc-tham-so-don-hang";
import { prisma } from "@/lib/prisma";
import { DOANH_THU_DONG, DON_HOP_LE, khoangRange, trongKhoang } from "@/lib/san-pham/doc/sql-gop-ban-san-pham";
import { TAT_CA_KENH } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import type { TrangHangChuaCoMa } from "@/lib/san-pham/kieu-hang-ban-chua-co-ma";
import { giuKyThangVn } from "@/lib/san-pham/tham-so-san-pham";
import { SO_SAN_PHAM_MOI_TRANG } from "@/lib/san-pham/xep-loc-san-pham";

type HangTong = { so_dong: bigint; so_cai: bigint; doanh_thu: bigint };
type HangDong = {
  luc: Date;
  kenh_ten: string;
  kenh_mau: string;
  ten_hang: string;
  so_luong: number;
  doanh_thu: bigint;
  don_id?: string;
  don_ma?: string;
};

/** Link mở đơn, kèm kỳ = tháng đặt đơn (giờ VN) để đơn có mặt trong danh sách phía sau. */
function hrefMoDon(id: string, luc: Date): string {
  const { tu, den } = giuKyThangVn(luc);
  return hrefDonHang({}, { ngay_tu: tu, ngay_den: den, don: id });
}

export async function docHangBanChuaCoMa(p: {
  kyTinh: DateRange;
  kenh: string;
  trang: number;
  coXemDon: boolean;
}): Promise<TrangHangChuaCoMa> {
  const tuBang = Prisma.sql`
    FROM "Order" o
    JOIN "OrderItem" oi ON oi."orderId" = o.id
    JOIN "Channel" c ON c.id = o."channelId"
    WHERE ${DON_HOP_LE} AND ${trongKhoang(khoangRange(p.kyTinh))} AND oi."variantId" IS NULL
      ${p.kenh === TAT_CA_KENH ? Prisma.empty : Prisma.sql`AND o."channelId" = ${p.kenh}`}`;

  const [t] = await prisma.$queryRaw<HangTong[]>(Prisma.sql`
    SELECT COUNT(*)::bigint AS so_dong, COALESCE(SUM(oi.quantity), 0)::bigint AS so_cai,
      COALESCE(SUM(${DOANH_THU_DONG}), 0)::bigint AS doanh_thu
    ${tuBang}`);
  const tong = { soDong: Number(t.so_dong), soCai: Number(t.so_cai), doanhThu: Number(t.doanh_thu) };
  const tongTrang = Math.max(1, Math.ceil(tong.soDong / SO_SAN_PHAM_MOI_TRANG));
  const trang = Math.min(Math.max(1, p.trang), tongTrang);

  const hang = await prisma.$queryRaw<HangDong[]>(Prisma.sql`
    SELECT o."orderedAt" AS luc, c.name AS kenh_ten, c.color AS kenh_mau, oi."productName" AS ten_hang,
      oi.quantity AS so_luong, (${DOANH_THU_DONG})::bigint AS doanh_thu
      ${p.coXemDon ? Prisma.sql`, o.id AS don_id, o.code AS don_ma` : Prisma.empty}
    ${tuBang}
    ORDER BY o."orderedAt" DESC, o.id DESC, oi.id
    LIMIT ${SO_SAN_PHAM_MOI_TRANG} OFFSET ${(trang - 1) * SO_SAN_PHAM_MOI_TRANG}`);

  return {
    coXemDon: p.coXemDon,
    tong,
    trang,
    tongTrang,
    dong: hang.map((h) => ({
      luc: h.luc.toISOString(),
      kenh: { ten: h.kenh_ten, mau: h.kenh_mau },
      tenHang: h.ten_hang,
      soLuong: h.so_luong,
      doanhThu: Number(h.doanh_thu),
      ...(h.don_id !== undefined && h.don_ma !== undefined ? { don: { ma: h.don_ma, href: hrefMoDon(h.don_id, h.luc) } } : {}),
    })),
  };
}
