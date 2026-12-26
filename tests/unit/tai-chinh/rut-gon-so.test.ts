/** Số rút gọn cho điện thoại: "185,6 tr"; dưới 1 triệu giữ `formatVnd`. */
import { describe, expect, it } from "vitest";

import { rutTrieu } from "@/lib/tai-chinh/rut-gon-so";

describe("rutTrieu", () => {
  it("rút gọn một chữ số thập phân, dấu phẩy kiểu Việt", () => {
    expect(rutTrieu(185_634_200)).toBe("185,6 tr");
    expect(rutTrieu(2_000_000)).toBe("2 tr");
    expect(rutTrieu(1_250_000_000)).toBe("1.250 tr");
  });

  it("số âm dùng dấu trừ U+2212; làm tròn đúng 2,05 ⇒ 2,1 (không sai số nhị phân)", () => {
    expect(rutTrieu(-2_050_000)).toBe("−2,1 tr");
  });

  it("dưới 1 triệu ⇒ formatVnd", () => {
    expect(rutTrieu(950_000)).toBe("950.000 ₫");
    expect(rutTrieu(-950_000)).toBe("−950.000 ₫");
  });

  it("số không hữu hạn ⇒ ném (tiền không được in sai)", () => {
    expect(() => rutTrieu(Number.NaN)).toThrow(RangeError);
  });
});
