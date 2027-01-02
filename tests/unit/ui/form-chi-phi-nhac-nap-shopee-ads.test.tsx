// @vitest-environment jsdom
/**
 * Form Thêm/Sửa chi phí với quảng cáo Shopee ghi tay (lần nạp bằng thẻ): có ô "Trừ vào thẻ" như khoản chi tay khác,
 * Meta/TikTok vẫn không có; đổi nguồn thì thẻ không đi theo; câu nhắc chỉ nhắc tới ô thẻ khi ô đó có thật; không
 * chọn thẻ chỉ nhắc chứ không chặn lưu.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { addDays, format } from "date-fns";
import { createContext, useContext, type ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ExpenseFormModal, type ExpenseFormModalProps } from "@/components/expenses/expense-form-modal";
import { createExpense, updateExpense } from "@/lib/actions/expenses";
import type { ExpenseRow } from "@/lib/expenses/expense-queries";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/actions/expenses", () => ({ createExpense: vi.fn(), updateExpense: vi.fn(), stopRecurring: vi.fn() }));
// Select của Base UI không bấm chọn được trong jsdom — thay bằng nút, giữ đúng hợp đồng `onValueChange`.
vi.mock("@/components/ui/select", () => {
  const Chon = createContext<(v: string) => void>(() => {});
  const Boc = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    Select: ({ children, onValueChange }: { children?: ReactNode; onValueChange: (v: string) => void }) => (
      <Chon.Provider value={onValueChange}>{children}</Chon.Provider>
    ),
    SelectContent: Boc,
    SelectTrigger: Boc,
    SelectValue: () => null,
    SelectItem: function Muc({ value, children }: { value: string; children?: ReactNode }) {
      const chon = useContext(Chon);
      return (
        <button type="button" onClick={() => chon(value)}>
          {children}
        </button>
      );
    },
  };
});

beforeEach(() => {
  vi.mocked(createExpense).mockReset().mockResolvedValue({ ok: true } as never);
  vi.mocked(updateExpense).mockReset().mockResolvedValue({ ok: true } as never);
});
afterEach(cleanup);

const MOC_M = format(addDays(new Date(), -10), "yyyy-MM-dd");
const CO_THE = { mocM: MOC_M, the: [{ id: "t1", ten: "Thẻ A" }] };
const SHOPEE = { categoryId: "ads", adsSource: "SHOPEE_ADS" };

const CAU_CHON_THE =
  "Chỉ ghi tay lần nạp bằng thẻ, chọn thẻ ở ô Trừ vào thẻ. Nạp từ ví Shopee thì nhập file ví, app tự ghi.";
const CAU_SO_CHI_PHI =
  "Chỉ ghi tay lần nạp bằng thẻ, ghi ở Sổ chi phí để chọn thẻ. Nạp từ ví Shopee thì nhập file ví, app tự ghi.";
const CAU_CO_HO_SO_VI =
  "Đã có hồ sơ Ví Shopee Ads: lần nạp ví ghi ở Nạp ví quảng cáo, không ghi ở đây. Nạp từ ví bán hàng Shopee thì nhập file ví, app tự ghi.";
const CAU_KHONG_CO_O = "Chỉ ghi tay lần nạp bằng thẻ. Nạp từ ví Shopee thì nhập file ví, app tự ghi.";

function dong(o: Partial<ExpenseRow> = {}): ExpenseRow {
  return {
    id: "e1",
    date: new Date(),
    categoryId: "ads",
    categoryName: "Quảng cáo",
    adsSource: "SHOPEE_ADS",
    amount: 500_000,
    channelId: "shopee",
    description: "",
    source: "MANUAL",
    refId: null,
    recurringId: null,
    cardId: "t1",
    ...o,
  } as unknown as ExpenseRow;
}

function moForm(props: Partial<ExpenseFormModalProps> = {}) {
  render(
    <ExpenseFormModal
      open
      onOpenChange={() => {}}
      categories={[
        { id: "ads", name: "Quảng cáo" },
        { id: "shipping", name: "Vận chuyển" },
      ]}
      channels={[{ id: "shopee", name: "Shopee", color: "#f50" }]}
      mocKhoaSo={MOC_M}
      {...props}
    />,
  );
}

const bam = (chu: string) => fireEvent.click(screen.getByText(chu));
const cauNhac = () => screen.queryByTestId("expense-nhac-nap-shopee-ads")?.textContent ?? null;
const oThe = () => screen.queryByText("Trừ vào thẻ");
const nhacChuaChonThe = () => screen.queryByTestId("expense-nhac-chua-chon-the");

async function luu(soTien = "500000") {
  fireEvent.change(screen.getByPlaceholderText("0"), { target: { value: soTien } });
  const nut = screen.getByRole("button", { name: "Lưu" }) as HTMLButtonElement;
  expect(nut.disabled).toBe(false);
  await act(async () => {
    fireEvent.click(nut);
  });
}
const daTao = () => vi.mocked(createExpense).mock.calls[0]![0];
const daSua = () => vi.mocked(updateExpense).mock.calls[0]![1];

describe("ô 'Trừ vào thẻ' cho Shopee Ads ghi tay", () => {
  it("có ô + câu nhắc chỉ tới ô; chọn thẻ ⇒ gửi cardId, hết nhắc trừ quỹ", async () => {
    moForm({ preset: SHOPEE, theTinDung: CO_THE });
    expect(oThe()).toBeTruthy();
    expect(cauNhac()).toBe(CAU_CHON_THE);
    expect(nhacChuaChonThe()?.textContent).toBe("Chưa chọn thẻ: khoản này sẽ trừ quỹ ngay.");

    bam("Thẻ A");
    expect(nhacChuaChonThe()).toBeNull();
    await luu();
    expect(daTao()).toMatchObject({ adsSource: "SHOPEE_ADS", cardId: "t1" });
  });

  it("không chọn thẻ vẫn lưu được, gửi cardId null", async () => {
    moForm({ preset: SHOPEE, theTinDung: CO_THE });
    await luu();
    expect(daTao()).toHaveProperty("cardId", null);
  });

  it.each(["Meta", "TikTok Ads"])("đổi nguồn sang %s sau khi chọn thẻ ⇒ ẩn ô, không gửi thẻ", async (nguon) => {
    moForm({ preset: SHOPEE, theTinDung: CO_THE });
    bam("Thẻ A");
    bam(nguon);
    expect(oThe()).toBeNull();
    expect(cauNhac()).toBeNull();
    expect(nhacChuaChonThe()).toBeNull();
    await luu();
    expect(daTao()).not.toHaveProperty("cardId");
  });

  it("sửa dòng Shopee đang trừ thẻ rồi đổi sang Meta ⇒ gửi cardId null để gỡ thẻ", async () => {
    moForm({ expense: dong(), theTinDung: CO_THE });
    expect(oThe()).toBeTruthy();
    bam("Meta");
    expect(oThe()).toBeNull();
    await luu();
    expect(daSua()).toMatchObject({ adsSource: "META", cardId: null });
  });

  it("sửa dòng Shopee ở nơi không có danh sách thẻ ⇒ không đụng thẻ cũ", async () => {
    moForm({ expense: dong(), ghiNapTheOSoChiPhi: true });
    await luu();
    expect(daSua()).not.toHaveProperty("cardId");
  });

  it("server từ chối vì thẻ ở nơi không có ô thẻ ⇒ báo bằng toast, không nuốt lỗi", async () => {
    vi.mocked(updateExpense).mockResolvedValue({ ok: false, field: "cardId", error: "Không chọn thẻ ở khoản chi" });
    moForm({ expense: dong(), ghiNapTheOSoChiPhi: true });
    bam("Meta");
    await luu();
    expect(toast.error).toHaveBeenCalledWith("Không chọn thẻ ở khoản chi");
  });

  it("dòng ghi từ file ví (ADS_API) không có ô thẻ", () => {
    moForm({ expense: dong({ source: "ADS_API", refId: "SHOPEE_VI:abc", cardId: null }), theTinDung: CO_THE });
    expect(oThe()).toBeNull();
    expect(cauNhac()).toBe(CAU_KHONG_CO_O);
  });

  it.each([
    ["không có quyền / không truyền thẻ", undefined],
    ["chưa bật theo dõi nợ", { mocM: null, the: CO_THE.the }],
    ["chưa có thẻ", { mocM: MOC_M, the: [] }],
    ["ngày trước mốc", { mocM: format(addDays(new Date(), 5), "yyyy-MM-dd"), the: CO_THE.the }],
  ])("%s ⇒ không có ô, câu nhắc không chỉ tới ô", (_ten, theTinDung) => {
    moForm({ preset: SHOPEE, theTinDung });
    expect(oThe()).toBeNull();
    expect(cauNhac()).toBe(CAU_KHONG_CO_O);
    expect(nhacChuaChonThe()).toBeNull();
  });

  it("form ở trang kênh: nhắc ghi lần nạp bằng thẻ ở Sổ chi phí; chưa bật nợ thì giữ câu thường", () => {
    moForm({ preset: SHOPEE, ghiNapTheOSoChiPhi: true });
    expect(oThe()).toBeNull();
    expect(cauNhac()).toBe(CAU_SO_CHI_PHI);
    cleanup();
    moForm({ preset: SHOPEE, ghiNapTheOSoChiPhi: true, mocKhoaSo: null });
    expect(cauNhac()).toBe(CAU_KHONG_CO_O);
  });

  describe("đã có hồ sơ Ví Shopee Ads", () => {
    const CO_VI = { coHoSoViShopeeAds: true };

    it.each([
      ["Sổ chi phí, có danh sách thẻ", { theTinDung: CO_THE }],
      ["trang kênh", { ghiNapTheOSoChiPhi: true }],
    ])("%s: không mời chọn thẻ, không nói trừ quỹ ngay, chỉ sang Nạp ví quảng cáo", async (_ten, props) => {
      moForm({ preset: SHOPEE, ...CO_VI, ...props });
      expect(oThe()).toBeNull();
      expect(nhacChuaChonThe()).toBeNull();
      expect(cauNhac()).toBe(CAU_CO_HO_SO_VI);
      expect(document.body.textContent).not.toContain("trừ quỹ ngay");
      await luu();
      expect(daTao()).not.toHaveProperty("cardId");
    });

    it("dòng đã trừ thẻ từ trước: ô thẻ còn để gỡ, vẫn không nói trừ quỹ ngay", async () => {
      moForm({ expense: dong(), theTinDung: CO_THE, ...CO_VI });
      expect(oThe()).toBeTruthy();
      expect(cauNhac()).toBe(CAU_CO_HO_SO_VI);
      bam("Không trừ vào thẻ");
      expect(document.body.textContent).not.toContain("trừ quỹ ngay");
      await luu();
      expect(daSua()).toHaveProperty("cardId", null);
    });

    it("danh mục khác không đổi: vẫn có ô thẻ với lựa chọn trừ quỹ ngay", () => {
      moForm({ preset: { categoryId: "shipping" }, theTinDung: CO_THE, ...CO_VI });
      expect(oThe()).toBeTruthy();
      expect(cauNhac()).toBeNull();
      expect(screen.getByText("Không — trừ quỹ ngay")).toBeTruthy();
    });
  });

  it("form ở trang kênh: câu nhắc sao kê nói Shopee ghi theo từng lần nạp, Meta/TikTok theo từng ngày chạy", () => {
    const cau = () => screen.getByTestId("expense-canh-bao-the-tin-dung").textContent;
    moForm({ preset: SHOPEE, ghiNapTheOSoChiPhi: true });
    expect(cau()).toContain("chi phí Shopee Ads đã được ghi theo từng lần nạp; ghi thêm là tính hai lần.");
    expect(cau()).not.toContain("ngày chạy");
    for (const nguon of ["Meta", "TikTok Ads"]) {
      bam(nguon);
      expect(cau()).toContain("chi phí quảng cáo đã được ghi theo từng ngày chạy; ghi thêm là tính hai lần.");
    }
  });

  it.each([
    ["nguồn Meta", { categoryId: "ads", adsSource: "META" }],
    ["chưa chọn nguồn", { categoryId: "ads" }],
    ["danh mục khác", { categoryId: "shipping" }],
  ])("%s ⇒ không có câu nhắc Shopee", (_ten, preset) => {
    moForm({ preset, theTinDung: CO_THE });
    expect(cauNhac()).toBeNull();
    expect(nhacChuaChonThe()).toBeNull();
  });
});
