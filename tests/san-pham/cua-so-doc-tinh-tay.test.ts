/**
 * Mốc đầu/cuối bốn cửa sổ đọc cho một "hôm nay" cố định, TÍNH TAY ra ISO UTC (giờ VN = UTC+7) — không gọi lại chính
 * hàm đang thử để dựng đáp án, nên golden theo `dungCuaSoDoc` không tự tham chiếu được.
 */
import { describe, expect, it } from "vitest";

import { chuoiNgayVnGanNhat, dungCuaSoDoc } from "@/lib/san-pham/doc/sql-gop-ban-san-pham";

const KY_TINH = { from: new Date("2026-12-01T00:00:00+07:00"), to: new Date("2026-12-18T00:00:00+07:00") };
const KY_SO_SANH = { from: new Date("2026-11-01T00:00:00+07:00"), to: new Date("2026-11-18T00:00:00+07:00") };
const iso = (k: { tu: Date; den: Date }) => [k.tu.toISOString(), k.den.toISOString()];

describe("bốn cửa sổ cho hôm nay = 18/12/2026", () => {
  const MONG = {
    // 01/12 00:00 VN … 18/12 23:59:59.999 VN
    nay: ["2026-11-30T17:00:00.000Z", "2026-12-18T16:59:59.999Z"],
    // 01/11 00:00 VN … 18/11 23:59:59.999 VN
    truoc: ["2026-10-31T17:00:00.000Z", "2026-11-18T16:59:59.999Z"],
    // 30 ngày gần nhất: 19/11 … 18/12 (hôm nay là ngày thứ 30)
    ngay30: ["2026-11-18T17:00:00.000Z", "2026-12-18T16:59:59.999Z"],
    // 60 ngày gần nhất: 20/10 … 18/12
    ngay60: ["2026-10-19T17:00:00.000Z", "2026-12-18T16:59:59.999Z"],
  };

  it.each([
    ["giữa ngày 12:00", "2026-12-18T12:00:00+07:00"],
    ["đúng 00:00:00 đầu ngày", "2026-12-18T00:00:00+07:00"],
    ["23:59:59.999 cuối ngày", "2026-12-18T23:59:59.999+07:00"],
  ])("%s ⇒ cùng bốn cửa sổ (ngày VN không trôi theo giờ trong ngày)", (_ten, luc) => {
    const cs = dungCuaSoDoc(KY_TINH, KY_SO_SANH, new Date(luc));
    expect({ nay: iso(cs.nay), truoc: iso(cs.truoc), ngay30: iso(cs.ngay30), ngay60: iso(cs.ngay60) }).toEqual(MONG);
  });

  it("sang ngày 19/12 00:00 VN: hai cửa sổ gần nhất trượt đúng một ngày, hai kỳ giữ nguyên", () => {
    const cs = dungCuaSoDoc(KY_TINH, KY_SO_SANH, new Date("2026-12-19T00:00:00+07:00"));
    expect(iso(cs.nay)).toEqual(MONG.nay);
    expect(iso(cs.truoc)).toEqual(MONG.truoc);
    expect(iso(cs.ngay30)).toEqual(["2026-11-19T17:00:00.000Z", "2026-12-19T16:59:59.999Z"]);
    expect(iso(cs.ngay60)).toEqual(["2026-10-20T17:00:00.000Z", "2026-12-19T16:59:59.999Z"]);
  });

  it("chuỗi ngày: 30 ngày từ 19/11 đến 18/12, 60 ngày từ 20/10 đến 18/12", () => {
    const now = new Date("2026-12-18T12:00:00+07:00");
    const c30 = chuoiNgayVnGanNhat(now, 30);
    const c60 = chuoiNgayVnGanNhat(now, 60);
    expect([c30[0], c30[29], c30.length]).toEqual(["2026-11-19", "2026-12-18", 30]);
    expect([c60[0], c60[59], c60.length]).toEqual(["2026-10-20", "2026-12-18", 60]);
    expect(c30[11]).toBe("2026-11-30");
    expect(c30[12]).toBe("2026-12-01");
  });
});
