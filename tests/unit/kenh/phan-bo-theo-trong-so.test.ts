/**
 * Phân bổ tiền đơn về dòng hàng (lãi sản phẩm trên kênh): phần dư lớn nhất ⇒ Σ = tổng ĐÚNG TỪNG ĐỒNG mọi ca, kể cả
 * số âm, số lớn (BigInt), trọng số 0 ở vài dòng; trọng số không dùng được ⇒ theo số lượng ⇒ chia đều.
 */
import { describe, expect, it } from "vitest";

import { chiaTheoTrongSo, trongSoDong } from "@/lib/reports/lai-san-pham-theo-kenh";

const tong = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

describe("chiaTheoTrongSo", () => {
  it("3 dòng số lẻ: phần dư về dòng có phần lẻ lớn nhất", () => {
    // 97.774 × w / 101.105: phần nguyên 32.234 / 42.978 / 22.560 (Σ 97.772), phần lẻ ,81 / ,78 / ,40 ⇒ dư 2 về dòng 1 và 2.
    expect(chiaTheoTrongSo(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(chiaTheoTrongSo(97_774, [33_333, 44_443, 23_329])).toEqual([32_235, 42_979, 22_560]);
    expect(chiaTheoTrongSo(10, [1, 2, 3])).toEqual([2, 3, 5]);
  });

  it("âm (voucher vượt doanh thu) chia đối xứng, không ra -0", () => {
    const ra = chiaTheoTrongSo(-100, [1, 1, 1]);
    expect(ra).toEqual([-34, -33, -33]);
    expect(Object.is(chiaTheoTrongSo(-1, [0, 1])[0], 0)).toBe(true);
  });

  it("Σ = tổng với số lớn và trọng số 0 (bộ ngẫu nhiên có hạt giống)", () => {
    let hat = 12345;
    const ngauNhien = (n: number) => {
      hat = (hat * 1_103_515_245 + 12_345) % 2_147_483_648;
      return hat % n;
    };
    for (let lan = 0; lan < 500; lan++) {
      const w = Array.from({ length: 1 + ngauNhien(6) }, () => ngauNhien(4) === 0 ? 0 : ngauNhien(3_000_000_000));
      if (tong(w) === 0) w[0] = 1;
      const t = ngauNhien(2) ? ngauNhien(2_000_000_000) : -ngauNhien(2_000_000_000);
      const ra = chiaTheoTrongSo(t, w);
      expect(tong(ra)).toBe(t);
      ra.forEach((x, i) => { if (w[i] === 0) expect(x).toBe(0); });
    }
  });

  it("đầu vào sai ⇒ ném (không lặng lẽ chia lệch)", () => {
    expect(() => chiaTheoTrongSo(10, [0, 0])).toThrow();
    expect(() => chiaTheoTrongSo(10, [1, -1, 2])).toThrow();
    expect(() => chiaTheoTrongSo(1.5, [1])).toThrow();
  });
});

describe("trongSoDong", () => {
  it("giá trị dòng = unitPrice × quantity − lineDiscount", () => {
    expect(trongSoDong([{ quantity: 2, unitPrice: 100, lineDiscount: 10 }, { quantity: 1, unitPrice: 50, lineDiscount: 0 }])).toEqual([190, 50]);
  });
  it("Σ giá trị = 0 hoặc có dòng âm ⇒ theo số lượng; số lượng cũng không dùng được ⇒ chia đều", () => {
    expect(trongSoDong([{ quantity: 1, unitPrice: 0, lineDiscount: 0 }, { quantity: 2, unitPrice: 0, lineDiscount: 0 }])).toEqual([1, 2]);
    expect(trongSoDong([{ quantity: 1, unitPrice: 10, lineDiscount: 20 }, { quantity: 3, unitPrice: 10, lineDiscount: 0 }])).toEqual([1, 3]);
    expect(trongSoDong([{ quantity: 0, unitPrice: 0, lineDiscount: 0 }, { quantity: 0, unitPrice: 0, lineDiscount: 0 }])).toEqual([1, 1]);
  });
});
