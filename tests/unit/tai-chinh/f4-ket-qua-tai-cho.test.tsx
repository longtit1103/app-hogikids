// @vitest-environment jsdom
/**
 * Form chốt số dư (F4) trong "+ Ghi": có `cuoiKySo` thì kết quả so với sổ hiện NGAY khi gõ (cùng
 * `tinhChenhLechChot` + `cauChenhLech` với thẻ chốt); ô trống ⇒ "Chờ nhập số"; số âm (thấu chi) nhận được;
 * không truyền `cuoiKySo` ⇒ form y như cũ.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const luu = vi.hoisted(() => ({ luuSoDuChotThang: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/actions/so-du-chot-thang", () => luu);

import { SoDuChotThangFormModal } from "@/components/finance/so-du-chot-thang-form-modal";
import { CAU_TRUC_RONG, NGU_CANH_CHOT_CU, cauChenhLech, type KhoanCauTruc } from "@/lib/so-quy/doi-chieu-so-du-chot";

function mo(cuoiKySo?: number, cauTruc: KhoanCauTruc = CAU_TRUC_RONG) {
  render(
    <SoDuChotThangFormModal
      open
      onOpenChange={() => {}}
      thangIso="2026-11-01T00:00:00.000+07:00"
      thangNhan="11/2026"
      chot={null}
      cauTruc={cauTruc}
      nguCanhChot={NGU_CANH_CHOT_CU}
      cuoiKySo={cuoiKySo}
    />,
  );
}
const oBank = () => screen.getByLabelText("Số dư ngân hàng") as HTMLInputElement;
const oMat = () => screen.getByLabelText("Tiền mặt") as HTMLInputElement;
const ketQua = () => screen.getByTestId("so-du-chot-ket-qua");

beforeEach(() => luu.luuSoDuChotThang.mockReset().mockResolvedValue({ ok: true }));
afterEach(cleanup);

describe("F4 — kết quả tính ngay khi gõ", () => {
  it("ô trống ⇒ 'Chờ nhập số', chưa so với sổ", () => {
    mo(162_300_000);
    expect(ketQua().textContent).toContain("Chờ nhập số");
    expect(ketQua().getAttribute("data-tone")).toBe("cho");
    expect(screen.queryByText("Khớp sổ")).toBeNull();
  });

  it("ngân hàng + tiền mặt = số sổ ⇒ 'Khớp sổ' lớp xanh", () => {
    mo(162_300_000);
    fireEvent.change(oBank(), { target: { value: "150000000" } });
    fireEvent.change(oMat(), { target: { value: "12300000" } });
    expect(screen.getByText("Khớp sổ").className).toContain("bg-tq-tot-nen");
    expect(ketQua().textContent).toContain("162.300.000 ₫");
    expect(ketQua().getAttribute("data-tone")).toBe("khop");
  });

  it("thiếu 1.000.000 ⇒ 'Chênh lệch −1.000.000 ₫' kèm câu giải thích của cauChenhLech", () => {
    mo(162_300_000);
    fireEvent.change(oBank(), { target: { value: "149000000" } });
    fireEvent.change(oMat(), { target: { value: "12300000" } });
    expect(screen.getByText("Chênh lệch −1.000.000 ₫").className).toContain("bg-tq-xau-nen");
    const cau = cauChenhLech(-1_000_000, CAU_TRUC_RONG, NGU_CANH_CHOT_CU);
    expect(ketQua().textContent).toContain(cau.nhan);
    expect(ketQua().textContent).toContain(cau.giaiThich);
    expect(ketQua().getAttribute("data-tone")).toBe("am");
  });

  it("thừa tiền ⇒ chênh lệch dương có dấu +", () => {
    mo(100_000_000);
    fireEvent.change(oBank(), { target: { value: "101000000" } });
    expect(screen.getByText("Chênh lệch +1.000.000 ₫")).toBeTruthy();
    expect(ketQua().getAttribute("data-tone")).toBe("duong");
  });

  it("số âm (tài khoản thấu chi) nhận được và tính vào chênh lệch", () => {
    mo(-5_000_000);
    fireEvent.change(oBank(), { target: { value: "-5.000.000" } });
    expect(oBank().value).toBe("-5.000.000");
    expect(screen.getByText("Khớp sổ")).toBeTruthy();
    fireEvent.change(oBank(), { target: { value: "-6000000" } });
    expect(screen.getByText("Chênh lệch −1.000.000 ₫")).toBeTruthy();
  });

  it("vượt trần 2 tỷ ⇒ không so (báo lỗi tại ô), quay về chờ", () => {
    mo(1_000_000);
    fireEvent.change(oBank(), { target: { value: "2500000000" } });
    expect(ketQua().textContent).toContain("Chờ nhập số");
    expect(screen.getByText(/Số tiền tối đa/)).toBeTruthy();
  });

  it("có dòng xám nhắc gõ đúng số dư ngân hàng, không trừ nợ thẻ hay thấu chi", () => {
    mo(1_000_000);
    expect(screen.getByText("Gõ đúng số dư ngân hàng, KHÔNG trừ dư nợ thẻ hay thấu chi.")).toBeTruthy();
  });

  it("Lưu gửi đúng số cho luuSoDuChotThang", async () => {
    mo(162_300_000);
    fireEvent.change(oBank(), { target: { value: "150000000" } });
    fireEvent.change(oMat(), { target: { value: "12300000" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    await waitFor(() => expect(luu.luuSoDuChotThang).toHaveBeenCalledTimes(1));
    expect(luu.luuSoDuChotThang.mock.calls[0][0]).toMatchObject({ soDuBank: 150_000_000, tienMat: 12_300_000 });
  });
});

describe("F4 — không truyền cuoiKySo", () => {
  it("không khối kết quả, không dòng xám mới", () => {
    mo(undefined);
    expect(screen.queryByTestId("so-du-chot-ket-qua")).toBeNull();
    expect(screen.queryByText("Gõ đúng số dư ngân hàng, KHÔNG trừ dư nợ thẻ hay thấu chi.")).toBeNull();
  });
});
