// @vitest-environment jsdom
/**
 * Hàng số tổng của tab Quảng cáo: hàm thuần cộng từ bảng chiến dịch + bốn thẻ.
 * Luật: thiếu dữ liệu ⇒ `null` và hiện "—", không bao giờ cộng thiếu hay hiện 0 thay.
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { TheSoQuangCao } from "@/components/marketing/the-so-quang-cao";
import { tongQuangCao, type TongQuangCao } from "@/lib/marketing/tong-quang-cao";
import type { ChienDichQuangCao, QuangCaoTheoChienDich } from "@/lib/reports/marketing/quang-cao-chien-dich-kieu-du-lieu";

afterEach(cleanup);

function chienDich(ghiDe: Partial<ChienDichQuangCao>): ChienDichQuangCao {
  return {
    campaignId: "c1",
    ten: "Chiến dịch",
    khongRoChienDich: false,
    soDongGop: 1,
    nguon: "TIKTOK_ADS",
    chiTieu: 0,
    hienThi: null,
    click: null,
    ctr: null,
    cpm: null,
    cpc: null,
    donSan: null,
    cpo: null,
    gmvSan: null,
    chiGmvMax: null,
    roiSan: null,
    ...ghiDe,
  };
}

function bang(dong: ChienDichQuangCao[], tongChiTieu: number): QuangCaoTheoChienDich {
  return { chienDich: dong, tongChiTieu, nguonCoChiSo: [], nguonThieuChiSo: [] };
}

describe("tongQuangCao", () => {
  const gmvA = chienDich({ campaignId: "a", chiTieu: 600_000, chiGmvMax: 500_000, donSan: 10, gmvSan: 2_000_000 });
  // Tỉ số của A và B phải khác nhau (chi mỗi đơn 50.000 ↔ 100.000, doanh số mỗi đồng 4 ↔ 7): bằng nhau thì
  // bản tính "trung bình các tỉ số" cũng ra đúng số và test không bắt được.
  const gmvB = chienDich({ campaignId: "b", chiTieu: 300_000, chiGmvMax: 300_000, donSan: 3, gmvSan: 2_100_000 });
  // Meta không có chi GMV Max ⇒ không góp vào đơn, chi mỗi đơn, doanh số — chỉ góp vào tổng chi.
  const meta = chienDich({ campaignId: "m", nguon: "META", chiTieu: 100_000 });

  it("chỉ xét chiến dịch có chiGmvMax; chi là tổng mọi nguồn", () => {
    expect(tongQuangCao(bang([gmvA, gmvB, meta], 1_000_000))).toEqual({
      chi: 1_000_000,
      donSan: 13,
      chiMoiDon: 800_000 / 13,
      doanhSoMoiDong: 5.125,
    });
  });

  it("một chiến dịch GMV Max thiếu số đơn ⇒ đơn và chi mỗi đơn là null, không cộng thiếu", () => {
    const kq = tongQuangCao(bang([gmvA, { ...gmvB, donSan: null }], 900_000));
    expect(kq.donSan).toBeNull();
    expect(kq.chiMoiDon).toBeNull();
    expect(kq.doanhSoMoiDong).toBe(5.125);
  });

  it("0 đơn ⇒ chi mỗi đơn null", () => {
    const kq = tongQuangCao(bang([{ ...gmvA, donSan: 0 }], 600_000));
    expect(kq.donSan).toBe(0);
    expect(kq.chiMoiDon).toBeNull();
  });

  it("một chiến dịch thiếu doanh số ⇒ null; doanh số 0 vẫn tính", () => {
    expect(tongQuangCao(bang([gmvA, { ...gmvB, gmvSan: null }], 900_000)).doanhSoMoiDong).toBeNull();
    expect(tongQuangCao(bang([{ ...gmvA, gmvSan: 0 }, { ...gmvB, gmvSan: 0 }], 900_000)).doanhSoMoiDong).toBe(0);
  });

  it("không có chiến dịch GMV Max nào ⇒ ba số kia null, không phải 0", () => {
    expect(tongQuangCao(bang([meta], 100_000))).toEqual({
      chi: 100_000,
      donSan: null,
      chiMoiDon: null,
      doanhSoMoiDong: null,
    });
  });
});

describe("TheSoQuangCao", () => {
  const nay: TongQuangCao = { chi: 9_400_000, donSan: 171, chiMoiDon: 54_971.4, doanhSoMoiDong: 4.23 };
  const truoc: TongQuangCao = { chi: 8_000_000, donSan: 137, chiMoiDon: 61_000, doanhSoMoiDong: 3.9 };
  const ve = (n: TongQuangCao, t: TongQuangCao | null) =>
    render(<TheSoQuangCao nay={n} truoc={t} ghiChu={t ? "So với 30 ngày trước đó." : "Chưa tải được số kỳ trước để so."} />).container;
  const the = (c: HTMLElement, khoa: string) => c.querySelector(`[data-chi-so="${khoa}"]`) as HTMLElement;

  it("bốn thẻ có số, huy hiệu so kỳ trước và dấu ?", () => {
    const c = ve(nay, truoc);
    expect(the(c, "chi").textContent).toContain("9.400.000 ₫");
    expect(the(c, "donSan").textContent).toContain("171");
    expect(the(c, "chiMoiDon").textContent).toContain("54.971 ₫");
    expect(the(c, "doanhSoMoiDong").textContent).toContain("4,2 đ");
    expect(the(c, "donSan").textContent).toContain("▲ 25%");
    expect(c.querySelectorAll('[data-chi-so] button[aria-label^="Giải thích"]')).toHaveLength(4);
    expect(c.textContent).toContain("30 ngày trước đó");
  });

  it("số sàn báo bọc SoSanBao, chi quảng cáo (tiền sổ) thì không", () => {
    const c = ve(nay, truoc);
    for (const k of ["donSan", "chiMoiDon", "doanhSoMoiDong"]) {
      expect(the(c, k).querySelector('[title*="TikTok tự nhận công"]')).not.toBeNull();
    }
    expect(the(c, "chi").querySelector('[title*="TikTok tự nhận công"]')).toBeNull();
  });

  it("không có số kỳ trước ⇒ số kỳ này giữ nguyên, không huy hiệu, có câu nói rõ", () => {
    const c = ve(nay, null);
    expect(the(c, "chi").textContent).toContain("9.400.000 ₫");
    expect(the(c, "donSan").textContent).toContain("171");
    expect(c.querySelector("[data-tone]")).toBeNull();
    expect(c.textContent).toContain("Chưa tải được số kỳ trước để so.");
    expect(c.textContent).not.toContain("30 ngày trước đó");
  });

  it("thiếu dữ liệu ⇒ — và không có huy hiệu", () => {
    const c = ve({ chi: 100_000, donSan: null, chiMoiDon: null, doanhSoMoiDong: null }, truoc);
    for (const k of ["donSan", "chiMoiDon", "doanhSoMoiDong"]) {
      expect(the(c, k).textContent).toContain("—");
      expect(the(c, k).querySelector("[data-tone]")).toBeNull();
    }
  });
});
