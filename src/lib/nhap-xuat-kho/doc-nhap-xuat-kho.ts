/**
 * Đọc lịch sử nhập – xuất từng mã từ kho thô `RawPancakeInventoryHistory`. Thuần ĐỌC, chỉ shop Kho Tổng.
 *
 * - Mỗi sự kiện có NHIỀU phiên bản trong kho thô: lượt đêm kéo lại toàn bộ lịch sử và payload mang kèm trạng thái
 *   hiện tại của mã hàng, đổi là land thêm một dòng ⇒ phải lấy bản mới nhất theo `externalId`, không thì đếm bội.
 * - `inserted_at` là giờ UTC không múi giờ. `fetchedAt` của mọi phiên bản không sớm hơn lúc sự kiện xảy ra, nên lọc
 *   thô theo `fetchedAt` (có index) trước khi bung payload; chừa một ngày cho đồng hồ hai bên lệch nhau.
 * - `quantity` / `remain_quantity` là số CÒN BÁN ĐƯỢC (trừ ngay khi có đơn), không phải hàng đếm trên kệ.
 * - Người thiếu quyền giá vốn: câu SQL không đọc `avg_price`, kết quả không có khoá `giaNhap`.
 */
import { Prisma } from "@/generated/prisma/client";
import type { DateRange } from "@/lib/date-range";
import { layCauHinhShop } from "@/lib/ket-noi/cau-hinh-shop";
import { prisma } from "@/lib/prisma";

import { LOAI_BIEN_DONG_KHO, LOAI_THEO_NOTE_TYPE, type LoaiBienDongKho } from "./loai-bien-dong-kho";
import { SO_DONG_MOI_TRANG, type LocNhapXuatKho } from "./tham-so-nhap-xuat-kho";

export type DongNhapXuatKho = {
  ma: string;
  /** ISO có `Z`. */
  luc: string;
  /** Ngày giờ VN "yyyy-MM-dd" và tổng vào/ra của CẢ ngày đó theo bộ lọc, kể cả phần nằm ở trang khác. */
  ngay: string;
  ngayVao: number;
  ngayRa: number;
  loai: LoaiBienDongKho;
  /** Nguyên câu của Pancake. */
  moTa: string;
  chungTu: string | null;
  /** Mã biến thể Pancake, để xem riêng đúng mã này (`?ma=`). */
  maBienThe: string | null;
  sku: string | null;
  tenSanPham: string | null;
  phanLoai: string | null;
  soLuong: number;
  conBanDuoc: number | null;
  /** Giá một cái của lần nhập; chỉ có khi người xem được thấy giá vốn. `null` = không phải lần nhập hoặc phiếu 0 đồng. */
  giaNhap?: number | null;
};
export type TongTheoLoai = { loai: LoaiBienDongKho; soLan: number; vao: number; ra: number };
/** Mã hoặc sản phẩm đang xem riêng; `ten` null = id trên URL không khớp gì trong app lẫn trong kỳ. */
export type XemRieng = { kieu: "ma" | "sp"; ten: string | null; phu: string | null };
export type KetQuaNhapXuatKho = {
  dong: DongNhapXuatKho[];
  xemRieng: XemRieng | null;
  /** Theo mọi bộ lọc TRỪ loại, để ô chọn loại nào cũng có số. */
  theoLoai: TongTheoLoai[];
  tong: number;
  vao: number;
  ra: number;
  trang: number;
  tongTrang: number;
  /** Lần gần nhất kho thô nhận thêm dữ liệu lịch sử kho; `null` = chưa kéo lần nào. */
  dongBoLuc: Date | null;
};

/** `payload` phải là cột jsonb trong phạm vi câu SQL. */
const LOAI_BIEN_DONG_KHO_SQL = Prisma.sql`CASE payload->>'note_type' ${Prisma.join(
  Object.entries(LOAI_THEO_NOTE_TYPE).map(([ma, loai]) => Prisma.sql`WHEN ${ma} THEN ${loai}`),
  " ",
)} ELSE 'khac' END`;

const MOT_NGAY_MS = 86_400_000;
/** Mốc UTC dạng chuỗi không múi giờ: so với cột/chuỗi UTC không múi giờ mà không phụ thuộc múi giờ của phiên DB. */
const mocUtc = (ms: number): Prisma.Sql => Prisma.sql`${new Date(ms).toISOString().slice(0, 23)}::timestamp`;
const thoatLike = (s: string): string => s.replace(/[\\%_]/g, "\\$&");
const SO = (truong: string): Prisma.Sql =>
  Prisma.sql`CASE WHEN jsonb_typeof(payload->${truong}::text) = 'number' THEN round((payload->>${truong}::text)::numeric) END`;

async function docXemRieng(loc: LocNhapXuatKho): Promise<XemRieng | null> {
  if (loc.ma) {
    const v = await prisma.variant.findUnique({
      where: { pancakeId: loc.ma },
      select: { sku: true, label: true, product: { select: { name: true } } },
    });
    return { kieu: "ma", ten: v?.product.name ?? null, phu: v ? [v.label, v.sku].filter(Boolean).join(" · ") : null };
  }
  if (!loc.sp) return null;
  const p = await prisma.product.findUnique({ where: { id: loc.sp }, select: { name: true } });
  return { kieu: "sp", ten: p?.name ?? null, phu: p ? "mọi cỡ, màu" : null };
}

export async function docNhapXuatKho(vao: {
  ky: DateRange;
  loc: LocNhapXuatKho;
  coQuyenGiaVon: boolean;
}): Promise<KetQuaNhapXuatKho> {
  const { ky, loc, coQuyenGiaVon } = vao;
  const { kho } = await layCauHinhShop();
  const mau = `%${thoatLike(loc.q)}%`;
  const dieuKien = [Prisma.sql`TRUE`];
  // Ghi rõ collation ICU: DB có lc_ctype = C thì ILIKE không coi "Á" và "á" là một chữ.
  if (loc.q) {
    const giong = (cot: Prisma.Sql) => Prisma.sql`${cot} COLLATE "und-x-icu" ILIKE ${mau}`;
    dieuKien.push(Prisma.sql`(${giong(Prisma.sql`sku`)} OR ${giong(Prisma.sql`"tenSanPham"`)} OR ${giong(Prisma.sql`"chungTu"`)})`);
  }
  if (loc.ma) dieuKien.push(Prisma.sql`vid = ${loc.ma}`);
  if (loc.sp) dieuKien.push(Prisma.sql`"idSanPham" = ${loc.sp}`);
  if (loc.chieu) dieuKien.push(loc.chieu === "vao" ? Prisma.sql`"soLuong" > 0` : Prisma.sql`"soLuong" < 0`);
  const tim = Prisma.sql`WHERE ${Prisma.join(dieuKien, " AND ")}`;
  const cotGia = coQuyenGiaVon ? Prisma.sql`, ${SO("avg_price")} AS gia` : Prisma.empty;
  const giaRa = coQuyenGiaVon ? Prisma.sql`, CASE WHEN loai = 'nhap' AND gia > 0 THEN gia END AS "giaNhap"` : Prisma.empty;

  const doc = (trang: number) => prisma.$queryRaw<{ dong: DongNhapXuatKho[] | null; tong: TongTheoLoai[] | null }[]>`
    WITH moi AS (
      SELECT DISTINCT ON ("externalId") id, "externalId" FROM "RawPancakeInventoryHistory"
      WHERE "shopId" = ${kho} AND "fetchedAt" >= ${mocUtc(ky.from.getTime() - MOT_NGAY_MS)}
      ORDER BY "externalId", "fetchedAt" DESC, id DESC
    ), tach AS (
      SELECT m."externalId" AS ma,
        CASE WHEN payload->>'inserted_at' ~ '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}' THEN (payload->>'inserted_at')::timestamp END AS luc,
        ${LOAI_BIEN_DONG_KHO_SQL} AS loai,
        payload->>'type' AS "moTa", payload->>'ref_display_id' AS "chungTu",
        ${SO("quantity")} AS "soLuong", ${SO("remain_quantity")} AS "conBanDuoc",
        payload->'variation_now'->>'id' AS vid, payload->'variation_now'->>'display_id' AS "skuGoc",
        payload->'variation'->>'name' AS "tenGoc" ${cotGia}
      FROM moi m JOIN "RawPancakeInventoryHistory" r ON r.id = m.id
    ), ghep AS MATERIALIZED (
      SELECT t.*, COALESCE(v.sku, t."skuGoc") AS sku, COALESCE(p.name, t."tenGoc") AS "tenSanPham", v.label AS "phanLoai",
        v."productId" AS "idSanPham", (t.luc + interval '7 hours')::date AS ngay
      FROM tach t LEFT JOIN "Variant" v ON v."pancakeId" = t.vid LEFT JOIN "Product" p ON p.id = v."productId"
      WHERE t.luc >= ${mocUtc(ky.from.getTime())} AND t.luc <= ${mocUtc(ky.to.getTime())} AND t."soLuong" IS NOT NULL
    ), hop AS MATERIALIZED (SELECT * FROM ghep ${tim}
    ), xem AS (
      SELECT *, COALESCE(sum("soLuong") FILTER (WHERE "soLuong" > 0) OVER (PARTITION BY ngay), 0) AS "ngayVao",
        COALESCE(-sum("soLuong") FILTER (WHERE "soLuong" < 0) OVER (PARTITION BY ngay), 0) AS "ngayRa"
      FROM hop WHERE ${loc.loai}::text IS NULL OR loai = ${loc.loai}::text)
    SELECT
      (SELECT jsonb_agg(to_jsonb(x)) FROM (
        SELECT ma, to_char(luc, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS luc, to_char(ngay, 'YYYY-MM-DD') AS ngay,
          "ngayVao", "ngayRa", loai, COALESCE("moTa", '') AS "moTa", "chungTu", vid AS "maBienThe", sku,
          "tenSanPham", "phanLoai", "soLuong", "conBanDuoc" ${giaRa}
        FROM xem ORDER BY xem.luc DESC, length(ma) DESC, ma DESC LIMIT ${SO_DONG_MOI_TRANG} OFFSET ${(trang - 1) * SO_DONG_MOI_TRANG}
      ) x) AS dong,
      (SELECT jsonb_agg(to_jsonb(y)) FROM (
        SELECT loai, count(*) AS "soLan", COALESCE(sum("soLuong") FILTER (WHERE "soLuong" > 0), 0) AS vao,
          COALESCE(-sum("soLuong") FILTER (WHERE "soLuong" < 0), 0) AS ra
        FROM hop GROUP BY loai
      ) y) AS tong`;

  const [lan1, moc, rieng] = await Promise.all([
    doc(loc.trang),
    prisma.rawPancakeInventoryHistory.findFirst({
      where: { shopId: kho },
      orderBy: { fetchedAt: "desc" },
      select: { fetchedAt: true },
    }),
    docXemRieng(loc),
  ]);
  const theoLoai = [...(lan1[0]?.tong ?? [])].sort((a, b) => LOAI_BIEN_DONG_KHO.indexOf(a.loai) - LOAI_BIEN_DONG_KHO.indexOf(b.loai));
  const dangXem = theoLoai.filter((t) => !loc.loai || t.loai === loc.loai);
  const cong = (k: "soLan" | "vao" | "ra") => dangXem.reduce((s, t) => s + t[k], 0);
  const tong = cong("soLan");
  const tongTrang = Math.max(1, Math.ceil(tong / SO_DONG_MOI_TRANG));
  const trang = Math.min(loc.trang, tongTrang);
  // Link cũ trỏ quá trang cuối ⇒ hiện trang cuối thay vì bảng trống.
  const dong = trang === loc.trang ? lan1[0]?.dong : (await doc(trang))[0]?.dong;
  // Mã đã bị xoá khỏi app: lấy tên từ chính lịch sử của nó.
  const goc = dong?.[0];
  const xemRieng = rieng && rieng.ten === null && goc ? { ...rieng, ten: goc.tenSanPham ?? goc.sku, phu: goc.sku } : rieng;
  return { dong: dong ?? [], xemRieng, theoLoai, tong, vao: cong("vao"), ra: cong("ra"), trang, tongTrang, dongBoLuc: moc?.fetchedAt ?? null };
}
