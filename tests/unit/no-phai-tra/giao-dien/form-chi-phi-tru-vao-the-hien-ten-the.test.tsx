// @vitest-environment jsdom
/**
 * Ô "Trừ vào thẻ" của form chi phí phải hiện TÊN thẻ, không hiện mã. Dùng ô chọn THẬT (không giả lập như
 * `form-chi-phi-tru-vao-the.test.tsx`): Select chỉ biết nhãn khi được truyền `items`, thiếu là in thẳng giá trị.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { format } from "date-fns";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }) }));
vi.mock("@/lib/actions/expenses", () => ({ createExpense: vi.fn(), updateExpense: vi.fn(), stopRecurring: vi.fn() }));

import { ExpenseFormModal } from "@/components/expenses/expense-form-modal";
import type { ExpenseRow } from "@/lib/expenses/expense-queries";

afterEach(cleanup);

const homNay = new Date();
const MA_THE = "cmthe0001abcdef";

/** Mở form sửa một khoản chi đã gắn `cardId`, trả về chữ đang hiện trong ô "Trừ vào thẻ". */
function chuTrongO(cardId: string | null): string {
  render(
    <ExpenseFormModal
      open
      onOpenChange={() => {}}
      categories={[{ id: "shipping", name: "Ship" }]}
      channels={[]}
      expense={
        {
          id: "e1",
          date: homNay,
          amount: 100_000,
          categoryId: "shipping",
          channelId: null,
          description: "",
          source: "MANUAL",
          refId: null,
          recurringId: null,
          adsSource: null,
          cardId,
        } as unknown as ExpenseRow
      }
      theTinDung={{ mocM: format(homNay, "yyyy-MM-dd"), the: [{ id: MA_THE, ten: "Techcombank 4826" }] }}
    />,
  );
  const o = screen.getByText("Trừ vào thẻ").parentElement?.querySelector('[data-slot="select-value"]');
  return o?.textContent ?? "";
}

describe("ExpenseFormModal — ô 'Trừ vào thẻ' hiện nhãn, không hiện giá trị thô", () => {
  it("đã chọn thẻ ⇒ hiện tên thẻ", () => {
    expect(chuTrongO(MA_THE)).toBe("Techcombank 4826");
  });

  it("không chọn thẻ ⇒ hiện 'Không — trừ quỹ ngay'", () => {
    expect(chuTrongO(null)).toBe("Không — trừ quỹ ngay");
  });
});
