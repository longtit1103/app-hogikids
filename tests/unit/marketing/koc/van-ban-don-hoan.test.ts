/** Văn bản dán cho hỗ trợ TikTok: chỉ đơn hoàn, nói rõ đơn chưa chốt và đơn TikTok vẫn trả tiền để không làm bằng chứng nhầm. */
import { describe, expect, it } from "vitest";

import type { ChiTietKoc, DonCuaKoc, QuyetToanDonHoan } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { vanBanDonHoan } from "@/lib/marketing/koc/van-ban-don-hoan";

import { donGia, dongKocGia, tienGia } from "./don-gia-koc";

const qt = (o: Partial<QuyetToanDonHoan> = {}): QuyetToanDonHoan => ({ doanhThu: 0, phi: 0, hoaHong: 0, ship: 0, rong: 0, ...o });
const hoan = (o: Partial<DonCuaKoc> = {}): DonCuaKoc => ({
  ...donGia({ maDon: "MA-1", ngay: "2026-12-05", ketCuc: "hoan", sanPham: [{ ten: "Váy hoa", soLuong: 1 }], tien: tienGia({ matViHoan: 21500 }) }),
  quyetToan: null,
  ...o,
});
const vanBan = (don: DonCuaKoc[], koc = "koc_a") =>
  vanBanDonHoan({ koc, nay: dongKocGia(), truoc: null, sanPham: [], don } satisfies ChiTietKoc, "30 ngày qua").split("\n");

describe("vanBanDonHoan", () => {
  it("dòng đầu nêu KOC và kỳ, mỗi đơn hoàn một dòng", () => {
    expect(vanBan([hoan(), hoan({ maDon: "MA-2", ngay: "2026-11-30" })])).toEqual([
      "KOC: koc_a (30 ngày qua)",
      "MA-1 · 05/12 · Váy hoa · mất 21.500 ₫",
      "MA-2 · 30/11 · Váy hoa · mất 21.500 ₫",
    ]);
  });

  it("chỉ gồm đơn hoàn", () => {
    expect(vanBan([hoan({ ketCuc: "hop-le" }), hoan({ ketCuc: "huy" }), hoan({ ketCuc: "khong-ro" })])).toEqual(["KOC: koc_a (30 ngày qua)"]);
  });

  it("chưa chốt phí thì nói vậy, không in 0 ₫", () => {
    expect(vanBan([hoan({ tien: tienGia({ chuaChotPhi: true }) })])[1]).toBe("MA-1 · 05/12 · Váy hoa · chưa chốt phí");
  });

  it("app chưa ghi phí mà TikTok đã trừ thì nói TikTok trừ bao nhiêu, không nói mất 0 ₫", () => {
    const tien = tienGia({ chuaChotPhi: true });
    expect(vanBan([hoan({ tien, quyetToan: qt({ phi: -21500, rong: -21500 }) })])[1]).toBe("MA-1 · 05/12 · Váy hoa · TikTok trừ 21.500 ₫");
    expect(vanBan([hoan({ tien, quyetToan: qt({ doanhThu: 250000, rong: 190000 }) })])[1]).toBe("MA-1 · 05/12 · Váy hoa · TikTok vẫn trả 190.000 ₫");
    expect(vanBan([hoan({ tien, quyetToan: qt() })])[1]).toBe("MA-1 · 05/12 · Váy hoa · mất 0 ₫");
  });

  it("TikTok vẫn trả tiền thì ghi thêm số ròng", () => {
    expect(vanBan([hoan({ quyetToan: qt({ doanhThu: 250000, phi: -60000, rong: 190000 }) })])[1]).toBe(
      "MA-1 · 05/12 · Váy hoa · mất 21.500 ₫ · TikTok vẫn trả 190.000 ₫",
    );
    expect(vanBan([hoan({ quyetToan: qt({ rong: -21500 }) })])[1]).not.toContain("TikTok");
    // Có doanh thu quyết toán nhưng trừ xong vẫn âm thì shop không nhận được gì.
    expect(vanBan([hoan({ quyetToan: qt({ doanhThu: 10000, rong: -5000 }) })])[1]).not.toContain("TikTok");
    expect(vanBan([hoan({ quyetToan: qt({ doanhThu: 10000, rong: 0 }) })])[1]).not.toContain("TikTok");
  });

  it("bị che tiền: không có chữ mất, không có số tiền nào", () => {
    const [, dong] = vanBan([hoan({ tien: null, quyetToan: qt({ doanhThu: 1, rong: 190000 }) })]);
    expect(dong).toBe("MA-1 · 05/12 · Váy hoa");
  });

  it("đơn nhiều mẫu nêu đủ tên, không lặp; đơn không có tên sản phẩm không để ô trống", () => {
    const sanPham = [{ ten: "Váy", soLuong: 1 }, { ten: "Áo", soLuong: 2 }, { ten: "Váy", soLuong: 1 }];
    expect(vanBan([hoan({ sanPham, tien: null })])[1]).toBe("MA-1 · 05/12 · Váy, Áo");
    expect(vanBan([hoan({ sanPham: [], tien: null })])[1]).toBe("MA-1 · 05/12");
  });

  it("đơn TikTok không báo tên KOC", () => {
    expect(vanBan([], "")[0]).toBe("KOC: (TikTok không báo tên) (30 ngày qua)");
  });
});
