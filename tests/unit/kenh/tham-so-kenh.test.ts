/**
 * Tham số URL trang Kênh: giữ đúng tên + giá trị link cũ của `/kenh/:id` (tab, q, trang, trang_thai), `xep` của
 * `/kenh` (vai che không bao giờ ra "loi-nhuan"), href giữ kỳ.
 */
import { describe, expect, it } from "vitest";

import { resolveRangeFromParams, resolveRangePreset } from "@/lib/date-range";
import {
  docThamSoKy,
  docThamSoMotKenh,
  docThamSoSoKenh,
  giaiKyGocKenh,
  hrefMotKenh,
  hrefSoKenh,
  hrefXemDonHoanHuy,
} from "@/lib/kenh/tham-so-kenh";

describe("docThamSoKy", () => {
  it("đủ cặp tu+den ⇒ cặp; thiếu một ⇒ range; không có ⇒ rỗng; mảng ⇒ phần tử đầu", () => {
    expect(docThamSoKy({ tu: "2026-12-01", den: "2026-12-16", range: "this_month" })).toEqual({ tu: "2026-12-01", den: "2026-12-16" });
    expect(docThamSoKy({ tu: "2026-12-01", range: "last_7" })).toEqual({ range: "last_7" });
    expect(docThamSoKy({})).toEqual({});
    expect(docThamSoKy({ range: ["this_month", "today"] })).toEqual({ range: "this_month" });
  });
});

describe("giaiKyGocKenh", () => {
  const NOW = new Date(2026, 11, 16, 10, 0);
  const DA_LUU_7D = { preset: "7d" as const, range: resolveRangePreset("7d", NOW) };

  it("cùng thứ tự #254 với resolveRangeFromParams: tu/den > range > lựa chọn đã lưu > Tháng này", () => {
    const ca = [
      [{ tu: "2026-11-20", den: "2026-12-05", range: "7d" }, DA_LUU_7D],
      [{ range: "last_month" }, DA_LUU_7D],
      [{}, DA_LUU_7D],
      [{}, null],
      [{ range: "rac" }, null],
    ] as const;
    for (const [sp, daLuu] of ca) {
      expect(giaiKyGocKenh(sp, NOW, daLuu).rangeGoc, JSON.stringify(sp)).toEqual(resolveRangeFromParams(sp, NOW, daLuu));
    }
  });

  it("tên kỳ: preset ⇒ nhãn dải tab; Tùy chọn ⇒ null; mảng ⇒ phần tử đầu", () => {
    expect(giaiKyGocKenh({}, NOW, null).nhanKy).toBe("Tháng này");
    expect(giaiKyGocKenh({}, NOW, DA_LUU_7D).nhanKy).toBe("7 ngày");
    expect(giaiKyGocKenh({ range: ["yesterday", "7d"] }, NOW, DA_LUU_7D).nhanKy).toBe("Hôm qua");
    expect(giaiKyGocKenh({ tu: "2026-11-20", den: "2026-12-05" }, NOW, DA_LUU_7D).nhanKy).toBeNull();
    expect(giaiKyGocKenh({}, NOW, { preset: "custom", range: { from: NOW, to: NOW } }).nhanKy).toBeNull();
  });
});

describe("docThamSoSoKenh", () => {
  it("thiếu / lạ ⇒ loi-nhuan cho chủ shop, doanh-thu cho vai che", () => {
    expect(docThamSoSoKenh({}, true).xep).toBe("loi-nhuan");
    expect(docThamSoSoKenh({ xep: "bay-ba" }, true).xep).toBe("loi-nhuan");
    expect(docThamSoSoKenh({}, false).xep).toBe("doanh-thu");
    expect(docThamSoSoKenh({ xep: "loi-nhuan" }, false).xep).toBe("doanh-thu");
    expect(docThamSoSoKenh({ xep: "so-don" }, false).xep).toBe("so-don");
    expect(docThamSoSoKenh({ xep: "doanh-thu", range: "today" }, true)).toEqual({ xep: "doanh-thu", ky: { range: "today" } });
  });
});

describe("docThamSoMotKenh", () => {
  it("mặc định: tab đơn hàng, trang 1, không lọc; ?so_sanh= cũ bị bỏ qua", () => {
    expect(docThamSoMotKenh({ so_sanh: "1" })).toEqual({ tab: "don-hang", q: "", trang: 1, trangThai: [], ky: {} });
  });

  it("đọc đúng link cũ: tab quảng cáo, q, trang, trang_thai slug cách phẩy (slug lạ bỏ)", () => {
    const t = docThamSoMotKenh({ tab: "quang-cao", q: "AB12", trang: "3", trang_thai: "hoan_hang,huy_bom,xyz", range: "this_month" });
    expect(t).toEqual({ tab: "quang-cao", q: "AB12", trang: 3, trangThai: ["RETURNED", "CANCELLED"], ky: { range: "this_month" } });
  });

  it("tab lạ ⇒ đơn hàng; trang rác ⇒ 1", () => {
    const t = docThamSoMotKenh({ tab: "san-pham", trang: "-4" });
    expect(t.tab).toBe("don-hang");
    expect(t.trang).toBe(1);
  });
});

describe("href giữ kỳ", () => {
  const ky = { tu: "2026-12-01", den: "2026-12-16" };

  it("hrefSoKenh / hrefMotKenh", () => {
    expect(hrefSoKenh(ky)).toBe("/kenh?tu=2026-12-01&den=2026-12-16");
    expect(hrefSoKenh({ range: "today" }, "so-don")).toBe("/kenh?range=today&xep=so-don");
    expect(hrefSoKenh({})).toBe("/kenh");
    expect(hrefMotKenh("tiktok", { range: "this_month" })).toBe("/kenh/tiktok?range=this_month");
    expect(hrefMotKenh("a b", {})).toBe("/kenh/a%20b");
  });

  it("hrefXemDonHoanHuy: dấu phẩy để nguyên, neo #don-hang, đọc lại ra đúng hai trạng thái", () => {
    const href = hrefXemDonHoanHuy("shopee", ky);
    expect(href).toBe("/kenh/shopee?tab=don-hang&tu=2026-12-01&den=2026-12-16&trang_thai=hoan_hang,huy_bom#don-hang");
    const sp = Object.fromEntries(new URL(href, "http://x").searchParams);
    expect(docThamSoMotKenh(sp)).toMatchObject({ tab: "don-hang", trangThai: ["RETURNED", "CANCELLED"], ky });
    expect(hrefXemDonHoanHuy("shopee", {})).toBe("/kenh/shopee?tab=don-hang&trang_thai=hoan_hang,huy_bom#don-hang");
  });
});
