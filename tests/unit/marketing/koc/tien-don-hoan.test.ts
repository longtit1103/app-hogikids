/** Một đơn hoàn mất bao nhiêu: chỉ in "mất 0 ₫" khi TikTok thật sự không trừ đồng nào. */
import { describe, expect, it } from "vitest";

import type { DonCuaKoc, QuyetToanDonHoan } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { tienDonHoan } from "@/lib/marketing/koc/tien-don-hoan";

import { donGia, tienGia } from "./don-gia-koc";

const qt = (o: Partial<QuyetToanDonHoan>): QuyetToanDonHoan => ({ doanhThu: 0, phi: 0, hoaHong: 0, ship: 0, rong: 0, ...o });
const CHUA_GHI_PHI = tienGia({ chuaChotPhi: true });
const cua = (o: Partial<DonCuaKoc>) => tienDonHoan({ ...donGia({ ketCuc: "hoan", tien: CHUA_GHI_PHI }), quyetToan: null, ...o });

describe("đơn hoàn app chưa ghi phí", () => {
  it.each([
    ["chưa quyết toán", null, { mat: "chưa chốt phí", daChot: false, vanTra: null }],
    ["TikTok đã trừ tiền", qt({ phi: -21_500, rong: -21_500 }), { mat: "TikTok trừ 21.500 ₫", daChot: true, vanTra: null }],
    ["có doanh thu nhưng trừ xong vẫn âm", qt({ doanhThu: 10_000, rong: -5_000 }), { mat: "TikTok trừ 5.000 ₫", daChot: true, vanTra: null }],
    ["TikTok chốt 0 ₫", qt({}), { mat: "mất 0 ₫", daChot: true, vanTra: null }],
    ["TikTok vẫn trả tiền", qt({ doanhThu: 250_000, rong: 190_000 }), { mat: null, daChot: true, vanTra: "TikTok vẫn trả 190.000 ₫" }],
  ])("%s", (_, quyetToan, mong) => {
    expect(cua({ quyetToan })).toEqual(mong);
  });
});

describe("đơn khác", () => {
  it("app đã ghi phí: luôn in số của app, kèm khoản TikTok vẫn trả nếu có", () => {
    const tien = tienGia({ matViHoan: 21_500 });
    expect(cua({ tien, quyetToan: qt({ rong: -30_000 }) })).toEqual({ mat: "mất 21.500 ₫", daChot: true, vanTra: null });
    expect(cua({ tien, quyetToan: qt({ doanhThu: 9, rong: 7 }) })).toEqual({ mat: "mất 21.500 ₫", daChot: true, vanTra: "TikTok vẫn trả 7 ₫" });
  });

  it("đơn hủy chỉ nói khi thật sự bị giữ phí; đơn hợp lệ không nói gì", () => {
    expect(cua({ ketCuc: "huy", tien: tienGia() }).mat).toBeNull();
    expect(cua({ ketCuc: "huy", tien: tienGia({ matViHoan: 3_000 }) }).mat).toBe("mất 3.000 ₫");
    expect(cua({ ketCuc: "hop-le", tien: tienGia(), quyetToan: qt({ doanhThu: 9, rong: 9 }) })).toEqual({ mat: null, daChot: true, vanTra: null });
  });

  it("bị che tiền: không một chữ nào, kể cả khi dữ liệu còn mang số quyết toán", () => {
    expect(cua({ tien: null, quyetToan: qt({ doanhThu: 9, rong: 9 }) })).toEqual({ mat: null, daChot: true, vanTra: null });
    expect(cua({ tien: null, quyetToan: qt({ rong: -9 }) })).toEqual({ mat: null, daChot: true, vanTra: null });
  });
});
