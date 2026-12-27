import { describe, expect, it } from "vitest";

import { dauCot, donViCuaKy, dungCotDon, nhanCot, nhanTrucCot, tongCacCot, type SoDonTheoNhom } from "@/lib/orders/cot-bieu-do-don-hang";

const so = (hopLe: number, hoan = 0, huy = 0): SoDonTheoNhom => ({ hopLe, hoan, huy });
const dem = (o: Record<string, SoDonTheoNhom>) => new Map(Object.entries(o));

describe("donViCuaKy", () => {
  it.each([
    [{ tu: "2026-12-01", den: "2026-12-31" }, "ngay"], // 31 ngày
    [{ tu: "2026-12-01", den: "2027-01-01" }, "tuan"], // 32 ngày
    [{ tu: "2026-01-01", den: "2026-07-03" }, "tuan"], // 184 ngày
    [{ tu: "2026-01-01", den: "2026-07-04" }, "thang"], // 185 ngày
    [null, "thang"],
  ] as const)("%j ⇒ %s", (ky, mong) => {
    expect(donViCuaKy(ky)).toBe(mong);
  });
});

describe("dauCot", () => {
  it("tuần bắt đầu thứ Hai, kể cả Chủ nhật và vắt qua năm", () => {
    expect(dauCot("2026-12-21", "tuan")).toBe("2026-12-21"); // thứ Hai
    expect(dauCot("2026-12-27", "tuan")).toBe("2026-12-21"); // Chủ nhật
    expect(dauCot("2027-01-01", "tuan")).toBe("2026-12-28");
  });
});

describe("dungCotDon", () => {
  it("theo ngày: đủ cột 0, kỳ đang chạy dừng ở hôm nay", () => {
    const cot = dungCotDon({ tu: "2026-12-01", den: "2026-12-31" }, "ngay", dem({ "2026-12-02": so(3, 1) }), "2026-12-04");
    expect(cot.map((c) => c.tu)).toEqual(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
    expect(cot[1]).toEqual({ tu: "2026-12-02", den: "2026-12-02", hopLe: 3, hoan: 1, huy: 0 });
    expect(tongCacCot(cot)).toEqual(so(3, 1));
  });

  it("theo tuần: hai đầu cắt đúng kỳ, nhãn ghi khoảng thật", () => {
    const cot = dungCotDon({ tu: "2026-10-01", den: "2026-11-10" }, "tuan", dem({ "2026-09-28": so(1), "2026-11-09": so(2) }), "2026-12-26");
    expect(cot[0]).toMatchObject({ tu: "2026-10-01", den: "2026-10-04", hopLe: 1 });
    expect(cot[1]).toMatchObject({ tu: "2026-10-05", den: "2026-10-11", hopLe: 0 });
    expect(cot.at(-1)).toMatchObject({ tu: "2026-11-09", den: "2026-11-10", hopLe: 2 });
    expect(nhanCot(cot[0], "tuan")).toBe("01/10 – 04/10/2026");
  });

  it("theo tháng: tháng cắt ghi khoảng ngày, tháng trọn thì không", () => {
    const cot = dungCotDon({ tu: "2026-01-15", den: "2026-12-31" }, "thang", dem({ "2026-01-01": so(1) }), "2026-12-26");
    expect(cot).toHaveLength(12);
    expect(nhanCot(cot[0], "thang")).toBe("Tháng 01/2026 (15/01 – 31/01)");
    expect(nhanCot(cot[1], "thang")).toBe("Tháng 02/2026");
    expect(nhanCot(cot[11], "thang")).toBe("Tháng 12/2026 (01/12 – 26/12)");
    expect(nhanTrucCot(cot[1], "thang")).toBe("02/2026");
  });

  it("tất cả thời gian: từ tháng đầu có đơn tới hôm nay, vắt qua năm", () => {
    const cot = dungCotDon(null, "thang", dem({ "2025-11-01": so(1), "2026-02-01": so(0, 0, 2) }), "2026-03-05");
    expect(cot.map((c) => c.tu)).toEqual(["2025-11-01", "2025-12-01", "2026-01-01", "2026-02-01", "2026-03-01"]);
    expect(cot.at(-1)!.den).toBe("2026-03-05");
    expect(tongCacCot(cot)).toEqual(so(1, 0, 2));
  });

  it("đơn mang ngày sau hôm nay vẫn có cột — tổng không hụt; không vượt cuối kỳ", () => {
    const ky = { tu: "2026-12-01", den: "2026-12-31" };
    const cot = dungCotDon(ky, "ngay", dem({ "2026-12-06": so(1) }), "2026-12-04");
    expect(cot.at(-1)).toMatchObject({ tu: "2026-12-06", hopLe: 1 });
    expect(dungCotDon(ky, "ngay", dem({}), "2027-02-01").at(-1)!.tu).toBe("2026-12-31");
  });

  it("không đơn nào ở tất cả thời gian, hoặc kỳ nằm trọn trong tương lai ⇒ không cột", () => {
    expect(dungCotDon(null, "thang", dem({}), "2026-12-26")).toEqual([]);
    expect(dungCotDon({ tu: "2027-01-01", den: "2027-01-31" }, "ngay", dem({}), "2026-12-26")).toEqual([]);
  });
});
