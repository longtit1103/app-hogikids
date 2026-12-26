/** Link cũ vẫn mở đúng chỗ, tên KOC đi qua URL nguyên văn, và người bị che tiền không xin được kiểu xếp theo lãi. */
import { describe, expect, it } from "vitest";

import { chuanHoaThamSoMarketing, docThamSoMarketing, hrefMarketing } from "@/lib/marketing/koc/tham-so-marketing";

type Sp = Record<string, string | undefined>;
const doc = (sp: Sp, quyen = true) => docThamSoMarketing(sp, quyen);
const tuHref = (href: string) => Object.fromEntries(new URLSearchParams(href.split("?")[1] ?? ""));

describe("docThamSoMarketing", () => {
  it("mặc định: Tổng quan, xếp theo lãi, không lọc, không mở ngăn", () => {
    expect(doc({})).toEqual({ tab: "tong-quan", xem: "nguoi", xep: "lai", q: "", creator: null });
  });

  it.each(["tong-quan", "koc", "video-shop", "live-shop", "the-san-pham", "quang-cao"])("tab %s", (tab) => {
    expect(doc({ tab })).toMatchObject({ tab, xem: "nguoi" });
  });

  it.each(["linh-tinh", "constructor", ""])("tab lạ %j ⇒ Tổng quan", (tab) => {
    expect(doc({ tab }).tab).toBe("tong-quan");
  });

  it("ba cách xem của tab KOC", () => {
    expect(doc({ tab: "koc", xem: "video" }).xem).toBe("video");
    expect(doc({ tab: "koc", xem: "live" }).xem).toBe("live");
    expect(doc({ tab: "koc", xem: "la" }).xem).toBe("nguoi");
  });

  it.each<[Sp, string, string]>([
    [{ tab: "creator" }, "koc", "nguoi"],
    [{ tab: "noi-dung" }, "koc", "video"],
    [{ tab: "noi-dung", xem: "video" }, "koc", "video"],
    [{ tab: "noi-dung", xem: "la" }, "koc", "video"],
    [{ tab: "noi-dung", xem: "live" }, "koc", "live"],
    [{ tab: "noi-dung", xem: "san-pham" }, "the-san-pham", "nguoi"],
    [{ tab: "noi-dung", xem: "luot-xem" }, "tong-quan", "nguoi"],
    [{ tab: "san-pham" }, "the-san-pham", "nguoi"],
    [{ tab: "san-pham", nguon: "seller_live" }, "the-san-pham", "nguoi"],
  ])("link cũ %j ⇒ %s / %s", (sp, tab, xem) => {
    expect(doc(sp)).toMatchObject({ tab, xem });
  });

  it.each<[Sp]>([[{}], [{ tab: "tong-quan" }], [{ tab: "creator" }], [{ tab: "noi-dung", xem: "live" }], [{ tab: "quang-cao" }], [{ tab: "koc", xem: "video" }]])(
    "có ?creator= thì luôn mở ngăn ở danh sách KOC: %j",
    (sp) => {
      expect(doc({ ...sp, creator: "a" })).toMatchObject({ tab: "koc", xem: "nguoi", creator: "a" });
    },
  );

  it("không có quyền giá vốn: hai kiểu xếp theo tiền rơi về doanh thu", () => {
    expect(doc({}, false).xep).toBe("doanh-thu");
    expect(doc({ xep: "lai" }, false).xep).toBe("doanh-thu");
    expect(doc({ xep: "mat-vi-hoan" }, false).xep).toBe("doanh-thu");
    expect(doc({ xep: "so-don" }, false).xep).toBe("so-don");
    expect(doc({ xep: "mat-vi-hoan" }).xep).toBe("mat-vi-hoan");
    expect(doc({ xep: "la" }).xep).toBe("lai");
  });
});

describe("chuanHoaThamSoMarketing", () => {
  it.each<[Sp, Sp]>([
    [{}, {}],
    [{ tab: "tong-quan", range: "7d" }, { range: "7d" }],
    [{ tab: "koc", xem: "nguoi" }, { tab: "koc" }],
    [{ creator: "a" }, { tab: "koc", creator: "a" }],
    [{ tab: "creator", q: "x" }, { tab: "koc", q: "x" }],
    [{ tab: "noi-dung", xem: "live", tranglive: "2" }, { tab: "koc", xem: "live", tranglive: "2" }],
    [{ tab: "noi-dung", trangvideo: "3", taikhoan: "AFFILIATE_ACCOUNTS" }, { tab: "koc", xem: "video", trangvideo: "3" }],
    [{ tab: "noi-dung", xem: "luot-xem" }, {}],
    [{ tab: "san-pham", nguon: "seller_live", trang: "2" }, { tab: "the-san-pham", trang: "2" }],
  ])("%j ⇒ %j", (vao, ra) => {
    expect(chuanHoaThamSoMarketing(vao)).toEqual(ra);
  });
});

describe("hrefMarketing", () => {
  it.each(["a&b 100% 🎀", "", " có khoảng trắng ", "+a#b?c=d"])("tên KOC %j đi trọn một vòng URL", (creator) => {
    expect(doc(tuHref(hrefMarketing({ tab: "koc" }, { creator }))).creator).toBe(creator);
  });

  it("đổi tab giữ kỳ, bỏ trang / tìm kiếm / ngăn chi tiết", () => {
    const sp = { tab: "koc", tu: "2026-12-01", den: "2026-12-20", range: "30d", trang: "3", q: "mai", creator: "a" };
    expect(tuHref(hrefMarketing(sp, { tab: "quang-cao" }))).toEqual({ tab: "quang-cao", tu: "2026-12-01", den: "2026-12-20", range: "30d" });
    expect(tuHref(hrefMarketing(sp, { tab: null }))).toEqual({ tu: "2026-12-01", den: "2026-12-20", range: "30d" });
  });

  it("đổi tham số trong tab KOC luôn giữ tab=koc: đóng ngăn, tìm, xếp, sang trang", () => {
    expect(tuHref(hrefMarketing({ tab: "koc", creator: "a", q: "mai" }, { creator: null }))).toEqual({ tab: "koc", q: "mai" });
    // Link cũ chỉ có `creator`: đóng ngăn không được rơi về Tổng quan.
    expect(tuHref(hrefMarketing({ creator: "a", range: "7d" }, { creator: null }))).toEqual({ tab: "koc", range: "7d" });
    expect(tuHref(hrefMarketing({ tab: "creator" }, { q: "mai" }))).toEqual({ tab: "koc", q: "mai" });
    expect(tuHref(hrefMarketing({ tab: "koc" }, { xep: "so-don" }))).toEqual({ tab: "koc", xep: "so-don" });
    expect(tuHref(hrefMarketing({ tab: "koc" }, { trang: "2" }))).toEqual({ tab: "koc", trang: "2" });
  });

  it("null là bỏ, undefined không ghi ra", () => {
    expect(hrefMarketing({ tab: "koc", range: undefined }, {})).toBe("/marketing?tab=koc");
    expect(hrefMarketing({}, {})).toBe("/marketing");
  });

  it("đang ở link cũ vẫn đổi được cách xem", () => {
    expect(doc(tuHref(hrefMarketing({ tab: "noi-dung" }, { xem: "live" })))).toMatchObject({ tab: "koc", xem: "live" });
    expect(doc(tuHref(hrefMarketing({ tab: "noi-dung", xem: "live" }, { xem: null })))).toMatchObject({ tab: "koc", xem: "nguoi" });
    expect(doc(tuHref(hrefMarketing({ tab: "san-pham" }, { trang: "2" })))).toMatchObject({ tab: "the-san-pham" });
  });
});
