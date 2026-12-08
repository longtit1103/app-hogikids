import type { ActionResult } from "@/lib/actions/action-result";
import { LoiHopDong } from "@/lib/actions/khoan-vay-chung";
import { LoiDongTienTruocM } from "@/lib/no-phai-tra/chan-dong-tien-truoc-m";
import { LoiHoSoNo } from "@/lib/no-phai-tra/ho-so-dong-tien-no";
import { laLoiDongTienBan, THONG_BAO_KHOA_DONG_TIEN_BAN } from "@/lib/so-quy/khoa-dong-tien-co-han";
import { LoiSoDuTietKiemAm, LoiSoTietKiemKhongHopLe } from "@/lib/tiet-kiem/vi-tu-so-tiet-kiem";
import { LoiDuNoAm, LoiTienGuiAm } from "@/lib/so-quy/vi-tu-du-no";

/**
 * Lớp lỗi, ánh xạ lỗi → câu báo, và các kết quả TỪ CHỐI cố định của action "Khoản tiền khác" (`cash-movements.ts`).
 *
 * Tách khỏi file action vì file `"use server"` CHỈ được export async function. Module này CỐ Ý không có
 * `"use server"` và không có hàm async nào (lưới `tests/khoa-bao-tri-duong-ghi.test.ts`).
 */

/** Lỗi hợp đồng khoản vay — ném TRONG transaction để cả cụm ghi rollback. */
export class LoiKhoanVay extends Error {
  constructor(
    message: string,
    public readonly field: string
  ) {
    super(message);
    this.name = "LoiKhoanVay";
  }
}

/**
 * P2025 = "record not found" của Prisma — CHỈ mã này mới là "không tìm thấy". Lỗi khác (mạng, hết
 * pool kết nối…) mà đội lốt "không tìm thấy" thì chủ shop sẽ tạo lại dòng tưởng bị mất → đếm 2 lần.
 * Dùng chung cho create/update/delete/sửa điều chỉnh — nằm ở module KHÔNG "use server" này vì file action
 * chỉ được export async function.
 */
export function loiGhi(e: unknown): { error: string; field?: string; code?: string } {
  // `"id"` KHÔNG phải ô nhập nào trên form. Trả kèm `field` thì modal rẽ vào nhánh `setFieldErrors`
  // (`cash-movement-form-modal.tsx`) — nó chỉ render 6 khoá date/kind/loanId/savingsId/amount/
  // description, nên câu báo rơi vào khoá không ai đọc: chủ shop bấm Lưu, bị từ chối, mà KHÔNG có
  // toast, không dòng đỏ, không đóng dialog ⇒ tưởng đã lưu. Bỏ `field` để rơi về `toast.error`.
  if (e instanceof LoiKhoanVay) {
    return e.field === "id" ? { error: e.message } : { error: e.message, field: e.field };
  }
  // Trục SỔ TIẾT KIỆM dùng `LoiHopDong` (lớp dùng chung với `so-tiet-kiem.ts`) thay vì đẻ thêm một
  // lớp song song: mọi lượt ném `LoiHopDong` trên đường action Khoản tiền khác (`kiemSoTietKiem` ở
  // `src/lib/cash-movements/kiem-dong-tien-ghi-tay-trong-transaction.ts`) đều thuộc trục đó, nên
  // thiếu `field` thì tô ô "Sổ tiết kiệm" là đúng ô, không phải đoán.
  if (e instanceof LoiHopDong) return { error: e.message, field: e.field ?? "savingsId" };
  if (e instanceof LoiDuNoAm) return { error: e.message, field: "amount" };
  if (e instanceof LoiTienGuiAm) return { error: e.message, field: "amount" };
  if (e instanceof LoiSoDuTietKiemAm) return { error: e.message, field: "amount" };
  // Vị từ `kiemSoTietKiemConHieuLuc` ném lớp RIÊNG (`vi-tu-so-tiet-kiem.ts`) chứ không phải
  // `LoiHopDong` — nó là vị từ thuần, không biết gì về tầng action. Quên nhánh này là câu "Sổ tiết
  // kiệm đã tất toán…" rơi xuống câu chung "Lỗi khi ghi khoản tiền" và chủ shop không biết vì sao.
  if (e instanceof LoiSoTietKiemKhongHopLe) return { error: e.message, field: e.field };
  if (e instanceof LoiHoSoNo) {
    return e.field === "id" ? { error: e.message, code: e.code } : { error: e.message, field: e.field, code: e.code };
  }
  // Dòng tiền ngày < M sau khi bật nợ phải trả — tô ô Ngày của form (đường XOÁ tự bỏ `field` để rơi về toast).
  if (e instanceof LoiDongTienTruocM) return { error: e.message, field: e.field, code: e.code };
  // Chờ khoá dòng khoản vay / sổ quá hạn, hoặc transaction quá hạn (P2028) — đã lùi, không ghi gì.
  // Không `field` ⇒ rơi về toast.
  if (laLoiDongTienBan(e)) return { error: THONG_BAO_KHOA_DONG_TIEN_BAN };
  const code = (e as { code?: string })?.code;
  return { error: code === "P2025" ? "Không tìm thấy khoản tiền" : "Lỗi khi ghi khoản tiền" };
}

/**
 * Dòng thuộc loại MỚI (nợ phải trả: `CARD_PAY`, `SUPPLIER_*`, `CUTOVER_*`, `ADS_TOPUP`) chỉ được sửa/xoá
 * ở khối riêng của nó — nơi giữ cổng mốc M, khoá hồ sơ cha và bất biến riêng. Action thường mà cho qua
 * thì (a) xoá được dòng theo id, (b) đổi `CUTOVER_ADJ_IN` thành `CAPITAL_IN` lọt êm CHECK (mọi khoá
 * hồ sơ NULL) ⇒ điều chỉnh mở sổ đổi nghĩa không ai biết, (c) đổi `CARD_PAY` sang kind cũ nổ 23514
 * chung chung vì `cardId` không được gỡ. Bảng đã ẩn nút, nhưng action nhận id thẳng nên phải chặn ở đây.
 */
export const TU_CHOI_KIND_NO_PHAI_TRA = {
  ok: false,
  code: "KIND_CHUA_HO_TRO",
  error: "Dòng này thuộc loại mới (nợ phải trả) — sửa/xoá ở khối tương ứng",
} as const satisfies ActionResult;

/**
 * Dòng LÃI NHẬP GỐC thấu chi chỉ sinh từ duyệt kỳ và đi CẶP với dòng lãi ở Sổ chi phí: sửa/xoá đơn lẻ ở
 * đây là tách cặp ⇒ quỹ lệch đúng số lãi (dòng lãi vẫn trừ quỹ, dòng cộng lại mất) hoặc dư nợ lệch khỏi
 * lãi đã vào Lãi/Lỗ. Đường đúng: sửa số / xoá CHÍNH dòng Lãi vay của kỳ — action đó kéo theo cả cặp.
 */
export const TU_CHOI_LAI_NHAP_GOC = {
  ok: false,
  code: "LAI_NHAP_GOC_DI_THEO_KY",
  error:
    "Dòng lãi nhập gốc thấu chi do duyệt kỳ sinh ra — sửa số tiền hoặc xoá ở dòng Lãi vay của kỳ đó trong Sổ chi phí (đi cả cặp)",
} as const satisfies ActionResult;

/**
 * Đổi dòng giữa nhóm loại CŨ (khoản vay / sổ tiết kiệm / dòng trơn) và nhóm NỢ PHẢI TRẢ: hai nhóm có
 * hai bộ cổng + hai bộ khoá cha khác nhau (`Loan`/`SoTietKiem` vs thẻ/phiếu/ví), và nhóm nợ còn cửa sổ
 * ngày ≥ M. Gộp cả hai vào một lượt sửa là bốn bảng cha trong một transaction — rẻ hơn hẳn là bảo xoá
 * rồi ghi lại (dòng xoá vào thùng rác, khôi phục được).
 */
export const TU_CHOI_DOI_NHOM = {
  ok: false,
  code: "DOI_NHOM_LOAI",
  field: "kind",
  error: "Không đổi được giữa loại nợ phải trả và loại thường — xoá dòng này rồi ghi lại đúng loại",
} as const satisfies ActionResult;
