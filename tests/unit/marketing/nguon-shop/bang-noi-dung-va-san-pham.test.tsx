// @vitest-environment jsdom
/** Bảng video, buổi live, sản phẩm: tiêu đề theo chủ sở hữu, hai bảng cùng tab không lật trang của nhau. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { BangLive, BangVideo } from "@/components/marketing/noi-dung-section";
import { SanPhamNguonSection } from "@/components/marketing/san-pham-nguon-section";

afterEach(cleanup);

const chuThich = { cau1: null, cau2: null };
const thamSo = (a: Element) => Object.fromEntries(new URL(a.getAttribute("href") ?? "", "http://x").searchParams);
const link = (ten: string) => thamSo(screen.getByRole("link", { name: ten }));
const so = Array.from({ length: 25 }, (_, i) => String(i + 1).padStart(2, "0"));
const video = {
  mocSanSang: "2026-07-31",
  video: so.map((n) => ({ id: n, tieuDe: `video-${n}`, taiKhoan: "koc_a", dangLuc: "2026-07-02 09:00:00", luotXem: null, donSku: null, gmvSan: null })),
};
const live = {
  mocSanSang: "2026-07-31",
  phien: so.map((n) => ({ id: n, tieuDe: `live-${n}`, batDau: "2026-07-01T10:00:00+07:00", thoiLuongGiay: null, taiKhoan: "koc_b", donSku: null, gmvSan: null, khach: null })),
};
const sanPham = { mocSanSang: "2026-07-31", dong: so.map((n) => ({ id: n, ten: `sp-${n}`, hienThi: 1, click: 1, donSan: 1, gmvSan: 1 })) };
const cot = () => screen.getAllByRole("columnheader").map((e) => e.textContent);

const veVideo = (cua: "shop" | "koc", sp: Record<string, string>, trang = 1) =>
  render(<BangVideo {...({ video, cua, sp, trang, chuThich } as unknown as React.ComponentProps<typeof BangVideo>)} />).container;
const veLive = (cua: "shop" | "koc", sp: Record<string, string>, trang = 1) =>
  render(<BangLive {...({ live, cua, sp, trang, chuThich } as unknown as React.ComponentProps<typeof BangLive>)} />).container;

describe("tiêu đề và cột theo chủ sở hữu", () => {
  it("video của KOC ghi tên KOC, không có bộ lọc tài khoản, không câu cộng danh sách", () => {
    const c = veVideo("koc", {});
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Video của KOC");
    expect(cot()).toEqual(["Video", "KOC", "Lượt xem", "Đơn", "Doanh số"]);
    expect(c.querySelector("nav")).toBeNull();
    expect(c.textContent).toContain("Số do TikTok báo, chỉ để so các mục với nhau");
    expect(c.textContent).not.toContain("Cộng danh sách này");
  });

  it("video của shop ghi ngày đăng", () => {
    veVideo("shop", {});
    expect(cot()).toEqual(["Video", "Ngày đăng", "Lượt xem", "Đơn", "Doanh số"]);
  });

  it("live của KOC và của shop", () => {
    const c = veLive("koc", {});
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Các buổi live của KOC");
    expect(cot()).toEqual(["Phiên live", "KOC", "Khách mua", "Đơn", "Doanh số"]);
    expect(c.textContent).not.toContain("Chỉ số tương tác");
    cleanup();
    veLive("shop", {});
    expect(cot()).toEqual(["Buổi live", "Kéo dài", "Khách mua", "Đơn", "Doanh số"]);
  });
});

describe("phân trang không đụng bảng kia", () => {
  const sp = { tab: "video-shop", tu: "2026-07-01", den: "2026-07-31" };

  it("bảng video lật bằng trangvideo, giữ trang của bảng sản phẩm", () => {
    const c = veVideo("shop", { ...sp, trang: "2" });
    expect(c.textContent).toContain("video-20");
    expect(c.textContent).not.toContain("video-21");
    expect(link("Trang sau")).toEqual({ ...sp, trang: "2", trangvideo: "2" });
  });

  it("bảng buổi live lật bằng tranglive", () => {
    const c = veLive("shop", { ...sp, trang: "2", tranglive: "2" }, 2);
    expect(c.querySelector('[title="live-21"]')).not.toBeNull();
    expect(c.querySelector('[title="live-20"]')).toBeNull();
    expect(link("Trang trước")).toEqual({ ...sp, trang: "2" });
  });

  it("bảng sản phẩm lật bằng trang, giữ trang của bảng video; không còn bộ chọn nguồn", () => {
    const props = { duLieu: sanPham, khoi: "seller_video", sp: { ...sp, trangvideo: "2" }, trang: 1, chuThichSanPham: chuThich };
    const c = render(<SanPhamNguonSection {...(props as unknown as React.ComponentProps<typeof SanPhamNguonSection>)} />).container;
    expect(link("Trang sau")).toEqual({ ...sp, trangvideo: "2", trang: "2" });
    expect(c.querySelector('nav[aria-label="Chọn nguồn doanh số"]')).toBeNull();
    expect(cot()).toEqual(["Sản phẩm", "Lượt hiện", "Lượt bấm", "Đơn", "Doanh số"]);
  });
});
