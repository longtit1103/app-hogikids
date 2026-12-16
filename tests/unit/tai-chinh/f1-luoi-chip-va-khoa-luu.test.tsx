// @vitest-environment jsdom
/**
 * Form chi phí (F1) trong "+ Ghi": danh mục là lưới chip, số tiền tự chấm nghìn, kênh là đoạn chọn, nút Lưu
 * khoá tới khi đủ danh mục + số tiền > 0 + ngày; danh mục Quảng cáo/Vận chuyển có câu nhắc riêng; ô "Trừ vào
 * thẻ" chỉ khi được truyền dữ liệu thẻ. Gọi `createExpense` đang có (mock), không đường ghi mới.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hanhDong = vi.hoisted(() => ({ createExpense: vi.fn(), updateExpense: vi.fn(), stopRecurring: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }) }));
vi.mock("sonner", () => ({ toast: { success: () => {}, error: () => {} } }));
vi.mock("@/lib/actions/expenses", () => hanhDong);
vi.mock("@/components/ui/select", () => {
  const Bo = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    Select: Bo,
    SelectContent: Bo,
    SelectTrigger: Bo,
    SelectValue: () => null,
    SelectItem: ({ value, children }: { value: string; children?: ReactNode }) => (
      <div role="option" aria-selected={false} data-value={value}>
        {children}
      </div>
    ),
  };
});

import { ExpenseFormModal, type ExpenseFormModalProps } from "@/components/expenses/expense-form-modal";

const DANH_MUC = [
  { id: "shipping", name: "Vận chuyển" },
  { id: "ads", name: "Quảng cáo" },
  { id: "packaging", name: "Đóng gói" },
];
const KENH = [
  { id: "shopee", name: "Shopee", color: "#f60" },
  { id: "tiktok", name: "TikTok", color: "#000" },
];

function mo(over: Partial<ExpenseFormModalProps> = {}) {
  render(<ExpenseFormModal open onOpenChange={() => {}} categories={DANH_MUC} channels={KENH} {...over} />);
}
const nutLuu = () => screen.getByRole("button", { name: /^Lưu$/ }) as HTMLButtonElement;
const oTien = () => screen.getByPlaceholderText("0") as HTMLInputElement;
const chip = (ten: string) => screen.getByRole("button", { name: ten }) as HTMLButtonElement;
const goTien = (v: string) => fireEvent.change(oTien(), { target: { value: v } });

beforeEach(() => {
  hanhDong.createExpense.mockReset().mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("F1 — lưới chip danh mục và khoá nút Lưu", () => {
  it("mỗi danh mục là một chip; chưa chọn danh mục ⇒ Lưu khoá dù đã có số tiền", () => {
    mo();
    expect(DANH_MUC.every((d) => screen.getByRole("button", { name: d.name }))).toBe(true);
    goTien("100000");
    expect(nutLuu().disabled).toBe(true);
  });

  it("đủ danh mục + số tiền > 0 + ngày ⇒ mở khoá; xoá ngày ⇒ khoá lại", () => {
    mo();
    fireEvent.click(chip("Đóng gói"));
    expect(chip("Đóng gói").getAttribute("aria-pressed")).toBe("true");
    expect(nutLuu().disabled).toBe(true);
    goTien("100000");
    expect(nutLuu().disabled).toBe(false);
    fireEvent.change(document.querySelector('input[type="date"]') as HTMLInputElement, { target: { value: "" } });
    expect(nutLuu().disabled).toBe(true);
  });

  it("gõ 1500000 ⇒ ô hiện 1.500.000", () => {
    mo();
    goTien("1500000");
    expect(oTien().value).toBe("1.500.000");
  });

  it("Quảng cáo ⇒ dải vàng 'KHÔNG ghi ở đây' + bắt chọn nguồn ads mới cho Lưu", () => {
    mo({ theTinDung: { mocM: "2026-10-15", the: [{ id: "mb", ten: "MB" }] } });
    fireEvent.click(chip("Quảng cáo"));
    expect(screen.getByTestId("expense-canh-bao-tra-sao-ke").textContent).toContain("KHÔNG ghi ở đây");
    goTien("200000");
    expect(nutLuu().disabled).toBe(true);
    fireEvent.click(chip("TikTok Ads"));
    expect(nutLuu().disabled).toBe(false);
  });

  it("chưa bật theo dõi nợ + Quảng cáo ⇒ vẫn có cảnh báo không ghi sao kê ở đây", () => {
    mo();
    fireEvent.click(chip("Quảng cáo"));
    expect(screen.getByTestId("expense-canh-bao-the-tin-dung").textContent).toContain("KHÔNG ghi khoản thanh toán sao kê");
  });

  it("Vận chuyển ⇒ dòng xám nhắc nhập tổng phí ship theo kỳ", () => {
    mo();
    expect(screen.queryByTestId("expense-ghi-chu-van-chuyen")).toBeNull();
    fireEvent.click(chip("Vận chuyển"));
    expect(screen.getByTestId("expense-ghi-chu-van-chuyen").textContent).toContain("không theo dõi ship từng đơn");
  });

  it("preset khoá danh mục (/kenh) ⇒ chip khác không bấm được, chip khoá vẫn sáng", () => {
    mo({ preset: { categoryId: "ads", lockCategory: true } });
    expect(chip("Quảng cáo").getAttribute("aria-pressed")).toBe("true");
    expect(chip("Đóng gói").disabled).toBe(true);
    expect(chip("Vận chuyển").disabled).toBe(true);
  });

  it("preset khoá kênh ⇒ đoạn chọn kênh khoá hết", () => {
    mo({ preset: { channelId: "tiktok", lockChannel: true } });
    expect(chip("TikTok").getAttribute("aria-pressed")).toBe("true");
    expect(chip("Shopee").disabled).toBe(true);
    expect(chip("Không gắn kênh").disabled).toBe(true);
  });

  it("theTinDung vắng ⇒ không có ô 'Trừ vào thẻ'; có dữ liệu + danh mục thường ⇒ có", () => {
    mo();
    fireEvent.click(chip("Đóng gói"));
    expect(screen.queryByText("Trừ vào thẻ")).toBeNull();
    cleanup();
    mo({ theTinDung: { mocM: "2020-01-01", the: [{ id: "mb", ten: "MB Visa" }] } });
    fireEvent.click(chip("Đóng gói"));
    expect(screen.getByText("Trừ vào thẻ")).toBeTruthy();
    expect(screen.getByText("MB Visa")).toBeTruthy();
  });
});

describe("F1 — gửi đúng action đang có", () => {
  it("danh mục + kênh + số tiền ⇒ createExpense với đúng trường", async () => {
    mo();
    fireEvent.click(chip("Đóng gói"));
    fireEvent.click(chip("Shopee"));
    goTien("250000");
    fireEvent.click(nutLuu());
    await waitFor(() => expect(hanhDong.createExpense).toHaveBeenCalledTimes(1));
    expect(hanhDong.createExpense.mock.calls[0][0]).toMatchObject({
      categoryId: "packaging",
      channelId: "shopee",
      amount: 250_000,
      recurringMonthly: false,
    });
  });

  it("không chọn kênh ⇒ channelId null; lỗi server hiện lại tại ô, không đóng form", async () => {
    hanhDong.createExpense.mockResolvedValue({ ok: false, error: "Số tiền không hợp lệ", field: "amount" });
    mo();
    fireEvent.click(chip("Đóng gói"));
    goTien("1000");
    fireEvent.click(nutLuu());
    await waitFor(() => expect(screen.getByText("Số tiền không hợp lệ")).toBeTruthy());
    expect(hanhDong.createExpense.mock.calls[0][0].channelId).toBeNull();
  });

  it("danh mục lãi vay ⇒ kênh khoá và gửi null", async () => {
    mo({ categories: [{ id: "interest", name: "Lãi vay" }] });
    fireEvent.click(chip("Lãi vay"));
    expect(chip("Shopee").disabled).toBe(true);
    goTien("5000");
    fireEvent.click(nutLuu());
    await waitFor(() => expect(hanhDong.createExpense).toHaveBeenCalled());
    expect(hanhDong.createExpense.mock.calls[0][0].channelId).toBeNull();
  });
});
