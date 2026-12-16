/** Href + nhãn kỳ của tab Sổ chi phí. */
import { describe, expect, it } from "vitest";

import {
  hrefSoChiPhi,
  khoangKyTruoc,
  laChuaToiNgay,
  nhanKySoSanh,
  nhanNgayChi,
} from "@/lib/expenses/so-chi-phi-dieu-huong";

const vn = (s: string) => new Date(`${s}T00:00:00+07:00`);

describe("hrefSoChiPhi", () => {
  it("giữ kỳ + bộ lọc, ghi tab=chi-phi, bỏ trang", () => {
    const href = hrefSoChiPhi({ tab: "so-chi-phi", q: "ads", tu: "2026-12-01", den: "2026-12-31", trang: "3" }, {
      danh_muc: "ads",
    });
    const p = new URL(href, "http://x").searchParams;
    expect(href.startsWith("/tai-chinh?")).toBe(true);
    expect(p.get("tab")).toBe("chi-phi");
    expect(p.get("q")).toBe("ads");
    expect(p.get("tu")).toBe("2026-12-01");
    expect(p.get("danh_muc")).toBe("ads");
    expect(p.has("trang")).toBe(false);
  });

  it("thiếu tab trên URL vẫn GIỮ bộ lọc (không rơi vào nhánh đổi tab)", () => {
    const p = new URL(hrefSoChiPhi({ q: "ship", kenh: "tiktok" }, {}), "http://x").searchParams;
    expect(p.get("q")).toBe("ship");
    expect(p.get("kenh")).toBe("tiktok");
    expect(p.get("tab")).toBe("chi-phi");
  });

  it("undefined trong thayDoi = bỏ khoá", () => {
    const p = new URL(hrefSoChiPhi({ danh_muc: "ads", q: "x" }, { danh_muc: undefined }), "http://x").searchParams;
    expect(p.has("danh_muc")).toBe(false);
    expect(p.get("q")).toBe("x");
  });

  it("tham số lặp lấy giá trị đầu", () => {
    const p = new URL(hrefSoChiPhi({ q: ["a", "b"] }, {}), "http://x").searchParams;
    expect(p.get("q")).toBe("a");
  });
});

describe("kỳ so sánh", () => {
  const thang12 = { from: vn("2026-12-01"), to: vn("2026-12-31") };

  it("khoảng liền trước cùng độ dài: 01–31/12 ⇒ 31/10–30/11", () => {
    expect(nhanKySoSanh(thang12)).toBe("so 31/10–30/11");
  });

  it("kỳ 7 ngày 09–15/12 ⇒ 02–08/12", () => {
    expect(nhanKySoSanh({ from: vn("2026-12-09"), to: vn("2026-12-15") })).toBe("so 02/12–08/12");
  });

  it("biên phải của kỳ trước là CUỐI ngày (khớp truy vấn dùng endOfDay)", () => {
    const k = khoangKyTruoc(thang12);
    expect(k.to.getHours()).toBe(23);
    expect(k.to.getMinutes()).toBe(59);
  });
});

describe("ngày của dòng", () => {
  const homNay = new Date("2026-12-15T10:00:00+07:00");

  it("25/12 > hôm nay 15/12 ⇒ chưa tới ngày; đúng hôm nay thì không", () => {
    expect(laChuaToiNgay(vn("2026-12-25"), homNay)).toBe(true);
    expect(laChuaToiNgay(vn("2026-12-15"), homNay)).toBe(false);
    expect(laChuaToiNgay(vn("2026-12-14"), homNay)).toBe(false);
  });

  it("nhãn: cùng năm dd/MM, khác năm dd/MM/yyyy", () => {
    expect(nhanNgayChi(vn("2026-12-14"), homNay)).toBe("14/12");
    expect(nhanNgayChi(vn("2025-12-14"), homNay)).toBe("14/12/2025");
  });
});
