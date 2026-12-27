// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/finance/cash-movement-form-modal", () => ({
  CashMovementFormModal: ({ open, row, choPhepLoaiSoQuy }: { open: boolean; row?: { id: string }; choPhepLoaiSoQuy: boolean }) =>
    open ? (
      <div data-testid="modal-sua" data-loai-so-quy={String(choPhepLoaiSoQuy)}>
        {row?.id}
      </div>
    ) : null,
}));
vi.mock("@/components/finance/cash-movement-delete-dialog", () => ({
  CashMovementDeleteDialog: ({ row }: { row: { id: string } | null }) =>
    row ? <div data-testid="hop-xoa">{row.id}</div> : null,
}));
vi.mock("@/components/finance/so-quy-xuat-excel-button", () => ({
  SoQuyXuatExcelButton: ({ ky }: { ky: string }) => <a href={`/xuat/${ky}`}>Xuất Excel</a>,
}));
// Menu thật của Base UI cần trình duyệt; thay bằng bản luôn mở để kiểm đúng mục nào được vẽ.
vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children, ...p }: { children: React.ReactNode }) => <button {...p}>{children}</button>,
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuItem: ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  ),
}));

import { NguCanhGhiNhanh } from "@/components/tai-chinh/ghi-nhanh-ngu-canh";
import { SoQuyGop, type SoQuyGopProps } from "@/components/tai-chinh/tien-quy/so-quy-gop";
import { thaoTacDong } from "@/components/tai-chinh/tien-quy/thao-tac-dong";
import type { CashMovementRow, CashMovementRowCoBan } from "@/lib/cash-movements/cash-movement-queries";
import type { DongSoQuy } from "@/lib/so-quy/dong-chay-so-quy-types";

afterEach(cleanup);

const QUYEN_CHU = { suaDongTien: true, suaSoQuy: true, laChuShop: true, xuatDuLieu: true };
const FORM_SUA = { loans: [], soTietKiem: [], d0: new Date("2026-01-01T00:00:00+07:00"), noPhaiTra: null };

function dong(i: number, ngay: string, over: Partial<DongSoQuy> = {}): DongSoQuy {
  return {
    key: `CHI_PHI:${i}`,
    ngay: new Date(`${ngay}T10:00:00+07:00`),
    nguon: "CHI_PHI",
    dienGiai: `Khoản chi ${i}`,
    thu: 0,
    chi: 1000 + i,
    soDu: 100_000 - i,
    ...over,
  };
}

function ghiTay(id: string, kind: CashMovementRow["kind"], over: Partial<CashMovementRow> = {}): CashMovementRow {
  return {
    id,
    date: new Date("2026-12-05T10:00:00+07:00"),
    kind,
    amount: 5_000_000,
    description: `Ghi tay ${id}`,
    loanId: null,
    loanName: null,
    savingsId: null,
    savingsName: null,
    cardId: null,
    phieuNhapId: null,
    viAdsId: null,
    nhaCungCapId: null,
    tenHoSoNo: null,
    ...over,
  };
}

function dongGhiTay(row: CashMovementRow): DongSoQuy {
  return {
    key: `GHI_TAY:${row.id}`,
    ngay: row.date,
    nguon: "GHI_TAY",
    dienGiai: row.description,
    thu: 5_000_000,
    chi: 0,
    soDu: 150_000_000,
  };
}

function dung(over: Partial<SoQuyGopProps> = {}, moForm = vi.fn()) {
  const props: SoQuyGopProps = {
    dong: [],
    ghiTay: [],
    homNay: "2026-12-15",
    dauKy: { nhan: "01/12", so: 162_300_000 },
    lechDoiChieu: null,
    thongBao: null,
    quyen: QUYEN_CHU,
    formSua: FORM_SUA,
    kyXuat: "2026-12",
    ...over,
  };
  render(
    <NguCanhGhiNhanh.Provider value={{ moForm, duocMo: () => true }}>
      <SoQuyGop {...props} />
    </NguCanhGhiNhanh.Provider>,
  );
  return moForm;
}

describe("SoQuyGop", () => {
  it("có cột số dư ⇒ nói rõ mỗi ngày cộng tiền vào rồi mới trừ tiền ra; không cột số dư ⇒ không câu này", () => {
    dung();
    expect(screen.getByTestId("so-quy-ghi-chu-thu-tu").textContent).toBe("Số dư sau dòng: mỗi ngày cộng hết tiền vào rồi mới trừ tiền ra.");
    cleanup();
    dung({ dong: null, dauKy: null, kyXuat: null });
    expect(screen.queryByTestId("so-quy-ghi-chu-thu-tu")).toBeNull();
  });

  it("hơn 20 dòng thì phân trang, trang 2 còn phần dư", () => {
    const nhieu = Array.from({ length: 23 }, (_, i) => dong(i + 1, "2026-12-10"));
    dung({ dong: nhieu });
    expect(screen.getAllByTestId("so-quy-dong-chay-row")).toHaveLength(20);
    fireEvent.click(screen.getByRole("button", { name: /Sau/ }));
    expect(screen.getAllByTestId("so-quy-dong-chay-row")).toHaveLength(3);
    expect(screen.getByText("Trang 2/2")).toBeTruthy();
  });

  it("chân bảng nói số dư đầu tháng", () => {
    dung({ dong: [dong(1, "2026-12-10")] });
    expect(screen.getByText(/Số dư đầu tháng 01\/12:/).textContent).toContain("162.300.000");
  });

  it("dòng chạy lệch thẻ Quỹ thì hiện cảnh báo đỏ", () => {
    dung({ dong: [dong(1, "2026-12-10")], lechDoiChieu: { cuoiKyThe: 100, cuoiKyTuDong: 90 } });
    expect(screen.getByTestId("so-quy-dong-chay-lech")).toBeTruthy();
  });

  it("lọc không ra dòng nào thì có câu rỗng riêng", () => {
    dung({ dong: [dong(1, "2026-12-10")] });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "không-có-gì-như-thế" } });
    expect(screen.getByText("Không có dòng nào khớp")).toBeTruthy();
    expect(screen.getByText("Thử bỏ bớt bộ lọc hoặc đổi từ khoá tìm.")).toBeTruthy();
  });

  it("không lọc mà rỗng thì nói không có phát sinh", () => {
    dung({ dong: [] });
    expect(screen.getByText("Không có phát sinh trong tháng")).toBeTruthy();
  });

  it("dòng tương lai tách riêng nhóm 'Đã ghi trước'", () => {
    dung({ dong: [dong(1, "2026-12-10"), dong(2, "2026-12-28")] });
    expect(screen.getByText(/Đã ghi trước — chưa tới ngày \(1\)/)).toBeTruthy();
  });

  it("ADS_TOPUP nạp bằng thẻ không đi qua quỹ: ra nhóm riêng, vẫn sửa/xoá được", () => {
    const adsThe = ghiTay("ads1", "ADS_TOPUP", { cardId: "the1" });
    dung({
      dong: [],
      ghiTay: [adsThe],
      formSua: { ...FORM_SUA, noPhaiTra: {} as never }, // chỉ cần khác null: nợ phải trả đã bật
    });
    expect(screen.queryAllByTestId("so-quy-dong-chay-row")).toHaveLength(0);
    const nhom = screen.getByText(/Khoản ghi tay không đi qua quỹ \(1\)/).closest("details")!;
    const hang = within(nhom).getByTestId("so-quy-khong-qua-quy-row");
    expect(within(hang).getByRole("button", { name: "Sửa" })).toBeTruthy();
    expect(within(hang).getByRole("button", { name: "Xoá" })).toBeTruthy();
  });

  it("bấm Sửa mở modal đúng dòng, Xoá mở hộp xoá", () => {
    const r = ghiTay("gt1", "CAPITAL_IN");
    dung({ dong: [dongGhiTay(r)], ghiTay: [r] });
    fireEvent.click(screen.getByRole("button", { name: "Sửa" }));
    expect(screen.getByTestId("modal-sua").textContent).toBe("gt1");
    fireEvent.click(screen.getByRole("button", { name: "Xoá" }));
    expect(screen.getByTestId("hop-xoa").textContent).toBe("gt1");
  });

  it("form SỬA nhận cờ loại gắn khoản vay / sổ tiết kiệm đúng theo quyền sửa Sổ quỹ", () => {
    const r = ghiTay("gt1", "CAPITAL_IN");
    for (const suaSoQuy of [false, true]) {
      dung({ dong: [dongGhiTay(r)], ghiTay: [r], quyen: { ...QUYEN_CHU, suaSoQuy } });
      fireEvent.click(screen.getByRole("button", { name: "Sửa" }));
      expect(screen.getByTestId("modal-sua").getAttribute("data-loai-so-quy")).toBe(String(suaSoQuy));
      cleanup();
    }
  });

  it("thiếu quyền sửa dòng tiền thì không có menu thao tác", () => {
    const r = ghiTay("gt1", "CAPITAL_IN");
    dung({ dong: [dongGhiTay(r)], ghiTay: [r], quyen: { ...QUYEN_CHU, suaDongTien: false } });
    expect(screen.queryByRole("button", { name: "Sửa" })).toBeNull();
  });

  it("nút '+ Ghi khoản tiền' mở form tiền VÀO", () => {
    const moForm = dung({ dong: [] });
    fireEvent.click(screen.getByRole("button", { name: "+ Ghi khoản tiền" }));
    expect(moForm).toHaveBeenCalledWith({ loai: "tien", chieu: "VAO" });
  });

  it("chỉ có dòng ghi tay cơ bản (không số dư): hiện danh sách, không cột số dư", () => {
    const co_ban: CashMovementRowCoBan = {
      id: "cb1",
      date: new Date("2026-12-05T10:00:00+07:00"),
      kind: "CAPITAL_IN",
      amount: 7_000_000,
      description: "Góp vốn",
    };
    dung({ dong: null, ghiTay: [co_ban], dauKy: null, kyXuat: null });
    expect(screen.getAllByTestId("so-quy-dong-chay-row")).toHaveLength(1);
    expect(screen.queryByText(/Số dư đầu tháng/)).toBeNull();
    expect(screen.queryByText("Xuất Excel")).toBeNull();
  });

  it("thông báo chưa mở sổ thay cho bảng", () => {
    dung({ dong: [], thongBao: "Chưa mở sổ quỹ." });
    expect(screen.getByText("Chưa mở sổ quỹ.")).toBeTruthy();
    expect(screen.queryByText("Không có phát sinh trong tháng")).toBeNull();
  });
});

describe("thaoTacDong — luật dòng ghi tay", () => {
  const q = { suaDongTien: true, suaSoQuy: true, laChuShop: false, noPhaiTraCoSan: true };

  it("điều chỉnh mở sổ nợ: chỉ chủ shop, chỉ sửa", () => {
    expect(thaoTacDong({ kind: "CUTOVER_ADJ_IN" }, q)).toMatchObject({ sua: false, xoa: false });
    const chu = thaoTacDong({ kind: "CUTOVER_ADJ_OUT" }, { ...q, laChuShop: true });
    expect(chu.sua).toBe(true);
    expect(chu.xoa).toBe(false);
    expect(chu.lyDo).toBeTruthy();
  });

  it("lãi nhập gốc do duyệt kỳ sinh: không sửa không xoá", () => {
    expect(thaoTacDong({ kind: "LAI_NHAP_GOC" }, { ...q, laChuShop: true })).toMatchObject({ sua: false, xoa: false });
  });

  it("loại nợ phải trả cần so-quy:sua và đã bật nợ phải trả", () => {
    expect(thaoTacDong({ kind: "ADS_TOPUP" }, q).sua).toBe(true);
    expect(thaoTacDong({ kind: "ADS_TOPUP" }, { ...q, noPhaiTraCoSan: false }).sua).toBe(false);
    expect(thaoTacDong({ kind: "CARD_PAY" }, { ...q, suaSoQuy: false }).sua).toBe(false);
  });

  it("dòng gắn khoản vay cần so-quy:sua; dòng thường chỉ cần dong-tien:sua", () => {
    expect(thaoTacDong({ kind: "LOAN_REPAY" }, { ...q, suaSoQuy: false }).sua).toBe(false);
    expect(thaoTacDong({ kind: "CAPITAL_IN" }, { ...q, suaSoQuy: false })).toEqual({ sua: true, xoa: true, lyDo: null });
  });

  it("thiếu dong-tien:sua thì không gì cả", () => {
    expect(thaoTacDong({ kind: "CAPITAL_IN" }, { ...q, suaDongTien: false }).sua).toBe(false);
  });
});
