/** Huy hiệu so kỳ trước: mũi tên theo độ lớn khoản, màu theo tốt/xấu; kỳ trước 0 ⇒ "mới phát sinh". */
import { describe, expect, it } from "vitest";

import { huyHieuSoSanh, tiLeDoanhThu } from "@/lib/tai-chinh/huy-hieu-so-sanh";

describe("huyHieuSoSanh", () => {
  it("doanh thu tăng ⇒ ▲ xanh", () => {
    expect(huyHieuSoSanh(166_250_000, 159_800_000, true)).toEqual({ chu: "▲ 4%", tone: "tot" });
  });

  it("khoản chi (số âm) phình ra ⇒ ▲ đỏ; co lại ⇒ ▼ xanh", () => {
    expect(huyHieuSoSanh(-54_730_000, -52_100_000, false)).toEqual({ chu: "▲ 5%", tone: "xau" });
    expect(huyHieuSoSanh(-4_200_000, -4_330_000, false)).toEqual({ chu: "▼ 3%", tone: "tot" });
  });

  it("nhóm trung tính ⇒ tone trung", () => {
    expect(huyHieuSoSanh(-1_000_000, -800_000, null).tone).toBe("trung");
  });

  it("không đổi / làm tròn ra 0% ⇒ —; kỳ trước 0 ⇒ mới phát sinh", () => {
    expect(huyHieuSoSanh(0, 0, true)).toEqual({ chu: "—", tone: "trung" });
    expect(huyHieuSoSanh(1_000_000, 999_000, true)).toEqual({ chu: "—", tone: "trung" });
    expect(huyHieuSoSanh(500_000, 0, false)).toEqual({ chu: "mới phát sinh", tone: "trung" });
  });

  it("lợi nhuận đổi dấu (lỗ ⇒ lãi) ⇒ theo hướng đổi của con số", () => {
    expect(huyHieuSoSanh(5_000_000, -10_000_000, true)).toEqual({ chu: "▲ 150%", tone: "tot" });
    expect(huyHieuSoSanh(-5_000_000, 10_000_000, true)).toEqual({ chu: "▼ 150%", tone: "xau" });
  });

  it("lỗ co lại vẫn là tốt dù độ lớn giảm", () => {
    expect(huyHieuSoSanh(-5_000_000, -10_000_000, true)).toEqual({ chu: "▼ 50%", tone: "tot" });
  });
});

describe("mức đổi từ 1.000% trở lên", () => {
  it("chữ gọn 'hơn 10 lần', số đủ nằm ở `day`, màu theo tốt/xấu như thường", () => {
    expect(huyHieuSoSanh(50_070_000, 1_000_000, true)).toEqual({ chu: "▲ hơn 10 lần", day: "▲ 4.907%", tone: "tot" });
    expect(huyHieuSoSanh(-50_070_000, -1_000_000, false)).toEqual({ chu: "▲ hơn 10 lần", day: "▲ 4.907%", tone: "xau" });
    expect(huyHieuSoSanh(-19_000_000, 1_000_000, true)).toEqual({ chu: "▼ hơn 10 lần", day: "▼ 2.000%", tone: "xau" });
  });

  it("ranh giới: 999% giữ nguyên số, đúng 1.000% đổi chữ", () => {
    expect(huyHieuSoSanh(10_990_000, 1_000_000, true)).toEqual({ chu: "▲ 999%", tone: "tot" });
    expect(huyHieuSoSanh(11_000_000, 1_000_000, true)).toEqual({ chu: "▲ hơn 10 lần", day: "▲ 1.000%", tone: "tot" });
  });
});

describe("tiLeDoanhThu", () => {
  it("bằng X% doanh thu; doanh thu 0 ⇒ null", () => {
    expect(tiLeDoanhThu(73_920_000, 166_250_000)).toBe("bằng 44,5% doanh thu");
    expect(tiLeDoanhThu(19_190_000, 166_250_000)).toBe("bằng 11,5% doanh thu");
    expect(tiLeDoanhThu(1, 0)).toBeNull();
  });
});
