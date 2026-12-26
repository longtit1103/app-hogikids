import { z } from "zod";

import { ngayTienMoiSchema } from "@/lib/no-phai-tra/ngay-tien-moi-schema";
import { chuanHoaTen, TEN_NOI_TOI_DA } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

/**
 * Schema zod của các action tách nợ theo nơi (`actions/tach-no-nha-cung-cap.ts`). Ngoài file action vì file
 * `"use server"` chỉ được export async function.
 */

const TIEN_TOI_DA = 2_000_000_000;

const tien = z.coerce
  .number({ error: "Số tiền không hợp lệ" })
  .int("Số tiền phải là số nguyên")
  .max(TIEN_TOI_DA, "Số tiền quá lớn (tối đa 2 tỷ)");
const tienDuong = tien.positive("Số tiền phải lớn hơn 0");
const tienKhongAm = tien.min(0, "Số tiền không âm");

const vanTay = z.string({ error: "Thiếu vân tay danh sách — tải lại trang" }).min(1, "Thiếu vân tay danh sách — tải lại trang");
const idNoi = z.string({ error: "Chọn nơi nợ" }).min(1, "Chọn nơi nợ");

/** Gọn khoảng trắng + NFC: hai cách gõ cùng một tên phải ra cùng chuỗi lưu. */
const ten = z
  .string({ error: "Nhập tên nơi nợ" })
  .transform((v) => v.normalize("NFC").replace(/\s+/g, " ").trim())
  .pipe(
    z
      .string()
      .min(1, "Nhập tên nơi nợ")
      .max(TEN_NOI_TOI_DA, `Tên tối đa ${TEN_NOI_TOI_DA} ký tự`)
      .refine((v) => chuanHoaTen(v) !== "", "Tên nơi nợ không hợp lệ"),
  );
const moTa = z.string({ error: "Loại hàng không hợp lệ" }).trim().max(TEN_NOI_TOI_DA, `Loại hàng tối đa ${TEN_NOI_TOI_DA} ký tự`);

/** Trường chọn nơi, trải phẳng (không `z.union`): union nuốt mất câu lỗi của từng nhánh. */
const truongNoi = { nhaCungCapId: idNoi.optional(), tenMoi: ten.optional(), moTa: moTa.optional() };
const CAU_CHON_NOI = { message: "Chọn nơi nợ hoặc nhập tên nơi mới" };
const dungMotCach = (d: { nhaCungCapId?: string; tenMoi?: string }) =>
  (d.nhaCungCapId === undefined) !== (d.tenMoi === undefined);

const noi = z.object(truongNoi, CAU_CHON_NOI.message).refine(dungMotCach, CAU_CHON_NOI);
const dongChia = (soTien: typeof tien) =>
  z.array(z.object({ ...truongNoi, soTien }).refine(dungMotCach, CAU_CHON_NOI), "Thiếu phần chia");

/** Nơi đã qua schema — cả hai trường cùng tuỳ chọn, `dungMotCach` bảo đảm có đúng một. */
export type NoiDaKiem = z.infer<typeof noi>;

export const ghiNoPhieuSchema = z.object({
  uuid: z.string({ error: "Thiếu phiếu nhập" }).min(1, "Thiếu phiếu nhập"),
  canChia: tienKhongAm,
  dong: dongChia(tienDuong),
});

/** Ngày ∈ [M, hôm nay] — dựng sau khi qua cổng bật. */
export function traTienSchema(mocM: Date) {
  return z.object({
    yeuCauId: z.uuid("Mã yêu cầu không hợp lệ — tải lại trang"),
    vanTay,
    noi,
    tong: tienDuong,
    ngay: ngayTienMoiSchema(mocM),
  });
}

export const nhapNoCuSchema = z.object({
  vanTay,
  muc: z
    .array(z.object({ ...truongNoi, conNo: tienKhongAm }).refine(dungMotCach, CAU_CHON_NOI), "Chưa nhập nơi nào")
    .min(1, "Chưa nhập nơi nào"),
});

export const suaPhanChiaSchema = z.object({
  phieuNhapId: z.string({ error: "Thiếu phiếu" }).min(1, "Thiếu phiếu"),
  vanTay,
  // 0 chỉ hợp lệ cho nơi đã có dòng tiền trong phiếu — `thayPhanChia` kiểm.
  dong: dongChia(tienKhongAm),
});

export const suaNhaCungCapSchema = z.object({ id: idNoi, ten, moTa });
