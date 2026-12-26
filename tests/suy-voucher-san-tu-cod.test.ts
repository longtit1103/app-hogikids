import { describe, expect, it } from "vitest";

import { suyVoucherSanTuCod } from "@/lib/ingest/suy-voucher-san-tu-cod";

/**
 * Luật suy khoản sàn tài trợ Pancake bỏ trống, dùng `cod` làm trọng tài.
 *
 * Trọng tâm test KHÔNG phải "bù đúng số" mà là "TỪ CHỐI bù đúng lúc": đây là luật duy nhất trong
 * app tự cộng thêm vào doanh thu, nên mỗi cửa nó bước qua nhầm là một lần tiền bị thổi lên mà không
 * ai biết. Ba ca chuẩn giữ đúng quan hệ số của đơn thật, số tiền hư cấu.
 */

const NEN = {
  maDon: "TEST-1",
  status: "COMPLETED" as const,
  grossTotal: 350_000,
  sumEachDiscount: 142_250,
  voucherSanDaKhai: 0,
  cod: 184_300,
  feeMarketplace: 54_700,
  discountMucDon: 0,
  tienShip: 0,
  dungPhiThat: true,
};

describe("suyVoucherSanTuCod — ba đơn Pancake bỏ trống ô sàn tài trợ", () => {
  it("đơn #148: suy ra đúng 31.250 đ (TikTok API xác nhận cùng số)", () => {
    expect(suyVoucherSanTuCod(NEN).boSung).toBe(31_250);
  });

  it("đơn #171: suy ra đúng 24.800 đ", () => {
    const kq = suyVoucherSanTuCod({
      ...NEN,
      maDon: "171",
      grossTotal: 400_000,
      sumEachDiscount: 135_800,
      cod: 211_300,
      feeMarketplace: 77_700,
    });
    expect(kq.boSung).toBe(24_800);
  });

  it("đơn #114: sàn tài trợ TOÀN BỘ khoản giảm — shop không giảm đồng nào", () => {
    const kq = suyVoucherSanTuCod({
      ...NEN,
      maDon: "114",
      grossTotal: 230_000,
      sumEachDiscount: 19_400,
      cod: 179_150,
      feeMarketplace: 50_850,
    });
    expect(kq.boSung).toBe(19_400); // = trọn Σ giảm giá dòng, vẫn trong hạn cho phép
  });

  it("có bù thì phải nói ra, không sửa tiền im lặng", () => {
    expect(suyVoucherSanTuCod(NEN).canhBao).toMatch(/sàn tài trợ 31250/);
  });
});

describe("suyVoucherSanTuCod — các cửa PHẢI từ chối bù", () => {
  it("đơn khớp đẳng thức → không đụng gì (311/314 đơn rơi vào đây)", () => {
    // itemsTotal 207.750 = cod 153.050 + phí 54.700 ⇒ khớp, không lệch
    const kq = suyVoucherSanTuCod({ ...NEN, cod: 207_750 - 54_700 });
    expect(kq).toEqual({ boSung: 0, canhBao: null });
  });

  it("Pancake ĐÃ khai voucher sàn → tin số nó khai, không suy diễn đè lên", () => {
    const kq = suyVoucherSanTuCod({ ...NEN, voucherSanDaKhai: 20_000 });
    expect(kq).toEqual({ boSung: 0, canhBao: null });
  });

  it("kênh dùng phí ước tính % → không có trọng tài, bỏ qua", () => {
    expect(suyVoucherSanTuCod({ ...NEN, dungPhiThat: false })).toEqual({ boSung: 0, canhBao: null });
  });

  it("thiếu cod (null hoặc 0) → không có gì để đối chiếu", () => {
    expect(suyVoucherSanTuCod({ ...NEN, cod: null })).toEqual({ boSung: 0, canhBao: null });
    expect(suyVoucherSanTuCod({ ...NEN, cod: 0 })).toEqual({ boSung: 0, canhBao: null });
  });

  it("app ghi THỪA so với mốc cod → KHÔNG tự sửa, chỉ cảnh báo", () => {
    // cod nhỏ đi ⇒ mốc Pancake thấp hơn tiền hàng app đang ghi.
    const kq = suyVoucherSanTuCod({ ...NEN, cod: 100_000 });
    expect(kq.boSung).toBe(0);
    expect(kq.canhBao).toMatch(/bất thường/);
  });

  it("lệch vượt Σ giảm giá dòng → lệch đến từ chỗ khác, KHÔNG tự sửa", () => {
    // Giảm giá dòng chỉ 10.000 mà thiếu tới 127.700 ⇒ không thể là phần sàn gánh trong khoản giảm đó.
    const kq = suyVoucherSanTuCod({ ...NEN, sumEachDiscount: 10_000, grossTotal: 121_300 });
    expect(kq.boSung).toBe(0);
    expect(kq.canhBao).toMatch(/vượt Σ giảm giá dòng/);
  });

  it("đơn có phí ship → cod gồm ship, KHÔNG suy khoản sàn tài trợ", () => {
    // Ca có thật (số minh hoạ): lệch 38.000 đ đúng bằng `shipping_fee`, KHÔNG phải sàn tài trợ.
    const kq = suyVoucherSanTuCod({ ...NEN, tienShip: 38_000 });
    expect(kq.boSung).toBe(0);
    expect(kq.canhBao).toMatch(/tiền ship/);
  });

  it("chênh phí ship (diff_shipping_fee) cũng chặn — gặp ở đơn khác", () => {
    // Ca có thật (số minh hoạ): lệch 6.500 đ đúng bằng `diff_shipping_fee`.
    const kq = suyVoucherSanTuCod({ ...NEN, tienShip: 6_500 });
    expect(kq.boSung).toBe(0);
  });

  it("ship ÂM cũng phải chặn (hoàn phí ship) — không được lọt vì dấu", () => {
    expect(suyVoucherSanTuCod({ ...NEN, tienShip: -5_000 }).boSung).toBe(0);
  });

  it("đơn RETURNED → tuyệt đối không suy, cũng không cảnh báo (ngoài vùng luật được chứng minh)", () => {
    // Cùng hình dạng lệch mà đơn hợp lệ được bù 31.250 — đơn hoàn thì KHÔNG: luật chỉ được chứng
    // minh trên đơn HỢP LỆ; trên đơn hoàn `fee_marketplace` là số tạm và `total_discount` hay bị
    // đảo khoản, đẳng thức mất nền (đo prod: đã có đơn hoàn/hủy bị suy oan).
    expect(suyVoucherSanTuCod({ ...NEN, status: "RETURNED" })).toEqual({ boSung: 0, canhBao: null });
  });

  it("đơn CANCELLED → như đơn RETURNED, không suy không báo", () => {
    expect(suyVoucherSanTuCod({ ...NEN, status: "CANCELLED" })).toEqual({ boSung: 0, canhBao: null });
  });

  it("đơn PENDING/SHIPPING (chưa chốt tiền) cũng KHÔNG suy — luật chỉ chạy trên đơn ĐÃ GIAO XONG", () => {
    // Nhóm này NẰM TRONG doanh thu P&L nên suy oan ở đây nặng hơn cả đơn hoàn: cùng hình dạng dữ
    // liệu (cod > 0, phí 0 vì sàn chưa đối soát) là +310.000 thổi thẳng vào P&L. Tập chứng minh
    // gần như toàn đơn đã hoàn tất — chưa từng đo trên đơn đang xử lý; đơn chưa xong thì
    // chờ giao xong re-sync sẽ suy sau, không mất gì.
    expect(suyVoucherSanTuCod({ ...NEN, status: "PENDING" })).toEqual({ boSung: 0, canhBao: null });
    expect(suyVoucherSanTuCod({ ...NEN, status: "SHIPPING" })).toEqual({ boSung: 0, canhBao: null });
  });

  it("sàn gánh TRỌN khoản giảm — cod + phí = đúng total_price", () => {
    // Ca có thật (số minh hoạ): total_price 230.000, Σ giảm giá dòng 19.400,
    // cod 179.150 + phí 50.850 = 230.000 = ĐÚNG total_price ⇒ Pancake tự chốt tiền hàng KHÔNG trừ
    // đồng giảm giá nào, tức sàn gánh trọn. `raw.total_discount` của đơn này là −19.400 (cách
    // Pancake ghi khoản sàn gánh); mapping KẸP về 0 trước khi truyền vào đây — ca đi qua đường
    // thật nằm ở `tests/ingest/pancake-mapping.test.ts`.
    const kq = suyVoucherSanTuCod({
      ...NEN,
      maDon: "580000000000001003",
      grossTotal: 230_000,
      sumEachDiscount: 19_400,
      cod: 179_150,
      feeMarketplace: 50_850,
      discountMucDon: 0,
    });
    expect(kq.boSung).toBe(19_400);
  });

  it("voucher mức đơn được tính vào đẳng thức (không bị coi là lệch)", () => {
    // Số minh hoạ: itemsTotal 326.150 = cod 247.300 + phí 72.700 + voucher đơn 6.150
    const kq = suyVoucherSanTuCod({
      maDon: "158",
      status: "COMPLETED",
      grossTotal: 400_000,
      sumEachDiscount: 134_400,
      voucherSanDaKhai: 60_550,
      cod: 247_300,
      feeMarketplace: 72_700,
      discountMucDon: 6_150,
      tienShip: 0,
      dungPhiThat: true,
    });
    expect(kq).toEqual({ boSung: 0, canhBao: null });
  });
});
