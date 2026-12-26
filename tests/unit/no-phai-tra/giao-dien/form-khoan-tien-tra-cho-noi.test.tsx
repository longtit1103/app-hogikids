// @vitest-environment jsdom
/**
 * Form khoản tiền, phiếu đã chia nợ theo từng nơi: có ô "Trả cho". Phiếu chia hết ⇒ bắt buộc chọn (server từ chối
 * `THIEU_NOI`); còn phần chưa rõ ⇒ để trống được; phiếu chưa chia ⇒ không có ô. Select thay bằng bản tĩnh bấm được.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { addDays } from "date-fns";
import { createContext, useContext, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const hanhDong = vi.hoisted(() => ({ createCashMovement: vi.fn(), updateCashMovement: vi.fn(), deleteCashMovement: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }) }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/actions/cash-movements", () => ({ ...hanhDong, suaDieuChinhChuyenDoi: vi.fn() }));
vi.mock("@/components/ui/select", () => {
  type Ctx = { value: string; onValueChange: (v: string) => void };
  const SelectCtx = createContext<Ctx>({ value: "", onValueChange: () => {} });
  const Bo = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    Select: ({ value, onValueChange, children }: Ctx & { children?: ReactNode }) => (
      <SelectCtx.Provider value={{ value, onValueChange }}>{children}</SelectCtx.Provider>
    ),
    SelectContent: Bo,
    SelectGroup: Bo,
    SelectLabel: Bo,
    SelectTrigger: Bo,
    SelectValue: () => null,
    SelectItem: function Muc({ value, children }: { value: string; children?: ReactNode }) {
      const ctx = useContext(SelectCtx);
      return (
        <div role="option" aria-selected={ctx.value === value} onClick={() => ctx.onValueChange(value)}>
          {children}
        </div>
      );
    },
  };
});

import { CashMovementDeleteDialog } from "@/components/finance/cash-movement-delete-dialog";
import { CashMovementFormModal } from "@/components/finance/cash-movement-form-modal";
import type { CashMovementRow } from "@/lib/cash-movements/cash-movement-queries";
import type { LuaChonDongTienNo } from "@/lib/no-phai-tra/lua-chon-dong-tien-no";

const homNay = new Date();
const noi = [
  { id: "ml", ten: "An Bình", conNo: 4_000_000 },
  { id: "thao", ten: "Thảo", conNo: -1_000_000 },
];
const NO: LuaChonDongTienNo = {
  mocM: addDays(homNay, -10),
  the: [],
  vi: [],
  phieu: [
    { id: "p-het", maPhieu: "#1", conNo: 3_000_000, daHuy: false, phanChia: { noi, chuaTach: 0, traChuaTen: 0 } },
    { id: "p-con", maPhieu: "#2", conNo: 8_000_000, daHuy: false, phanChia: { noi, chuaTach: 5_000_000, traChuaTen: 0 } },
    { id: "p-chua", maPhieu: "#3", conNo: 9_000_000, daHuy: false },
  ],
};

const dongTra = (phieuNhapId: string, nhaCungCapId: string | null): CashMovementRow => ({
  id: "cm-1",
  date: addDays(homNay, -2),
  kind: "SUPPLIER_PAY",
  amount: 500_000,
  description: "",
  loanId: null,
  loanName: null,
  savingsId: null,
  savingsName: null,
  cardId: null,
  phieuNhapId,
  viAdsId: null,
  nhaCungCapId,
  tenHoSoNo: null,
});

const mo = (row: CashMovementRow, noPhaiTra: LuaChonDongTienNo | null = NO) =>
  render(
    <CashMovementFormModal open onOpenChange={() => {}} row={row} loans={[]} soTietKiem={[]} d0={null} choPhepLoaiSoQuy noPhaiTra={noPhaiTra} />,
  );
const chon = (ten: RegExp) => fireEvent.click(screen.getByRole("option", { name: ten }));
const nutLuu = () => screen.getByRole("button", { name: "Lưu" }) as HTMLButtonElement;

async function luu() {
  hanhDong.updateCashMovement.mockResolvedValue({ ok: true, data: undefined });
  fireEvent.click(nutLuu());
  await waitFor(() => expect(hanhDong.updateCashMovement).toHaveBeenCalledTimes(1));
  return hanhDong.updateCashMovement.mock.calls[0][1];
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("ô Trả cho trong form khoản tiền", () => {
  it("chuyển sang phiếu đã chia hết ⇒ phải chọn nơi mới Lưu được, không có mục để trống", async () => {
    mo(dongTra("p-chua", null));
    expect(screen.queryByText("Trả cho")).toBeNull();
    chon(/^#1/);
    expect(screen.getByText("Trả cho")).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Chưa rõ của nơi nào" })).toBeNull();
    expect(nutLuu().disabled).toBe(true);
    chon(/^An Bình — còn nợ/);
    expect(await luu()).toMatchObject({ phieuNhapId: "p-het", nhaCungCapId: "ml" });
  });

  it("phiếu còn phần chưa rõ ⇒ để trống được; sửa dòng điền sẵn nơi cũ; đổi phiếu thì bỏ nơi cũ", async () => {
    mo(dongTra("p-con", "ml"));
    expect(screen.getByRole("option", { name: /^An Bình/ }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("option", { name: /^Thảo — trả dư/ })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Chưa rõ của nơi nào" })).toBeTruthy();
    chon(/^#3/);
    expect(await luu()).toMatchObject({ phieuNhapId: "p-chua", nhaCungCapId: null });
  });

  it("số tiền vượt phần chưa rõ ⇒ phải chọn nơi; hoàn tiền vào phiếu chưa có tiền nào không ghi tên ⇒ phải chọn nơi", () => {
    mo({ ...dongTra("p-chua", null), amount: 6_000_000 });
    chon(/^#2/);
    expect(screen.queryByRole("option", { name: "Chưa rõ của nơi nào" })).toBeNull();
    expect(nutLuu().disabled).toBe(true);
    chon(/^An Bình — còn nợ/);
    expect(nutLuu().disabled).toBe(false);
    cleanup();
    mo({ ...dongTra("p-chua", null), kind: "SUPPLIER_REFUND" });
    chon(/^#2/);
    expect(screen.getByText("Nơi hoàn tiền")).toBeTruthy();
    expect(nutLuu().disabled).toBe(true);
  });

  it("dòng cũ chưa ghi tên nơi của phiếu đã chia hết ⇒ vẫn Lưu được", async () => {
    mo(dongTra("p-het", null));
    expect(nutLuu().disabled).toBe(false);
    expect(await luu()).toMatchObject({ phieuNhapId: "p-het", nhaCungCapId: null });
  });

  it("không tải được danh sách phiếu ⇒ ô ẩn nhưng nơi của dòng đang sửa vẫn được gửi lại", async () => {
    mo(dongTra("p-het", "ml"), null);
    expect(screen.queryByText("Trả cho")).toBeNull();
    expect(await luu()).toMatchObject({ phieuNhapId: "p-het", nhaCungCapId: "ml" });
  });

  it("đổi hoàn → trả trên cùng phiếu: phần chưa rõ do chính dòng hoàn tạo ra không tính ⇒ phải chọn nơi", () => {
    const no = { ...NO, phieu: [{ id: "p", maPhieu: "#4", conNo: 9_000_000, daHuy: false, phanChia: { noi, chuaTach: 500_000, traChuaTen: 0 } }] };
    mo({ ...dongTra("p", null), kind: "SUPPLIER_REFUND" }, no);
    expect(nutLuu().disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Tiền ra" }));
    fireEvent.click(screen.getByRole("button", { name: "Trả tiền hàng" }));
    expect(screen.queryByRole("option", { name: "Chưa rõ của nơi nào" })).toBeNull();
    expect(nutLuu().disabled).toBe(true);
  });

  it("lỗi của ô không đang hiện ⇒ báo toast; lỗi của ô đang hiện ⇒ hiện tại ô", async () => {
    mo(dongTra("p-chua", null));
    hanhDong.updateCashMovement.mockResolvedValue({ ok: false, field: "nhaCungCapId", error: "Phiếu #3 đã chia theo từng nơi — chọn trả cho ai" });
    fireEvent.click(nutLuu());
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Phiếu #3 đã chia theo từng nơi — chọn trả cho ai"));
    hanhDong.updateCashMovement.mockResolvedValue({ ok: false, field: "phieuNhapId", error: "Phiếu đã huỷ" });
    fireEvent.click(nutLuu());
    await waitFor(() => expect(screen.getByText("Phiếu đã huỷ")).toBeTruthy());
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("server nhắc nơi đang ghi còn nợ sau khi sửa / xoá dòng trả ⇒ hiện cho người dùng", async () => {
    const nhac = "Vải An Bình đang ghi còn nợ 18.000.000 ₫. Nếu trả nhầm nơi, vào Sửa phần chia.";
    mo(dongTra("p-con", "ml"));
    hanhDong.updateCashMovement.mockResolvedValue({ ok: true, data: { nhac } });
    fireEvent.click(nutLuu());
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(nhac, expect.anything()));
    cleanup();
    toast.info.mockClear();
    hanhDong.deleteCashMovement.mockResolvedValue({ ok: true, data: { nhac } });
    render(<CashMovementDeleteDialog open onOpenChange={() => {}} row={dongTra("p-con", "ml")} />);
    fireEvent.click(screen.getByRole("button", { name: "Xóa" }));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(nhac, expect.anything()));
  });

  it("câu nhắc của loại Trả tiền hàng chỉ đúng nút đang có", () => {
    mo(dongTra("p-chua", null));
    expect(screen.getByText('Trả nhiều phiếu một lần: dùng nút "Trả tiền" ở tab Vay & nợ, mục Nhà cung cấp.')).toBeTruthy();
  });
});
