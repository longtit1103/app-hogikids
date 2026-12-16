// @vitest-environment jsdom
/**
 * Thẻ một khoản vay: tiến độ kỳ, huy hiệu loại, "Kỳ tới", dòng riêng của trả gốc cuối kỳ, "Lịch 6 kỳ tới" lấy từ
 * `duKienNKy`, thấu chi không có thanh tiến độ; và thứ tự khối: thẻ kỳ chờ duyệt (viền đỏ) nằm TRƯỚC danh sách thẻ.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/actions/khoan-vay", () => ({
  taoKhoanVay: vi.fn(),
  suaKhoanVay: vi.fn(),
  ghiKyTraNo: vi.fn(),
  tatToanKhoanVay: vi.fn(),
  xoaKhoanVay: vi.fn(),
}));

import { TabVayNo } from "@/components/tai-chinh/vay-no/tab-vay-no";
import { TheKhoanVay } from "@/components/tai-chinh/vay-no/the-khoan-vay";
import { duKienNKy } from "@/lib/so-quy/lich-tra-no";

import { HOM_NAY, bidv, duLieuVayNo, khoanVay, thauChi, vn, vpbank } from "./mau-vay-no";
import { quyenDayDu } from "./mau-quyen-vay-no";

afterEach(cleanup);

const dung = (loan = khoanVay(), choPhepSua = false) =>
  render(<TheKhoanVay loan={loan} d0={null} choPhepSua={choPhepSua} homNay={HOM_NAY} />);

describe("TheKhoanVay — nội dung thẻ", () => {
  it("tên + ngân hàng + huy hiệu loại + dư nợ gốc + lãi/ngày trả", () => {
    dung();
    expect(screen.getByText("Vay VPBank mở rộng kho")).toBeTruthy();
    expect(screen.getByText("VPBank")).toBeTruthy();
    expect(screen.getByText("Kỳ hạn")).toBeTruthy();
    expect(screen.getByText("120.000.000 ₫")).toBeTruthy();
    expect(screen.getByText("lãi 11%/năm · ngày trả 15 hằng tháng")).toBeTruthy();
  });

  it("tiến độ 'đã trả 11/24 kỳ' + thanh tiến độ có aria", () => {
    dung(khoanVay({ termMonths: 24, firstDueDate: vn("2026-01-15"), lastDueHandled: vn("2026-11-15") }));
    expect(screen.getByText("đã trả 11/24 kỳ")).toBeTruthy();
    const thanh = screen.getByRole("progressbar");
    expect(thanh.getAttribute("aria-valuenow")).toBe("11");
    expect(thanh.getAttribute("aria-valuemax")).toBe("24");
  });

  it("thấu chi: không thanh tiến độ, nói 'đang không dùng' khi dư nợ 0", () => {
    dung(thauChi());
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByText("Thấu chi")).toBeTruthy();
    expect(screen.getByText("đang không dùng")).toBeTruthy();
    expect(screen.getByText("lãi 13%/năm tính theo ngày · lãi thu khi tất toán")).toBeTruthy();
  });

  it("kỳ chờ duyệt đến hạn hôm nay ⇒ 'Kỳ tới: hôm nay (chờ duyệt)'; không chờ ⇒ ngày + tổng kỳ", () => {
    dung(vpbank());
    expect(screen.getByText("Kỳ tới: hôm nay (chờ duyệt)")).toBeTruthy();
    cleanup();
    dung(bidv());
    expect(screen.getByText("Kỳ tới: 05/01 (1.650.000 ₫)")).toBeTruthy();
  });

  it("trả gốc cuối kỳ: dòng lãi cố định, tiền gửi bắt buộc, đang giữ, ngày trả trọn gốc", () => {
    dung(bidv());
    expect(screen.getByText("lãi cố định 650.000 ₫/kỳ · ngày trả 05 hằng tháng")).toBeTruthy();
    expect(screen.getByText(/1\.000\.000 ₫\/kỳ · ngân hàng đang giữ 6\.000\.000 ₫ · gốc trả trọn kỳ cuối 05\/06\/2027/)).toBeTruthy();
    expect(screen.getByText("đã trả 6/12 kỳ")).toBeTruthy();
  });

  it("khoản đã tất toán ⇒ nhãn 'Đã tất toán', không 'Kỳ tới' và không lịch", () => {
    dung(vpbank({ closedAt: vn("2026-12-10"), kyCho: null }));
    expect(screen.getByText("Đã tất toán")).toBeTruthy();
    expect(screen.queryByText(/Kỳ tới/)).toBeNull();
    expect(screen.queryByText(/Lịch \d kỳ tới/)).toBeNull();
  });

  it("menu ⋯ chỉ khi được phép sửa", () => {
    dung(khoanVay(), false);
    expect(screen.queryByRole("button", { name: /thao tác/i })).toBeNull();
  });
});

describe("TheKhoanVay — lịch 6 kỳ tới", () => {
  it("<details> có đúng 6 dòng bảng, số lấy từ duKienNKy (không tự tính)", () => {
    const loan = khoanVay();
    const ds = duKienNKy({
      lich: loan,
      traGoc: loan.traGoc,
      lastDueHandled: loan.lastDueHandled,
      homNay: HOM_NAY,
      soKy: 6,
      duNoHienTai: loan.duNo,
      tienGuiDangGiu: 0,
      closedAt: null,
    });
    dung(loan);
    const chiTiet = screen.getByText("Lịch 6 kỳ tới").closest("details") as HTMLElement;
    const dong = within(chiTiet).getAllByRole("row").filter((r) => r.closest("tbody"));
    expect(dong).toHaveLength(6);
    expect(ds).toHaveLength(6);
    expect(within(dong[0]).getAllByRole("cell")[0].textContent).toBe(String(ds[0].ky));
    expect(dong[0].textContent).toContain(`${ds[0].lai.toLocaleString("vi-VN")}`);
    expect(within(chiTiet).getByTestId(`lich-du-kien-tong-${loan.id}`)).toBeTruthy();
    expect(chiTiet.textContent).toContain("DỰ KIẾN");
  });

  it("kỳ đầu đang chờ duyệt có nhãn; BULLET có cột Tiền gửi + câu giải thích cấn trừ", () => {
    dung(bidv({ lastDueHandled: vn("2026-11-05"), kyCho: null }));
    const chiTiet = screen.getByText(/Lịch \d kỳ tới/).closest("details") as HTMLElement;
    // Bảng (từ 1024) và danh sách thẻ (dưới 1024) cùng nằm trong DOM — nhãn có ở cả hai.
    expect(within(chiTiet).getAllByText("đang chờ duyệt")).toHaveLength(2);
    expect(within(chiTiet).getAllByRole("columnheader").map((c) => c.textContent)).toContain("Tiền gửi");
    expect(chiTiet.textContent).toContain("tiền tiết kiệm bắt buộc");
  });
});

describe("TabVayNo — thứ tự khối Khoản vay", () => {
  it("thẻ kỳ chờ duyệt (viền đỏ) render TRƯỚC danh sách thẻ khoản vay", () => {
    render(<TabVayNo du={duLieuVayNo()} quyen={quyenDayDu} daBat homNay={HOM_NAY} d0={vn("2026-01-01")} />);
    const kyCho = screen.getByTestId("ky-cho-duyet");
    const danhSach = screen.getByTestId("the-khoan-vay-vp");
    expect(kyCho.compareDocumentPosition(danhSach) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(kyCho).getByText(/Đã chuyển tiền — ghi vào sổ/)).toBeTruthy();
    expect(kyCho.innerHTML).toContain("border-error");
  });
});
