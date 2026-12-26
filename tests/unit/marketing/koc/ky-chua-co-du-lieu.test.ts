/** Kỳ chưa có ngày nào dữ liệu KOC phủ tới: khi nào số 0 theo nhóm là "chưa biết" chứ không phải "không có". */
import { describe, expect, it } from "vitest";

import { kyChuaCoDuLieuKoc } from "@/lib/marketing/koc/ky-chua-co-du-lieu";

const PHU = { tu: "2026-04-01", den: "2026-12-23", dongBoHong: false };
const HOM_NAY = { tu: "2026-12-24", den: "2026-12-24" };

describe("kyChuaCoDuLieuKoc", () => {
  it("chỉ hôm nay: dữ liệu chưa về", () => {
    expect(kyChuaCoDuLieuKoc(HOM_NAY, PHU)).toBe("chua-ve");
  });

  it("phủ một phần kỳ thì hiện như thường, kể cả chỉ chạm đúng một ngày", () => {
    expect(kyChuaCoDuLieuKoc({ tu: "2026-11-25", den: "2026-12-24" }, PHU)).toBeNull();
    expect(kyChuaCoDuLieuKoc({ tu: "2026-12-23", den: "2026-12-24" }, PHU)).toBeNull();
    expect(kyChuaCoDuLieuKoc({ tu: "2026-03-01", den: "2026-04-01" }, PHU)).toBeNull();
  });

  it("cả kỳ trước 01/04/2026: quá cũ", () => {
    expect(kyChuaCoDuLieuKoc({ tu: "2026-03-01", den: "2026-03-31" }, PHU)).toBe("qua-cu");
  });

  it("chưa từng đồng bộ được, hoặc mới phủ tới trước mốc bắt đầu", () => {
    expect(kyChuaCoDuLieuKoc(HOM_NAY, { ...PHU, den: null })).toBe("khong-co");
    expect(kyChuaCoDuLieuKoc(HOM_NAY, { ...PHU, den: "2026-03-31" })).toBe("khong-co");
  });

  it("đồng bộ đang hỏng thì không hứa ngày mai", () => {
    expect(kyChuaCoDuLieuKoc(HOM_NAY, { ...PHU, dongBoHong: true })).toBe("khong-co");
  });
});
