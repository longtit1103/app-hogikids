// @vitest-environment jsdom
/**
 * Form "+ Nhập quỹ / Sửa khoản tiền": người thiếu `tai-chinh-so-quy:sua` KHÔNG thấy các loại gắn khoản
 * vay / sổ tiết kiệm trong ô "Loại khoản" — server vẫn chặn (`kiemQuyenDongGanSoQuy`), đây là để form
 * không mời chọn một loại chắc chắn bị từ chối. Danh sách loại lấy từ CÙNG `kindGanSoQuy` mà action dùng.
 *
 * Cờ đi từ server tới form (nút "+ Ghi" theo `du.loans`, form Sửa của Sổ quỹ theo `suaSoQuy`) kiểm ở
 * `tests/unit/tai-chinh/ghi-nhanh-loai-no-phai-tra-theo-bat.test.tsx` và `so-quy-gop.test.tsx`.
 *
 * Ô chọn thật (Base UI) chỉ dựng danh sách khi mở popup — thay bằng bản tĩnh để đọc thẳng các mục.
 */
import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }),
}));
vi.mock("@/lib/actions/cash-movements", () => ({
  createCashMovement: vi.fn(),
  updateCashMovement: vi.fn(),
}));
vi.mock("@/components/ui/select", () => {
  const Bo = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    Select: Bo,
    SelectContent: Bo,
    SelectGroup: Bo,
    SelectLabel: Bo,
    SelectTrigger: Bo,
    SelectValue: () => null,
    SelectItem: ({ value, children }: { value: string; children?: ReactNode }) => (
      <div role="option" aria-selected={false} data-value={value}>
        {children}
      </div>
    ),
  };
});

import { CashMovementFormModal } from "@/components/finance/cash-movement-form-modal";
import { CASH_MOVEMENT_KINDS, kindGanSoQuy } from "@/lib/cash-movements/cash-movement-kinds";

import { docMoiChipLoai } from "../tai-chinh/ho-tro-chip-loai-khoan-tien";

const LOAI_TRON = CASH_MOVEMENT_KINDS.filter((k) => !kindGanSoQuy(k));
const LOAI_SO_QUY = CASH_MOVEMENT_KINDS.filter((k) => kindGanSoQuy(k));

/** Chip loại khoản của cả hai chiều (Tiền vào + Tiền ra). */
function loaiHien(): string[] {
  return docMoiChipLoai().values;
}

function moForm(choPhepLoaiSoQuy: boolean) {
  render(
    <CashMovementFormModal
      open
      onOpenChange={() => {}}
      loans={[]}
      soTietKiem={[]}
      d0={null}
      choPhepLoaiSoQuy={choPhepLoaiSoQuy}
    />,
  );
}

afterEach(cleanup);

describe("CashMovementFormModal — loại khoản theo quyền Sổ quỹ", () => {
  it("đối chứng: có cả loại trơn lẫn loại gắn khoản vay/sổ tiết kiệm", () => {
    expect(LOAI_TRON.length).toBeGreaterThan(0);
    expect(LOAI_SO_QUY).toEqual(expect.arrayContaining(["LOAN_IN", "LOAN_REPAY", "DEPOSIT_IN", "DEPOSIT_OUT", "SAVINGS_IN", "SAVINGS_OUT"]));
  });

  it("thiếu so-quy:sua ⇒ chỉ loại trơn", () => {
    moForm(false);
    expect(loaiHien().sort()).toEqual([...LOAI_TRON].sort());
  });

  it("có so-quy:sua ⇒ đủ mọi loại", () => {
    moForm(true);
    expect(loaiHien().sort()).toEqual([...CASH_MOVEMENT_KINDS].sort());
  });
});
