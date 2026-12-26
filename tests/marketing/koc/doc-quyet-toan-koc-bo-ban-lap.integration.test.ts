/** TikTok có lúc gửi lại sao kê cũ dưới mã mới: số trừ của đơn hoàn trong ngăn KOC không được cộng đôi. */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { docQuyetToanKoc } from "@/lib/reports/marketing/koc/doc-quyet-toan-koc";
import { layQuyetToanDon } from "@/lib/reports/tiktok-quyet-toan-don";

import { donTienTiktok, gieoGiaoDichTho, luotDem } from "../../helpers/gieo-tien-tiktok-tho";

const hoan = { don: "900001", tao: 1_765_500_000, rong: -14_150, doanhThu: 0, them: { fee_tax_amount: "-14150", affiliate_commission_amount: "-9000" } };

beforeEach(donTienTiktok);
afterAll(async () => {
  await donTienTiktok();
  await prisma.$disconnect();
});

describe("docQuyetToanKoc bỏ giao dịch gửi lại dưới mã mới", () => {
  it("chỉ tính bản vào kho trước, khớp khối quyết toán ở mục Đơn hàng", async () => {
    await gieoGiaoDichTho({ ...hoan, ma: "GD-CU", luc: luotDem(14) });
    await gieoGiaoDichTho({ ...hoan, ma: "GD-MOI", luc: luotDem(17) });
    const d = (await docQuyetToanKoc(["900001", "900002"])).get("900001");
    expect(d).toEqual({ doanhThu: 0, phi: -14_150, hoaHong: -9_000, ship: 0, rong: -14_150 });
    expect((await layQuyetToanDon("900001"))!.settlement).toBe(d!.rong);
  });

  it("điều chỉnh thật (khác số tiền) vẫn cộng đủ", async () => {
    await gieoGiaoDichTho({ ...hoan, ma: "GD-1", luc: luotDem(14) });
    await gieoGiaoDichTho({ ...hoan, ma: "GD-2", luc: luotDem(17), rong: -3_000, them: { fee_tax_amount: "-3000" } });
    expect((await docQuyetToanKoc(["900001"])).get("900001")).toMatchObject({ phi: -17_150, rong: -17_150 });
  });
});
