// @vitest-environment jsdom
/**
 * Hộp "Trả tiền" (hai lối vào) và "Nhập nợ cũ": xem trước đúng theo lõi chia nợ, khoá nút đúng lúc, gọi action đúng
 * tham số, xử lý gửi lặp / danh sách đã đổi.
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { traTienNhaCungCap, nhapNoCu, toast, refresh } = vi.hoisted(() => ({
  traTienNhaCungCap: vi.fn(),
  nhapNoCu: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, replace: () => {}, push: () => {} }) }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/actions/tach-no-nha-cung-cap", () => ({ traTienNhaCungCap, nhapNoCu }));

import { NhapNoCuModal } from "@/components/tai-chinh/vay-no/nha-cung-cap/nhap-no-cu-modal";
import { TraTienNccModal } from "@/components/tai-chinh/vay-no/nha-cung-cap/tra-tien-ncc-modal";

import { NOI, PHIEU, phieuNcc } from "./mau-nha-cung-cap";

beforeEach(() => {
  for (const f of [traTienNhaCungCap, nhapNoCu, refresh, ...Object.values(toast)]) f.mockReset();
});
afterEach(cleanup);

const DU = { noi: NOI, phieu: PHIEU, vanTay: "van-tay-1", mocM: "2020-01-01" };
const nut = (ten: string | RegExp) => screen.getByRole("button", { name: ten }) as HTMLButtonElement;
const o = (nhan: string) => screen.getByLabelText(nhan) as HTMLInputElement;
const go = (nhan: string, v: string) => fireEvent.change(o(nhan), { target: { value: v } });
const xemTruoc = () => screen.getByTestId("tra-ncc-xem-truoc").textContent ?? "";

const moTra = (noiSan?: string, du = DU) =>
  render(<TraTienNccModal open onOpenChange={() => {}} du={du} noiSan={noiSan} />);

describe("Trả tiền — từ dòng của một nơi", () => {
  it("đã chọn sẵn; phiếu cũ trước; gửi đúng tham số", async () => {
    traTienNhaCungCap.mockResolvedValue({ ok: true, data: { ten: "Thảo", tong: 3_000_000, conNo: 1_000_000 } });
    moTra("ha");
    expect(screen.getByText("Trả tiền cho Thảo")).toBeTruthy();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(nut("Ghi đã trả").disabled).toBe(true);
    go("Trả bao nhiêu", "3000000");
    expect(xemTruoc()).toContain("Sau khi trả còn nợ1.000.000 ₫");
    expect(xemTruoc()).toContain("Quỹ giảm3.000.000 ₫");
    expect(xemTruoc()).toContain("#243: 3.000.000 ₫");
    expect(xemTruoc()).not.toContain("Trả dư");
    expect(xemTruoc()).not.toContain("Lấy từ nợ cũ");
    fireEvent.click(nut("Ghi đã trả"));
    await waitFor(() => expect(traTienNhaCungCap).toHaveBeenCalledTimes(1));
    const arg = traTienNhaCungCap.mock.calls[0][0];
    expect(arg.yeuCauId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(arg).toMatchObject({ vanTay: "van-tay-1", noi: { nhaCungCapId: "ha" }, tong: 3_000_000 });
    expect(arg.ngay).toBeInstanceOf(Date);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Đã trả Thảo 3.000.000 ₫"));
    expect(refresh).toHaveBeenCalled();
  });

  it("trả nhiều hơn số đang ghi ⇒ lấy từ nợ cũ, chưa phải trả dư; vượt cả nợ cũ mới 'Trả dư'", () => {
    moTra("ha");
    go("Trả bao nhiêu", "10000000");
    expect(xemTruoc()).toContain("Lấy từ nợ cũ chưa rõ của ai: 6.000.000 ₫");
    expect(xemTruoc()).toContain("#230: 6.000.000 ₫ (hết phần nơi này)#243: 4.000.000 ₫ (hết phần nơi này)");
    expect(xemTruoc()).not.toContain("Trả dư");
    go("Trả bao nhiêu", "80000000");
    expect(xemTruoc()).toContain("Trả dư6.000.000 ₫");
  });

  it("'Trả hết' điền đúng số đang nợ; nơi chưa có phiếu nào ⇒ khoá + nói lý do", () => {
    moTra("ha");
    fireEvent.click(nut("Trả hết 4.000.000 ₫"));
    expect(o("Trả bao nhiêu").value).toBe("4.000.000");
    cleanup();
    moTra("ha", { ...DU, phieu: [phieuNcc("1", { tong: 5_000_000, dong: [["ml", 5_000_000]] })] });
    go("Trả bao nhiêu", "1000000");
    expect(screen.getByText("Nơi này chưa có phiếu nào")).toBeTruthy();
    expect(nut("Ghi đã trả").disabled).toBe(true);
  });

  it("nơi đang trả dư ở phiếu cũ ⇒ số sau khi trả tính ròng", () => {
    const phieu = [
      phieuNcc("1", { tong: 10_000_000, dong: [["ha", 10_000_000, 15_000_000]] }),
      phieuNcc("2", { ngay: "2026-12-10", tong: 10_000_000, dong: [["ha", 10_000_000]] }),
    ];
    moTra("ha", { ...DU, phieu });
    go("Trả bao nhiêu", "8000000");
    expect(xemTruoc()).toContain("Trả dư3.000.000 ₫");
    expect(xemTruoc()).not.toContain("Sau khi trả còn nợ");
    go("Trả bao nhiêu", "2000000");
    expect(xemTruoc()).toContain("Sau khi trả còn nợ3.000.000 ₫");
  });

  it("trang tải lại lúc hộp đang mở (kể cả mở từ nút + Ghi) ⇒ giữ số và vân tay lúc mở; đóng rồi mở lại thì lấy bộ mới", async () => {
    traTienNhaCungCap.mockResolvedValue({ ok: false, error: "Danh sách đã đổi", code: "DANH_SACH_DA_DOI" });
    const moi = { ...DU, vanTay: "van-tay-2", phieu: [phieuNcc("1", { tong: 9_000_000, dong: [["ha", 9_000_000]] })] };
    const hop = (open: boolean, du: typeof DU) => <TraTienNccModal open={open} onOpenChange={() => {}} du={du} noiSan="ha" />;
    const r = render(hop(true, DU));
    r.rerender(hop(true, moi));
    expect(nut("Trả hết 4.000.000 ₫")).toBeTruthy();
    go("Trả bao nhiêu", "1000000");
    fireEvent.click(nut("Ghi đã trả"));
    await waitFor(() => expect(traTienNhaCungCap).toHaveBeenCalled());
    expect(traTienNhaCungCap.mock.calls[0][0]).toMatchObject({ vanTay: "van-tay-1" });
    r.rerender(hop(false, moi));
    r.rerender(hop(true, moi));
    expect(nut("Trả hết 9.000.000 ₫")).toBeTruthy();
  });

  it("phiếu đã huỷ không nhận tiền", () => {
    moTra("ml", { ...DU, phieu: [phieuNcc("h", { tong: 9_000_000, daHuy: true, dong: [["ml", 9_000_000]] }), ...PHIEU] });
    go("Trả bao nhiêu", "1000000");
    expect(xemTruoc()).toContain("#243");
    expect(xemTruoc()).not.toContain("#h");
  });

  it("DA_GHI_ROI ⇒ 'đã ghi rồi'; DANH_SACH_DA_DOI ⇒ tải lại; lỗi gắn ô ⇒ hiện tại ô", async () => {
    traTienNhaCungCap.mockResolvedValueOnce({ ok: false, error: "Ngày trả sai", field: "ngay" });
    moTra("ha");
    go("Trả bao nhiêu", "1000000");
    fireEvent.click(nut("Ghi đã trả"));
    await waitFor(() => expect(screen.getByText("Ngày trả sai")).toBeTruthy());
    expect(toast.error).not.toHaveBeenCalled();

    traTienNhaCungCap.mockResolvedValueOnce({
      ok: true,
      code: "DA_GHI_ROI",
      data: { ten: "Thảo", tong: 1_000_000, conNo: 0 },
    });
    fireEvent.click(nut("Ghi đã trả"));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith(expect.stringContaining("đã được ghi rồi")));
    expect(toast.success).not.toHaveBeenCalled();

    cleanup();
    refresh.mockReset();
    traTienNhaCungCap.mockResolvedValueOnce({ ok: false, error: "Danh sách đã đổi", code: "DANH_SACH_DA_DOI" });
    moTra("ha");
    go("Trả bao nhiêu", "1000000");
    fireEvent.click(nut("Ghi đã trả"));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(toast.error).toHaveBeenCalledWith("Danh sách đã đổi");
  });
});

describe("Trả tiền — từ nút tổng", () => {
  it("chọn nơi trước; còn nợ cũ ⇒ có thêm 'Nơi khác…'; gõ trùng tên nơi đã có ⇒ gửi đúng id", async () => {
    traTienNhaCungCap.mockResolvedValue({ ok: true, data: { ten: "An Bình", tong: 1, conNo: 0 } });
    moTra();
    expect(screen.getAllByRole("radio")).toHaveLength(5);
    expect(screen.queryByLabelText("Trả bao nhiêu")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /Nơi khác/ }));
    go("Tên nơi nhận tiền", "an binh");
    go("Trả bao nhiêu", "1000000");
    fireEvent.click(nut("Ghi đã trả"));
    await waitFor(() => expect(traTienNhaCungCap).toHaveBeenCalled());
    expect(traTienNhaCungCap.mock.calls[0][0].noi).toEqual({ nhaCungCapId: "ml" });
  });

  it("chưa có nơi nào ⇒ vẫn trả được qua 'Nơi khác…' với tên mới", async () => {
    traTienNhaCungCap.mockResolvedValue({ ok: true, data: { ten: "Cô Tư", tong: 2_000_000, conNo: 0 } });
    moTra(undefined, { ...DU, noi: [], phieu: [phieuNcc("1", { tong: 5_000_000 })] });
    fireEvent.click(screen.getByRole("radio", { name: /Nơi khác/ }));
    go("Tên nơi nhận tiền", "Cô Tư");
    go("Trả bao nhiêu", "2000000");
    expect(xemTruoc()).toContain("Lấy từ nợ cũ chưa rõ của ai: 2.000.000 ₫");
    fireEvent.click(nut("Ghi đã trả"));
    await waitFor(() => expect(traTienNhaCungCap).toHaveBeenCalled());
    expect(traTienNhaCungCap.mock.calls[0][0].noi).toEqual({ tenMoi: "Cô Tư" });
  });

  it("không còn nợ cũ ⇒ chỉ các nơi đang nợ, không 'Nơi khác…'", () => {
    moTra(undefined, {
      ...DU,
      phieu: [phieuNcc("1", { tong: 5_000_000, dong: [["ml", 2_000_000], ["ha", 3_000_000]] })],
    });
    expect(screen.getAllByRole("radio").map((r) => (r as HTMLInputElement).value)).toEqual(["ha", "ml"]);
  });

  it("vượt trần 2 tỷ ⇒ báo đỏ + khoá", () => {
    moTra("ha");
    go("Trả bao nhiêu", "3000000000");
    expect(screen.getByTestId("loi-vuot-tran-tien")).toBeTruthy();
    expect(nut("Ghi đã trả").disabled).toBe(true);
  });
});

describe("Nhập nợ cũ", () => {
  const moNoCu = (noi = NOI, phieu = PHIEU) =>
    render(<NhapNoCuModal open onOpenChange={() => {}} noi={noi} phieu={phieu} vanTay="vt" />);
  const ketQua = () => screen.getByTestId("ket-qua-kiem").textContent ?? "";

  it("chỉ gửi nơi đã hỏi; còn thiếu thì nói còn bao nhiêu chưa rõ", async () => {
    nhapNoCu.mockResolvedValue({ ok: true, data: { daTach: 1, conLai: 1 } });
    moNoCu();
    expect(nut("Lưu").disabled).toBe(true);
    go("Số nợ An Bình nói", "39000000");
    expect(ketQua()).toContain("Còn 40.000.000 ₫ chưa rõ của ai");
    fireEvent.click(nut("Lưu"));
    await waitFor(() => expect(nhapNoCu).toHaveBeenCalled());
    expect(nhapNoCu.mock.calls[0][0]).toEqual({ vanTay: "vt", muc: [{ nhaCungCapId: "ml", conNo: 39_000_000 }] });
  });

  it("thấp hơn số đang ghi (kể cả khai 0) và vượt nợ cũ ⇒ khoá kèm lý do", () => {
    moNoCu();
    go("Số nợ Thảo nói", "0");
    expect(o("Số nợ Thảo nói").value).toBe("0");
    expect(ketQua()).toContain("Thảo: thấp hơn số app đang ghi");
    expect(nut("Lưu").disabled).toBe(true);
    go("Số nợ Thảo nói", "75000000");
    expect(ketQua()).toContain("Nhiều hơn app 1.000.000 ₫");
    expect(nut("Lưu").disabled).toBe(true);
    go("Số nợ Thảo nói", "74000000");
    expect(ketQua()).toContain("Khớp hết nợ cũ");
    expect(nut("Lưu").disabled).toBe(false);
  });

  it("danh bạ rỗng ⇒ có sẵn một dòng nơi mới, thêm được nhiều nơi", async () => {
    nhapNoCu.mockResolvedValue({ ok: true, data: { daTach: 2, conLai: 0 } });
    moNoCu([], [phieuNcc("1", { tong: 9_000_000 })]);
    go("Tên nơi mới 1", "Cô Tư");
    go("Số nợ nơi mới 1 nói", "4000000");
    fireEvent.click(nut("+ Thêm nơi"));
    go("Số nợ nơi mới 2 nói", "5000000");
    expect(ketQua()).toContain("Còn dòng chưa có tên nơi");
    go("Tên nơi mới 2", "co tu");
    expect(ketQua()).toContain("trùng nơi đã có");
    go("Tên nơi mới 2", "Chú Ba");
    fireEvent.click(nut("Lưu"));
    await waitFor(() => expect(nhapNoCu).toHaveBeenCalled());
    expect(nhapNoCu.mock.calls[0][0].muc).toEqual([
      { tenMoi: "Cô Tư", conNo: 4_000_000 },
      { tenMoi: "Chú Ba", conNo: 5_000_000 },
    ]);
  });
});
