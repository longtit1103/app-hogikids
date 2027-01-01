/** Href + nhãn kỳ của tab Sổ chi phí. */
import { describe, expect, it } from "vitest";

import {
  hrefSoChiPhi,
  khoangKyTruoc,
  kyDaTronNgay,
  laChuaToiNgay,
  nhanKySoSanh,
  nhanNgayChi,
} from "@/lib/expenses/so-chi-phi-dieu-huong";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";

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

  const ky = (tu: string, den: string) => ({ from: vn(tu), to: vn(den) });
  const ngay = (d: Date) => formatNgayVn(d, "yyyy-MM-dd");
  const truoc = (tu: string, den: string) => {
    const k = khoangKyTruoc(ky(tu, den));
    return [ngay(k.from), ngay(k.to)];
  };

  it.each([
    ["đầu tháng 01–04/01 ⇒ cùng ngày tháng trước", "2027-01-01", "2027-01-04", "2026-12-01", "2026-12-04"],
    ["một ngày 01/01 ⇒ 01/12", "2027-01-01", "2027-01-01", "2026-12-01", "2026-12-01"],
    ["01–30/03 ⇒ kẹp về cuối tháng 2", "2027-03-01", "2027-03-30", "2027-02-01", "2027-02-28"],
    ["01–30/03 năm nhuận ⇒ tới 29/02", "2028-03-01", "2028-03-30", "2028-02-01", "2028-02-29"],
    ["01–30/12 (thiếu ngày cuối tháng) ⇒ 01–30/11", "2026-12-01", "2026-12-30", "2026-11-01", "2026-11-30"],
    ["01–28/02 năm nhuận chưa trọn tháng ⇒ 01–28/01", "2028-02-01", "2028-02-28", "2028-01-01", "2028-01-28"],
    ["trọn tháng 2 ⇒ trọn tháng 1", "2027-02-01", "2027-02-28", "2027-01-01", "2027-01-31"],
    ["trọn tháng 2 nhuận ⇒ trọn tháng 1", "2028-02-01", "2028-02-29", "2028-01-01", "2028-01-31"],
    ["trọn tháng 3 nhuận ⇒ trọn tháng 2 (29 ngày)", "2028-03-01", "2028-03-31", "2028-02-01", "2028-02-29"],
    ["trọn tháng 1 ⇒ trọn tháng 12 năm trước", "2027-01-01", "2027-01-31", "2026-12-01", "2026-12-31"],
    ["trọn tháng 11 (30 ngày) ⇒ trọn tháng 10", "2026-11-01", "2026-11-30", "2026-10-01", "2026-10-31"],
  ])("theo tháng: %s", (_ten, tu, den, tuTruoc, denTruoc) => {
    expect(truoc(tu, den)).toEqual([tuTruoc, denTruoc]);
  });

  it.each([
    ["7 ngày 09–15/12", "2026-12-09", "2026-12-15", "2026-12-02", "2026-12-08"],
    ["không bắt đầu từ ngày 01, tới hết tháng", "2026-12-02", "2026-12-31", "2026-11-02", "2026-12-01"],
    ["vắt tháng 20/11–05/12", "2026-11-20", "2026-12-05", "2026-11-04", "2026-11-19"],
    ["bắt đầu ngày 01 nhưng vắt tháng 01/11–05/12", "2026-11-01", "2026-12-05", "2026-09-27", "2026-10-31"],
    ["cùng tên tháng khác năm 01/12/2025–05/12/2026", "2025-12-01", "2026-12-05", "2024-11-26", "2025-11-30"],
  ])("giữ luật cùng số ngày liền trước: %s", (_ten, tu, den, tuTruoc, denTruoc) => {
    expect(truoc(tu, den)).toEqual([tuTruoc, denTruoc]);
  });

  it("nhãn đi theo đúng khoảng đó", () => {
    expect(nhanKySoSanh(thang12)).toBe("so 01/11–30/11");
    expect(nhanKySoSanh(ky("2027-01-01", "2027-01-04"))).toBe("so 01/12–04/12");
    expect(nhanKySoSanh(ky("2027-02-01", "2027-02-28"))).toBe("so 01/01–31/01");
    expect(nhanKySoSanh(ky("2026-12-09", "2026-12-15"))).toBe("so 02/12–08/12");
  });

  it.each([
    ["05/01 xem 'Tháng này'", "2027-01-05", "2027-01-01", "2027-01-31", "so 01/12–04/12"],
    ["ngày cuối tháng 31/12: 01–30/12 so 01–30/11", "2026-12-31", "2026-12-01", "2026-12-31", "so 01/11–30/11"],
    ["31/03: 01–30/03 so 01–28/02", "2027-03-31", "2027-03-01", "2027-03-31", "so 01/02–28/02"],
    ["02/01 xem 'Tháng này' (mới trọn ngày 01)", "2027-01-02", "2027-01-01", "2027-01-31", "so 01/12–01/12"],
  ])("sau khi cắt tới hôm qua: %s", (_ten, homNay, tu, den, nhan) => {
    const daTron = kyDaTronNgay(ky(tu, den), new Date(`${homNay}T10:00:00+07:00`));
    expect(nhanKySoSanh(daTron!)).toBe(nhan);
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

describe("kyDaTronNgay — phần kỳ được đem so", () => {
  const now = new Date("2026-12-28T14:00:00+07:00");
  it("kỳ đã qua: giữ nguyên chính nó", () => {
    const t11 = { from: vn("2026-11-01"), to: vn("2026-11-30") };
    expect(kyDaTronNgay(t11, now)).toBe(t11);
  });
  it("tháng này (kỳ kéo tới cuối tháng): cắt tới hết hôm qua", () => {
    expect(kyDaTronNgay({ from: vn("2026-12-01"), to: vn("2026-12-31") }, now)).toEqual({
      from: vn("2026-12-01"),
      to: new Date("2026-12-27T23:59:59.999+07:00"),
    });
  });
  it("chỉ hôm nay, hoặc kỳ chưa tới: không so", () => {
    expect(kyDaTronNgay({ from: vn("2026-12-28"), to: vn("2026-12-28") }, now)).toBeNull();
    expect(kyDaTronNgay({ from: vn("2027-01-01"), to: vn("2027-01-31") }, now)).toBeNull();
  });
});
