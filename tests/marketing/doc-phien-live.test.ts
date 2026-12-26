import { describe, expect, it } from "vitest";

import { docMocLive, docPhienLive, gopBanPhienLive, isoGioVn } from "@/lib/marketing/doc-phien-live";

import { docFixtureJson } from "./helpers/land-fixture";

type Env = { data: { live_stream_sessions: Record<string, unknown>[] } };
const MOI = () => docFixtureJson<Env>("shop-lives-202609.json").data.live_stream_sessions;

describe("docMocLive: giờ của phiên, hai khuôn", () => {
  it("cùng một thời điểm ở hai khuôn ra cùng một mốc (chuỗi mới là giờ VN)", () => {
    expect(docMocLive("1786212000")).toBe(1786212000);
    expect(docMocLive("2026-08-09 01:00:00")).toBe(1786212000);
    expect(isoGioVn(1786212000)).toBe("2026-08-09T01:00:00+07:00");
  });

  it.each([
    [undefined], [null], [""], [1786212000], ["N/A"],
    ["1786212000000"], // mili giây
    ["99999999999999999999"],
    ["2026-08-09"], ["2026-08-09T01:00:00"], ["2026-08-09 01:00:00+07:00"], ["2026-13-09 01:00:00"], ["2026-08-09 25:00:00"],
    ["2026-02-31 01:00:00"],
  ])("không đọc chắc được thì null, không đoán: %j", (v) => {
    expect(docMocLive(v)).toBeNull();
  });
});

describe("docPhienLive", () => {
  it("khuôn 202609: tên trường mới, phiên của ai theo author_type", () => {
    const [chinh, marketing, koc] = MOI().map(docPhienLive);
    expect(chinh).toMatchObject({
      tieuDe: "tieu_de_0001", taiKhoan: "shop_chinh", loai: "shop", donSku: 4, khach: 3,
      clickSangDon: 0.0206, spThemVaoLive: 12, coTuongTac: true,
    });
    expect(chinh.ketThuc! - chinh.batDau!).toBe(7_200);
    expect(marketing.loai).toBe("shop");
    // KOC có `ctor_sku_order` mà không có `ctor`; khối tương tác cũng có, không được đọc thành phiên của shop.
    expect(koc).toMatchObject({ loai: "koc", donSku: 1, khach: 1, clickSangDon: 0.0312, coTuongTac: false });
  });

  it("doanh số: phiên KOC trả VND thì đúng số quy đổi; phiên của shop trả USD thì để trống, không ra vài chục đồng", () => {
    const [shop, shopKhongBan, koc] = MOI();
    expect(docPhienLive(koc).gmvSan).toBe(150_000);
    expect(shop.sales_performance).toMatchObject({ live_attributed_gmv: { amount: "35", currency: "USD" } });
    expect(docPhienLive(shop).gmvSan).toBeNull();
    expect(docPhienLive(shopKhongBan).gmvSan).toBeNull(); // 0 đô cũng không đổi thành 0 đồng: chưa rõ có bị làm tròn mất
    // Workflow gắn thêm tổng VND của phiên: làm tròn, không cắt phần lẻ.
    expect(docPhienLive({ ...shop, _tong_theo_phut: { gmv: { amount: "900000.90", currency: "VND" } } }).gmvSan).toBe(900_001);
    expect(docPhienLive({ ...shop, _tong_theo_phut: { gmv: { amount: "35", currency: "USD" } } }).gmvSan).toBeNull();
    // Ngày TikTok sửa danh sách về nội tệ thì dùng thẳng số của danh sách.
    shop._tong_theo_phut = { gmv: { amount: "1", currency: "VND" } };
    shop.sales_performance = { live_attributed_gmv: { amount: "900000.00", currency: "VND" }, live_gmv: { amount: "700000.00", currency: "VND" } };
    expect(docPhienLive(shop).gmvSan).toBe(900_000);
  });

  it("khuôn 202609 thiếu loại tài khoản: có khối tương tác cũng không kết luận là shop", () => {
    const [, , koc] = MOI();
    koc.creator = { user_name: "koc_1" };
    expect(docPhienLive(koc)).toMatchObject({ loai: null, coTuongTac: false });
  });

  it("khuôn 202609 ghi loại có đuôi _ACCOUNTS vẫn hiểu; loại lạ thì không kết luận", () => {
    const voi = (author_type: unknown) => docPhienLive({ creator: { author_type } }).loai;
    expect(["OFFICIAL_ACCOUNTS", "MARKETING_ACCOUNTS", "AFFILIATE_ACCOUNTS"].map(voi)).toEqual(["shop", "shop", "koc"]);
    expect([undefined, "", "LOAI_LA", 1].map(voi)).toEqual([null, null, null, null]);
  });

  it("trường bán hàng vắng ⇒ null chứ không phải 0", () => {
    const [p] = MOI();
    p.sales_performance = {};
    p.traffic = {};
    expect(docPhienLive(p)).toMatchObject({ donSku: null, gmvSan: null, khach: null, clickSangDon: null, spThemVaoLive: null });
  });

  it("gộp các bản của một phiên: bản mới nhất thắng, chỉ mượn doanh số khi bản đó không có", () => {
    const [shop] = MOI();
    const co = (amount: string, don: number) => ({
      ...shop, sales_performance: { ...(shop.sales_performance as object), live_attributed_sku_orders: don }, _tong_theo_phut: { gmv: { amount, currency: "VND" } },
    });
    const khong = { ...co("0", 9), _tong_theo_phut: undefined };
    const gop = (...ban: unknown[]) => { const { phien, viTri } = gopBanPhienLive(ban); return [phien.gmvSan, phien.donSku, viTri]; };
    expect(gop(co("200", 5), co("100", 4))).toEqual([200, 5, 0]);
    expect(gop(khong, co("200", 5), co("100", 4))).toEqual([200, 9, 0]); // bản thiếu tiền về sau không che số đã có
    expect(gop(co("0", 5), co("100", 4))).toEqual([0, 5, 0]); // 0 đồng là số thật, không mượn
    expect(gop(khong)).toEqual([null, 9, 0]);
    expect(gop({ ...khong, start_time: "lạ" }, co("100", 4))).toEqual([100, 4, 1]);
    expect(gop({ ...khong, start_time: "lạ" })).toEqual([null, 9, -1]);
  });

  it("khuôn 202509 đọc như cũ", () => {
    const [p] = docFixtureJson<Env>("shop-lives.json").data.live_stream_sessions;
    expect(docPhienLive(p)).toMatchObject({
      taiKhoan: "creator_10", loai: null, batDau: 1785563299, donSku: 0, gmvSan: 0, khach: 0, clickSangDon: 0, spThemVaoLive: 1,
    });
  });

  it.each([[null], [undefined], ["x"], [[]], [{}]])("payload hỏng %j không làm văng", (v) => {
    expect(docPhienLive(v)).toMatchObject({ batDau: null, gmvSan: null, coTuongTac: false });
  });
});
