// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HangBanChuaCoMa } from "@/components/san-pham/danh-sach/hang-ban-chua-co-ma";
import type { TrangHangChuaCoMa } from "@/lib/san-pham/kieu-hang-ban-chua-co-ma";

const goi = vi.fn<(url: string) => Promise<Response>>();
beforeEach(() => {
  goi.mockReset();
  vi.stubGlobal("fetch", goi);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const TONG = { soDong: 21, soCai: 23, doanhThu: 450_000 };
const trang = (n: number, coXemDon = true): TrangHangChuaCoMa => ({
  coXemDon,
  tong: TONG,
  trang: n,
  tongTrang: 2,
  dong: [
    {
      luc: "2026-12-05T16:30:00.000Z",
      kenh: { ten: "Shopee", mau: "#cc785c" },
      tenHang: `Áo trang ${n}`,
      soLuong: 2,
      doanhThu: 55_000,
      ...(coXemDon ? { don: { ma: "GIA-1", href: "/don-hang?ngay_tu=2026-12-01&ngay_den=2026-12-31&don=x1" } } : {}),
    },
  ],
});
const tra = (kq: TrangHangChuaCoMa) => Promise.resolve(Response.json(kq));
const dung = (coQuyenGiaVon = true) =>
  render(<HangBanChuaCoMa tong={TONG} ky={{ tu: "2026-12-01", den: "2026-12-18" }} kenh="shopee" coQuyenGiaVon={coQuyenGiaVon} />);
const bam = () => fireEvent.click(screen.getByRole("button", { name: /^Hàng bán chưa có mã/ }));

describe("HangBanChuaCoMa", () => {
  it("thu gọn sẵn, chưa mở thì không gọi server; mở ra đọc đúng kỳ + kênh, đúng giờ VN", async () => {
    goi.mockImplementation(() => tra(trang(1)));
    dung();
    expect(goi).not.toHaveBeenCalled();
    bam();
    const dong = (await screen.findByText("Áo trang 1")).closest("li")!;
    expect(goi.mock.calls[0][0]).toBe("/api/san-pham/chua-co-ma?tu=2026-12-01&den=2026-12-18&kenh=shopee&trang=1");
    expect(dong.textContent).toContain("05/12/2026 23:30");
    expect(within(dong).getByRole("link", { name: "GIA-1" }).getAttribute("href")).toBe("/don-hang?ngay_tu=2026-12-01&ngay_den=2026-12-31&don=x1");
    expect(screen.queryByText(/SKU không khớp/)).toBeNull();
  });

  it("nhiều trang: nói rõ tổng số dòng, bấm trang 2 đọc trang 2", async () => {
    goi.mockImplementation((u) => tra(trang(u.includes("trang=2") ? 2 : 1)));
    dung();
    bam();
    await screen.findByText("Áo trang 1");
    expect(screen.getByText(/trong 21 dòng/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Trang 2" }));
    expect(await screen.findByText("Áo trang 2")).toBeTruthy();
  });

  it("thiếu quyền xem đơn: không cột Mã đơn, không link", async () => {
    goi.mockImplementation(() => tra(trang(1, false)));
    dung();
    bam();
    await screen.findByText("Áo trang 1");
    expect(screen.queryByText("Mã đơn")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("ghi chú phải làm gì: chỉ hiện khi mở, đủ dòng dẫn và hai việc, nằm trên danh sách, không thêm nút", async () => {
    goi.mockImplementation(() => tra(trang(1)));
    dung();
    const dan = "Đơn về không kèm mã sản phẩm, nên giá vốn đang tính bằng 0 và lãi cao hơn thực tế.";
    expect(screen.getByText(dan).closest("[hidden]")).not.toBeNull();
    bam();
    expect(screen.getByText(dan).closest("[hidden]")).toBeNull();
    const dong = await screen.findByText("Áo trang 1");
    const cacViec = [
      ["Đơn mới: nối mã bên Pancake", "Nối sản phẩm trên sàn với sản phẩm trong Pancake. Đơn đặt sau lúc nối sẽ tự có mã."],
      [
        "Đơn cũ: phải ghép tay",
        "Nối mã bên Pancake thường không sửa được đơn đã đặt. Gửi mã đơn, tên sản phẩm và cỡ/màu cho người phụ trách app để ghép.",
      ],
    ];
    for (const [tieuDe, cau] of cacViec) {
      const o = screen.getByText(tieuDe).closest("li")!;
      expect(o.textContent).toBe(tieuDe + cau);
      expect(o.querySelector("svg[aria-hidden]")).not.toBeNull();
      expect(within(o).queryByRole("button")).toBeNull();
      expect(o.compareDocumentPosition(dong) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it("thiếu quyền giá vốn: câu giải thích riêng, không nhắc giá vốn / lãi / Pancake", () => {
    goi.mockImplementation(() => tra(trang(1, false)));
    const r = dung(false);
    bam();
    expect(screen.getByText(/không gắn được với sản phẩm nào trong bảng/)).toBeTruthy();
    expect(r.container.textContent).not.toMatch(/giá vốn|lãi|pancake/i);
  });

  it("đọc lỗi ⇒ báo và cho thử lại", async () => {
    goi.mockResolvedValueOnce(new Response("{}", { status: 500 })).mockImplementation(() => tra(trang(1)));
    dung();
    bam();
    expect((await screen.findByRole("alert")).textContent).toContain("Không tải được danh sách");
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Áo trang 1")).toBeTruthy();
  });
});
