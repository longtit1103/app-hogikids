import { describe, expect, it } from "vitest";

import { B_T12, ITEMS_T12, PHI_SAN_T12, VOUCHER_T12 } from "./du-lieu-mau-lai-lo";
import { buildPnlLineItems } from "@/lib/reports/pnl-line-items";
import { noiDungHoiDong } from "@/lib/tai-chinh/nhan-dong-lai-lo";
import { TU_DIEN } from "@/lib/tai-chinh/tu-dien-thuat-ngu";

const dong = (id: string) => ITEMS_T12.find((i) => i.id === id)!;

describe("noiDungHoiDong", () => {
  it("dòng lợi nhuận ròng: câu từ điển + hint đã đổi chữ cấm ('biên ròng' → tỉ lệ lợi nhuận ròng)", () => {
    // Kỳ có thu nhập tài chính ⇒ hint dùng chữ "biên ròng" của nguồn dùng chung.
    const item = buildPnlLineItems({ ...B_T12, financialIncome: 500_000 }, PHI_SAN_T12, VOUCHER_T12).find((i) => i.id === "netProfit")!;
    expect(item.hint).toContain("biên ròng");
    const nd = noiDungHoiDong(item);
    expect(nd.startsWith(TU_DIEN["ln-rong"])).toBe(true);
    expect(nd).toContain("tỉ lệ lợi nhuận ròng trên doanh thu");
    expect(nd).not.toMatch(/biên/);
  });

  it("dòng có note: note ở đoạn cuối, sau câu từ điển", () => {
    const item = dong("sellerDiscount");
    expect(item.note).toBeTruthy();
    const doan = noiDungHoiDong(item).split("\n");
    expect(doan[0]).toBe(TU_DIEN["giam-gia-nguoi-ban"]);
    expect(doan[doan.length - 1]).toBe(item.note);
  });

  it("dòng có cả hint lẫn note: từ điển → hint → note", () => {
    const item = { ...dong("cogs"), hint: "HINT", note: "NOTE" };
    expect(noiDungHoiDong(item).split("\n")).toEqual([TU_DIEN["gia-von"], "HINT", "NOTE"]);
  });

  it("dòng không hint/note: đúng câu từ điển", () => {
    const item = dong("listPrice");
    // `listPrice` có hint; bỏ cả hai để thử nhánh rỗng.
    expect(noiDungHoiDong({ ...item, hint: undefined, note: undefined })).toBe(TU_DIEN["gia-niem-yet"]);
  });

  it("không dòng nào của cây có nội dung chứa chữ cấm", () => {
    for (const item of ITEMS_T12) expect(noiDungHoiDong(item), `dòng ${item.id}`).not.toMatch(/\bLN\b|COGS|GMV|biên/i);
  });
});
