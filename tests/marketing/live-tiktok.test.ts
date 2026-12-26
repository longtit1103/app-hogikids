import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { liveTiktok } from "@/lib/reports/marketing/live-tiktok";

import { SHOP_TIKTOK_SHOP } from "../helpers/shop-ids-fixture";
import { docFixtureJson, landFixture, landJson } from "./helpers/land-fixture";

/**
 * BẢNG PHIÊN LIVE (tab Nội dung) — thực thể có id riêng, lọc theo `start_time` (hai khuôn: epoch
 * giây dạng CHUỖI, hoặc chữ ngày giờ VN), KHÔNG có chuỗi ngày nên KHÔNG có `soNgayThieu` (A4 + brief Step 5).
 *
 * Hai lời khai đáng tiền:
 *  1. Biên kỳ tính theo GIỜ VN. Phiên 00:00–06:59 giờ VN nằm ở ngày HÔM TRƯỚC theo UTC — đọc nhầm
 *     là phiên rơi khỏi kỳ mà không ai thấy.
 *  2. `thoiLuongGiay` = end − start (sàn KHÔNG trả `duration` cho phiên của creator), và cụm cột
 *     tương tác chỉ bật khi CÓ ít nhất một phiên có `interaction_performance`.
 */

const KY = (tu: string, den: string) => ({
  from: new Date(`${tu}T00:00:00+07:00`),
  to: new Date(`${den}T00:00:00+07:00`),
});

type EnvelopeLive = { data: { live_stream_sessions: Record<string, unknown>[] } };

beforeEach(async () => {
  await prisma.rawTiktokShopAnalyticsLive.deleteMany();
  await prisma.rawTiktokShopAnalyticsVideo.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("liveTiktok", () => {
  it("3 phiên trong tháng 8: thời lượng tính từ end − start, tỉ lệ khuôn '0.00%', tiền khuôn '0'", async () => {
    await landFixture("tiktok/analytics_lives", "shop-lives.json");

    const r = await liveTiktok(KY("2026-08-01", "2026-08-31"));

    expect(r.phien.map((p) => p.id)).toEqual([
      "7671268054237514504", // 07/08 19:38 — mới nhất trước
      "7670797759402822421", // 06/08 13:13
      "7668935874625751828", // 01/08 12:48
    ]);
    const ngan = r.phien.find((p) => p.id === "7670797759402822421")!;
    expect(ngan.thoiLuongGiay).toBe(3); // ca biên "bấm nhầm"
    expect(ngan.batDau).toBe("2026-08-06T13:13:33+07:00");
    const dai = r.phien.find((p) => p.id === "7668935874625751828")!;
    expect(dai.thoiLuongGiay).toBe(7_719);
    expect(dai.clickSangDon).toBe(0); // parse "0.00%"
    expect(dai.gmvSan).toBe(0); // parse {amount:"0"} — khuôn KHÔNG thập phân
    expect(dai.donSku).toBe(0);
    expect(dai.khach).toBe(0);
    expect(dai.spThemVaoLive).toBe(1);
    expect(dai.taiKhoan).toBe("creator_10");
    expect(dai.coTuongTac).toBe(false);
    // Fixture chụp lúc shop chưa tự live ⇒ 0/3 phiên có interaction_performance ⇒ UI ẨN cả cụm cột tương tác.
    expect(r.coCotTuongTac).toBe(false);
    expect(r.mocSanSang).toBe("2026-08-07");
  });

  it("kỳ 06/08 đúng 1 ngày ⇒ đúng 1 phiên", async () => {
    await landFixture("tiktok/analytics_lives", "shop-lives.json");

    const r = await liveTiktok(KY("2026-08-06", "2026-08-06"));

    expect(r.phien.map((p) => p.id)).toEqual(["7670797759402822421"]);
  });

  it("biên kỳ theo GIỜ VN: phiên 08:00 sáng phải nằm trong kỳ của NGÀY VN đó", async () => {
    // ⚠️ Chọn 08:00 chứ KHÔNG phải 01:00, và đây là điểm dễ viết ra một lưới MÙ:
    // biên kỳ (`startOfDay`/`endOfDay` của date-fns) chạy theo TZ TIẾN TRÌNH, nên nếu tiến trình
    // chạy UTC thì CẢ biên LẪN phiên cùng dịch −7 giờ. Phiên 01:00 giờ VN (epoch 1786212000) vì
    // thế vẫn lọt kỳ 09/08 dưới CẢ HAI múi giờ — đo tay: VN [true], UTC [true] ⇒ không phân biệt
    // được gì. Phiên 08:00 giờ VN (1786237200 = 01:00 UTC ngày 09/08) thì rơi RA NGOÀI biên kỳ
    // 09/08 tính theo UTC (kết thúc lúc 23:59:59 UTC ngày 08/08) ⇒ ca này ĐỎ nếu app mất neo +07.
    const env = docFixtureJson<EnvelopeLive>("shop-lives.json");
    env.data.live_stream_sessions = [
      { ...env.data.live_stream_sessions[0], id: "9999", start_time: "1786237200", end_time: "1786237500" },
    ];
    await landJson("tiktok/analytics_lives", env);

    const trong = await liveTiktok(KY("2026-08-09", "2026-08-09"));
    expect(trong.phien.map((p) => p.id)).toEqual(["9999"]);
    expect(trong.phien[0].batDau).toBe("2026-08-09T08:00:00+07:00");
    expect((await liveTiktok(KY("2026-08-08", "2026-08-08"))).phien).toEqual([]);
  });

  it("chỉ tính phiên của shop TikTok Shop đang cấu hình (hai shop cùng DB không cộng đôi)", async () => {
    await landFixture("tiktok/analytics_lives", "shop-lives.json");
    // INSERT thẳng: `landRaw` từ chối shopId ngoài whitelist, mà ca cần mô phỏng là DB của một bản
    // clone có shop TikTok Shop KHÁC — dòng đó tồn tại hợp lệ, chỉ là không phải của shop này.
    await prisma.rawTiktokShopAnalyticsLive.create({
      data: {
        shopId: "9999999999999999999",
        externalId: "7777777777777777777",
        payloadHash: "h-shop-la",
        payload: {
          id: "7777777777777777777",
          start_time: "1785563299",
          end_time: "1785571018",
          title: "phiên shop lạ",
          username: "creator_la",
          sales_performance: { gmv: { amount: "5000000", currency: "VND" }, sku_orders: 9 },
        },
      },
    });

    const r = await liveTiktok(KY("2026-08-01", "2026-08-31"));

    expect(r.phien).toHaveLength(3);
    expect(r.phien.map((p) => p.id)).not.toContain("7777777777777777777");
  });

  it("phiên CÓ interaction_performance ⇒ bật cụm cột tương tác", async () => {
    const env = docFixtureJson<EnvelopeLive>("shop-lives.json");
    env.data.live_stream_sessions[0].interaction_performance = { viewers: 12, acu: 3 };
    await landJson("tiktok/analytics_lives", env);

    const r = await liveTiktok(KY("2026-08-01", "2026-08-31"));

    expect(r.coCotTuongTac).toBe(true);
    expect(r.phien.filter((p) => p.coTuongTac).map((p) => p.id)).toEqual(["7668935874625751828"]);
  });

  it("end_time dị ⇒ thời lượng null (không bịa 0); start_time dị ⇒ phiên không xếp được vào kỳ nào", async () => {
    const env = docFixtureJson<EnvelopeLive>("shop-lives.json");
    env.data.live_stream_sessions[0].end_time = "N/A";
    env.data.live_stream_sessions[1].start_time = "N/A";
    await landJson("tiktok/analytics_lives", env);

    const r = await liveTiktok(KY("2026-08-01", "2026-08-31"));

    expect(r.phien.find((p) => p.id === "7668935874625751828")!.thoiLuongGiay).toBeNull();
    expect(r.phien.map((p) => p.id)).not.toContain("7670797759402822421");
  });

  it("phiên của shop: có số tương tác, hoặc tên trùng tài khoản shop đã đăng video; còn lại của KOC", async () => {
    const env = docFixtureJson<EnvelopeLive>("shop-lives.json");
    const [a, b, c] = env.data.live_stream_sessions;
    a.interaction_performance = { viewers: 12 };
    b.username = "Shop_Chinh"; // khác hoa thường vẫn là một tài khoản
    c.username = "koc_dang_video";
    await landJson("tiktok/analytics_lives", env);
    const video = (id: string, author_type: string, user_name: string) => ({ id, creator: { author_type, user_name } });
    // Đăng trước kỳ 10 ngày: shop live mà cả kỳ không đăng video vẫn phải nhận ra.
    await landJson(
      "tiktok/analytics_videos",
      { code: 0, data: { videos: [video("1", "OFFICIAL_ACCOUNTS", "shop_chinh"), video("2", "AFFILIATE_ACCOUNTS", "koc_dang_video")] } },
      "2026-07-22",
    );
    const ky = KY("2026-08-01", "2026-08-31");

    expect((await liveTiktok(ky, { cua: "shop" })).phien.map((p) => p.id).sort()).toEqual([String(a.id), String(b.id)].sort());
    expect((await liveTiktok(ky, { cua: "koc" })).phien.map((p) => p.id)).toEqual([c.id]);
    expect((await liveTiktok(ky)).phien).toHaveLength(3);
  });

  it("live của KOC xếp theo doanh số, bằng nhau thì mới nhất trước; không lọc thì vẫn theo thời gian", async () => {
    const env = docFixtureJson<EnvelopeLive>("shop-lives.json");
    const cuNhat = env.data.live_stream_sessions.find((s) => s.id === "7668935874625751828")!;
    cuNhat.sales_performance = { ...(cuNhat.sales_performance as object), gmv: { amount: "250000", currency: "VND" } };
    await landJson("tiktok/analytics_lives", env);
    const ky = KY("2026-08-01", "2026-08-31");

    expect((await liveTiktok(ky, { cua: "koc" })).phien.map((p) => p.id)).toEqual(["7668935874625751828", "7671268054237514504", "7670797759402822421"]);
    expect((await liveTiktok(ky)).phien.map((p) => p.id)).toEqual(["7671268054237514504", "7670797759402822421", "7668935874625751828"]);
  });

  describe("khuôn API 202609", () => {
    const KY_T12 = KY("2026-12-01", "2026-12-31");
    const moi = () => docFixtureJson<EnvelopeLive>("shop-lives-202609.json");

    it("đọc được phiên khuôn mới, chia shop và KOC theo author_type", async () => {
      await landJson("tiktok/analytics_lives", moi());

      const r = await liveTiktok(KY_T12);

      expect(r.phien.map((p) => [p.id.slice(-1), p.cua, p.batDau, p.thoiLuongGiay, p.donSku, p.khach])).toEqual([
        ["3", "koc", "2026-12-09T19:15:30+07:00", 1_770, 1, 1],
        ["2", "shop", "2026-12-08T20:00:00+07:00", 3_600, 0, 0],
        ["1", "shop", "2026-12-07T00:30:00+07:00", 7_200, 4, 3],
      ]);
      expect(r.phien.map((p) => p.gmvSan)).toEqual([150_000, null, null]); // phiên của shop: TikTok trả USD
      expect(r.soPhienKhongRoNgay).toBe(0);
      expect(r.mocSanSang).toBe("2026-12-09");
      // 00:30 giờ VN là hôm trước theo UTC: phải nằm đúng ngày VN.
      expect((await liveTiktok(KY("2026-12-07", "2026-12-07"))).phien).toHaveLength(1);
      expect((await liveTiktok(KY("2026-12-06", "2026-12-06"))).phien).toEqual([]);
    });

    it("TikTok ghi AFFILIATE thì là KOC, dù tên trùng một tài khoản shop đã đăng video", async () => {
      await landJson("tiktok/analytics_lives", moi());
      await landJson(
        "tiktok/analytics_videos",
        { code: 0, data: { videos: [{ id: "1", creator: { author_type: "OFFICIAL_ACCOUNTS", user_name: "koc_1" } }] } },
        "2026-12-05",
      );
      expect((await liveTiktok(KY_T12, { cua: "koc" })).phien.map((p) => p.id)).toEqual(["7690000000000000003"]);
    });

    it("thiếu loại tài khoản: khối tương tác không biến phiên KOC thành phiên của shop", async () => {
      const env = moi();
      const koc = env.data.live_stream_sessions[2];
      koc.creator = { user_name: "koc_1" };
      env.data.live_stream_sessions = [koc];
      await landJson("tiktok/analytics_lives", env);
      expect((await liveTiktok(KY_T12)).phien.map((p) => p.cua)).toEqual(["koc"]);
    });

    it("phiên có cả hai khuôn trong kho thô chỉ đếm một lần, lấy bản kéo sau", async () => {
      const [p] = moi().data.live_stream_sessions;
      // Bản cũ ghi giờ bắt đầu hôm trước (bản mới được phép lấy giờ TẠO phiên): lọc kỳ trước rồi mới chọn bản là đếm ở cả hai ngày.
      const cu = {
        id: p.id, username: "shop_chinh", title: "cũ", start_time: "1796576400", end_time: "1796585400",
        sales_performance: { gmv: { amount: "1", currency: "VND" }, sku_orders: 1, customers: 1 },
      };
      const vo = (x: unknown) => ({ code: 0, data: { live_stream_sessions: [x] } });
      expect(new Date(1796576400_000).toISOString()).toBe("2026-12-06T17:00:00.000Z"); // 00:00 07/12 giờ VN
      cu.start_time = "1796572800"; // 23:00 06/12 giờ VN
      await landJson("tiktok/analytics_lives", vo(cu));
      await new Promise((r) => setTimeout(r, 5)); // `fetchedAt` chỉ tới mili giây: nạp liền tay là hai bản bằng mốc
      await landJson("tiktok/analytics_lives", vo(p));

      const r = await liveTiktok(KY_T12);
      expect(r.phien.map((x) => [x.id, x.donSku, x.batDau])).toEqual([[p.id, 4, "2026-12-07T00:30:00+07:00"]]);
      expect((await liveTiktok(KY("2026-12-06", "2026-12-06"))).phien).toEqual([]);
      expect((await liveTiktok(KY("2026-12-07", "2026-12-07"))).phien).toHaveLength(1);
    });

    it("bản kéo sau hỏng giờ thì dùng bản tốt gần nhất, phiên không biến mất", async () => {
      await landJson("tiktok/analytics_lives", moi());
      const hong = moi();
      hong.data.live_stream_sessions = [{ ...hong.data.live_stream_sessions[0], start_time: "07/12/2026 00:30" }];
      await landJson("tiktok/analytics_lives", hong);

      const r = await liveTiktok(KY_T12);
      expect(r.phien).toHaveLength(3);
      expect(r.soPhienKhongRoNgay).toBe(0);
    });

    it("doanh số phiên shop qua các đêm: có số, hỏng tiền, bù, hỏng lại ⇒ không lần nào mất số đã có", async () => {
      const [p] = moi().data.live_stream_sessions;
      const dem = async (tong: string | null, don: number) => {
        await new Promise((r) => setTimeout(r, 5));
        const sales = { ...(p.sales_performance as object), live_attributed_sku_orders: don };
        const ban = { ...p, sales_performance: sales, ...(tong ? { _tong_theo_phut: { gmv: { amount: tong, currency: "VND" } } } : {}) };
        const { landed } = await landJson("tiktok/analytics_lives", { code: 0, data: { live_stream_sessions: [ban] } });
        const [x] = (await liveTiktok(KY_T12, { cua: "shop" })).phien;
        return [landed, x.gmvSan, x.donSku];
      };
      expect(await dem(null, 4)).toEqual([1, null, 4]); // đêm đầu hỏng tiền: "—"
      expect(await dem("900000.90", 4)).toEqual([1, 900_001, 4]); // đêm sau bù: khác nội dung nên kho thô ghi được
      expect(await dem(null, 5)).toEqual([1, 900_001, 5]); // hỏng lại, số khác đã đổi: vẫn giữ doanh số đã có
      expect(await dem(null, 4)).toEqual([0, 900_001, 5]); // gửi lại y hệt đêm đầu: không ghi thêm, không mất gì
      expect(await dem("950000", 5)).toEqual([1, 950_000, 5]);
      expect(await dem(null, 6)).toEqual([1, 950_000, 6]); // mượn bản MỚI nhất có số, không phải bản đầu tiên
    });

    it("phiên từng có số VND ở bản 202509, nay bản 202609 không có tiền ⇒ giữ số VND cũ", async () => {
      const [p] = moi().data.live_stream_sessions;
      const vo = (x: unknown) => ({ code: 0, data: { live_stream_sessions: [x] } });
      await landJson("tiktok/analytics_lives", vo({
        id: p.id, username: "shop_chinh", start_time: "1796578200", sales_performance: { gmv: { amount: "880000", currency: "VND" }, sku_orders: 3 },
      }));
      await new Promise((r) => setTimeout(r, 5));
      await landJson("tiktok/analytics_lives", vo(p));
      expect((await liveTiktok(KY_T12)).phien.map((x) => [x.gmvSan, x.donSku])).toEqual([[880_000, 4]]);
    });

    it("bản hỏng giờ gửi lại vào tháng sau: phiên vẫn thuộc tháng trước, không đếm là không rõ ngày", async () => {
      const [p] = moi().data.live_stream_sessions;
      const dong = (payload: Record<string, unknown>, ngay: string) =>
        prisma.rawTiktokShopAnalyticsLive.create({
          data: { shopId: SHOP_TIKTOK_SHOP, externalId: String(p.id), payloadHash: ngay, payload: payload as never, fetchedAt: new Date(ngay) },
        });
      await dong({ ...p, start_time: "2026-11-28 20:00:00" }, "2026-11-29T02:30:00+07:00");
      await dong({ ...p, start_time: "khuôn lạ" }, "2026-12-01T02:30:00+07:00");

      expect(await liveTiktok(KY_T12)).toMatchObject({ phien: [], soPhienKhongRoNgay: 0 });
      expect((await liveTiktok(KY("2026-11-01", "2026-11-30"))).phien).toHaveLength(1);
    });

    it("phiên không bản nào đọc ra giờ thì ĐẾM, theo đúng shop hay KOC, và chỉ ở kỳ nó có thể thuộc về", async () => {
      const env = moi();
      const [a, b, c] = env.data.live_stream_sessions;
      a.start_time = "2026-12-07T00:30:00Z"; // khuôn lạ
      delete b.start_time; // tài liệu ghi được phép vắng
      c.start_time = "99999999999999999999"; // từng làm tràn số, văng cả trang
      await landJson("tiktok/analytics_lives", env);
      const homNay = new Date();
      const kyNay = { from: homNay, to: homNay };

      expect(await liveTiktok(kyNay)).toMatchObject({ phien: [], soPhienKhongRoNgay: 3, mocSanSang: null });
      expect((await liveTiktok(kyNay, { cua: "shop" })).soPhienKhongRoNgay).toBe(2);
      expect((await liveTiktok(kyNay, { cua: "koc" })).soPhienKhongRoNgay).toBe(1);
      expect((await liveTiktok(KY("2025-01-01", "2025-01-31"))).soPhienKhongRoNgay).toBe(0); // kéo lùi tối đa 90 ngày
      expect((await liveTiktok(KY("2099-01-01", "2099-01-31"))).soPhienKhongRoNgay).toBe(0); // chưa live thì chưa thể có trong kho
    });
  });
});
