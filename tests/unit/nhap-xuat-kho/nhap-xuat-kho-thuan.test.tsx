// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import path from "node:path";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const router = { replace: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/san-pham/nhap-xuat",
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

import { KhungNhapXuatKho } from "@/components/nhap-xuat-kho/khung-nhap-xuat-kho";
import { gomTheoNgay, lyDoChinh, soCoDau, soTon, tenNgay } from "@/lib/nhap-xuat-kho/dien-giai-nhap-xuat-kho";
import type { DongNhapXuatKho, KetQuaNhapXuatKho } from "@/lib/nhap-xuat-kho/doc-nhap-xuat-kho";
import { LOAI_THEO_NOTE_TYPE } from "@/lib/nhap-xuat-kho/loai-bien-dong-kho";
import { giaiThamSoNhapXuatKho, hrefNhapXuatKho, LOC_TRONG } from "@/lib/nhap-xuat-kho/tham-so-nhap-xuat-kho";

const NOW = new Date("2026-12-26T14:00:00+07:00");
beforeEach(() => window.history.replaceState(null, "", "/san-pham/nhap-xuat"));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("tham số URL", () => {
  it("giá trị hỏng rơi về mặc định, không ném", () => {
    expect(giaiThamSoNhapXuatKho({})).toEqual(LOC_TRONG);
    for (const trang of ["0", "-3", "2.5", "abc", "1e9", ""]) expect(giaiThamSoNhapXuatKho({ trang }).trang).toBe(1);
    expect(giaiThamSoNhapXuatKho({ loai: "constructor", chieu: "len", ma: "  ", trang: "999999999" })).toEqual({ ...LOC_TRONG, trang: 100_000 });
    expect(giaiThamSoNhapXuatKho({ q: `  ${"a".repeat(200)}` }).q).toHaveLength(80);
    expect(giaiThamSoNhapXuatKho({ ma: "m1", sp: "p1" })).toMatchObject({ ma: "m1", sp: null });
  });

  it("link giữ kỳ và bỏ giá trị mặc định; đi vòng qua URL ra đúng bộ lọc cũ", () => {
    expect(hrefNhapXuatKho(LOC_TRONG)).toBe("/san-pham/nhap-xuat");
    const loc = { q: "Áo & quần 50%", loai: "hoan" as const, chieu: "vao" as const, ma: "v 1", sp: null, trang: 3 };
    const p = new URL(hrefNhapXuatKho(loc, { tu: "2026-12-01", den: "2026-12-05", range: "7d" }), "http://x").searchParams;
    expect(giaiThamSoNhapXuatKho(Object.fromEntries(p))).toEqual(loc);
    expect([p.get("tu"), p.get("den"), p.get("range")]).toEqual(["2026-12-01", "2026-12-05", null]);
  });
});

it("module dùng ở trình duyệt không kéo theo Prisma", () => {
  for (const f of ["loai-bien-dong-kho", "tham-so-nhap-xuat-kho", "dien-giai-nhap-xuat-kho"]) {
    const ma = readFileSync(path.join(process.cwd(), `src/lib/nhap-xuat-kho/${f}.ts`), "utf8");
    const nhap = [...ma.matchAll(/^import (?!type )[^;]*from "([^"]+)"/gm)].map((m) => m[1]);
    expect(nhap.filter((x) => /prisma|doc-nhap-xuat-kho/.test(x)), f).toEqual([]);
  }
});

it("hàng của đơn về lại kho (10) không lẫn với nhập hàng (5) dù Pancake cùng ghi 'Nhập kho'", () => {
  expect(LOAI_THEO_NOTE_TYPE["10"]).toBe("hoan");
  expect(LOAI_THEO_NOTE_TYPE["5"]).toBe("nhap");
});

const dong = (them: Partial<DongNhapXuatKho>): DongNhapXuatKho => ({
  ma: "1", luc: "2026-12-25T17:30:00.000Z", ngay: "2026-12-26", ngayVao: 70, ngayRa: 9, loai: "nhap", moTa: "Nhập kho", chungTu: "PN-1",
  maBienThe: "v1", sku: "SKU-1", tenSanPham: "Áo", phanLoai: "Cỡ S", soLuong: 5, conBanDuoc: 12, ...them,
});

describe("chữ dựng từ số", () => {
  it("số có dấu và tên ngày theo giờ VN", () => {
    expect([soCoDau(5), soCoDau(-1234), soCoDau(0)]).toEqual(["+5", "−1.234", "0"]);
    expect([soTon(1234), soTon(-12), soTon(0)]).toEqual(["1.234", "−12", "0"]);
    expect(["2026-12-26", "2026-12-25", "2026-12-22", "2025-12-28"].map((n) => tenNgay(n, NOW))).toEqual([
      "Hôm nay 26/12", "Hôm qua 25/12", "Thứ Ba 22/12", "Chủ Nhật 28/12/2025",
    ]);
    expect(tenNgay("2026-12-26", new Date("2026-12-26T18:00:00Z"))).toBe("Hôm qua 26/12");
  });

  it("lý do chính: chỉ nói 'phần lớn' khi quá nửa", () => {
    const t = (loai: "nhap" | "hoan" | "kiem", vao: number) => ({ loai, soLan: 1, vao, ra: 0 });
    expect(lyDoChinh([t("hoan", 4), t("nhap", 6)], "vao")).toBe("phần lớn do Nhập hàng");
    expect(lyDoChinh([t("hoan", 5), t("nhap", 5)], "vao")).toMatch(/^nhiều nhất do/);
    expect(lyDoChinh([t("kiem", 2)], "vao")).toBe("đều do Kiểm hàng");
    expect(lyDoChinh([t("kiem", 2)], "ra")).toBe("không có lần nào ra");
  });

  it("gom ngày lấy tổng server gửi, không cộng từ các dòng đang hiện", () => {
    expect(gomTheoNgay([dong({}), dong({ ma: "2" }), dong({ ma: "3", ngay: "2026-12-25", ngayVao: 1, ngayRa: 0 })]).map((n) => [n.ngay, n.vao, n.ra, n.dong.length])).toEqual([
      ["2026-12-26", 70, 9, 2], ["2026-12-25", 1, 0, 1],
    ]);
  });
});

const KQ: KetQuaNhapXuatKho = {
  dong: [dong({})], xemRieng: null, theoLoai: [{ loai: "nhap", soLan: 1, vao: 5, ra: 0 }], tong: 1, vao: 5, ra: 0, trang: 1, tongTrang: 1, dongBoLuc: NOW,
};
const KY = { from: new Date("2026-12-01T00:00:00+07:00"), to: NOW };
const ve = (kq: Partial<KetQuaNhapXuatKho>, loc: Partial<typeof LOC_TRONG> = {}) =>
  render(<KhungNhapXuatKho kq={{ ...KQ, ...kq }} loc={{ ...LOC_TRONG, ...loc }} giuKy={{ range: "7d" }} ky={KY} now={NOW} />);

describe("dòng", () => {
  it("giờ VN, tồn trước → sau, mã phiếu thay câu gốc; loại lạ in nguyên câu của Pancake", () => {
    ve({ dong: [dong({}), dong({ ma: "2", loai: "khac", moTa: "Loại chưa từng gặp", chungTu: "Z9", soLuong: -4, conBanDuoc: 8 })] });
    const [a, b] = screen.getAllByRole("listitem").map((x) => x.textContent!);
    expect(a).toContain("00:30");
    expect(a).toContain("Còn bán được từ7thành12");
    expect(a).toContain("PN-1");
    expect(a).not.toContain("Nhập kho");
    expect(b).toContain("−4");
    expect(b).toContain("từ12thành8");
    expect(b).toContain("Loại chưa từng gặp");
  });

  it("giá nhập chỉ hiện tại dòng có giá; không có thì không để dấu gạch hay chữ nào", () => {
    ve({ dong: [dong({ giaNhap: 45_000 }), dong({ ma: "2", giaNhap: null }), dong({ ma: "3" })] });
    const chu = screen.getAllByRole("listitem").map((x) => x.textContent!);
    expect(chu[0]).toMatch(/giá nhập 45\.000/);
    expect(chu[1]).not.toMatch(/giá nhập|—/);
    expect(chu[2]).not.toMatch(/giá nhập|—/);
  });

  it("bấm sản phẩm mở riêng đúng mã, bỏ lọc cũ, giữ kỳ; đang xem mã đó thì không còn là link", () => {
    ve({}, { q: "áo", loai: "nhap" });
    const link = within(screen.getByRole("listitem")).getByRole("link");
    expect(link.getAttribute("href")).toBe("/san-pham/nhap-xuat?ma=v1&range=7d");
    fireEvent.click(link);
    expect(router.push).toHaveBeenCalledWith("/san-pham/nhap-xuat?ma=v1&range=7d");
    cleanup();
    ve({ xemRieng: { kieu: "ma", ten: "Áo", phu: "Cỡ S" } }, { ma: "v1" });
    expect(within(screen.getByRole("listitem")).queryByRole("link")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Bỏ, xem mọi sản phẩm" }));
    expect(router.replace).toHaveBeenLastCalledWith("/san-pham/nhap-xuat?range=7d", { scroll: false });
  });
});

describe("bộ lọc", () => {
  it("đổi chiều, đổi loại là lọc ngay, giữ các lọc khác và về trang 1; chữ đang gõ dở không bị mất", () => {
    window.history.replaceState(null, "", "/san-pham/nhap-xuat?q=SKU");
    ve({}, { q: "SKU", loai: "nhap", trang: 3 });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "SKU-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Hàng vào" }));
    expect(router.replace).toHaveBeenLastCalledWith("/san-pham/nhap-xuat?q=SKU-1&chieu=vao&loai=nhap&range=7d", { scroll: false });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "" } });
    expect(router.replace).toHaveBeenLastCalledWith("/san-pham/nhap-xuat?q=SKU-1&range=7d", { scroll: false });
    expect(screen.getByRole("region", { name: "Danh sách nhập, xuất" }).getAttribute("aria-busy")).toBe("true");
  });

  it("gõ ô tìm tự ghi URL sau một nhịp", async () => {
    ve({});
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "PN-9" } });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/san-pham/nhap-xuat?q=PN-9", { scroll: false }));
  });

  it("loại đang lọc mà không có dòng nào vẫn nằm trong ô chọn với số 0", () => {
    ve({ dong: [], tong: 0 }, { loai: "kiem" });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Mọi việc (1)", "Nhập hàng (1)", "Kiểm hàng (0)"]);
  });
});

describe("trạng thái rỗng nói đúng lý do", () => {
  const RONG = { dong: [], tong: 0, vao: 0, ra: 0 };
  it("do bộ lọc: có nút xoá lọc", () => {
    ve(RONG, { chieu: "ra" });
    expect(screen.getByText("Không có lần nào khớp bộ lọc")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Xoá lọc" })[1]);
    expect(router.replace).toHaveBeenLastCalledWith("/san-pham/nhap-xuat?range=7d", { scroll: false });
  });
  it("do kỳ: không có nút xoá lọc; kỳ vượt mốc dữ liệu thì nói chưa tới lượt lấy đêm", () => {
    ve({ ...RONG, dongBoLuc: new Date("2026-12-26T03:10:00+07:00") });
    expect(screen.getByText("Chưa có lần nhập, xuất nào trong kỳ")).toBeTruthy();
    expect(screen.getByText(/lấy mỗi đêm nên việc trong ngày chưa hiện/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Xoá lọc" })).toBeNull();
  });
  it("do mã đang xem riêng", () => {
    ve({ ...RONG, xemRieng: { kieu: "ma", ten: "Áo", phu: null } }, { ma: "v1" });
    expect(screen.getByText("Mã này không vào, ra lần nào trong kỳ")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Xem mọi sản phẩm" })).toBeTruthy();
  });
});
