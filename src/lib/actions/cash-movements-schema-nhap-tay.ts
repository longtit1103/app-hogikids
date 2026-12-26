import { z } from "zod";

import { mapZodError } from "@/lib/actions/map-zod-error";
import { ngayGhiTaySchema } from "@/lib/actions/ngay-ghi-tay-schema";
import {
  CASH_MOVEMENT_KINDS_GHI_TAY,
  KIND_CAN_PHIEU,
  KIND_CAN_THE,
  KIND_GAN_KHOAN_VAY,
  KIND_GAN_SO_TIET_KIEM,
  KIND_VI_ADS,
  type CashMovementKindGhiTay,
  type CashMovementKindTatCa,
} from "@/lib/cash-movements/cash-movement-kinds";

/**
 * Schema zod + ánh xạ lỗi zod của các action "Khoản tiền khác" ghi tay (`cash-movements.ts`).
 *
 * Tách khỏi file action vì file `"use server"` CHỈ được export async function — schema/hằng không thể nằm ở đó
 * rồi cho module khác import. Module này CỐ Ý không có `"use server"` và không có hàm async nào (lưới
 * `tests/khoa-bao-tri-duong-ghi.test.ts` quét `export async function` trong `src/lib/actions/`).
 */

/**
 * Bốn loại buộc phải trỏ về một khoản vay cụ thể. Thiếu một loại ở đây thì `transform` bên dưới CẮT
 * `loanId` về null, rồi CHECK `CashMovement_loan_bat_buoc` dưới DB ném lỗi Postgres thô lên mặt chủ
 * shop — im lặng hỏng đúng chỗ khó đoán nhất.
 *
 * Danh sách này CHỈ nói "phải gắn khoản vay", KHÔNG phải danh sách dòng tính dư nợ: dư nợ vẫn chỉ
 * đếm `LOAN_IN`/`LOAN_REPAY` (`KIND_GOC` ở `vi-tu-du-no.ts`) — tiền gửi tiết kiệm không trả nợ, nó
 * chỉ cấn trừ MỘT LẦN lúc tất toán.
 */
const KIND_KHOAN_VAY: readonly CashMovementKindGhiTay[] = KIND_GAN_KHOAN_VAY;

/**
 * Hai loại buộc phải trỏ về một SỔ TIẾT KIỆM SINH LÃI (zod ở đây + CHECK
 * `CashMovement_savings_bat_buoc` ở DB). Đối xứng `KIND_KHOAN_VAY`, nhưng TUYỆT ĐỐI không trộn:
 * CHECK `CashMovement_loan_savings_loai_tru` cấm một dòng mang cả `loanId` lẫn `savingsId`, và
 * `transform` bên dưới cắt đúng một trong hai về null theo `kind` nên luật đó không thể vỡ từ đây.
 *
 * Khác `DEPOSIT_OUT`/`DEPOSIT_IN` (tiền gửi BẮT BUỘC theo hợp đồng vay, không sinh lãi): cặp này là
 * tiền chủ shop TỰ NGUYỆN gửi lấy lãi, và phần LÃI không bao giờ đi đường này — nó đi bảng `ThuNhap`.
 */
const KIND_SO_TIET_KIEM: readonly CashMovementKindGhiTay[] = KIND_GAN_SO_TIET_KIEM;

/**
 * Loại nợ phải trả (spec §5.1, CHECK `CashMovement_kind_khoa_bat_buoc`): `CARD_PAY` ⇒ thẻ; `SUPPLIER_*`
 * ⇒ phiếu nhập; `ADS_TOPUP` ⇒ ví ads (+ thẻ TUỲ CHỌN khi nạp bằng thẻ — dòng đó không chạm quỹ).
 */
const coTrong = (ds: readonly CashMovementKindTatCa[], kind: CashMovementKindTatCa) => ds.includes(kind);
const giuThe = (kind: CashMovementKindTatCa) => coTrong(KIND_CAN_THE, kind) || coTrong(KIND_VI_ADS, kind);

export const cashMovementSchema = z
  .object({
    date: ngayGhiTaySchema, // cùng một schema với Expense — lý do + thứ tự refine ở module đó
    // 14 kind: 10 cũ + 4 nợ phải trả (cổng bật + cửa sổ ngày kiểm SAU zod, cần đọc M). `CUTOVER_*`
    // KHÔNG BAO GIỜ ở đây — chỉ bước xác nhận bật tạo (lưới `trang-thai-p1-chua-mo-kind-no-phai-tra`).
    kind: z.enum(CASH_MOVEMENT_KINDS_GHI_TAY),
    // Trần 2 tỷ: Prisma Int (int32) chết ở 2.147.483.647 — cùng ngưỡng, cùng lý do với Expense.amount.
    amount: z.coerce
      .number()
      .int("Số tiền phải là số nguyên")
      .positive("Số tiền phải lớn hơn 0")
      .max(2_000_000_000, "Số tiền quá lớn (tối đa 2 tỷ)"),
    description: z.string().max(200, "Tối đa 200 ký tự").default(""),
    loanId: z.string().cuid().optional().nullable(),
    savingsId: z.string().cuid().optional().nullable(),
    cardId: z.string().cuid().optional().nullable(),
    phieuNhapId: z.string().cuid().optional().nullable(),
    viAdsId: z.string().cuid().optional().nullable(),
    nhaCungCapId: z.string().cuid().optional().nullable(),
  })
  .superRefine((d, ctx) => {
    if (KIND_KHOAN_VAY.includes(d.kind) && !d.loanId) {
      ctx.addIssue({ code: "custom", path: ["loanId"], message: "Chọn khoản vay" });
    }
    if (KIND_SO_TIET_KIEM.includes(d.kind) && !d.savingsId) {
      ctx.addIssue({ code: "custom", path: ["savingsId"], message: "Chọn sổ tiết kiệm" });
    }
    if (coTrong(KIND_CAN_THE, d.kind) && !d.cardId) {
      ctx.addIssue({ code: "custom", path: ["cardId"], message: "Chọn thẻ" });
    }
    if (coTrong(KIND_CAN_PHIEU, d.kind) && !d.phieuNhapId) {
      ctx.addIssue({ code: "custom", path: ["phieuNhapId"], message: "Chọn phiếu nhập" });
    }
    if (coTrong(KIND_VI_ADS, d.kind) && !d.viAdsId) {
      ctx.addIssue({ code: "custom", path: ["viAdsId"], message: "Chọn ví quảng cáo" });
    }
  })
  // Loại khác mà lỡ mang `loanId`/`savingsId` (đổi loại trên form) thì cắt đứt liên kết — không để
  // dòng "Rút vốn" âm thầm nằm trong dư nợ của một khoản vay, cũng không để nó nằm trong số đang
  // gửi của một sổ tiết kiệm (CHECK `CashMovement_savings_dung_cho` sẽ ném lỗi thô nếu lọt).
  .transform((d) => ({
    ...d,
    loanId: KIND_KHOAN_VAY.includes(d.kind) ? (d.loanId as string) : null,
    savingsId: KIND_SO_TIET_KIEM.includes(d.kind) ? (d.savingsId as string) : null,
    // Cùng luật cắt cho 3 khoá nợ phải trả: CHECK `CashMovement_toi_da_mot_ho_so` cấm dòng dính 2 hồ sơ
    // (trừ `ADS_TOPUP` thẻ + ví) — form đổi loại mà còn sót khoá cũ thì cắt ở đây, không để Postgres ném.
    cardId: giuThe(d.kind) ? (d.cardId ?? null) : null,
    phieuNhapId: coTrong(KIND_CAN_PHIEU, d.kind) ? (d.phieuNhapId as string) : null,
    viAdsId: coTrong(KIND_VI_ADS, d.kind) ? (d.viAdsId as string) : null,
    // Nơi nhận tiền TUỲ CHỌN. Vắng khoá (màn mở từ trước khi có ô này) giữ `undefined`: câu SỬA không đụng cột, không âm
    // thầm gỡ tên nơi khỏi dòng cũ. Loại khác ⇒ luôn cắt về null (CHECK `CashMovement_nha_cung_cap_dung_cho`).
    nhaCungCapId: coTrong(KIND_CAN_PHIEU, d.kind) ? d.nhaCungCapId : null,
  }));

export type CashMovementData = z.infer<typeof cashMovementSchema>;

/** Lỗi enum/định dạng của zod là tiếng Anh — đổi sang câu tiếng Việt cho đúng ô trên form. */
export function mapLoi(error: z.ZodError): { error: string; field?: string } {
  const mapped = mapZodError(error);
  if (mapped.field === "kind") return { error: "Chọn loại khoản", field: "kind" };
  // `.cuid()` hỏng ⇒ message tiếng Anh "Invalid cuid"; với chủ shop nó chỉ có nghĩa "chưa chọn".
  if (mapped.field === "loanId") return { error: "Chọn khoản vay", field: "loanId" };
  if (mapped.field === "savingsId") return { error: "Chọn sổ tiết kiệm", field: "savingsId" };
  if (mapped.field === "cardId") return { error: "Chọn thẻ", field: "cardId" };
  if (mapped.field === "phieuNhapId") return { error: "Chọn phiếu nhập", field: "phieuNhapId" };
  if (mapped.field === "viAdsId") return { error: "Chọn ví quảng cáo", field: "viAdsId" };
  if (mapped.field === "nhaCungCapId") return { error: "Chọn trả cho ai", field: "nhaCungCapId" };
  return mapped;
}

export const suaDieuChinhSchema = z.object({
  amount: z.coerce
    .number()
    .int("Số tiền phải là số nguyên")
    .positive("Số tiền phải lớn hơn 0")
    .max(2_000_000_000, "Số tiền quá lớn (tối đa 2 tỷ)"),
  // CHECK `CUTOVER_* ⇒ btrim(description) <> ''` không bắt TAB/NBSP — `trim()` của JS bắt (review P1 (c)).
  description: z.string().trim().min(1, "Ghi rõ lý do điều chỉnh").max(200, "Tối đa 200 ký tự"),
});
