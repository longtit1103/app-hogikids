// @vitest-environment jsdom
/**
 * Nút chuyển `?xem=` của tab KOC và khối "Lượt xem → đơn".
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ChuyenXemKoc } from "@/components/marketing/chuyen-xem-noi-dung";
import { LuotXemDenDonSection } from "@/components/marketing/luot-xem-den-don-section";

afterEach(cleanup);

const thamSo = (a: Element) => Object.fromEntries(new URL(a.getAttribute("href") ?? "", "http://x").searchParams);

describe("ChuyenXemKoc", () => {
  const sp = {
    tab: "koc",
    xem: "video",
    tu: "2026-07-01",
    den: "2026-07-31",
    trang: "2",
    trangvideo: "3",
    tranglive: "4",
    creator: "a",
  };

  it("ba mục, giữ tab=koc và kỳ, bỏ ngăn chi tiết và mọi số trang", () => {
    render(<ChuyenXemKoc xem="video" sp={sp} />);
    const link = screen.getAllByRole("link");
    expect(link.map((a) => a.textContent)).toEqual(["Từng KOC", "Video của KOC", "Live của KOC"]);
    const chung = { tab: "koc", tu: "2026-07-01", den: "2026-07-31" };
    expect(link.map((a) => thamSo(a))).toEqual([chung, { ...chung, xem: "video" }, { ...chung, xem: "live" }]);
  });

  it("đánh dấu mục đang xem và giữ preset", () => {
    render(<ChuyenXemKoc xem="live" sp={{ tab: "koc", xem: "live", range: "last_month" }} />);
    const dangXem = screen.getByRole("link", { name: "Live của KOC" });
    expect(dangXem.getAttribute("aria-current")).toBe("page");
    expect(thamSo(dangXem)).toEqual({ tab: "koc", xem: "live", range: "last_month" });
    expect(screen.getByRole("link", { name: "Từng KOC" }).getAttribute("aria-current")).toBeNull();
  });

  it("từ link cũ ?tab=noi-dung vẫn chuyển sang được danh sách KOC", () => {
    render(<ChuyenXemKoc xem="video" sp={{ tab: "noi-dung" }} />);
    expect(thamSo(screen.getByRole("link", { name: "Từng KOC" }))).toEqual({ tab: "koc" });
  });
});

describe("LuotXemDenDonSection", () => {
  const pheu = {
    luotTruyCap: 31_480,
    luotXemTrang: null,
    tiLeChuyenDoi: 0.019,
    donSan: 600,
    gmvSan: null,
    gmvTheoNguon: { live: null, video: null, productCard: null },
    doanhSoSan: null,
    soNgayCoDoanhSo: 0,
    tiTrongGmvMax: null,
    chuoiNgay: [],
    soNgayThieu: 0,
    soNgayChuaSanSang: 0,
    mocSanSang: "2026-07-31",
  };
  const khach = {
    khachTrongKy: 10,
    khachMoiTrongKy: 7,
    khachQuayLaiTrongKy: 3,
    donHopLeTrongKy: 12,
    donThieuKhoaKhach: 0,
    khachCoSoLieuLifetime: 0,
    khachLifetimeQuayLai: 0,
  };

  it("phễu, xu hướng, khách mới/quay lại và câu độ tươi", () => {
    const { container } = render(
      <LuotXemDenDonSection
        pheu={pheu}
        khach={khach}
        donTheoNgay={[
          { date: "2026-07-01", orderCount: 4 },
          { date: "2026-07-02", orderCount: 8 },
        ]}
        chuThich={{ cau1: "Số sàn có tới ngày 31/07.", cau2: null }}
      />,
    );
    for (const ten of ["Phễu TikTok", "Xu hướng ngày", "Khách mua hàng — TikTok"]) {
      expect(screen.getByRole("heading", { name: ten })).toBeTruthy();
    }
    const o = (k: string) => container.querySelector(`[data-chi-so="${k}"]`)?.textContent ?? "";
    expect(o("luotTruyCap")).toContain("31.480");
    expect(o("luotTruyCap")).toContain("sàn báo");
    expect(o("luotXemTrang")).toContain("—");
    expect(o("donPancake")).toContain("12 đơn");
    expect(o("donPancake")).not.toContain("sàn báo");
    expect(container.textContent).toContain("7 mới / 3 quay lại");
    expect(container.textContent).toContain("Số sàn có tới ngày 31/07.");
  });
});
