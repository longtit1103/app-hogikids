import type { Prisma } from "@/generated/prisma/client";
import { format, startOfDay } from "date-fns";

import type { ActionResult } from "@/lib/actions/action-result";
import { LoiKhoanVay } from "@/lib/actions/cash-movements-loi-va-tu-choi";
import type { CashMovementData } from "@/lib/actions/cash-movements-schema-nhap-tay";
import { LoiHopDong } from "@/lib/actions/khoan-vay-chung";
import { kindGanSoQuy, kindNoPhaiTra, type CashMovementKindTatCa } from "@/lib/cash-movements/cash-movement-kinds";
import { daBatNoPhaiTra, LoiChuaBat } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import type { DongHoSoNo } from "@/lib/no-phai-tra/ho-so-dong-tien-no";
import { ngayTienMoiSchema } from "@/lib/no-phai-tra/ngay-tien-moi-schema";
import { kiemSoTietKiemConHieuLuc } from "@/lib/tiet-kiem/vi-tu-so-tiet-kiem";

/**
 * Các phép KIỂM (chỉ đọc) mà action "Khoản tiền khác" ghi tay (`src/lib/actions/cash-movements.ts`) gọi trước/trong
 * transaction ghi: hợp đồng khoản vay, sổ tiết kiệm, đọc lại bản ghi sau khoá cha, cổng ngày của 4 kind nợ phải trả.
 *
 * BẤT BIẾN của việc tách:
 *  - Module này KHÔNG BAO GIỜ ghi `CashMovement`/`ThuNhap` (chỉ `findUnique`/`count`). Câu ghi + cổng dòng tiền
 *    trước M ở lại file action: lưới `tests/khoa-duong-ghi-dong-tien-truoc-m.test.ts` soi THEO HÀM và chỉ nhận cổng
 *    gọi trong chính hàm hoặc hàm CÙNG FILE nó gọi trực tiếp — vì vậy `ghiCoHangRaoCha` + `docLaiVaChanSuaTruocM`
 *    KHÔNG được chuyển sang đây.
 *  - Thứ tự gọi (khoá chung → khoá `Loan` → khoá `SoTietKiem` → kiểm → ghi → hậu kiểm → nhật ký) do action quyết;
 *    hàm ở đây không tự khoá gì, chỉ có răng khi action đã giành khoá dòng cha (xem `vi-tu-du-no.ts`).
 *  - Nằm NGOÀI `src/lib/actions/` vì lưới `tests/khoa-bao-tri-duong-ghi.test.ts` coi mọi `export async function`
 *    trong thư mục đó là action phải phân loại.
 */

/**
 * Cổng cho mọi dòng gắn khoản vay, chạy TRONG transaction ghi:
 *  - khoản phải tồn tại và còn hiệu lực;
 *  - 1 khoản vay = TỐI ĐA 1 lần giải ngân (vay thêm ⇒ tạo khoản vay mới), và khoản MANG SANG thì
 *    không được thêm giải ngân nào — tiền của nó đã nằm trong số dư mở sổ, ghi nữa là thổi phồng quỹ;
 *  - ngày dòng giải ngân phải trùng ngày bắt đầu khoản vay (bất biến `LOAN_IN.date =
 *    startOfDay(Loan.startDate)`, spec §5.2 đếm dư nợ theo ngày dòng tiền).
 *
 * Hai loại TIỀN GỬI (`DEPOSIT_OUT`/`DEPOSIT_IN`) thêm một điều kiện: khoản phải là BULLET. Sổ tiết
 * kiệm bắt buộc là thuộc tính CHỈ CỦA loại vay đó — khoản thấu chi tất toán qua
 * `tat-toan-thau-chi.ts`, đường ghi vốn mù `DEPOSIT_*`: nó set `closedAt` mà KHÔNG hoàn, rồi chính
 * hàm này chặn mọi lượt ghi vào khoản đã đóng ⇒ tiền của chủ shop mất dấu vĩnh viễn khỏi quỹ. Chặn
 * ở cửa vào rẻ và chắc hơn là dạy mọi đường tất toán biết hoàn. Ngoài điều kiện đó thì gửi/rút bao
 * nhiêu lần, ngày nào cũng được (ngân hàng thu theo lịch riêng).
 *
 * `LOAN_REPAY` chỉ đi qua hai phép kiểm ĐẦU rồi thoát.
 */
export async function kiemKhoanVay(
  tx: Prisma.TransactionClient,
  d: CashMovementData & { loanId: string },
  idDangSua: string | null
): Promise<void> {
  const loan = await tx.loan.findUnique({
    where: { id: d.loanId },
    select: { closedAt: true, duNoMoSo: true, startDate: true, kind: true },
  });
  if (!loan) throw new LoiKhoanVay("Không tìm thấy khoản vay", "loanId");
  if (loan.closedAt !== null) throw new LoiKhoanVay("Khoản vay đã tất toán", "loanId");
  if (
    (d.kind === "DEPOSIT_OUT" || d.kind === "DEPOSIT_IN") &&
    loan.kind !== "BULLET"
  ) {
    throw new LoiKhoanVay(
      "Chỉ khoản vay trả gốc cuối kỳ mới có sổ tiết kiệm bắt buộc",
      "loanId"
    );
  }
  if (d.kind !== "LOAN_IN") return;

  if (loan.duNoMoSo > 0) {
    throw new LoiKhoanVay(
      "Khoản vay này khai dư nợ mang sang — không thêm được lần giải ngân, vay thêm thì tạo khoản vay mới",
      "loanId"
    );
  }
  const daGiaiNgan = await tx.cashMovement.count({
    where: {
      loanId: d.loanId,
      kind: "LOAN_IN",
      ...(idDangSua === null ? {} : { id: { not: idDangSua } }),
    },
  });
  if (daGiaiNgan > 0) {
    throw new LoiKhoanVay(
      "Khoản vay này đã giải ngân — vay thêm thì tạo khoản vay mới",
      "loanId"
    );
  }
  if (startOfDay(d.date).getTime() !== startOfDay(loan.startDate).getTime()) {
    throw new LoiKhoanVay(
      `Ngày giải ngân phải trùng ngày bắt đầu khoản vay ${format(loan.startDate, "dd/MM/yyyy")}`,
      "date"
    );
  }
}

/**
 * Khoá hồ sơ cha của một dòng tiền: khoản vay · sổ tiết kiệm · thẻ · phiếu nhập · ví ads · nơi nhận tiền (phần của nơi đó
 * trong phiếu, khoá theo phiếu). Hàng rào "cha không đổi" (`docLaiTrongTx`, `ghiCoHangRaoCha`) so ĐỦ mọi khoá: khoá `FOR UPDATE` giành theo cha của
 * bản đọc NGOÀI transaction, dòng vừa bị chuyển sang cha khác thì ta đang khoá nhầm cha.
 */
const KHOA_CHA = ["loanId", "savingsId", "cardId", "phieuNhapId", "viAdsId", "nhaCungCapId"] as const;
export type KhoaCha = Record<(typeof KHOA_CHA)[number], string | null>;
export const SELECT_CHA = {
  loanId: true,
  savingsId: true,
  cardId: true,
  phieuNhapId: true,
  viAdsId: true,
  nhaCungCapId: true,
} as const;

/**
 * Đọc LẠI bản ghi TRONG transaction, sau khi đã giành khoá dòng cha — đây mới là bản để CHỤP vào
 * thùng rác.
 *
 * Vì sao không dùng bản đọc ngoài transaction: giữa lượt đọc đó và lượt chụp bên trong, một lượt sửa
 * khác có thể đã commit. Ảnh chụp khi ấy là phiên bản CŨ còn câu xoá lại xoá phiên bản MỚI ⇒ bấm
 * Khôi phục dựng về một số tiền chưa bao giờ đúng, mà không có dấu vết nào cho thấy đã lệch.
 *
 * Còn kiểm cha không đổi: khoá `FOR UPDATE` ở trên giành theo `loanId`/`savingsId` của bản đọc NGOÀI
 * transaction. Nếu dòng vừa được chuyển sang khoản vay / sổ khác thì ta đang khoá nhầm cha, và mọi
 * hậu kiểm sau đó cộng nhầm sổ. Bảo chủ shop mở lại trang rẻ hơn nhiều so với đoán.
 *
 * Đường SỬA dòng nợ phải trả dùng chung (`viec = "sửa"`): cổng hồ sơ nợ phải xét trên bản này chứ không trên
 * bản ngoài transaction — xem `updateCashMovement`.
 */
export async function docLaiTrongTx(
  tx: Prisma.TransactionClient,
  id: string,
  cha: KhoaCha,
  viec: "xoá" | "sửa" = "xoá"
) {
  const row = await tx.cashMovement.findUnique({ where: { id } });
  if (!row) throw new LoiKhoanVay("Không tìm thấy khoản tiền", "id");
  if (KHOA_CHA.some((k) => row[k] !== cha[k])) {
    throw new LoiKhoanVay(
      `Khoản tiền này vừa được sửa sang mục khác — mở lại trang rồi ${viec} lại`,
      "id"
    );
  }
  return row;
}

/**
 * Khoản đã TẤT TOÁN là sổ đã chốt: không nhận dòng mới, mà cũng không cho gỡ/xoá dòng cũ ra khỏi
 * nó — dư nợ đang bằng 0 nhờ đúng những dòng đó.
 */
export async function kiemKhoanConHieuLuc(tx: Prisma.TransactionClient, loanId: string): Promise<void> {
  const loan = await tx.loan.findUnique({ where: { id: loanId }, select: { closedAt: true } });
  if (!loan) throw new LoiKhoanVay("Không tìm thấy khoản vay", "loanId");
  if (loan.closedAt !== null) throw new LoiKhoanVay("Khoản vay đã tất toán", "loanId");
}

/**
 * Cổng cho mọi dòng gắn SỔ TIẾT KIỆM, chạy TRONG transaction ghi (sau khi đã giành khoá dòng
 * `SoTietKiem`):
 *  - sổ phải tồn tại và còn hiệu lực (`kiemSoTietKiemConHieuLuc` — vị từ DÙNG CHUNG với đường app
 *    tự sinh ở `so-tiet-kiem.ts`, để hai đường không bao giờ lệch luật);
 *  - 1 sổ = TỐI ĐA 1 dòng GỬI. Spec §2 đã loại "gửi thêm vào sổ đang có" khỏi v1, và cả
 *    `xoaSoTietKiem` lẫn `moLaiSoTietKiem` đều nhận diện dòng do app sinh bằng chỗ dựa "dòng
 *    `SAVINGS_OUT` DUY NHẤT" — để lọt dòng gửi thứ hai là hai action đó mất mốc, sổ không xoá cũng
 *    không mở lại được.
 *
 * `SAVINGS_IN` chỉ đi qua phép kiểm ĐẦU rồi thoát: nhận lại bao nhiêu lần cũng được (ngân hàng có
 * thể trả làm nhiều đợt), cái chặn nó là `chanSoDuTietKiemAm` chạy SAU câu ghi.
 */
export async function kiemSoTietKiem(
  tx: Prisma.TransactionClient,
  d: CashMovementData & { savingsId: string },
  idDangSua: string | null
): Promise<void> {
  await kiemSoTietKiemConHieuLuc(tx, d.savingsId);
  if (d.kind !== "SAVINGS_OUT") return;

  const daGui = await tx.cashMovement.count({
    where: {
      savingsId: d.savingsId,
      kind: "SAVINGS_OUT",
      ...(idDangSua === null ? {} : { id: { not: idDangSua } }),
    },
  });
  if (daGui > 0) {
    throw new LoiHopDong("Sổ này đã có dòng gửi — gửi thêm thì tạo sổ tiết kiệm mới", "savingsId");
  }
}

/**
 * Cổng của 4 loại nợ phải trả, chạy SAU zod (cần `kind`) và TRƯỚC transaction: đã bật theo dõi nợ
 * (`daBatNoPhaiTra` — chưa bật ⇒ `CHUA_BAT_NO_PHAI_TRA`) và ngày ∈ [M, hôm nay] (`ngayTienMoiSchema`,
 * spec §5.8: tiền trước M đã nằm trong số mở đầu, ghi lùi là trừ hai lần). `null` = qua cổng.
 */
export async function congNoPhaiTra(date: Date): Promise<Extract<ActionResult, { ok: false }> | null> {
  let mocM: Date;
  try {
    mocM = await daBatNoPhaiTra();
  } catch (e) {
    if (e instanceof LoiChuaBat) return { ok: false, code: e.code, error: e.message };
    throw e;
  }
  const ngay = ngayTienMoiSchema(mocM).safeParse(date);
  if (!ngay.success) {
    return { ok: false, field: "date", error: ngay.error.issues[0]?.message ?? "Ngày không hợp lệ" };
  }
  return null;
}

/** Một phía (trước/sau) của lượt ghi dòng nợ phải trả, cho `kiemHoSoNo`. */
export function phiaNo(d: KhoaCha & { kind: CashMovementKindTatCa; date: Date; amount: number }): DongHoSoNo {
  return {
    kind: d.kind,
    date: d.date,
    amount: d.amount,
    cardId: d.cardId,
    phieuNhapId: d.phieuNhapId,
    viAdsId: d.viAdsId,
    nhaCungCapId: d.nhaCungCapId,
  };
}

/** Đòi quyền Sổ quỹ khi dòng gắn khoản vay / sổ tiết kiệm HOẶC thuộc trục nợ phải trả (spec §5.7). */
export function canQuyenSoQuy(kind: CashMovementKindTatCa): boolean {
  return kindGanSoQuy(kind) || kindNoPhaiTra(kind);
}
