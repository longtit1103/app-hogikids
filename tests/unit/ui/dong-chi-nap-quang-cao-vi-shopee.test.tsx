// @vitest-environment jsdom
/**
 * Dòng chi phí nạp quảng cáo trừ từ ví Shopee (`source=ADS_API`, không chiến dịch): Sổ chi phí và tab quảng cáo
 * của kênh ghi nguồn "Ví Shopee", vẫn khoá xoá, và không dẫn sang "Xem log" đồng bộ (nhập bằng file).
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NhanNguonDong, ThaoTacDong } from "@/components/expenses/expense-row-parts";
import { ChannelAdsExpensesTab } from "@/components/kenh/channel-ads-expenses-tab";
import type { ExpenseRow } from "@/lib/expenses/expense-queries";

vi.mock("@/components/expenses/expense-delete-dialog", () => ({ ExpenseDeleteDialog: () => null }));
vi.mock("@/components/expenses/expense-form-modal", () => ({ ExpenseFormModal: () => null }));

afterEach(cleanup);

const dong: ExpenseRow = {
  id: "e1",
  date: new Date("2027-01-01T00:00:00+07:00"),
  categoryId: "ads",
  categoryName: "Quảng cáo",
  categoryIsHidden: false,
  adsSource: "SHOPEE_ADS",
  description: "Nạp quảng cáo Shopee từ ví",
  channelId: "shopee",
  channelName: "Shopee",
  channelColor: null,
  amount: 550_000,
  source: "ADS_API",
  recurringId: null,
  refId: "SHOPEE_VI:abc",
  cardId: null,
  tenThe: null,
};

const khongLamGi = () => {};

describe("dòng nạp quảng cáo từ ví Shopee", () => {
  it("Sổ chi phí: nhãn 'Ví Shopee', xoá khoá, không 'Xem log'", () => {
    render(
      <>
        <NhanNguonDong row={dong} />
        <ThaoTacDong row={dong} choPhepSua coTheSuaTienTruocMoc={false} onSua={khongLamGi} onXoa={khongLamGi} onSuaTien={khongLamGi} />
      </>,
    );
    expect(screen.getByText("Ví Shopee")).toBeTruthy();
    expect(screen.queryByText("Ads API")).toBeNull();
    expect(screen.queryByText("Xem log")).toBeNull();
    const xoa = screen.getByRole("button", { name: "Xóa (khóa)" }) as HTMLButtonElement;
    expect(xoa.disabled).toBe(true);
    expect(xoa.title).toContain("file ví Shopee");
  });

  it("tab quảng cáo của kênh: cùng nhãn, không 'Xem log'", () => {
    render(
      <ChannelAdsExpensesTab rows={[dong]} categories={[]} channels={[]} doanhThuTrenQc={null} choPhepSua mocKhoaSo={null} coHoSoViShopeeAds={false} />,
    );
    // Bảng rộng + thẻ hẹp cùng có trong DOM.
    expect(screen.getAllByText("Ví Shopee")).toHaveLength(2);
    expect(screen.queryByText("Ads API")).toBeNull();
    expect(screen.queryByText("Xem log")).toBeNull();
  });
});
