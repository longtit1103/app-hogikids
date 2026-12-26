// @vitest-environment jsdom
/**
 * Khối "Nhà cung cấp": tổng còn nợ + một nút "Trả tiền", phiếu mới chờ ghi, mỗi nơi đúng một nút, nợ cũ chưa rõ của
 * ai, khối gập theo phiếu; chỉ xem khi thiếu quyền hoặc chưa bật theo dõi nợ.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/actions/phieu-nhap-no", () => ({ xoaPhieu: vi.fn() }));
const hanhDong = vi.hoisted(() => ({
  ghiNoPhieu: vi.fn(),
  traTienNhaCungCap: vi.fn(),
  nhapNoCu: vi.fn(),
  suaPhanChiaPhieu: vi.fn(),
  suaNhaCungCap: vi.fn(),
}));
vi.mock("@/lib/actions/tach-no-nha-cung-cap", () => hanhDong);

import { KhoiNhaCungCap } from "@/components/tai-chinh/vay-no/khoi-nha-cung-cap";

import { duLieuNcc, HOM_NAY_NCC, PHIEU, phieuMoi, phieuNcc } from "./mau-nha-cung-cap";

afterEach(cleanup);

function dung(p: Partial<Parameters<typeof KhoiNhaCungCap>[0]> = {}) {
  return render(
    <KhoiNhaCungCap
      phieu={PHIEU}
      vanTay="vt"
      mocM="2026-10-15"
      nhaCungCap={duLieuNcc()}
      quyen={{ suaSoQuy: true }}
      daBat
      homNay={HOM_NAY_NCC}
      {...p}
    />,
  );
}
const nut = (ten: string | RegExp) => screen.queryByRole("button", { name: ten });
const cacDong = () => screen.getAllByTestId("ncc-dong-noi");

describe("tổng và danh sách đang nợ ai", () => {
  it("tổng = Σ phần còn nợ > 0; nơi nợ nhiều đứng trước; mỗi dòng đúng một nút Trả tiền", () => {
    dung();
    expect(screen.getByTestId("ncc-tong-no").textContent).toBe("88.000.000 ₫");
    expect(cacDong().map((d) => d.textContent)).toEqual([
      expect.stringContaining("An Bình"),
      expect.stringContaining("Thảo"),
      expect.stringContaining("Sáu Cò"),
      expect.stringContaining("Phụ liệu"),
    ]);
    expect(cacDong()[1].textContent).toContain("4.000.000 ₫");
    expect(cacDong()[1].textContent).toContain("Gia công · 1 phiếu");
    for (const d of cacDong()) expect(within(d).getAllByRole("button", { name: /^Trả tiền cho/ })).toHaveLength(1);
    const noCu = screen.getByTestId("ncc-no-cu");
    expect(noCu.textContent).toContain("70.000.000 ₫");
    expect(within(noCu).getByRole("button", { name: "Nhập số" })).toBeTruthy();
  });

  it("bấm tên ⇒ xổ nợ theo phiếu + các lần đã trả + Sửa tên", () => {
    dung();
    const thao = cacDong()[1];
    expect(within(thao).queryByText("Các lần đã trả")).toBeNull();
    fireEvent.click(within(thao).getByRole("button", { name: /^Thảo/ }));
    expect(thao.textContent).toContain("#243 · 22/12còn 4.000.000 ₫ / 6.000.000 ₫");
    expect(thao.textContent).toContain("23/122.000.000 ₫");
    expect(within(thao).getByRole("button", { name: "Sửa tên Thảo" })).toBeTruthy();
  });

  it("nơi đã trả hết / trả dư ghi bằng chữ; không còn nợ cũ ⇒ không có dòng nợ cũ", () => {
    dung({
      phieu: [phieuNcc("1", { tong: 5_000_000, dong: [["ml", 2_000_000, 2_000_000], ["ha", 3_000_000, 3_500_000]] })],
    });
    expect(cacDong().find((d) => d.textContent?.includes("An Bình"))?.textContent).toContain("Hết nợ");
    expect(cacDong().find((d) => d.textContent?.includes("Thảo"))?.textContent).toContain("Trả dư 500.000 ₫");
    expect(screen.queryByTestId("ncc-no-cu")).toBeNull();
  });
});

describe("phiếu mới từ Pancake", () => {
  it("một dòng một nút Ghi nợ; số lượng null ⇒ không hiện số chiếc; rỗng ⇒ ẩn mục", () => {
    dung();
    expect(screen.getByTestId("ncc-phieu-moi").textContent).toContain("#246 · 25/12 · 200 chiếc · 28.000.000 ₫");
    expect(nut("Ghi nợ phiếu #246")).toBeTruthy();
    cleanup();
    dung({ nhaCungCap: duLieuNcc({ phieuMoi: [phieuMoi({ soLuong: null })] }) });
    expect(screen.getByTestId("ncc-phieu-moi").textContent).not.toContain("chiếc");
    cleanup();
    dung({ nhaCungCap: duLieuNcc({ phieuMoi: [] }) });
    expect(screen.queryByTestId("ncc-phieu-moi")).toBeNull();
  });
});

describe("cổng quyền và ngày mở sổ", () => {
  it("thiếu quyền sửa ⇒ xem được số, không một nút ghi nào", () => {
    dung({ quyen: { suaSoQuy: false } });
    for (const ten of [/Trả tiền/, /Ghi nợ/, "Nhập số", /Sửa phần chia/, /Xoá/]) expect(nut(ten)).toBeNull();
    expect(screen.getByTestId("ncc-tong-no").textContent).toBe("88.000.000 ₫");
    expect(cacDong()).toHaveLength(4);
  });

  it("chưa bật ⇒ chỉ xem theo phiếu (mở sẵn), không nút ghi nợ / trả tiền", () => {
    dung({ daBat: false, mocM: null, nhaCungCap: duLieuNcc({ phieuMoi: [] }) });
    expect(screen.queryByTestId("ncc-dang-no")).toBeNull();
    expect(nut("Trả tiền")).toBeNull();
    expect(nut(/Sửa phần chia/)).toBeNull();
    expect((screen.getByText(/Xem theo phiếu nhập/).closest("details") as HTMLDetailsElement).open).toBe(true);
  });

  it("hết nợ ⇒ nút Trả tiền tổng bị khoá", () => {
    dung({ phieu: [phieuNcc("1", { tong: 5_000_000, daTra: 5_000_000 })] });
    expect((nut("Trả tiền") as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("xem theo phiếu nhập", () => {
  const phieu = [
    phieuNcc("101", { tong: 10_000_000, daTraTruoc: 2_000_000, daTra: 3_000_000 }),
    phieuNcc("102", { tong: 5_000_000, daTra: 5_000_000 }),
    phieuNcc("103", { tong: 4_000_000, daTra: 4_500_000 }),
    phieuNcc("104", { tong: 6_000_000, daTra: 6_000_000, daHuy: true }),
    phieuNcc("105", { tong: 7_000_000, ngay: "2026-12-15" }),
  ];

  it("ẩn phiếu đã trả đủ, giữ trả thừa / cần thu hồi / đã trả trước / tuổi nợ, mới nhất trước", () => {
    dung({ phieu });
    const dong = screen.getAllByTestId("phieu-no-dong").map((d) => d.textContent ?? "");
    expect(dong.map((d) => d.slice(0, 4))).toEqual(["#105", "#104", "#103", "#101"]);
    expect(dong[0]).toContain("tuổi nợ 10 ngày");
    expect(dong[1]).toContain("Cần thu hồi 6.000.000");
    expect(dong[2]).toContain("Trả thừa 500.000");
    expect(dong[3]).toContain("đã trả 5.000.000 ₫ (trước 2.000.000 ₫)");
    expect(screen.getByText("1 phiếu đã trả đủ (ẩn).")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Chi phí nhập hàng từ Pancake/ }).getAttribute("href")).toBe(
      "/tai-chinh/chi-phi-nhap-hang",
    );
  });

  it("Xoá chỉ ở phiếu chưa có dòng tiền; Sửa phần chia không có ở phiếu huỷ", () => {
    dung({ phieu });
    expect(nut("Xoá phiếu #105")).toBeTruthy();
    expect(nut("Xoá phiếu #101")).toBeNull();
    expect(nut("Sửa phần chia phiếu #105")).toBeTruthy();
    expect(nut("Sửa phần chia phiếu #104")).toBeNull();
  });

  it("phiếu đã chia hiện từng phần; phiếu chưa chia hiện 'Chưa rõ của ai'", () => {
    dung();
    const [p243, p236] = screen.getAllByTestId("phieu-no-dong");
    expect(p243.textContent).toContain("An Bình 9.000.000 ₫");
    expect(p243.textContent).not.toContain("Chưa rõ của ai");
    expect(p236.textContent).toContain("Chưa rõ của ai 30.000.000 ₫");
  });
});

const NOI_GIA = [
  { id: "ab", ten: "Vải An Bình", moTa: "Vải" },
  { id: "cl", ten: "May Cô Lan", moTa: "Gia công" },
];
const M = 1_000_000;

describe("phiếu đang chia thừa", () => {
  // Pancake giảm tổng 28 → 14 sau khi đã trả An Bình 14: phiếu "trả đủ" mà Cô Lan vẫn ghi còn 14.
  const phieu = [phieuNcc("230", { tong: 14 * M, dong: [["ab", 14 * M, 14 * M], ["cl", 14 * M]] })];
  const CAU = "Phiếu #230 đang chia thừa 14.000.000 ₫, sửa phần chia trước khi trả";
  const nhaCungCap = duLieuNcc({ noi: NOI_GIA, phieuMoi: [], lanTra: [] });

  it("báo ở đầu khối kèm đường tới Sửa phần chia, và ở dòng phiếu; phiếu trả đủ mà chia lệch không bị ẩn", () => {
    dung({ phieu, nhaCungCap });
    const nhac = screen.getByTestId("ncc-chia-thua");
    expect(nhac.textContent).toContain(CAU);
    expect(screen.getByTestId("phieu-no-dong").textContent).toContain(CAU);
    expect(screen.queryByText(/phiếu đã trả đủ \(ẩn\)/)).toBeNull();
    fireEvent.click(within(nhac).getByRole("button", { name: /Sửa phần chia/ }));
    expect(screen.getByRole("dialog").textContent).toContain("Sửa phần chia phiếu #230");
  });

  it("hộp Trả tiền của nơi có phần trong phiếu đó khoá nút, nói cùng câu", () => {
    dung({ phieu, nhaCungCap });
    fireEvent.click(nut("Trả tiền cho May Cô Lan")!);
    fireEvent.change(screen.getByLabelText("Trả bao nhiêu"), { target: { value: "1000000" } });
    expect(screen.getByRole("dialog").textContent).toContain(CAU);
    expect((nut("Ghi đã trả") as HTMLButtonElement).disabled).toBe(true);
  });

  it("chỉ xem ⇒ vẫn thấy câu báo, không có nút", () => {
    dung({ phieu, nhaCungCap, quyen: { suaSoQuy: false } });
    expect(within(screen.getByTestId("ncc-chia-thua")).queryByRole("button")).toBeNull();
  });

  it("phiếu trả đủ mà trong phiếu nơi dư nơi thiếu ⇒ vẫn hiện, không báo chia thừa", () => {
    dung({ nhaCungCap, phieu: [phieuNcc("1", { tong: 10 * M, dong: [["ab", 6 * M, 10 * M], ["cl", 4 * M]] })] });
    expect(screen.getAllByTestId("phieu-no-dong")).toHaveLength(1);
    expect(screen.queryByTestId("ncc-chia-thua")).toBeNull();
  });
});

describe("trả dư và nợ cũ chưa rõ của ai", () => {
  const nhaCungCap = duLieuNcc({ noi: NOI_GIA, phieuMoi: [], lanTra: [] });

  it("cùng phiếu nơi này trả dư, nơi kia còn nợ ⇒ tổng là số còn phải trả, nút Trả tiền mở", () => {
    dung({ nhaCungCap, phieu: [phieuNcc("1", { tong: 10 * M, dong: [["ab", 6 * M, 10 * M], ["cl", 4 * M]] })] });
    expect(screen.getByTestId("ncc-tong-no").textContent).toBe("4.000.000 ₫");
    expect((nut("Trả tiền") as HTMLButtonElement).disabled).toBe(false);
  });

  it("nơi trả dư ở phiếu cũ, còn nợ phiếu mới: tổng ròng; bù vừa hết ⇒ khoá nút, cả hai phiếu coi là xong", () => {
    const cu = phieuNcc("1", { tong: 10 * M, dong: [["ab", 10 * M, 12 * M]] });
    dung({ nhaCungCap, phieu: [cu, phieuNcc("2", { tong: 10 * M, dong: [["ab", 10 * M]] })] });
    expect(screen.getByTestId("ncc-tong-no").textContent).toBe("8.000.000 ₫");
    expect(screen.getAllByTestId("phieu-no-dong")).toHaveLength(2);
    cleanup();
    dung({ nhaCungCap, phieu: [cu, phieuNcc("2", { tong: 2 * M, dong: [["ab", 2 * M]] })] });
    expect(screen.getByTestId("ncc-tong-no").textContent).toBe("0 ₫");
    expect((nut("Trả tiền") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryAllByTestId("phieu-no-dong")).toHaveLength(0);
    expect(screen.getByText("2 phiếu đã trả đủ (ẩn).")).toBeTruthy();
  });

  it("nợ cũ chỉ tính phần còn giao được (khớp hộp Nhập nợ cũ); phần đã trả chưa rõ cho ai nói riêng", () => {
    dung({ nhaCungCap, phieu: [phieuNcc("H", { tong: 20 * M, daTra: 10 * M, daHuy: true }), phieuNcc("N", { tong: 8 * M })] });
    const noCu = screen.getByTestId("ncc-no-cu");
    expect(noCu.textContent).toContain("8.000.000 ₫");
    expect(screen.getByTestId("ncc-tra-chua-ten").textContent).toContain("10.000.000 ₫");
    fireEvent.click(within(noCu).getByRole("button", { name: "Nhập số" }));
    expect(screen.getByRole("dialog").textContent).toContain("Nợ cũ chưa rõ của ai: 8.000.000 ₫");
  });
});

describe("dữ liệu đổi trong lúc hộp thoại đang mở", () => {
  const nhaCungCap = duLieuNcc({ noi: NOI_GIA, phieuMoi: [], lanTra: [] });
  const cu = [phieuNcc("9", { tong: 20 * M, dong: [["ab", 10 * M]] })];
  const moi = [phieuNcc("9", { tong: 20 * M, dong: [["cl", 20 * M]] })];
  const veLai = (r: ReturnType<typeof dung>) =>
    r.rerender(
      <KhoiNhaCungCap phieu={moi} vanTay="vt-moi" mocM="2020-01-01" nhaCungCap={nhaCungCap} quyen={{ suaSoQuy: true }} daBat homNay={HOM_NAY_NCC} />,
    );
  const TU_CHOI = { ok: false, error: "Danh sách đã đổi", code: "DANH_SACH_DA_DOI" };

  it.each([
    ["Sửa phần chia phiếu #9", "Lưu phần chia", hanhDong.suaPhanChiaPhieu, () => {}],
    ["Trả tiền cho Vải An Bình", "Ghi đã trả", hanhDong.traTienNhaCungCap, () => fireEvent.change(screen.getByLabelText("Trả bao nhiêu"), { target: { value: "1000000" } })],
    ["Nhập số", "Lưu", hanhDong.nhapNoCu, () => fireEvent.change(screen.getByLabelText("Số nợ Vải An Bình nói"), { target: { value: "15000000" } })],
  ] as const)("%s: gửi vân tay lúc mở hộp, cùng bộ với dữ liệu đang hiện", async (moHop, nutGui, goi, dien) => {
    goi.mockReset().mockResolvedValue(TU_CHOI);
    const r = dung({ phieu: cu, vanTay: "vt-cu", mocM: "2020-01-01", nhaCungCap });
    fireEvent.click(nut(moHop)!);
    veLai(r);
    dien();
    fireEvent.click(nut(nutGui)!);
    await waitFor(() => expect(goi).toHaveBeenCalledTimes(1));
    expect(goi.mock.calls[0][0]).toMatchObject({ vanTay: "vt-cu" });
  });
});
