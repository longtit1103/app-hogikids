import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MarketingTabNav, type MarketingTab } from "@/components/marketing/marketing-tab-nav";

/**
 * Chuyển tab PHẢI giữ kỳ đang xem — khuôn `tabHref` của `/tai-chinh`.
 * Mất kỳ khi đổi tab = chủ shop đang soi tháng 7 bấm sang "Nội dung" thì nhảy về tháng này
 * mà không có dấu hiệu gì.
 */
function ve(tab: MarketingTab, sp: Record<string, string | undefined>) {
  const html = renderToStaticMarkup(createElement(MarketingTabNav, { tab, sp }));
  return [...html.matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)].map(([, thuocTinh, nhan]) => {
    const href = /href="([^"]*)"/.exec(thuocTinh)?.[1].replaceAll("&amp;", "&") ?? "";
    const url = new URL(href, "http://x");
    return {
      nhan: nhan.replaceAll("&amp;", "&"),
      duongDan: url.pathname,
      thamSo: Object.fromEntries(url.searchParams),
      dangChon: thuocTinh.includes('aria-current="page"'),
    };
  });
}

describe("MarketingTabNav", () => {
  it("đúng 6 tab theo thứ tự, Tổng quan mặc định không ghi ?tab=", () => {
    const tab = ve("tong-quan", {});
    expect(tab.map((t) => t.nhan)).toEqual(["Tổng quan", "KOC", "Video shop", "Live shop", "Thẻ sản phẩm", "Quảng cáo"]);
    expect(tab.map((t) => t.thamSo)).toEqual([
      {},
      { tab: "koc" },
      { tab: "video-shop" },
      { tab: "live-shop" },
      { tab: "the-san-pham" },
      { tab: "quang-cao" },
    ]);
    expect(tab.every((t) => t.duongDan === "/marketing")).toBe(true);
    expect(tab.map((t) => t.dangChon)).toEqual([true, false, false, false, false, false]);
  });

  it("giữ kỳ (tu/den, preset), bỏ tham số riêng của tab cũ", () => {
    const tab = ve("koc", {
      tab: "koc",
      xem: "live",
      trang: "2",
      q: "abc",
      creator: "koc_a",
      tu: "2026-07-01",
      den: "2026-07-31",
    });
    expect(tab[0].thamSo).toEqual({ tu: "2026-07-01", den: "2026-07-31" });
    expect(tab[5].thamSo).toEqual({ tab: "quang-cao", tu: "2026-07-01", den: "2026-07-31" });
    expect(ve("tong-quan", { range: "last_month" })[1].thamSo).toEqual({ tab: "koc", range: "last_month" });
  });
});
