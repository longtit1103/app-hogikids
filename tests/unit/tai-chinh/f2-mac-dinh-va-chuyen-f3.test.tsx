// @vitest-environment jsdom
/**
 * Form khoản tiền (F2) trong "+ Ghi": điền sẵn từ `macDinh` (chiều/loại/thẻ/số tiền) đi vào cả state lẫn ảnh
 * chụp "có thay đổi chưa lưu", mở lại với giá trị khác là form mới; chip loại đúng danh sách cũ theo quyền;
 * chip "Trả tiền hàng" chuyển sang form trả tiền khi host cho phép; "Trả thẻ" có dòng gợi ý + "Điền số này".
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createContext, useContext, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hanhDong = vi.hoisted(() => ({ createCashMovement: vi.fn(), updateCashMovement: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }) }));
vi.mock("sonner", () => ({ toast: { success: () => {}, error: () => {} } }));
vi.mock("@/lib/actions/cash-movements", () => ({ ...hanhDong, suaDieuChinhChuyenDoi: vi.fn() }));
vi.mock("@/components/ui/select", () => {
  type Ctx = { value: string; onValueChange: (v: string) => void };
  const SelectCtx = createContext<Ctx>({ value: "", onValueChange: () => {} });
  const Bo = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    Select: ({ value, onValueChange, children }: Ctx & { children?: ReactNode }) => (
      <div role="listbox">
        <SelectCtx.Provider value={{ value, onValueChange }}>{children}</SelectCtx.Provider>
      </div>
    ),
    SelectContent: Bo,
    SelectGroup: Bo,
    SelectLabel: Bo,
    SelectTrigger: Bo,
    SelectValue: () => null,
    SelectItem: function Muc({ value, children }: { value: string; children?: ReactNode }) {
      const ctx = useContext(SelectCtx);
      return (
        <div role="option" aria-selected={ctx.value === value} data-value={value} onClick={() => ctx.onValueChange(value)}>
          {children}
        </div>
      );
    },
  };
});

import { CashMovementFormModal, type CashMovementFormModalProps } from "@/components/finance/cash-movement-form-modal";
import type { CashMovementRow } from "@/lib/cash-movements/cash-movement-queries";
import type { LuaChonDongTienNo } from "@/lib/no-phai-tra/lua-chon-dong-tien-no";

import { chonChipLoai, docMoiChipLoai } from "./ho-tro-chip-loai-khoan-tien";

const NO: LuaChonDongTienNo = {
  mocM: new Date("2026-10-15T00:00:00+07:00"),
  the: [
    { id: "mb", ten: "Thẻ MB", dong: false },
    { id: "tcb", ten: "Thẻ TCB", dong: false },
  ],
  phieu: [{ id: "p1", maPhieu: "#p1", conNo: 500_000, daHuy: false }],
  vi: [],
};

function props(over: Partial<CashMovementFormModalProps> = {}): CashMovementFormModalProps {
  return {
    open: true,
    onOpenChange: () => {},
    loans: [],
    soTietKiem: [],
    d0: null,
    choPhepLoaiSoQuy: true,
    noPhaiTra: NO,
    ...over,
  };
}
const mo = (over: Partial<CashMovementFormModalProps> = {}) => render(<CashMovementFormModal {...props(over)} />);
const oTien = () => screen.getByPlaceholderText("0") as HTMLInputElement;
const nutLuu = () => screen.getByRole("button", { name: /^Lưu$/ }) as HTMLButtonElement;
const daChon = (nhan: string) => screen.getByRole("option", { name: nhan }).getAttribute("aria-selected") === "true";
const chip = (nhan: string) => screen.queryByRole("button", { name: nhan });

beforeEach(() => {
  hanhDong.createCashMovement.mockReset().mockResolvedValue({ ok: true });
  hanhDong.updateCashMovement.mockReset().mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("F2 — điền sẵn từ macDinh", () => {
  it("Trả thẻ: ô tiền, chiều, loại, thẻ được điền; Lưu gọi createCashMovement đúng trường", async () => {
    mo({ macDinh: { chieu: "RA", kind: "CARD_PAY", cardId: "mb", soTien: 24_000_000 } });
    expect(oTien().value).toBe("24.000.000");
    expect(screen.getByRole("button", { name: "Tiền ra" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Trả thẻ tín dụng" }).getAttribute("aria-pressed")).toBe("true");
    expect(daChon("Thẻ MB")).toBe(true);
    fireEvent.click(nutLuu());
    await waitFor(() => expect(hanhDong.createCashMovement).toHaveBeenCalledTimes(1));
    expect(hanhDong.createCashMovement.mock.calls[0][0]).toMatchObject({
      kind: "CARD_PAY",
      cardId: "mb",
      amount: 24_000_000,
      loanId: null,
    });
  });

  it("chỉ có chiều: form trống nhưng đúng chiều, Lưu khoá tới khi chọn loại + số tiền", () => {
    mo({ macDinh: { chieu: "VAO" } });
    expect(screen.getByRole("button", { name: "Tiền vào" }).getAttribute("aria-pressed")).toBe("true");
    expect(oTien().value).toBe("");
    expect(nutLuu().disabled).toBe(true);
  });

  it("loại điền sẵn không có trong danh sách chọn được (chưa bật nợ) ⇒ bỏ cả thẻ và số tiền kèm theo", () => {
    mo({ noPhaiTra: null, macDinh: { chieu: "RA", kind: "CARD_PAY", cardId: "mb", soTien: 5_000_000 } });
    expect(oTien().value).toBe("");
    expect(chip("Trả thẻ tín dụng")).toBeNull();
    expect(nutLuu().disabled).toBe(true);
  });

  it("đóng rồi mở với macDinh khác ⇒ state mới, không còn số cũ, không hộp 'bỏ thay đổi'", () => {
    const { rerender } = render(
      <CashMovementFormModal {...props({ macDinh: { chieu: "RA", kind: "CARD_PAY", cardId: "mb", soTien: 24_000_000 } })} />,
    );
    expect(oTien().value).toBe("24.000.000");
    rerender(<CashMovementFormModal {...props({ open: false, macDinh: { chieu: "RA", kind: "CARD_PAY", cardId: "mb", soTien: 24_000_000 } })} />);
    rerender(<CashMovementFormModal {...props({ macDinh: { chieu: "VAO" } })} />);
    expect(screen.getByRole("button", { name: "Tiền vào" }).getAttribute("aria-pressed")).toBe("true");
    expect(oTien().value).toBe("");
    expect(screen.getByRole("button", { name: "Góp vốn / nhập quỹ" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByText("Bỏ thay đổi?")).toBeNull();
  });

  it("điền sẵn không tính là thay đổi: Hủy đóng thẳng; sửa số tiền rồi Hủy ⇒ hỏi 'Bỏ thay đổi?'", () => {
    const dong = vi.fn();
    mo({ onOpenChange: dong, macDinh: { chieu: "RA", kind: "CARD_PAY", cardId: "mb", soTien: 1_000_000 } });
    fireEvent.click(screen.getByRole("button", { name: "Hủy" }));
    expect(dong).toHaveBeenCalledWith(false);
    expect(screen.queryByText("Bỏ thay đổi?")).toBeNull();

    dong.mockClear();
    fireEvent.change(oTien(), { target: { value: "2000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Hủy" }));
    expect(dong).not.toHaveBeenCalled();
    expect(screen.getByText("Bỏ thay đổi?")).toBeTruthy();
  });
});

describe("F2 — gợi ý trả thẻ", () => {
  it("hiện dư nợ ước tính + số phải trả kỳ; 'Điền số này' điền vào ô tiền", () => {
    mo({
      macDinh: { chieu: "RA", kind: "CARD_PAY", cardId: "mb" },
      goiYThe: [{ id: "mb", duNo: 14_600_000, phaiTraKy: 7_300_000 }],
    });
    const goiY = screen.getByTestId("cash-movement-goi-y-the");
    expect(goiY.textContent).toContain("Dư nợ ước tính 14.600.000 ₫");
    expect(goiY.textContent).toContain("phải trả 7.300.000 ₫");
    fireEvent.click(within(goiY).getByRole("button", { name: "Điền số này" }));
    expect(oTien().value).toBe("7.300.000");
  });

  it("thẻ không có số phải trả ⇒ không nút điền; chưa chọn thẻ ⇒ không dòng gợi ý", () => {
    mo({ macDinh: { chieu: "RA", kind: "CARD_PAY", cardId: "tcb" }, goiYThe: [{ id: "tcb", duNo: 3_000_000, phaiTraKy: null }] });
    expect(screen.queryByRole("button", { name: "Điền số này" })).toBeNull();
    cleanup();
    mo({ macDinh: { chieu: "RA", kind: "CARD_PAY" }, goiYThe: [{ id: "mb", duNo: 1, phaiTraKy: 1 }] });
    expect(screen.queryByTestId("cash-movement-goi-y-the")).toBeNull();
  });
});

describe("F2 — chip 'Trả tiền hàng'", () => {
  it("có onChuyenTraTienHang ⇒ gọi hàm, không đổi loại, không submit", () => {
    const chuyen = vi.fn();
    mo({ onChuyenTraTienHang: chuyen });
    chonChipLoai("RA", "Trả tiền hàng");
    expect(chuyen).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Trả tiền hàng" }).getAttribute("aria-pressed")).toBe("false");
    expect(nutLuu().disabled).toBe(true);
    expect(hanhDong.createCashMovement).not.toHaveBeenCalled();
  });

  it("không có onChuyenTraTienHang ⇒ giữ ô chọn phiếu đơn như cũ", () => {
    mo();
    chonChipLoai("RA", "Trả tiền hàng");
    expect(screen.getByRole("button", { name: "Trả tiền hàng" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Phiếu nhập")).toBeTruthy();
  });

  it("đang SỬA dòng trả tiền hàng ⇒ không chuyển form dù có hàm chuyển", () => {
    const chuyen = vi.fn();
    const dong = {
      id: "cm1",
      date: new Date("2026-11-02T00:00:00+07:00"),
      kind: "SUPPLIER_PAY",
      amount: 100_000,
      description: "",
      loanId: null,
      loanName: null,
      savingsId: null,
      savingsName: null,
      cardId: null,
      phieuNhapId: "p1",
      viAdsId: null,
      tenHoSoNo: null,
    } as unknown as CashMovementRow;
    mo({ row: dong, onChuyenTraTienHang: chuyen });
    chonChipLoai("VAO", "Thu khác");
    chonChipLoai("RA", "Trả tiền hàng");
    expect(chuyen).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Trả tiền hàng" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("F2 — chip loại theo quyền và chiều", () => {
  it("thiếu quyền Sổ quỹ ⇒ không chip Vay vốn / Gửi tiết kiệm sinh lãi / loại nợ", () => {
    mo({ choPhepLoaiSoQuy: false, noPhaiTra: NO });
    const { nhan } = docMoiChipLoai();
    expect(nhan).not.toContain("Vay vốn");
    expect(nhan).not.toContain("Gửi tiết kiệm sinh lãi");
    expect(nhan).not.toContain("Trả thẻ tín dụng");
    expect(nhan).toContain("Góp vốn / nhập quỹ");
  });

  it("đủ quyền + đã bật ⇒ đủ chip; chiều vào và ra tách đúng", () => {
    mo();
    fireEvent.click(screen.getByRole("button", { name: "Tiền vào" }));
    expect(chip("Vay vốn")).not.toBeNull();
    expect(chip("Rút vốn")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tiền ra" }));
    expect(chip("Rút vốn")).not.toBeNull();
    expect(chip("Vay vốn")).toBeNull();
  });

  it("đổi chiều khi loại đang chọn thuộc chiều kia ⇒ bỏ chọn loại", () => {
    mo();
    chonChipLoai("VAO", "Thu khác");
    expect(screen.getByRole("button", { name: "Thu khác" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Tiền ra" }));
    fireEvent.click(screen.getByRole("button", { name: "Tiền vào" }));
    expect(screen.getByRole("button", { name: "Thu khác" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("dòng xám 'Chỉ vào quỹ — không vào Lãi/Lỗ.' luôn có; Bán trực tiếp giữ cảnh báo cũ", () => {
    mo();
    expect(screen.getByText("Chỉ vào quỹ — không vào Lãi/Lỗ.")).toBeTruthy();
    chonChipLoai("VAO", "Bán trực tiếp");
    expect(screen.getByTestId("cash-movement-goi-y-loai").textContent).toContain("đếm tiền 2 lần");
  });
});
