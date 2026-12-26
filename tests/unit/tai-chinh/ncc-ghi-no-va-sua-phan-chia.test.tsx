// @vitest-environment jsdom
/**
 * Hộp "Ghi nợ phiếu" và "Sửa phần chia": điền sẵn từ ghi chú, khoá nút khi lệch / thiếu / trùng, nói rõ khoản làm tròn,
 * gọi action đúng tham số.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { ghiNoPhieu, suaPhanChiaPhieu, suaNhaCungCap, toast, refresh } = vi.hoisted(() => ({
  ghiNoPhieu: vi.fn(),
  suaPhanChiaPhieu: vi.fn(),
  suaNhaCungCap: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, replace: () => {}, push: () => {} }) }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/actions/tach-no-nha-cung-cap", () => ({ ghiNoPhieu, suaPhanChiaPhieu, suaNhaCungCap }));

import { GhiNoPhieuModal } from "@/components/tai-chinh/vay-no/nha-cung-cap/ghi-no-phieu-modal";
import { SuaNhaCungCapModal } from "@/components/tai-chinh/vay-no/nha-cung-cap/sua-nha-cung-cap-modal";
import { SuaPhanChiaModal } from "@/components/tai-chinh/vay-no/nha-cung-cap/sua-phan-chia-modal";

import { NOI, PHIEU, phieuMoi, phieuNcc } from "./mau-nha-cung-cap";

beforeEach(() => {
  for (const f of [ghiNoPhieu, suaPhanChiaPhieu, suaNhaCungCap, refresh, ...Object.values(toast)]) f.mockReset();
});
afterEach(cleanup);

const nut = (ten: string | RegExp) => screen.getByRole("button", { name: ten }) as HTMLButtonElement;
const o = (nhan: string) => screen.getByLabelText(nhan) as HTMLInputElement;
const go = (nhan: string, v: string) => fireEvent.change(o(nhan), { target: { value: v } });
const ketQua = () => screen.getByTestId("ket-qua-kiem").textContent ?? "";

const moGhiNo = (over: Parameters<typeof phieuMoi>[0] = {}, noi = NOI) =>
  render(<GhiNoPhieuModal open onOpenChange={() => {}} phieu={phieuMoi(over)} noi={noi} />);

describe("Ghi nợ phiếu", () => {
  it("điền sẵn từ ghi chú, khớp ⇒ gửi đúng từng nơi", async () => {
    ghiNoPhieu.mockResolvedValue({ ok: true, data: { maPhieu: "#246" } });
    moGhiNo();
    expect(o("Nơi nợ 1").value).toBe("ml");
    expect(o("Số tiền 1").value).toBe("14.000.000");
    expect(o("Nơi nợ 3").value).toBe("ha");
    expect(screen.getByText("200 chiếc × 140.000 ₫")).toBeTruthy();
    expect(ketQua()).toContain("Khớp với phiếu");
    fireEvent.click(nut("Ghi nợ"));
    await waitFor(() => expect(ghiNoPhieu).toHaveBeenCalledTimes(1));
    expect(ghiNoPhieu.mock.calls[0][0]).toEqual({
      uuid: "u246",
      canChia: 28_000_000,
      dong: [
        { nhaCungCapId: "ml", soTien: 14_000_000 },
        { nhaCungCapId: "pl", soTien: 2_000_000 },
        { nhaCungCapId: "ha", soTien: 12_000_000 },
      ],
    });
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Đã ghi nợ phiếu #246. Chưa trả tiền nên quỹ không đổi."),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("danh bạ rỗng ⇒ tên đọc từ ghi chú là nơi mới, gửi kèm loại hàng", async () => {
    ghiNoPhieu.mockResolvedValue({ ok: true, data: { maPhieu: "#246" } });
    moGhiNo({}, []);
    expect(o("Tên nơi mới 1").value).toBe("An Bình");
    expect(screen.getAllByText("nơi mới")).toHaveLength(3);
    fireEvent.click(nut("Ghi nợ"));
    await waitFor(() => expect(ghiNoPhieu).toHaveBeenCalled());
    expect(ghiNoPhieu.mock.calls[0][0].dong[0]).toEqual({ tenMoi: "An Bình", moTa: "Vải", soTien: 14_000_000 });
  });

  it("lệch quá ngưỡng ⇒ khoá nút, báo thiếu; lệch làm tròn ⇒ nói cộng vào nơi lớn nhất", () => {
    moGhiNo();
    go("Số tiền 1", "13000000");
    expect(ketQua()).toContain("Còn thiếu 1.000.000 ₫ so với phiếu.");
    expect(nut("Ghi nợ").disabled).toBe(true);
    go("Số tiền 1", "13970000");
    expect(ketQua()).toContain("Lệch 30.000 ₫ do làm tròn, app tự cộng vào An Bình.");
    expect(nut("Ghi nợ").disabled).toBe(false);
  });

  it("một nơi hai dòng ⇒ khoá; không có ghi chú ⇒ một dòng trống, khoá tới khi điền", () => {
    moGhiNo();
    fireEvent.change(o("Nơi nợ 2"), { target: { value: "ml" } });
    expect(ketQua()).toContain("Một nơi đang có hai dòng");
    expect(nut("Ghi nợ").disabled).toBe(true);
    cleanup();
    moGhiNo({ ghiChu: null });
    expect(screen.getAllByLabelText(/^Số tiền \d/)).toHaveLength(1);
    expect(nut("Ghi nợ").disabled).toBe(true);
  });

  it("'+ Thêm nơi' điền sẵn phần còn thiếu; bỏ dòng được", () => {
    moGhiNo();
    fireEvent.click(nut("Bỏ dòng 3"));
    fireEvent.click(nut("+ Thêm nơi"));
    expect(o("Số tiền 3").value).toBe("12.000.000");
  });

  it("đã trả một phần theo Sổ chi phí ⇒ nói còn phải chia bao nhiêu; thiếu số lượng ⇒ không đơn giá", () => {
    moGhiNo({ canChia: 20_000_000, soLuong: null });
    expect(screen.getByTestId("ghi-no-da-tra-truoc").textContent).toBe(
      "Đã trả 8.000.000 ₫ theo Sổ chi phí, còn phải chia 20.000.000 ₫.",
    );
    expect(document.body.textContent).not.toContain("chiếc ×");
  });

  it("đã trả hết theo Sổ chi phí ⇒ không có ô chia, ghi được với phần chia rỗng", async () => {
    ghiNoPhieu.mockResolvedValue({ ok: true, data: { maPhieu: "#246" } });
    moGhiNo({ canChia: 0 });
    expect(screen.queryByText("Nợ ai, bao nhiêu")).toBeNull();
    expect(ketQua()).toContain("Đã trả hết, không còn phần nào để chia.");
    fireEvent.click(nut("Ghi nợ"));
    await waitFor(() => expect(ghiNoPhieu).toHaveBeenCalledWith({ uuid: "u246", canChia: 0, dong: [] }));
  });

  it("DANH_SACH_DA_DOI ⇒ báo + đóng + tải lại", async () => {
    ghiNoPhieu.mockResolvedValue({ ok: false, error: "Phiếu đã đổi", code: "DANH_SACH_DA_DOI" });
    const dong = vi.fn();
    render(<GhiNoPhieuModal open onOpenChange={dong} phieu={phieuMoi()} noi={NOI} />);
    fireEvent.click(nut("Ghi nợ"));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(toast.error).toHaveBeenCalledWith("Phiếu đã đổi");
    expect(dong).toHaveBeenCalledWith(false);
  });
});

describe("Sửa phần chia", () => {
  const moSua = (id: string) =>
    render(
      <SuaPhanChiaModal
        open
        onOpenChange={() => {}}
        phieu={PHIEU.find((p) => p.id === id)!}
        noi={NOI}
        vanTay="vt"
      />,
    );

  it("chia thiếu được phép, nói rõ phần nằm lại; chia vượt thì khoá", async () => {
    suaPhanChiaPhieu.mockResolvedValue({ ok: true, data: undefined });
    moSua("p230");
    expect(nut("Lưu phần chia").disabled).toBe(true);
    fireEvent.change(o("Nơi nợ 1"), { target: { value: "ml" } });
    go("Số tiền 1", "41000000");
    expect(ketQua()).toContain("Đang thừa 1.000.000 ₫");
    expect(nut("Lưu phần chia").disabled).toBe(true);
    go("Số tiền 1", "25000000");
    expect(ketQua()).toContain('Còn 15.000.000 ₫ sẽ nằm lại "chưa rõ của ai".');
    fireEvent.click(nut("Lưu phần chia"));
    await waitFor(() => expect(suaPhanChiaPhieu).toHaveBeenCalled());
    expect(suaPhanChiaPhieu.mock.calls[0][0]).toEqual({
      phieuNhapId: "p230",
      vanTay: "vt",
      dong: [{ nhaCungCapId: "ml", soTien: 25_000_000 }],
    });
  });

  it("dòng đã có tiền không đổi nơi, không bỏ được", () => {
    moSua("p243");
    expect(nut("Bỏ dòng 4").disabled).toBe(true);
    expect((o("Nơi nợ 4") as unknown as HTMLSelectElement).disabled).toBe(true);
    expect(nut("Bỏ dòng 1").disabled).toBe(false);
  });

  it("phải chia = phần đã chia + phần chưa rõ (phiếu đã trả một phần chưa chia)", () => {
    render(
      <SuaPhanChiaModal
        open
        onOpenChange={() => {}}
        phieu={phieuNcc("9", { tong: 10_000_000, daTra: 4_000_000 })}
        noi={NOI}
        vanTay="vt"
      />,
    );
    expect(screen.getByText("Phải chia").nextElementSibling?.textContent).toBe("6.000.000 ₫");
  });
});

describe("Sửa phần chia: nơi đã có tiền nhận phần 0", () => {
  // Tổng giảm còn 4: An Bình 6 (đã trả rồi hoàn đủ), Cô Lan 4.
  const goc = phieuNcc("7", { tong: 4_000_000, dong: [["ab", 6_000_000], ["cl", 4_000_000]] });
  const daTraVaHoan = { ...goc, dong: goc.dong.map((d) => (d.nhaCungCapId === "ab" ? { ...d, daTra: 6_000_000, daHoan: 6_000_000 } : d)) };
  const HAI_NOI = [{ id: "ab", ten: "Vải An Bình", moTa: "" }, { id: "cl", ten: "May Cô Lan", moTa: "" }];
  const moHop = (phieu = daTraVaHoan) => render(<SuaPhanChiaModal open onOpenChange={() => {}} phieu={phieu} noi={HAI_NOI} vanTay="vt" />);

  it("trả rồi hoàn đủ vẫn là đã có tiền: không bỏ dòng, gõ 0 thì lưu được", async () => {
    suaPhanChiaPhieu.mockResolvedValue({ ok: true, data: undefined });
    moHop();
    expect(ketQua()).toContain("Đang thừa 6.000.000 ₫");
    expect(nut("Bỏ dòng 1").disabled).toBe(true);
    go("Số tiền 1", "0");
    expect(o("Số tiền 1").value).toBe("0");
    fireEvent.click(nut("Lưu phần chia"));
    await waitFor(() => expect(suaPhanChiaPhieu).toHaveBeenCalled());
    expect(suaPhanChiaPhieu.mock.calls[0][0].dong).toEqual([{ nhaCungCapId: "ab", soTien: 0 }, { nhaCungCapId: "cl", soTien: 4_000_000 }]);
  });

  it("nơi chưa có tiền gõ 0 ⇒ khoá; đã trả trước quá tổng ⇒ phải chia 0đ, đưa hết về 0 là lưu được", () => {
    moHop();
    go("Số tiền 1", "0");
    go("Số tiền 2", "0");
    expect(nut("Lưu phần chia").disabled).toBe(true);
    cleanup();
    moHop(phieuNcc("8", { tong: 10_000_000, daTraTruoc: 12_000_000, dong: [["ab", 6_000_000, 6_000_000]] }));
    expect(screen.getByText("Phải chia").nextElementSibling?.textContent).toBe("0 ₫");
    expect(nut("Lưu phần chia").disabled).toBe(true);
    go("Số tiền 1", "0");
    expect(nut("Lưu phần chia").disabled).toBe(false);
  });
});

describe("Sửa tên nhà cung cấp", () => {
  it("trùng nơi khác (bỏ dấu) ⇒ khoá; hợp lệ ⇒ gửi id + tên đã gọn", async () => {
    suaNhaCungCap.mockResolvedValue({ ok: true, data: undefined });
    render(<SuaNhaCungCapModal open onOpenChange={() => {}} noi={NOI[0]} tatCa={NOI} />);
    go("Tên", "an binh");
    expect(nut("Lưu").disabled).toBe(true);
    go("Tên", " Cô Thảo ");
    fireEvent.click(nut("Lưu"));
    await waitFor(() => expect(suaNhaCungCap).toHaveBeenCalledWith({ id: "ha", ten: "Cô Thảo", moTa: "Gia công" }));
  });
});
