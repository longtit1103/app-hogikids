import { describe, expect, it } from "vitest";

import { CASH_MOVEMENT_KINDS_TAT_CA } from "@/lib/cash-movements/cash-movement-kinds";
import { thaoTacDongGhiTay } from "@/lib/cash-movements/thao-tac-dong-ghi-tay";

/**
 * Luật thao tác MỘT dòng ghi tay (sửa/xoá) — dời nguyên từ `CashMovementTable` để Sổ quỹ gộp của trang Tài chính
 * dùng chung. Đối chiếu từng nhánh của bảng cũ: điều chỉnh mở sổ, kind không có form, kind nợ, kind gắn sổ quỹ.
 */
const DU = { suaDongTien: true, suaSoQuy: true, laChuShop: true, noPhaiTraCoSan: true };
const NHAN_VIEN = { suaDongTien: true, suaSoQuy: false, laChuShop: false, noPhaiTraCoSan: false };

describe("thaoTacDongGhiTay", () => {
  it("điều chỉnh mở sổ nợ (CUTOVER_*): chỉ chủ shop sửa, KHÔNG ai xoá", () => {
    expect(thaoTacDongGhiTay({ kind: "CUTOVER_ADJ_IN" }, NHAN_VIEN)).toMatchObject({ sua: false, xoa: false });
    expect(thaoTacDongGhiTay({ kind: "CUTOVER_ADJ_IN" }, { ...DU, laChuShop: false })).toMatchObject({ sua: false, xoa: false });
    expect(thaoTacDongGhiTay({ kind: "CUTOVER_ADJ_OUT" }, DU)).toMatchObject({ sua: true, xoa: false });
  });

  it("lãi nhập gốc (không có form): không thao tác, kể cả chủ shop", () => {
    expect(thaoTacDongGhiTay({ kind: "LAI_NHAP_GOC" }, DU)).toMatchObject({ sua: false, xoa: false });
  });

  it("kind nợ phải trả (trả thẻ…): cần so-quy:sua + đã bật", () => {
    expect(thaoTacDongGhiTay({ kind: "CARD_PAY" }, { ...DU, suaSoQuy: false })).toMatchObject({ sua: false, xoa: false });
    expect(thaoTacDongGhiTay({ kind: "CARD_PAY" }, { ...DU, noPhaiTraCoSan: false })).toMatchObject({ sua: false, xoa: false });
    expect(thaoTacDongGhiTay({ kind: "CARD_PAY" }, DU)).toEqual({ sua: true, xoa: true, lyDo: null });
  });

  it("nạp ví ads (kể cả nạp bằng thẻ, không đi qua quỹ) có quyền ⇒ sửa + xoá", () => {
    expect(thaoTacDongGhiTay({ kind: "ADS_TOPUP" }, DU)).toEqual({ sua: true, xoa: true, lyDo: null });
  });

  it("kind gắn sổ quỹ (sổ tiết kiệm, khoản vay) thiếu so-quy:sua ⇒ không", () => {
    expect(thaoTacDongGhiTay({ kind: "SAVINGS_OUT" }, NHAN_VIEN)).toMatchObject({ sua: false, xoa: false });
    expect(thaoTacDongGhiTay({ kind: "LOAN_REPAY" }, NHAN_VIEN)).toMatchObject({ sua: false, xoa: false });
    expect(thaoTacDongGhiTay({ kind: "SAVINGS_OUT" }, DU)).toMatchObject({ sua: true, xoa: true });
  });

  it("kind thường: nhân viên dong-tien:sua sửa + xoá được", () => {
    expect(thaoTacDongGhiTay({ kind: "CAPITAL_IN" }, NHAN_VIEN)).toEqual({ sua: true, xoa: true, lyDo: null });
  });

  it("thiếu dong-tien:sua ⇒ không thao tác gì với MỌI kind (và lý do không rỗng)", () => {
    for (const kind of CASH_MOVEMENT_KINDS_TAT_CA) {
      const kq = thaoTacDongGhiTay({ kind }, { ...DU, suaDongTien: false });
      expect(kq.sua || kq.xoa, kind).toBe(false);
      expect(kq.lyDo).toBeTruthy();
    }
  });

  it("dòng không thao tác được luôn mang lý do; thao tác được thì lyDo null", () => {
    for (const kind of CASH_MOVEMENT_KINDS_TAT_CA) {
      for (const q of [DU, NHAN_VIEN]) {
        const kq = thaoTacDongGhiTay({ kind }, q);
        if (!kq.sua && !kq.xoa) expect(kq.lyDo, kind).toBeTruthy();
        if (kq.sua && kq.xoa) expect(kq.lyDo).toBeNull();
      }
    }
  });
});
