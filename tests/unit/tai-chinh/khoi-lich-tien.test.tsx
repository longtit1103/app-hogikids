// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/finance/so-quy-quy-toi-thieu-form", () => ({
  SoQuyQuyToiThieuForm: ({ nguong }: { nguong: number }) => <div data-testid="form-nguong">{nguong}</div>,
}));
// Recharts cần kích thước thật của trình duyệt; kiểm đúng props truyền cho biểu đồ.
vi.mock("@/components/finance/so-quy-bieu-do-du-bao", () => ({
  SoQuyBieuDoDuBao: (p: { soNgayLichSu?: number; cao?: number; khoanLon?: unknown[]; suKien?: unknown[] }) => (
    <div data-testid="bieu-do" data-lich-su={p.soNgayLichSu} data-cao={p.cao} data-khoan-lon={p.khoanLon?.length} data-su-kien={p.suKien?.length} />
  ),
}));

import { KhoiLichTien } from "@/components/tai-chinh/tien-quy/khoi-lich-tien";
import type { LichTien60Ngay } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";

afterEach(cleanup);

const HOM_NAY = new Date("2026-12-15T09:00:00+07:00");

type CoSo = Extract<LichTien60Ngay, { trangThai: "CO_SO" }>;
function coSo(over: Partial<CoSo> = {}): CoSo {
  return {
    trangThai: "CO_SO",
    homNay: "2026-12-15",
    quyHomNay: 162_300_000,
    nguong: 100_000_000,
    nguongDaDat: true,
    lichSu: [],
    duBao: [],
    khoanDuKien: [
      { ngay: "2026-12-20", soTien: -8_000_000, moTa: "Trả thẻ 4826", loai: "TRA_THE" },
      { ngay: "2027-01-05", soTien: -3_000_000, moTa: "Thuê mặt bằng", loai: "DINH_KY" },
    ],
    cham: null,
    thapNhat: { ngay: "2027-02-10", soDu: 119_740_684 },
    tietKiemDaoHan: [{ ngay: "2026-12-30", soTien: 50_000_000, moTa: "Sổ tiết kiệm A", savingsId: "s1" }],
    ...over,
  };
}

describe("KhoiLichTien", () => {
  it("không chạm ngưỡng: một dòng kết luận điểm thấp nhất", () => {
    render(<KhoiLichTien lich={coSo()} homNay={HOM_NAY} choPhepSuaNguong />);
    expect(screen.getByTestId("so-quy-du-bao-khong-cham").textContent).toContain(
      "Thấp nhất 60 ngày tới: 119.740.684 ₫ ngày 10/02 — vẫn trên mức tối thiểu",
    );
    expect(screen.queryByTestId("so-quy-du-bao-canh-bao")).toBeNull();
  });

  it("chạm ngưỡng: hộp cảnh báo thay cho dòng kết luận", () => {
    const khoan = { ngay: "2026-12-20", soTien: -70_000_000, moTa: "Trả nợ gốc", loai: "KY_TRA_NO" as const };
    render(
      <KhoiLichTien
        lich={coSo({ cham: { ngay: "2026-12-20", soDu: 92_300_000, khoan: [khoan] }, khoanDuKien: [khoan] })}
        homNay={HOM_NAY}
        choPhepSuaNguong
      />,
    );
    expect(screen.getByTestId("so-quy-du-bao-canh-bao")).toBeTruthy();
    expect(screen.queryByTestId("so-quy-du-bao-khong-cham")).toBeNull();
  });

  it("biểu đồ nhận đủ tham số mới: 90 ngày sử, khoản lớn, sự kiện tiết kiệm, cao 270", () => {
    render(<KhoiLichTien lich={coSo()} homNay={HOM_NAY} choPhepSuaNguong />);
    const bd = screen.getByTestId("bieu-do");
    expect(bd.getAttribute("data-lich-su")).toBe("90");
    expect(bd.getAttribute("data-cao")).toBe("270");
    // chỉ khoản chi từ 6 triệu trở lên được đánh dấu
    expect(bd.getAttribute("data-khoan-lon")).toBe("1");
    expect(bd.getAttribute("data-su-kien")).toBe("1");
  });

  it("danh sách theo tuần: dòng tiết kiệm đáo hạn ghi rõ chưa tính vào dự báo", () => {
    render(<KhoiLichTien lich={coSo()} homNay={HOM_NAY} choPhepSuaNguong />);
    expect(screen.getAllByTestId("lich-tien-dong")).toHaveLength(3);
    expect(screen.getByText("chưa tính vào dự báo")).toBeTruthy();
    expect(screen.getByText("không tính")).toBeTruthy();
    expect(screen.getByText(/Dự báo thận trọng: chỉ tính khoản đã biết/)).toBeTruthy();
  });

  it("LOI: hộp lỗi, không có biểu đồ", () => {
    render(<KhoiLichTien lich={{ trangThai: "LOI" }} homNay={HOM_NAY} choPhepSuaNguong />);
    expect(screen.getByTestId("so-quy-du-bao-loi")).toBeTruthy();
    expect(screen.queryByTestId("bieu-do")).toBeNull();
  });

  it("CHUA_MO_SO: lời mời mở sổ", () => {
    render(<KhoiLichTien lich={{ trangThai: "CHUA_MO_SO" }} homNay={HOM_NAY} choPhepSuaNguong={false} />);
    expect(screen.getByTestId("lich-tien-chua-mo-so")).toBeTruthy();
  });
});
