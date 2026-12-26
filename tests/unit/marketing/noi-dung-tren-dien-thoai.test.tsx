// @vitest-environment jsdom
/**
 * Hai tab còn lại của Marketing trên khung hẹp: bảng đổi thành thẻ (một lớp đánh dấu duy nhất), tiền không gãy trước "₫",
 * tên cột theo từ của chủ shop, phễu so kỳ trước, ghi chú kỹ thuật của quảng cáo gấp lại.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { LuotXemDenDonSection } from "@/components/marketing/luot-xem-den-don-section";
import { BangLive, BangVideo } from "@/components/marketing/noi-dung-section";
import { QuangCaoChienDichSection } from "@/components/marketing/quang-cao-chien-dich-section";
import { SanPhamNguonSection } from "@/components/marketing/san-pham-nguon-section";
import { TheSoQuangCao } from "@/components/marketing/the-so-quang-cao";

afterEach(cleanup);

const chuThich = { cau1: null, cau2: null };
const VIDEO = {
  id: "v1", tieuDe: "Video thử", loaiTaiKhoan: "OFFICIAL_ACCOUNTS", taiKhoan: "shop", dangLuc: "2026-12-01 09:15:00",
  luotXem: 1000, ctr: null, donSku: 5, gmvSan: 9_486_000, gpmSan: 700_000,
};
const PHIEN = {
  id: "l1", tieuDe: "Live thử", batDau: "2026-12-01T20:00:00", thoiLuongGiay: 90, taiKhoan: "shop",
  donSku: 4, gmvSan: 580_000, khach: 3, clickSangDon: null, spThemVaoLive: null, coTuongTac: false, cua: "koc" as const,
};
const SAN_PHAM = {
  id: "p1", ten: "Váy thử", hienThi: 500, click: 60, ctr: 0.12, tiLeThemGio: null, tiLeClickRaDon: null, donSan: 4, gmvSan: 950_000,
};

const veVideo = () =>
  render(<BangVideo video={{ mocSanSang: "2026-12-23", video: [VIDEO] } as never} cua="shop" sp={{}} trang={1} chuThich={chuThich} />);
const veLive = () => render(<BangLive live={{ mocSanSang: "2026-12-23", coCotTuongTac: true, soPhienKhongRoNgay: 0, phien: [PHIEN] }} cua="shop" sp={{}} trang={1} chuThich={chuThich} />);
const veSanPham = () =>
  render(
    <SanPhamNguonSection
      duLieu={{ mocSanSang: "2026-12-23", soNgayThieu: 0, soNgayChuaSanSang: 0, dong: [SAN_PHAM] } as never}
      khoi="seller_video" sp={{}} trang={1} chuThichSanPham={chuThich}
    />,
  );

describe.each([
  ["Video", veVideo, "9.486.000 ₫"],
  ["Phiên live", veLive, "580.000 ₫"],
  ["Sản phẩm", veSanPham, "950.000 ₫"],
])("bảng %s", (_ten, ve, tien) => {
  it("một bảng duy nhất đổi thành thẻ theo khung, không cuộn ngang", () => {
    const { container } = ve();
    expect(container.querySelectorAll("table")).toHaveLength(1);
    expect(container.querySelector(".overflow-x-auto")).toBeNull();
    expect(container.querySelector("section")!.className).toContain("@container");
    expect(container.querySelector("table")!.className).not.toContain("min-w-");
  });

  it("tên cột Đơn, Doanh số dưới câu số do TikTok báo; tiền không xuống dòng", () => {
    const { container } = ve();
    expect(container.textContent).toContain("Số do TikTok báo");
    for (const ten of ["Đơn", "Doanh số"]) {
      expect(screen.getByRole("columnheader", { name: ten })).toBeTruthy();
      expect(container.querySelector(`td[data-n="${ten}"]`)).not.toBeNull();
    }
    expect(container.textContent).not.toMatch(/GMV|Đơn SKU/);
    const oTien = container.querySelector('td[data-n="Doanh số"] > span')!;
    expect(oTien.textContent).toContain(tien);
    expect(oTien.className).toContain("whitespace-nowrap");
  });
});

describe("Lượt xem → đơn: so kỳ trước", () => {
  const pheu = {
    luotTruyCap: 1200, luotXemTrang: 2000, tiLeChuyenDoi: 0.019, donSan: 23, gmvSan: null,
    gmvTheoNguon: { live: null, video: null, productCard: null }, doanhSoSan: null, soNgayCoDoanhSo: 0, tiTrongGmvMax: null,
    chuoiNgay: [], soNgayThieu: 0, soNgayChuaSanSang: 0, mocSanSang: "2026-12-23",
  };
  const khach = {
    khachTrongKy: 0, khachMoiTrongKy: 0, khachQuayLaiTrongKy: 0, donHopLeTrongKy: 0, donThieuKhoaKhach: 0,
    khachCoSoLieuLifetime: 0, khachLifetimeQuayLai: 0,
  };
  const ve = (soSanh: React.ComponentProps<typeof LuotXemDenDonSection>["soSanh"]) =>
    render(<LuotXemDenDonSection pheu={pheu} khach={khach} donTheoNgay={[{ date: "2026-12-01", orderCount: 3 }]} chuThich={chuThich} soSanh={soSanh} />).container;
  const o = (c: HTMLElement, k: string) => c.querySelector(`[data-chi-so="${k}"]`) as HTMLElement;

  it("lượt truy cập, lượt xem trang theo %, tỉ lệ chuyển đổi theo điểm", () => {
    const c = ve({ truoc: { luotTruyCap: 1000, luotXemTrang: 2500, tiLeChuyenDoi: 0.017 }, nhan: "So với 30 ngày trước đó." });
    expect(o(c, "luotTruyCap").querySelector("[data-tone]")!.textContent).toBe("▲ 20%");
    expect(o(c, "luotXemTrang").querySelector("[data-tone]")!.textContent).toBe("▼ 20%");
    expect(o(c, "tiLeChuyenDoi").querySelector("[data-tone]")!.textContent).toBe("▲ 0,2 điểm");
    expect(c.textContent).toContain("So với 30 ngày trước đó.");
    expect(o(c, "donPancake").textContent).toContain("Đơn hợp lệ (không tính hoàn, hủy)");
    expect(c.textContent).not.toContain("Đơn (Pancake)");
  });

  it("kỳ trước thiếu số ⇒ — và nói chưa đủ để so", () => {
    const c = ve(null);
    for (const k of ["luotTruyCap", "luotXemTrang", "tiLeChuyenDoi"]) {
      expect(o(c, k).querySelector("[data-tone]")!.textContent).toBe("—");
    }
    expect(c.textContent).toContain("Chưa đủ số kỳ trước để so.");
  });
});

describe("tab Quảng cáo", () => {
  it("chi quảng cáo in đủ số; thẻ doanh số đọc thành câu", () => {
    const { container } = render(
      <TheSoQuangCao nay={{ chi: 10_954_383, donSan: 270, chiMoiDon: 40_572, doanhSoMoiDong: 4.2 }} truoc={null} ghiChu="x" />,
    );
    expect(container.querySelector('[data-chi-so="chi"]')!.textContent).toContain("10.954.383 ₫");
    expect(container.textContent).not.toContain("11 tr");
    expect(container.querySelector('[data-chi-so="doanhSoMoiDong"]')!.textContent).toContain("1 đ quảng cáo ra4,2 đsàn báodoanh số");
  });

  it("ghi chú kỹ thuật gấp sẵn, đủ câu; link Kênh đủ to để chạm", () => {
    const chienDich = {
      campaignId: "c", ten: "GMV Max thử", nguon: "TIKTOK_ADS", chiTieu: 5_000_000, hienThi: null, click: null, ctr: null,
      cpm: null, cpc: null, donSan: 10, cpo: 500_000, gmvSan: 9_000_000, roiSan: 2, chiGmvMax: 5_000_000,
      khongRoChienDich: false, soDongGop: 1,
    };
    const { container } = render(
      <QuangCaoChienDichSection
        dulieu={{ chienDich: [chienDich, { ...chienDich, campaignId: "0", chiTieu: 0 }], tongChiTieu: 5_000_000, nguonCoChiSo: [], nguonThieuChiSo: ["TIKTOK_ADS"] } as never}
        hrefDuocPhep={["/kenh"]}
      />,
    );
    const gap = [...container.querySelectorAll("details")].find((d) => d.querySelector("summary")?.textContent === "Giải thích số liệu")!;
    expect(gap.open).toBe(false);
    for (const cau of ["sàn không cung cấp chỉ số này qua API", "tự nhận công cho chiến dịch", "chưa trừ tín dụng TikTok tặng", "Không có ROAS quy về doanh thu THẬT"]) {
      expect(gap.textContent).toContain(cau);
    }
    expect(gap.textContent).not.toContain("Đã ẩn");
    expect(container.textContent).toContain("Đã ẩn 1 chiến dịch");
    expect(screen.getByRole("link", { name: "Kênh" }).className).toContain("min-h-11");
    expect(container.querySelector("table")!.className).toContain("[&_td:not(:first-child)]:whitespace-nowrap");
  });

  it("phiên live không rõ ngày: báo số phiên bị bỏ, kể cả khi bảng rỗng; không có thì im", () => {
    const ve = (phien: (typeof PHIEN)[], soPhienKhongRoNgay: number) =>
      render(<BangLive live={{ mocSanSang: "2026-12-23", coCotTuongTac: false, soPhienKhongRoNgay, phien }} cua="koc" sp={{}} trang={1} chuThich={chuThich} />)
        .container.textContent;
    expect(ve([], 2)).toContain("Có 2 phiên live TikTok gửi thiếu hoặc sai giờ bắt đầu");
    expect(ve([PHIEN], 1)).toContain("Có 1 phiên live TikTok gửi thiếu hoặc sai giờ bắt đầu");
    expect(ve([PHIEN], 0)).not.toContain("sai giờ bắt đầu");
  });
});
