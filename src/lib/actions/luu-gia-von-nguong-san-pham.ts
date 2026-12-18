"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { Prisma } from "@/generated/prisma/client";
import type { ActionResult } from "@/lib/actions/action-result";
import { kiemQuyenXemGiaVon } from "@/lib/actions/cong-gia-von";
import { mapZodError } from "@/lib/actions/map-zod-error";
import { LOI_DANG_PHUC_HOI } from "@/lib/backup/khoa-bao-tri";
import { vaoCuaGhi } from "@/lib/backup/cong-ghi-toan-cuc";
import { kiemKhongPhucHoiTrongTx, LoiDangPhucHoiTrongTx } from "@/lib/backup/kiem-khong-phuc-hoi-trong-tx";
import { ghiNhatKy } from "@/lib/nhat-ky/ghi-nhat-ky";
import { HANH_DONG } from "@/lib/nhat-ky/hanh-dong";
import { prisma } from "@/lib/prisma";
import { laXungDotGhi, maSqlState, nguyenNhanAdapter } from "@/lib/prisma-loi-adapter";
import { congAction } from "@/lib/quyen/cong-action";
import {
  khoaDongTienCoHan,
  LoiKhoaDongTienBan,
  laLoiDongTienBan,
  OPT_TX_DONG_TIEN,
  THONG_BAO_KHOA_DONG_TIEN_BAN,
} from "@/lib/so-quy/khoa-dong-tien-co-han";

/**
 * Lưu HÀNG LOẠT giá vốn + ngưỡng cảnh báo hết hàng của các mã trong MỘT sản phẩm (nút "Lưu" ở ngăn kéo chi tiết).
 * Một lượt = một transaction: hoặc đổi hết, hoặc không dòng nào đổi.
 *
 * Quy ước ô nhập (chủ shop chốt):
 *  - `costPrice` KHÔNG gửi (undefined) = giữ số cũ. Muốn xoá giá vốn thì gửi `0`.
 *  - `costPrice` `null`, `""`, `NaN`, số âm/thập phân/vượt trần ⇒ TỪ CHỐI cả lô, TUYỆT ĐỐI không thành 0 (zod
 *    `number().int()` thuần, không `coerce` — coerce biến `""`/`null` thành 0 là xoá giá vốn âm thầm).
 *  - `lowStockThreshold` KHÔNG gửi = giữ số cũ; `null` = về ngưỡng mặc định của shop.
 *
 * Hai người cùng lưu: mỗi trường được sửa kèm giá trị lúc mở ngăn kéo (`...Goc`). Trong CÙNG transaction, sau khi
 * khoá dòng, server so với giá trị đang có; lệch ⇒ từ chối cả lượt (không ghi gì) thay vì đè lặng lẽ.
 *
 * Thứ tự cổng (đổi thứ tự là đổi hành vi — có test khoá từng bước):
 *  1. `congAction("san-pham:sua")` — đăng nhập, quyền sửa, nhật ký từ chối quyền.
 *  2. Soi đầu vào THÔ: có dòng mang khoá `costPrice` ⇒ `kiemQuyenXemGiaVon` NGAY, TRƯỚC zod (thiếu ⇒ từ chối CẢ
 *     lô, không lưu ngưỡng lẻ). Phải đứng trước zod: người thiếu quyền gửi giá trị sai hình dạng (chuỗi, âm,
 *     `null`) vẫn nhận `TU_CHOI_QUYEN` + một dòng nhật ký từ chối, không lọt xuống câu lỗi zod (không nhật ký).
 *     Chỉ sửa ngưỡng thì chỉ cần `san-pham:sua` (ngưỡng không phải dữ liệu giá vốn).
 *  3. zod `dauVaoSchema` — hình dạng, trần, giá trị gốc.
 *     Lớp phòng thủ thứ hai SAU zod: dữ liệu đã parse còn mang `costPrice` mà bước 2 chưa kiểm quyền (đầu vào thô
 *     đổi giá trị giữa hai lần đọc, vd getter trả `undefined` ở lần soi đầu) ⇒ kiểm quyền ngay tại đây. Mỗi lượt gọi
 *     kiểm quyền TỐI ĐA một lần nên chỉ có tối đa một dòng nhật ký từ chối.
 *  4. `vaoCuaGhi()` — cửa ghi toàn cục (sao lưu/phục hồi).
 *  5. Transaction: khoá dòng `Variant` có hạn chờ (`khoaDongTienCoHan`) → so giá trị gốc → ghi → nhật ký.
 * Lỗi chờ khoá quá hạn (55P03) và xung đột ghi/deadlock (40P01, 40001, P2034 — vd đua với ingest cùng ghi `Variant`
 * theo thứ tự khác) đều cuộn lại trọn transaction và trả cùng câu "đang bận, thử lại" — bấm lại là đúng cách xử lý.
 *
 * Ingest KHÔNG đi qua đây và KHÔNG ghi `costPrice` khi cập nhật (bất biến app-owned) — đây là đường ghi tay.
 */

const GIA_VON_TOI_DA = 1_000_000_000;
const NGUONG_TOI_DA = 1_000_000;
const SO_DONG_TOI_DA = 200;

const LOI_GIA_VON = "Giá vốn phải là số nguyên từ 0 đến 1.000.000.000 (để trống ô nếu không muốn đổi)";
const LOI_NGUONG = "Ngưỡng phải là số nguyên từ 0 đến 1.000.000, hoặc để về mặc định";
const LOI_THIEU_GOC = "Thiếu giá trị lúc mở để so sánh, tải lại rồi lưu lại";
const LOI_GIA_VON_DA_DOI = "Giá vốn đã được người khác sửa, tải lại để xem số mới";
const LOI_NGUONG_DA_DOI = "Ngưỡng cảnh báo đã được người khác sửa, tải lại để xem số mới";
const LOI_NGOAI_SAN_PHAM = "Có mã không thuộc sản phẩm này — chưa lưu gì, tải lại trang";
const MA_DA_NGUOI_KHAC_SUA = "DA_NGUOI_KHAC_SUA";

const giaVon = z.number({ error: LOI_GIA_VON }).int(LOI_GIA_VON).min(0, LOI_GIA_VON).max(GIA_VON_TOI_DA, LOI_GIA_VON);
const nguong = z.number({ error: LOI_NGUONG }).int(LOI_NGUONG).min(0, LOI_NGUONG).max(NGUONG_TOI_DA, LOI_NGUONG);

const dongSchema = z
  .strictObject({
    variantId: z.string({ error: "Thiếu mã biến thể" }).min(1, "Thiếu mã biến thể"),
    costPrice: giaVon.optional(),
    costPriceGoc: giaVon.optional(),
    lowStockThreshold: nguong.nullable().optional(),
    lowStockThresholdGoc: nguong.nullable().optional(),
  })
  .superRefine((d, ctx) => {
    if (d.costPrice !== undefined && d.costPriceGoc === undefined) {
      ctx.addIssue({ code: "custom", path: ["costPriceGoc"], message: LOI_THIEU_GOC });
    }
    if (d.lowStockThreshold !== undefined && d.lowStockThresholdGoc === undefined) {
      ctx.addIssue({ code: "custom", path: ["lowStockThresholdGoc"], message: LOI_THIEU_GOC });
    }
  });

const dauVaoSchema = z.strictObject({
  productId: z.string({ error: "Thiếu mã sản phẩm" }).min(1, "Thiếu mã sản phẩm"),
  dong: z
    .array(dongSchema, { error: "Danh sách mã không hợp lệ" })
    .min(1, "Không có mã nào để lưu")
    .max(SO_DONG_TOI_DA, `Tối đa ${SO_DONG_TOI_DA} mã mỗi lượt lưu`)
    .refine((ds) => new Set(ds.map((d) => d.variantId)).size === ds.length, "Có mã xuất hiện hai lần trong lượt lưu"),
});

/** Kiểu dữ liệu client gửi. Server vẫn kiểm lại bằng `dauVaoSchema` — kiểu này chỉ để gõ code, không phải hàng rào. */
export type DauVaoLuuGiaVonNguong = {
  productId: string;
  dong: {
    variantId: string;
    /** Không gửi = giữ số cũ; `0` = xoá giá vốn. */
    costPrice?: number;
    /** Giá vốn lúc mở ngăn kéo — bắt buộc khi gửi `costPrice`. */
    costPriceGoc?: number;
    /** Không gửi = giữ số cũ; `null` = về ngưỡng mặc định. */
    lowStockThreshold?: number | null;
    /** Ngưỡng lúc mở ngăn kéo (`null` = đang dùng mặc định) — bắt buộc khi gửi `lowStockThreshold`. */
    lowStockThresholdGoc?: number | null;
  }[];
};

/**
 * Kết quả cho giao diện cập nhật ô mà không phải tải lại. `dong` liệt kê MỌI mã đã gửi (kể cả mã không đổi) với số
 * đang có sau lượt lưu — để client đặt lại giá trị gốc. `costPrice` CHỈ xuất hiện ở dòng mà client đã gửi `costPrice`
 * (tức người gọi đã qua cổng quyền xem giá vốn): người thiếu quyền không bao giờ nhận số giá vốn nào.
 */
export type KetQuaLuuGiaVonNguong = {
  soMaDoiGiaVon: number;
  soMaDoiNguong: number;
  dong: { variantId: string; costPrice?: number; lowStockThreshold?: number | null }[];
};

/** Ném trong transaction để cuộn lại mọi thứ; action bắt ngoài `$transaction` và trả câu cho người dùng. */
class LoiTuChoiLuu extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = "LoiTuChoiLuu";
  }
}

type HangBienThe = { id: string; productId: string; costPrice?: number; lowStockThreshold: number | null };

/**
 * Mã lỗi để ghi log khi báo "bận": mã Prisma (P2034 xung đột ghi, P2028 quá hạn transaction) hoặc SQLSTATE Postgres
 * (55P03 hết hạn chờ khoá, 40P01 deadlock, 40001 xung đột tuần tự hoá). CHỈ trả mã — không bao giờ nhúng thông điệp
 * lỗi (có thể chứa id/giá trị) vào log.
 */
function maLoiBan(e: unknown): string {
  if (e instanceof Prisma.PrismaClientKnownRequestError && (e.code === "P2034" || e.code === "P2028")) return e.code;
  if (e instanceof LoiKhoaDongTienBan) return "55P03";
  const n = nguyenNhanAdapter(e);
  return (n && maSqlState(n)) ?? "khong-ro";
}

/** Lãi đơn dùng giá vốn hiện hành, tồn/ngưỡng hiện ở ba màn — cùng bộ với `cost-price.ts`. */
function lamMoiManHinh(): void {
  revalidatePath("/san-pham");
  revalidatePath("/ton-kho");
  revalidatePath("/don-hang");
}

/**
 * Đầu vào THÔ (chưa qua zod) có dòng nào mang khoá `costPrice` với giá trị khác `undefined` không. Phòng thủ: không
 * tin hình dạng — không phải object / `dong` không phải mảng / phần tử không phải object ⇒ `false` (không ném),
 * để zod trả lỗi hình dạng như thường. CHỈ khoá `costPrice`: `costPriceGoc` đứng một mình không ghi giá vốn.
 * `undefined` tường minh vẫn là "không gửi" (cùng quy ước với schema).
 */
function loCoKhoaGiaVonTho(dauVao: unknown): boolean {
  if (typeof dauVao !== "object" || dauVao === null) return false;
  const dong = (dauVao as { dong?: unknown }).dong;
  if (!Array.isArray(dong)) return false;
  return dong.some(
    (d) => typeof d === "object" && d !== null && !Array.isArray(d) && (d as { costPrice?: unknown }).costPrice !== undefined,
  );
}

export async function luuGiaVonVaNguongSanPham(dauVao: DauVaoLuuGiaVonNguong): Promise<ActionResult<KetQuaLuuGiaVonNguong>> {
  const cong = await congAction("san-pham:sua");
  if (!cong.ok) return cong;
  let daKiemQuyenGiaVon = false;
  if (loCoKhoaGiaVonTho(dauVao)) {
    // Thiếu quyền xem giá vốn mà lô có giá vốn ⇒ từ chối CẢ lô (không lưu ngưỡng lẻ) — TRƯỚC zod, xem chú thích đầu file.
    const duocXemGiaVon = await kiemQuyenXemGiaVon(cong.nguoiDung);
    if (!duocXemGiaVon.ok) return duocXemGiaVon;
    daKiemQuyenGiaVon = true;
  }
  const parsed = dauVaoSchema.safeParse(dauVao);
  if (!parsed.success) return { ok: false, ...mapZodError(parsed.error) };
  const { productId, dong } = parsed.data;
  const coGiaVon = dong.some((d) => d.costPrice !== undefined);
  // Phòng thủ lớp hai: giá vốn xuất hiện SAU zod mà lớp soi thô chưa thấy ⇒ kiểm quyền ở đây, trước mọi lượt ghi.
  if (coGiaVon && !daKiemQuyenGiaVon) {
    const duocXemGiaVon = await kiemQuyenXemGiaVon(cong.nguoiDung);
    if (!duocXemGiaVon.ok) return duocXemGiaVon;
  }
  const cua = vaoCuaGhi();
  if (!cua.ok) return cua.loi;
  try {
    try {
      const kq = await prisma.$transaction(async (tx) => {
        // Khoá dòng theo id tăng dần (một câu, ORDER BY) rồi mới đọc: lượt đua nhau phải chờ, và khi đọc đã thấy dòng
        // của lượt trước — nên so `...Goc` ở dưới là so với số MỚI NHẤT, không phải ảnh chụp cũ.
        let hang: HangBienThe[] = [];
        const ids = dong.map((d) => d.variantId);
        await khoaDongTienCoHan(tx, [
          async () => {
            const cotGiaVon = coGiaVon ? Prisma.sql`, "costPrice"` : Prisma.empty;
            const doc = await tx.$queryRaw<{ id: string; productId: string; costPrice?: number; lowStockThreshold: number | null }[]>(
              Prisma.sql`SELECT id, "productId", "lowStockThreshold"${cotGiaVon} FROM "Variant" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`,
            );
            hang = doc;
          },
        ]);
        kiemKhongPhucHoiTrongTx(); // sau khoá dòng — cờ phục hồi bật giữa chừng ⇒ cuộn lại

        const theoId = new Map(hang.map((h) => [h.id, h]));
        // Mã lạ (không có dòng) hoặc thuộc sản phẩm khác ⇒ từ chối cả lô, chưa ghi gì.
        if (hang.length !== ids.length || hang.some((h) => h.productId !== productId)) {
          throw new LoiTuChoiLuu(LOI_NGOAI_SAN_PHAM);
        }

        // Pha 1: kiểm giá trị gốc của MỌI dòng trước khi ghi bất kỳ dòng nào.
        for (const d of dong) {
          const h = theoId.get(d.variantId) as HangBienThe;
          if (d.costPrice !== undefined && h.costPrice !== d.costPriceGoc) {
            throw new LoiTuChoiLuu(LOI_GIA_VON_DA_DOI, MA_DA_NGUOI_KHAC_SUA);
          }
          if (d.lowStockThreshold !== undefined && h.lowStockThreshold !== d.lowStockThresholdGoc) {
            throw new LoiTuChoiLuu(LOI_NGUONG_DA_DOI, MA_DA_NGUOI_KHAC_SUA);
          }
        }

        // Pha 2: chỉ UPDATE dòng có giá trị ĐỔI THẬT, chỉ đúng cột đổi.
        let soMaDoiGiaVon = 0;
        let soMaDoiNguong = 0;
        for (const d of dong) {
          const h = theoId.get(d.variantId) as HangBienThe;
          const data: { costPrice?: number; lowStockThreshold?: number | null } = {};
          if (d.costPrice !== undefined && d.costPrice !== h.costPrice) {
            data.costPrice = d.costPrice;
            soMaDoiGiaVon++;
          }
          if (d.lowStockThreshold !== undefined && d.lowStockThreshold !== h.lowStockThreshold) {
            data.lowStockThreshold = d.lowStockThreshold;
            soMaDoiNguong++;
          }
          if (Object.keys(data).length === 0) continue;
          await tx.variant.update({ where: { id: d.variantId }, data });
          kiemKhongPhucHoiTrongTx(); // sau mỗi lượt ghi
        }

        // Nhật ký: số dòng, KHÔNG giá trị. Mỗi loại một dòng; không đổi gì thì không có dòng nào.
        if (soMaDoiGiaVon > 0) {
          await ghiNhatKy(tx, {
            actor: cong.nguoiDung,
            hanhDong: HANH_DONG.GIA_VON_SUA,
            doiTuong: { loai: "Product", id: productId },
            ghiChu: { soDong: soMaDoiGiaVon },
          });
        }
        if (soMaDoiNguong > 0) {
          await ghiNhatKy(tx, {
            actor: cong.nguoiDung,
            hanhDong: HANH_DONG.NGUONG_TON_SUA,
            doiTuong: { loai: "Product", id: productId },
            ghiChu: { soDong: soMaDoiNguong },
          });
        }
        if (soMaDoiGiaVon + soMaDoiNguong > 0) kiemKhongPhucHoiTrongTx(); // câu cuối, ngay trước COMMIT

        const ketQuaDong = dong.map((d) => {
          const h = theoId.get(d.variantId) as HangBienThe;
          const ra: KetQuaLuuGiaVonNguong["dong"][number] = { variantId: d.variantId };
          if (d.costPrice !== undefined) ra.costPrice = d.costPrice; // chỉ khi đã qua cổng quyền giá vốn
          if (d.lowStockThreshold !== undefined) ra.lowStockThreshold = d.lowStockThreshold;
          else ra.lowStockThreshold = h.lowStockThreshold;
          return ra;
        });
        return { soMaDoiGiaVon, soMaDoiNguong, dong: ketQuaDong };
      }, OPT_TX_DONG_TIEN);

      if (kq.soMaDoiGiaVon + kq.soMaDoiNguong > 0) lamMoiManHinh();
      return { ok: true, data: kq };
    } catch (e) {
      if (e instanceof LoiDangPhucHoiTrongTx) return { ok: false, error: LOI_DANG_PHUC_HOI };
      if (e instanceof LoiTuChoiLuu) return { ok: false, error: e.message, ...(e.code ? { code: e.code } : {}) };
      // Hết hạn chờ khoá / quá hạn transaction (laLoiDongTienBan) hoặc deadlock/xung đột ghi (laXungDotGhi, gồm 40P01
      // khi ingest giữ `Variant` theo thứ tự khác): transaction đã cuộn trọn, chưa ghi gì ⇒ báo bận chứ không "lỗi hệ thống".
      if (laLoiDongTienBan(e) || laXungDotGhi(e)) {
        // Một dòng log vận hành: tên action + mã lỗi Postgres/Prisma. KHÔNG mã sản phẩm/biến thể, KHÔNG số tiền.
        console.warn(`luuGiaVonVaNguongSanPham bận: ${maLoiBan(e)}`);
        return { ok: false, error: THONG_BAO_KHOA_DONG_TIEN_BAN };
      }
      console.error("luuGiaVonVaNguongSanPham failed", e);
      return { ok: false, error: "Không lưu được giá vốn/ngưỡng — lỗi hệ thống, thử lại sau." };
    }
  } finally {
    cua.ra();
  }
}
