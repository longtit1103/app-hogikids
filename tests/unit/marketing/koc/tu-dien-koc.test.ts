/** Từ điển "?" của tab KOC: khoá không giẫm lên từ điển khác, chữ không dùng thuật ngữ, lãi luôn kèm "trước quảng cáo". */
import { describe, expect, it } from "vitest";

import { TU_DIEN_KOC } from "@/lib/marketing/koc/tu-dien-koc";
import { TU_DIEN_SAN_PHAM } from "@/lib/san-pham/tu-dien-san-pham";
import { TU_DIEN, TU_DIEN_KENH } from "@/lib/tai-chinh/tu-dien-thuat-ngu";

const muc = Object.entries(TU_DIEN_KOC);

describe("TU_DIEN_KOC", () => {
  it("không trùng khoá từ điển Tài chính, Kênh, Sản phẩm", () => {
    const khac = [TU_DIEN, TU_DIEN_KENH, TU_DIEN_SAN_PHAM];
    expect(muc.map(([k]) => k).filter((k) => khac.some((d) => Object.hasOwn(d, k)))).toEqual([]);
  });

  it("không viết tắt hay thuật ngữ tiếng Anh", () => {
    for (const [k, cau] of muc) expect(cau, k).not.toMatch(/\b(GMV|ROI|SKU|CTR|LN|COGS|AOV|Ads)\b/i);
  });

  it("Mất vì hoàn nói đúng cách ghi khi app chưa có phí mà TikTok đã quyết toán", () => {
    expect(TU_DIEN_KOC["koc-mat-vi-hoan"]).toContain("TikTok trừ");
    expect(TU_DIEN_KOC["koc-mat-vi-hoan"]).not.toContain("ghi số app đang có");
  });

  it("giải thích số lãi thì nói rõ là trước quảng cáo", () => {
    for (const k of ["koc-lai-con-lai", "koc-lai-moi-don", "koc-can-xem-lai"] as const) expect(TU_DIEN_KOC[k], k).toMatch(/trước quảng cáo/i);
  });

  it("số đơn và tỉ lệ hoàn nêu đủ hai chỗ khác mục Kênh", () => {
    expect(TU_DIEN_KOC["koc-don"]).toMatch(/Kênh chỉ đếm đơn hợp lệ/);
    expect(TU_DIEN_KOC["koc-ti-le-hoan"]).toMatch(/Kênh gộp cả đơn hoàn và đơn hủy/);
  });

  it("các câu người thiếu quyền giá vốn đọc được không nhắc tới lãi, lỗ, giá vốn", () => {
    for (const k of ["koc-don", "koc-doanh-thu", "koc-ti-le-hoan", "koc-don-tu-dau", "koc-can-xem-lai-nv", "koc-hoa-hong", "koc-hoan", "koc-huy", "koc-don-qua-koc", "koc-doanh-thu-qua-koc", "koc-nguon-shop", "koc-nguon-koc", "koc-gop-suc-quang-cao"] as const) {
      expect(TU_DIEN_KOC[k], k).not.toMatch(/lãi|lỗ|giá vốn|mất vì hoàn/i);
    }
  });
});
