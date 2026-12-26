/** Khoảng ngày đã có đủ dữ liệu KOC: đơn ngoài khoảng này không được nói là "không qua KOC". */
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { docKhoangPhuKoc } from "@/lib/reports/marketing/koc/khoang-phu-koc";

import { donSachKoc, luc, NOW, taoLuotDongBo } from "./seed-koc";

beforeEach(donSachKoc);
afterAll(async () => {
  await donSachKoc();
  await prisma.$disconnect();
});

describe("docKhoangPhuKoc", () => {
  it("lượt OK 02:30 ngày 24 ⇒ phủ tới hết ngày 23", async () => {
    await taoLuotDongBo("2026-12-24T02:30:00");
    expect(await docKhoangPhuKoc(NOW)).toEqual({
      tu: "2026-04-01",
      den: "2026-12-23",
      dongBoLuc: "2026-12-24T02:30:00+07:00",
      dongBoHong: false,
    });
  });

  it("lùi đúng một ngày VN khi lượt chạy rơi ngay sau nửa đêm hoặc sát nửa đêm", async () => {
    await taoLuotDongBo("2027-01-01T00:00:00");
    expect((await docKhoangPhuKoc(luc("2027-01-01T08:00:00"))).den).toBe("2026-12-31");
    await taoLuotDongBo("2027-01-01T23:59:59");
    expect((await docKhoangPhuKoc(luc("2027-01-02T08:00:00"))).den).toBe("2026-12-31");
  });

  it("lấy lượt OK mới nhất, bỏ qua lượt lỗi và lượt của luồng khác về sau", async () => {
    await taoLuotDongBo("2026-12-22T02:30:00");
    await taoLuotDongBo("2026-12-23T02:30:00");
    await taoLuotDongBo("2026-12-24T02:30:00", { status: "ERROR" });
    await taoLuotDongBo("2026-12-24T02:31:00", { stream: "tiktok/analytics_shop" });
    expect(await docKhoangPhuKoc(NOW)).toMatchObject({ den: "2026-12-22", dongBoHong: false });
  });

  it("chỉ có lượt lỗi hoặc luồng khác ⇒ coi như chưa từng đồng bộ", async () => {
    await taoLuotDongBo("2026-12-24T02:30:00", { status: "ERROR" });
    await taoLuotDongBo("2026-12-24T02:31:00", { stream: "tiktok/analytics_shop" });
    expect(await docKhoangPhuKoc(NOW)).toEqual({ tu: "2026-04-01", den: null, dongBoLuc: null, dongBoHong: true });
  });

  it("đúng 48 giờ chưa coi là hỏng, quá 48 giờ thì hỏng nhưng vẫn báo phủ tới đâu", async () => {
    await taoLuotDongBo("2026-12-22T10:00:00");
    expect((await docKhoangPhuKoc(NOW)).dongBoHong).toBe(false);
    expect(await docKhoangPhuKoc(luc("2026-12-24T10:00:01"))).toMatchObject({ den: "2026-12-21", dongBoHong: true });
  });
});
