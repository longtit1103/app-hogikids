// @vitest-environment jsdom
/**
 * Nút "+ Ghi": số mục theo quyền quyết định cách mở (0 ⇒ không nút, 1 ⇒ mở thẳng form, ≥2 ⇒ menu), menu đúng
 * thứ tự + dòng phụ động, "Trả thẻ" điền sẵn thẻ hạn sớm nhất, dữ liệu stream về sau khi trang đã hiện.
 * Bốn form thật thay bằng bản dựng đọc props — ở đây chỉ kiểm dây nối, form thật có test riêng.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DuLieuGhiNhanh } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";

vi.mock("@/components/expenses/expense-form-modal", () => ({
  ExpenseFormModal: (p: { open: boolean; theTinDung?: unknown; mocKhoaSo?: string | null }) =>
    p.open ? (
      <div data-testid="form-f1" data-the-tru-the={JSON.stringify(p.theTinDung ?? null)} data-moc-khoa-so={p.mocKhoaSo ?? ""} />
    ) : null,
}));
vi.mock("@/components/finance/cash-movement-form-modal", () => ({
  CashMovementFormModal: (p: { open: boolean; macDinh?: unknown; onChuyenTraTienHang?: () => void }) =>
    p.open ? (
      <div data-testid="form-f2" data-mac-dinh={JSON.stringify(p.macDinh ?? null)} data-co-chuyen={String(Boolean(p.onChuyenTraTienHang))}>
        <button type="button" onClick={p.onChuyenTraTienHang}>
          chip-tra-tien-hang
        </button>
      </div>
    ) : null,
}));
vi.mock("@/components/tai-chinh/vay-no/nha-cung-cap/tra-tien-ncc-modal", () => ({
  TraTienNccModal: (p: { open: boolean; du: { vanTay: string; noi: unknown[] } }) =>
    p.open ? <div data-testid="form-f3" data-van-tay={p.du.vanTay} /> : null,
}));
vi.mock("@/components/finance/so-du-chot-thang-form-modal", () => ({
  SoDuChotThangFormModal: (p: { open: boolean; cuoiKySo?: number }) =>
    p.open ? <div data-testid="form-f4" data-cuoi-ky={String(p.cuoiKySo)} /> : null,
}));

import { GhiNhanhProvider } from "@/components/tai-chinh/ghi-nhanh/ghi-nhanh-provider";
import { NutGhiNhanh } from "@/components/tai-chinh/ghi-nhanh/nut-ghi-nhanh";

import { duLieuGhiNhanhMau } from "./du-lieu-ghi-nhanh-mau";

afterEach(cleanup);

async function dung(du: DuLieuGhiNhanh | Promise<DuLieuGhiNhanh>) {
  render(
    <GhiNhanhProvider du={Promise.resolve(du)}>
      <NutGhiNhanh homNay={new Date("2026-12-15T08:00:00+07:00")} />
    </GhiNhanhProvider>,
  );
  await waitFor(() => expect(screen.queryByTestId("nut-ghi-nhanh-cho")).toBeNull());
}

describe("NutGhiNhanh — số mục quyết định cách mở", () => {
  it("đúng 1 mục (chi-phi) ⇒ bấm mở thẳng F1, không menu", async () => {
    await dung(duLieuGhiNhanhMau({ muc: ["chi-phi"] }));
    fireEvent.click(screen.getByTestId("nut-ghi-nhanh"));
    expect(screen.getByTestId("form-f1")).toBeTruthy();
    expect(screen.queryByTestId("menu-ghi-nhanh")).toBeNull();
  });

  it("0 mục ⇒ không có nút nào", async () => {
    await dung(duLieuGhiNhanhMau({ muc: [] }));
    expect(screen.queryByTestId("nut-ghi-nhanh")).toBeNull();
    expect(screen.queryByTestId("nut-ghi-nhanh-noi")).toBeNull();
  });

  it("đủ 6 mục ⇒ menu đúng thứ tự, 'Việc cuối tháng' đứng trước 'Chốt số dư'", async () => {
    await dung(duLieuGhiNhanhMau());
    fireEvent.click(screen.getByTestId("nut-ghi-nhanh"));
    const menu = screen.getByTestId("menu-ghi-nhanh");
    const muc = Array.from(menu.querySelectorAll("button[data-muc]")).map((b) => b.getAttribute("data-muc"));
    expect(muc).toEqual(["chi-phi", "tien-vao", "tien-ra", "tra-the", "tra-tien-hang", "chot-so-du"]);
    const chu = menu.textContent ?? "";
    expect(chu.indexOf("Việc cuối tháng")).toBeGreaterThan(-1);
    expect(chu.indexOf("Việc cuối tháng")).toBeLessThan(chu.indexOf("Chốt số dư cuối tháng"));
    expect(chu.indexOf("Việc cuối tháng")).toBeGreaterThan(chu.indexOf("Trả tiền hàng nhà cung cấp"));
  });

  it("dòng phụ động: nợ thẻ, nợ phiếu, tháng chưa chốt", async () => {
    await dung(duLieuGhiNhanhMau());
    fireEvent.click(screen.getByTestId("nut-ghi-nhanh"));
    const menu = within(screen.getByTestId("menu-ghi-nhanh"));
    expect(menu.getByText("Đang nợ 46.995.000 ₫ trên 2 thẻ")).toBeTruthy();
    expect(menu.getByText("Còn nợ 24.800.000 ₫ · 2 phiếu")).toBeTruthy();
    expect(menu.getByText("Tháng 11 chưa chốt")).toBeTruthy();
  });

  it("mục không đủ quyền không hiện trong menu", async () => {
    await dung(duLieuGhiNhanhMau({ muc: ["chi-phi", "tien-vao"] }));
    fireEvent.click(screen.getByTestId("nut-ghi-nhanh"));
    const muc = Array.from(screen.getByTestId("menu-ghi-nhanh").querySelectorAll("button[data-muc]")).map((b) =>
      b.getAttribute("data-muc"),
    );
    expect(muc).toEqual(["chi-phi", "tien-vao"]);
    expect(screen.queryByText("Việc cuối tháng")).toBeNull();
  });
});

describe("NutGhiNhanh — mở đúng form với dữ liệu điền sẵn", () => {
  it("Tiền ra ⇒ F2 chiều RA, không kind", async () => {
    await dung(duLieuGhiNhanhMau());
    fireEvent.click(screen.getByTestId("nut-ghi-nhanh"));
    fireEvent.click(screen.getByRole("menuitem", { name: /Tiền ra/ }));
    expect(JSON.parse(screen.getByTestId("form-f2").getAttribute("data-mac-dinh") ?? "null")).toEqual({ chieu: "RA" });
  });

  it("Trả thẻ tín dụng ⇒ F2 CARD_PAY với thẻ có hạn trả sớm nhất", async () => {
    await dung(duLieuGhiNhanhMau());
    fireEvent.click(screen.getByTestId("nut-ghi-nhanh"));
    fireEvent.click(screen.getByRole("menuitem", { name: /Trả thẻ tín dụng/ }));
    expect(JSON.parse(screen.getByTestId("form-f2").getAttribute("data-mac-dinh") ?? "null")).toEqual({
      chieu: "RA",
      kind: "CARD_PAY",
      cardId: "tcb",
    });
  });

  it("Trả tiền hàng ⇒ F3; Chốt số dư ⇒ F4 mang số cuối kỳ của sổ", async () => {
    await dung(duLieuGhiNhanhMau());
    fireEvent.click(screen.getByTestId("nut-ghi-nhanh"));
    fireEvent.click(screen.getByRole("menuitem", { name: /Trả tiền hàng/ }));
    expect(screen.getByTestId("form-f3").getAttribute("data-van-tay")).toBe("van-tay-1");
    cleanup();
    await dung(duLieuGhiNhanhMau());
    fireEvent.click(screen.getByTestId("nut-ghi-nhanh"));
    fireEvent.click(screen.getByRole("menuitem", { name: /Chốt số dư/ }));
    expect(screen.getByTestId("form-f4").getAttribute("data-cuoi-ky")).toBe("162300000");
  });

  it("F1 chỉ nhận ô 'Trừ vào thẻ' khi có dữ liệu thẻ (đúng quyền)", async () => {
    await dung(duLieuGhiNhanhMau({ muc: ["chi-phi"] }));
    fireEvent.click(screen.getByTestId("nut-ghi-nhanh"));
    const co = JSON.parse(screen.getByTestId("form-f1").getAttribute("data-the-tru-the") ?? "null");
    expect(co.mocM).toBe("2026-10-15");
    expect(co.the.map((t: { id: string }) => t.id)).toEqual(["mb", "tcb"]);
    cleanup();
    await dung(duLieuGhiNhanhMau({ muc: ["chi-phi"], theTruThe: null }));
    fireEvent.click(screen.getByTestId("nut-ghi-nhanh"));
    expect(screen.getByTestId("form-f1").getAttribute("data-the-tru-the")).toBe("null");
    // Không quyền Sổ quỹ vẫn phải nhận mốc khoá danh mục Nhập hàng.
    expect(screen.getByTestId("form-f1").getAttribute("data-moc-khoa-so")).toBe("2026-10-15");
  });

  it("F2 → F3: chọn chip 'Trả tiền hàng' đóng F2 và mở F3 khi F3 mở được", async () => {
    await dung(duLieuGhiNhanhMau());
    fireEvent.click(screen.getByTestId("nut-ghi-nhanh"));
    fireEvent.click(screen.getByRole("menuitem", { name: /Tiền vào/ }));
    expect(screen.getByTestId("form-f2").getAttribute("data-co-chuyen")).toBe("true");
    fireEvent.click(screen.getByText("chip-tra-tien-hang"));
    expect(screen.queryByTestId("form-f2")).toBeNull();
    expect(screen.getByTestId("form-f3")).toBeTruthy();
  });

  it("không có mục 'trả tiền hàng' (thiếu quyền / chưa bật) ⇒ F2 không nhận hàm chuyển", async () => {
    await dung(duLieuGhiNhanhMau({ muc: ["chi-phi", "tien-vao", "tien-ra"] }));
    fireEvent.click(screen.getByTestId("nut-ghi-nhanh"));
    fireEvent.click(screen.getByRole("menuitem", { name: /Tiền vào/ }));
    expect(screen.getByTestId("form-f2").getAttribute("data-co-chuyen")).toBe("false");
  });
});

describe("NutGhiNhanh — dữ liệu về sau", () => {
  it("Promise chưa resolve ⇒ nút ở trạng thái chờ (khoá); resolve ⇒ nút thật, trang con vẫn hiện suốt", async () => {
    let xong!: (d: DuLieuGhiNhanh) => void;
    const du = new Promise<DuLieuGhiNhanh>((r) => {
      xong = r;
    });
    render(
      <GhiNhanhProvider du={du}>
        <p>thẻ số hiện ngay</p>
        <NutGhiNhanh />
      </GhiNhanhProvider>,
    );
    expect(screen.getByText("thẻ số hiện ngay")).toBeTruthy();
    const cho = screen.getByTestId("nut-ghi-nhanh-cho");
    expect(cho.getAttribute("data-trang-thai")).toBe("cho");
    expect((within(cho).getByRole("button") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByTestId("nut-ghi-nhanh")).toBeNull();

    await act(async () => {
      xong(duLieuGhiNhanhMau());
    });
    expect(screen.queryByTestId("nut-ghi-nhanh-cho")).toBeNull();
    expect(screen.getByTestId("nut-ghi-nhanh")).toBeTruthy();
  });

  it("Promise bị từ chối ⇒ nút ẩn, phần còn lại của trang không sập", async () => {
    render(
      <GhiNhanhProvider du={Promise.reject(new Error("hỏng"))}>
        <p>thân trang</p>
        <NutGhiNhanh />
      </GhiNhanhProvider>,
    );
    await waitFor(() => expect(screen.queryByTestId("nut-ghi-nhanh-cho")).toBeNull());
    expect(screen.getByText("thân trang")).toBeTruthy();
    expect(screen.queryByTestId("nut-ghi-nhanh")).toBeNull();
  });

  it("không có provider ⇒ không render nút", () => {
    render(<NutGhiNhanh />);
    expect(screen.queryByTestId("nut-ghi-nhanh")).toBeNull();
    expect(screen.queryByTestId("nut-ghi-nhanh-cho")).toBeNull();
  });
});
