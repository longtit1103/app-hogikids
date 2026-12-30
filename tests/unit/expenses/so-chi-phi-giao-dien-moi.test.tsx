// @vitest-environment jsdom
/**
 * Giao diện mới của tab Sổ chi phí (bộ số bản mẫu: tổng 55.180.000, kỳ trước 52.100.000): 3 thẻ + huy hiệu so kỳ
 * ghi đúng khoảng, "?" Quảng cáo theo tín dụng TikTok, nhãn nguồn "Kỳ vay", "chưa tới ngày", chân bảng, trạng
 * thái rỗng, chip lọc đang bật, nút "+ Thêm chi phí" dùng form chung của "+ Ghi" khi có.
 */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ query: "" }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }),
  usePathname: () => "/tai-chinh",
  useSearchParams: () => new URLSearchParams(m.query),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/actions/expenses", () => ({
  createExpense: vi.fn(),
  updateExpense: vi.fn(),
  stopRecurring: vi.fn(),
  deleteExpense: vi.fn(),
}));
vi.mock("@/lib/actions/sua-tien-truoc-moc", () => ({ suaSoTienTruocMoc: vi.fn() }));
// Form cũ thay bằng bản giả: chỉ để biết nó có được mở hay không.
vi.mock("@/components/expenses/expense-form-modal", () => ({
  ExpenseFormModal: ({ open }: { open: boolean }) => (open ? <div data-testid="form-chi-phi-cu" /> : null),
}));

import { ExpenseAddButton } from "@/components/expenses/expense-add-button";
import { ExpenseKpiCards } from "@/components/expenses/expense-kpi-cards";
import { ExpenseTable } from "@/components/expenses/expense-table";
import { NguCanhGhiNhanh } from "@/components/tai-chinh/ghi-nhanh-ngu-canh";
import type { ExpenseRow, ExpenseSummary } from "@/lib/expenses/expense-queries";

const vn = (s: string) => new Date(`${s}T00:00:00+07:00`);
const HOM_NAY = new Date("2026-12-15T10:00:00+07:00");
const thang12 = { from: vn("2026-12-01"), to: vn("2026-12-31") };

/** Thẻ của một kỳ đã trọn: hai vế so lấy ngay từ số của kỳ. */
const the = (s: ExpenseSummary) => ({ summary: s, soSanh: { so: s, range: thang12, boHomNay: false } });

const summary: ExpenseSummary = {
  total: 55_180_000,
  totalPrev: 52_100_000,
  topCategory: { categoryId: "ads", name: "Quảng cáo", amount: 32_700_000, pct: (32_700_000 / 55_180_000) * 100 },
  adsTotal: 32_700_000,
  adsTotalPrev: 30_300_000,
  breakdown: [],
};

function dong(o: Partial<ExpenseRow> = {}): ExpenseRow {
  return {
    id: "e1",
    date: vn("2026-12-14"),
    categoryId: "shipping",
    categoryName: "Vận chuyển",
    categoryIsHidden: false,
    adsSource: null,
    description: "Ship GHN tuần 2/12",
    channelId: null,
    channelName: null,
    channelColor: null,
    amount: 1_050_000,
    source: "MANUAL",
    recurringId: null,
    refId: null,
    cardId: null,
    tenThe: null,
    ...o,
  };
}

const propsBang = {
  count: 12,
  totalAmount: 55_180_000,
  categories: [
    { id: "ads", name: "Quảng cáo" },
    { id: "shipping", name: "Vận chuyển" },
  ],
  channels: [{ id: "tiktok", name: "TikTok", color: "#000" }],
  homNay: HOM_NAY,
};

function datMayCamUng() {
  window.matchMedia = vi.fn((q: string) => ({
    matches: false,
    media: q,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  m.query = "";
  datMayCamUng();
});
afterEach(cleanup);

describe("ba thẻ đầu tab", () => {
  it("Tổng chi phí tăng 6% so kỳ trước ⇒ huy hiệu ▲ 6% tông xấu + nhãn đúng khoảng liền trước", () => {
    render(<ExpenseKpiCards {...the(summary)} />);
    const hh = screen.getAllByText("▲ 6%")[0];
    expect(hh.getAttribute("data-tone")).toBe("xau");
    expect(screen.getAllByText("so 31/10–30/11").length).toBeGreaterThan(0);
    expect(screen.getByText("55.180.000 ₫")).toBeTruthy();
  });

  it("chi phí GIẢM ⇒ tông tốt", () => {
    render(<ExpenseKpiCards {...the({ ...summary, total: 40_000_000, totalPrev: 50_000_000 })} />);
    expect(screen.getByText("▼ 20%").getAttribute("data-tone")).toBe("tot");
  });

  it("kỳ trước = 0 ⇒ 'mới phát sinh'", () => {
    render(<ExpenseKpiCards {...the({ ...summary, totalPrev: 0 })} />);
    expect(screen.getByText("mới phát sinh")).toBeTruthy();
  });

  it("thẻ Danh mục lớn nhất: 'Quảng cáo · 59,3%'", () => {
    render(<ExpenseKpiCards {...the(summary)} />);
    expect(screen.getByText("Quảng cáo · 59,3%")).toBeTruthy();
  });

  it("không có danh mục nào ⇒ '—'", () => {
    render(<ExpenseKpiCards {...the({ ...summary, topCategory: null })} />);
    expect(screen.getByText("—")).toBeTruthy();
  });

  it("'?' Quảng cáo nêu số tín dụng khi có; null ⇒ câu không có số", () => {
    render(<ExpenseKpiCards {...the(summary)} tinDungTiktok={1_200_000} />);
    fireEvent.click(screen.getByRole("button", { name: "Giải thích: Quảng cáo" }));
    expect(screen.getByRole("tooltip").textContent).toContain("1.200.000 ₫");
    cleanup();

    render(<ExpenseKpiCards {...the(summary)} tinDungTiktok={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Giải thích: Quảng cáo" }));
    const cau = screen.getByRole("tooltip").textContent ?? "";
    expect(cau).toContain("chưa trừ tín dụng TikTok tặng");
    expect(cau).not.toMatch(/\d/);
  });

  it("kỳ chạm hôm nay ⇒ số to đủ kỳ, huy hiệu so bằng số tới hôm qua và nói rõ", () => {
    const toiHomQua = { ...summary, total: 40_000_000, totalPrev: 50_000_000 };
    render(<ExpenseKpiCards summary={summary} soSanh={{ so: toiHomQua, range: { from: vn("2026-12-01"), to: vn("2026-12-27") }, boHomNay: true }} />);
    expect(screen.getByText("55.180.000 ₫")).toBeTruthy();
    expect(screen.getByText("▼ 20%")).toBeTruthy();
    expect(screen.getAllByText("so 04/11–30/11, không tính hôm nay")).toHaveLength(2);
  });

  it("chỉ xem hôm nay ⇒ không có huy hiệu tăng giảm", () => {
    const { container } = render(<ExpenseKpiCards summary={summary} soSanh={null} />);
    expect(container.querySelector("[data-tone]")).toBeNull();
    expect(screen.getAllByText("Chưa trọn ngày nên chưa so")).toHaveLength(2);
  });
});

describe("bảng Sổ chi phí", () => {
  it("dòng refId LOAN: ⇒ nhãn nguồn 'Kỳ vay' (cả bảng rộng lẫn thẻ hẹp)", () => {
    render(<ExpenseTable {...propsBang} rows={[dong({ refId: "LOAN:abc:2026-12-15", categoryId: "interest", categoryName: "Lãi vay" })]} />);
    expect(screen.getAllByText("Kỳ vay")).toHaveLength(2);
  });

  it("ngày 25/12 khi hôm nay 15/12 ⇒ 'chưa tới ngày'; ngày đã qua ⇒ không", () => {
    render(<ExpenseTable {...propsBang} rows={[dong({ date: vn("2026-12-25") })]} />);
    expect(screen.getAllByText("chưa tới ngày").length).toBeGreaterThan(0);
    cleanup();
    render(<ExpenseTable {...propsBang} rows={[dong({ date: vn("2026-12-14") })]} />);
    expect(screen.queryByText("chưa tới ngày")).toBeNull();
  });

  it("chân bảng: 'Tổng: 12 khoản — 55.180.000 ₫'", () => {
    render(<ExpenseTable {...propsBang} rows={[dong()]} />);
    expect(screen.getByText("Tổng: 12 khoản — 55.180.000 ₫")).toBeTruthy();
  });

  it("dòng ads: 'Xem log' + nút xoá khoá, không có nút Xóa dùng được", () => {
    render(
      <ExpenseTable
        {...propsBang}
        choPhepSua
        rows={[dong({ source: "ADS_API", categoryId: "ads", categoryName: "Quảng cáo", adsSource: "TIKTOK_ADS" })]}
      />,
    );
    expect(screen.getAllByText("Xem log").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Xóa" })).toBeNull();
    expect(screen.getAllByText("TikTok Ads").length).toBeGreaterThan(0);
  });

  it("danh mục ẩn vẫn hiện tên (không biến mất khỏi sổ)", () => {
    render(<ExpenseTable {...propsBang} rows={[dong({ categoryName: "Cũ", categoryIsHidden: true })]} />);
    expect(screen.getAllByText("Cũ").length).toBeGreaterThan(0);
  });

  it("không dòng nào + có bộ lọc ⇒ 'Không có khoản chi nào khớp' + 'Xóa lọc'", () => {
    m.query = "q=xyz";
    render(<ExpenseTable {...propsBang} rows={[]} count={0} totalAmount={0} />);
    expect(screen.getByText("Không có khoản chi nào khớp")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Xóa lọc" }).length).toBeGreaterThan(0);
  });

  it("chip lọc đang bật: 'Danh mục: Quảng cáo' có nút bỏ + 'Xóa lọc'", () => {
    m.query = "danh_muc=ads&kenh=tiktok";
    render(<ExpenseTable {...propsBang} rows={[dong()]} />);
    const hang = screen.getByTestId("chip-loc-dang-bat");
    expect(within(hang).getByText("Danh mục: Quảng cáo")).toBeTruthy();
    expect(within(hang).getByText("Kênh: TikTok")).toBeTruthy();
    expect(within(hang).getByRole("button", { name: "Bỏ lọc Danh mục: Quảng cáo" })).toBeTruthy();
    expect(within(hang).getByRole("button", { name: "Xóa lọc" })).toBeTruthy();
  });

  it("không lọc ⇒ không có hàng chip", () => {
    render(<ExpenseTable {...propsBang} rows={[dong()]} />);
    expect(screen.queryByTestId("chip-loc-dang-bat")).toBeNull();
  });

  it("phân trang giữ bộ lọc và ghi tab=chi-phi", () => {
    m.query = "tab=so-chi-phi&q=ship&trang=2";
    render(<ExpenseTable {...propsBang} count={45} rows={[dong()]} />);
    const sau = screen.getByText("Sau ›").closest("a")!;
    const p = new URL(sau.getAttribute("href")!, "http://x").searchParams;
    expect(p.get("trang")).toBe("3");
    expect(p.get("tab")).toBe("chi-phi");
    expect(p.get("q")).toBe("ship");
  });

  it("tổng cộng KPI + tiêu đề bảng có ít nhất 4 nút '?'", () => {
    render(
      <>
        <ExpenseKpiCards {...the(summary)} />
        <ExpenseTable {...propsBang} rows={[dong()]} />
      </>,
    );
    const hoi = screen.getAllByRole("button").filter((b) => (b.getAttribute("aria-label") ?? "").startsWith("Giải thích:"));
    expect(hoi.length).toBeGreaterThanOrEqual(4);
  });

  it("bảng rộng chỉ từ 1280, thẻ hẹp ẩn từ 1280", () => {
    const { container } = render(<ExpenseTable {...propsBang} rows={[dong()]} />);
    expect(container.querySelector("table")?.className).toContain("xl:table");
    expect(container.querySelector("ul")?.className).toContain("xl:hidden");
  });
});

describe("nút '+ Thêm chi phí'", () => {
  const cats = [{ id: "ads", name: "Quảng cáo" }];

  it("có '+ Ghi' cho phép mở chi phí ⇒ mở form chung, không dựng form cũ", () => {
    const moForm = vi.fn();
    render(
      <NguCanhGhiNhanh.Provider value={{ moForm, duocMo: (l) => l === "chi-phi" }}>
        <ExpenseAddButton categories={cats} channels={[]} />
      </NguCanhGhiNhanh.Provider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "+ Thêm chi phí" }));
    expect(moForm).toHaveBeenCalledWith({ loai: "chi-phi" });
    expect(screen.queryByTestId("form-chi-phi-cu")).toBeNull();
  });

  it("thiếu provider ⇒ giữ form cũ", () => {
    render(<ExpenseAddButton categories={cats} channels={[]} />);
    expect(screen.queryByTestId("form-chi-phi-cu")).toBeNull();
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "+ Thêm chi phí" }));
    });
    expect(screen.getByTestId("form-chi-phi-cu")).toBeTruthy();
  });

  it("provider không cho mở chi phí ⇒ cũng giữ form cũ", () => {
    const moForm = vi.fn();
    render(
      <NguCanhGhiNhanh.Provider value={{ moForm, duocMo: () => false }}>
        <ExpenseAddButton categories={cats} channels={[]} />
      </NguCanhGhiNhanh.Provider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "+ Thêm chi phí" }));
    expect(moForm).not.toHaveBeenCalled();
    expect(screen.getByTestId("form-chi-phi-cu")).toBeTruthy();
  });
});
