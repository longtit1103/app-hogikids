import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import { postRawEnvelope, resetRawTiktokShopAnalytics, SHOP_TIKTOK_SHOP, testPrisma } from "./ingest-raw";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * Smoke `/marketing` — sáu tab khi chưa có dữ liệu, đổi tab GIỮ kỳ; một ngày số thật đẩy qua đường ingest. Nội dung đầy
 * đủ, link cũ và bề rộng ở `marketing-sau-tab.spec.ts`.
 * Neo bằng getByRole(link/heading) chứ KHÔNG `getByText(chuỗi ngắn).first()`: bẫy 22/08 — selector đó
 * khớp cả chú giải biểu đồ nên test vẫn xanh kể cả khi khối cần kiểm đã biến mất.
 */

async function login(page: Page): Promise<void> {
  await page.goto("/dang-nhap");
  await page.getByLabel("Email").fill(TEST_USER_EMAIL);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(TEST_USER_PASSWORD);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL("/");
}

/** Kỳ xa quá khứ, không spec nào ghi vào ⇒ "không có đơn" bất kể DB e2e tích luỹ gì. */
const KY_TRONG = "tu=2001-01-01&den=2001-01-31";

/** Tab/mục đang chọn (`aria-current="page"`) trong một thanh `nav` của trang. */
const dangChon = (page: Page, thanh: string) => page.locator("main").getByRole("navigation", { name: thanh }).locator('[aria-current="page"]');

test.describe("Marketing smoke", () => {
  /**
   * Ép baseline TRƯỚC, không chỉ dọn SAU (bài học `datGiaVonDrawer`, `tests/e2e/views.spec.ts`):
   * describe "dữ liệu TikTok Shop Analytics thật" bên dưới land 3 bảng Bronze rồi dọn ở `afterAll` —
   * nhưng nếu một lượt trước bị NGẮT GIỮA CHỪNG (crash/Ctrl+C) thì `afterAll` đó không chạy, để lại
   * dữ liệu chưa dọn. Describe NÀY chạy TRƯỚC theo thứ tự khai báo (`workers:1`/`fullyParallel:false`)
   * và không tự dọn gì — nếu không ép sạch ở đây thì assertion "Chưa kết nối TikTok Shop Analytics"
   * bên dưới sẽ đỏ VĨNH VIỄN ở MỌI lượt chạy sau, không tự chữa được.
   */
  test.beforeAll(async () => {
    await resetRawTiktokShopAnalytics();
    // Trạng thái "chưa từng đồng bộ dữ liệu KOC": xoá cả dấu vết lượt kéo affiliate của lượt chạy trước.
    const db = testPrisma();
    try {
      await db.syncLog.deleteMany({ where: { kind: "TIKTOK_SHOP_ANALYTICS", stats: { path: ["stream"], equals: "tiktok/affiliate_orders" } } });
    } finally {
      await db.$disconnect();
    }
  });

  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("sáu tab, mặc định Tổng quan", async ({ page }) => {
    await page.goto("/marketing");
    // Topbar và nội dung trang đều có `<h1>Marketing</h1>` ⇒ neo vào `<main>`.
    await expect(page.locator("main").getByRole("heading", { name: "Marketing", exact: true })).toBeVisible();
    const tab = page.locator("main").getByRole("navigation", { name: "Lăng kính marketing" }).getByRole("link");
    await expect(tab).toHaveText(["Tổng quan", "KOC", "Video shop", "Live shop", "Thẻ sản phẩm", "Quảng cáo"]);
    await expect(dangChon(page, "Lăng kính marketing")).toHaveText("Tổng quan");
  });

  test("đổi tab giữ nguyên kỳ đang chọn", async ({ page }) => {
    await page.goto("/marketing?range=last_month");
    for (const [ten, tab] of [
      ["Quảng cáo", "quang-cao"],
      ["Video shop", "video-shop"],
      ["Live shop", "live-shop"],
      ["Thẻ sản phẩm", "the-san-pham"],
      ["KOC", "koc"],
      ["Tổng quan", null],
    ] as const) {
      await page.locator("main").getByRole("link", { name: ten, exact: true }).click();
      await expect(dangChon(page, "Lăng kính marketing")).toHaveText(ten);
      await expect.poll(() => new URL(page.url()).searchParams.get("tab"), { message: ten }).toBe(tab);
      expect(new URL(page.url()).searchParams.get("range"), ten).toBe("last_month");
    }
  });

  test("nav sidebar: mục Kênh đã đổi nhãn, mục Marketing có mặt", async ({ page }) => {
    await page.goto("/kenh");
    await expect(page.getByRole("link", { name: "Kênh", exact: true }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Marketing", exact: true }).first()).toBeVisible();
  });

  test("chưa kết nối TikTok Shop Analytics: mỗi tab nói rõ, không dính khối của tab khác", async ({ page }) => {
    const main = page.locator("main");
    const chuaKetNoi = main.getByText("Chưa kết nối TikTok Shop Analytics — xem Cài đặt → Kết nối & Đồng bộ");
    for (const [them, tieuDe] of [
      ["tab=video-shop", "Video shop"],
      ["tab=live-shop", "Live shop"],
      ["tab=the-san-pham", "Thẻ sản phẩm"],
      ["tab=koc&xem=video", "Video của KOC"],
      ["tab=koc&xem=live", "Các buổi live của KOC"],
    ] as const) {
      await page.goto(`/marketing?${them}`);
      // Neo bằng heading (getByRole) chứ không getByText chuỗi ngắn.
      await expect(main.getByRole("heading", { level: 2 }), them).toHaveText([tieuDe]);
      await expect(main.getByRole("region", { name: /KOC so với|Tất cả KOC|Doanh số theo nguồn/ }), them).toHaveCount(0);
      await expect(chuaKetNoi, them).toBeVisible();
    }
    await page.goto("/marketing");
    await expect(main.getByRole("heading", { level: 2, name: "Doanh số theo nguồn" })).toBeVisible();
    await expect(chuaKetNoi).toBeVisible();
    await expect(main.locator("[data-nguon]")).toHaveCount(0);
  });

  test("số sàn có nhãn + tooltip đúng câu spec", async ({ page }) => {
    await page.goto("/marketing?tab=quang-cao");
    // Assert VÔ ĐIỀU KIỆN trước: nhánh `if` bên dưới chỉ chạy khi kỳ mặc định CÓ dòng sàn báo, nên
    // một mình nó là phép kiểm MÙ — chú thích nguồn biến mất khỏi tab vẫn xanh. Câu này luôn phải có.
    // Khớp bằng mảnh RIÊNG của câu TIKTOK_ADS trong `chu-thich-nguon.tsx`: đoạn đầu câu ("Chi tiêu lấy
    // từ Sổ chi phí…") trùng với chú thích chân BẢNG chiến dịch ⇒ locator ra 2 phần tử, vỡ strict mode.
    await expect(page.getByText(/Đơn\/GMV\/ROI lấy từ TikTok Ads — số sàn tự nhận công/)).toBeVisible();
    // `exact: true` để khớp ĐÚNG span nhãn trong `<SoSanBao>` (so-san-bao.tsx) — không exact sẽ ăn
    // luôn phụ đề tab ("… số do sàn báo, đặt cạnh số thật từ Pancake") chứa "sàn báo" như substring,
    // khiến `.first()` chọn nhầm phần tử không có attribute `title`.
    const nhan = page.getByText("sàn báo", { exact: true });
    // `count()` phải chạy trên locator GỐC (đếm được mọi badge), nhưng `toHaveAttribute` thì lấy
    // `.first()`: bảng có ≥2 cột số sàn ⇒ ≥2 badge ⇒ locator gốc vỡ strict mode và test đỏ oan.
    if (await nhan.count()) {
      await expect(nhan.first().locator("xpath=..")).toHaveAttribute(
        "title",
        /Số do TikTok tự nhận công.*doanh thu\/lãi thật xem ở Kênh \(Pancake\)/
      );
    }
  });

  test("tab KOC khi chưa từng đồng bộ dữ liệu KOC: cảnh báo, không kết luận 'không có ai cần xem lại'", async ({ page }) => {
    await page.goto(`/marketing?tab=koc&${KY_TRONG}`);
    const main = page.locator("main");
    await expect(main.getByRole("alert")).toContainText("Chưa có dữ liệu KOC.");
    await expect(main.getByRole("alert").getByRole("link", { name: "Kết nối & Đồng bộ" })).toHaveAttribute("href", "/cai-dat");
    // Kỳ chưa có ngày nào dữ liệu KOC phủ tới: danh sách và bảng nói "chưa có dữ liệu", không kết luận là không có.
    for (const khoi of ["KOC cần xem lại", "Tất cả KOC"]) {
      await expect(main.getByRole("region", { name: khoi }).getByText("Chưa có dữ liệu KOC cho kỳ này.")).toBeVisible();
    }
    await expect(main.getByText("Kỳ này chưa có KOC nào cần xem lại.")).toHaveCount(0);
    await expect(main.getByText("Kỳ này chưa có đơn nào qua KOC.")).toHaveCount(0);
    await expect(main.getByText("Kỳ này chưa có đơn TikTok nào.")).toBeVisible();
    await expect(main.locator('[data-nhom="khong-koc"] td[data-n="Đơn"]')).toHaveText("—");
  });
});

/**
 * DỮ LIỆU THẬT (fix review Task 8, Việc #8) — 3 test trên chỉ xanh qua EMPTY-STATE: `KhuTrongMarketing`
 * render `<h2>{tieuDe}</h2>` nên `getByRole("heading", {name: "Video"})` khớp CẢ KHI bảng Video bị xoá
 * sạch (DB e2e không có analytics — không phép kiểm nào ở trên từng đi qua bảng thật). Land dữ liệu
 * qua ĐÚNG đường ingest thật (`postRawEnvelope`, không tự bịa shape — record lấy khuôn từ
 * `tests/fixtures/tiktokshop/analytics/*.json`), rồi assert vào thứ CHỈ tồn tại ở nhánh CÓ dữ liệu:
 * `getByRole("table")`, `columnheader`, một ô số thật.
 *
 * Kỳ CỐ Ý là ĐÚNG MỘT NGÀY (`tu=den=NGAY`, không phải tháng/kỳ rộng hơn): `mocSanSang` là mốc
 * TOÀN BẢNG (không lọc theo kỳ, xem `moc-du-lieu-san-sang.ts`), nên nếu kỳ query rộng hơn ngày đã
 * land thì `xepNgayTheoMoc` sẽ thấy những ngày KHÔNG có dòng ⇒ `soNgayThieu > 0` ⇒ mọi tổng bị null
 * hoá — bảng vẫn "có dữ liệu" (mocSanSang không null) nhưng mọi ô số lại là "—", phá đúng thứ test
 * này cần thấy.
 *
 * `beforeAll`/`afterAll` dọn RIÊNG 4 bảng Bronze TikTok Shop Analytics (append-only trong PROD,
 * nhưng DB e2e dùng chung suốt lượt chạy) — land rồi không dọn sẽ làm `mocSanSang` hết còn `null`,
 * phá vĩnh viễn 2 test "Chưa kết nối TikTok Shop Analytics" ở describe block phía trên (chạy TRƯỚC
 * describe này theo thứ tự khai báo, `workers:1`/`fullyParallel:false` — nhưng `afterAll` vẫn phải
 * dọn sạch để LƯỢT KẾ TIẾP của toàn bộ `npm run test:e2e` không kế thừa dữ liệu của lượt này).
 */
test.describe("Marketing — dữ liệu TikTok Shop Analytics thật (đường ingest thật)", () => {
  const NGAY = "2026-01-15";
  const KY_QS = `tu=${NGAY}&den=${NGAY}`;
  // Một ngày SAU ngày đã land — không seed gì cho ngày này, để `soNgayChuaSanSang > 0` và câu
  // ĐỘ TƯƠI thật sự render (xem test "câu độ tươi hiện đúng" bên dưới, ruling P2-R42).
  const NGAY_SAU = "2026-01-16";

  const ENVELOPE_SHOP = {
    code: 0,
    message: "Success",
    data: {
      latest_available_date: NGAY,
      performance: {
        intervals: [
          {
            start_date: NGAY,
            end_date: "2026-01-16",
            traffic: { avg_visitors: 120, avg_page_views: 340 },
            sales: { orders_count: 6, gmv: { overall: { amount: "1800000.00", currency: "VND" } } },
          },
        ],
      },
    },
  };

  const ENVELOPE_PRODUCTS = {
    code: 0,
    message: "Success",
    data: {
      latest_available_date: NGAY,
      products: [
        {
          id: "E2E-SP-1",
          total_performance: {
            gmv: { amount: "950000.00", currency: "VND" },
            orders: 4,
            product_impressions: 500,
            product_clicks: 60,
            add_cart_count: 20,
          },
          seller_product_card_performance: {
            attributed_gmv: { amount: "910000.00", currency: "VND" },
            attributed_orders: 3,
            product_impressions: 400,
            product_clicks: 40,
            add_cart_count: 10,
          },
        },
      ],
    },
  };

  const ENVELOPE_VIDEOS = {
    code: 0,
    message: "Success",
    data: {
      latest_available_date: NGAY,
      videos: [
        {
          id: "E2E-VID-1",
          title: "Video test E2E marketing",
          username: "shop_hogikids",
          creator: { author_type: "OFFICIAL_ACCOUNTS", user_name: "shop_hogikids" },
          video_post_time: "2026-01-15 10:00:00",
          views: 1000,
          sku_orders: 5,
          gmv: { amount: "700000.00", currency: "VND" },
          click_through_rate: "0.1200",
          products: [],
        },
      ],
    },
  };

  /**
   * Envelope affiliate ĐÃ LÀM PHẲNG — đúng shape workflow gửi cho app (mỗi dòng SKU một record,
   * 4 trường `_don_id`/`_create_time`/`_delivery_time`/`_ngay` bơm sẵn; khuôn field lấy từ
   * `tests/fixtures/tiktokshop/affiliate/orders-search.json`, không tự bịa).
   * `_create_time` 1768446000 = 2026-01-15 10:00 giờ VN ⇒ `_ngay` = NGAY (khớp kỳ KY_QS).
   * `_don_id` trùng `Order.pancakeId` của đơn Pancake ghi ở `beforeAll` — khoá ghép duy nhất giữa hai nguồn.
   */
  const ENVELOPE_AFFILIATE = {
    code: 0,
    message: "Success",
    data: {
      total_count: 1,
      next_page_token: "",
      orders: [
        {
          _don_id: "900000000000000001",
          _create_time: 1768446000,
          _delivery_time: 1768532400,
          _ngay: NGAY,
          sku_id: "900000000000000101",
          product_id: "900000000000000201",
          quantity: 1,
          price: { amount: "201300", currency: "VND" },
          content_type: "VIDEO",
          content_id: "900000000000000301",
          creator_username: "e2e_creator_1",
          open_collaboration_id: "900000000401",
          estimated_paid_commission: { amount: "14430", currency: "VND" },
          actual_paid_commission: {},
          settlement_status: "SETTLED",
          fully_return: "No",
        },
      ],
    },
  };
  const MA_DON = "900000000000000001";

  /** Đơn Pancake mang đúng mã sàn của dòng affiliate; dọn theo mã đó. */
  async function ghiDonPancake(xoaThoi = false): Promise<void> {
    const db = testPrisma();
    try {
      await db.order.deleteMany({ where: { pancakeId: MA_DON } });
      if (xoaThoi) return;
      await db.order.create({
        data: {
          pancakeId: MA_DON,
          code: MA_DON,
          channelId: "tiktok",
          status: "COMPLETED",
          orderedAt: new Date(`${NGAY}T10:00:00+07:00`),
          itemsTotal: 201_300,
          syncedAt: new Date(),
        },
      });
    } finally {
      await db.$disconnect();
    }
  }

  test.beforeAll(async () => {
    await resetRawTiktokShopAnalytics();
    const shop = await postRawEnvelope("tiktok/analytics_shop", SHOP_TIKTOK_SHOP, ENVELOPE_SHOP);
    expect(shop.ok, `land analytics_shop: ${shop.text}`).toBe(true);
    const products = await postRawEnvelope("tiktok/analytics_products", SHOP_TIKTOK_SHOP, ENVELOPE_PRODUCTS, {
      ngay: NGAY,
    });
    expect(products.ok, `land analytics_products: ${products.text}`).toBe(true);
    const videos = await postRawEnvelope("tiktok/analytics_videos", SHOP_TIKTOK_SHOP, ENVELOPE_VIDEOS, {
      ngay: NGAY,
    });
    expect(videos.ok, `land analytics_videos: ${videos.text}`).toBe(true);
    const affiliate = await postRawEnvelope("tiktok/affiliate_orders", SHOP_TIKTOK_SHOP, ENVELOPE_AFFILIATE);
    expect(affiliate.ok, `land affiliate_orders: ${affiliate.text}`).toBe(true);
    await ghiDonPancake();
  });

  test.afterAll(async () => {
    await resetRawTiktokShopAnalytics();
    await ghiDonPancake(true);
  });

  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  /** Khối mang đúng tiêu đề này; một tab có nhiều bảng. */
  const khoi = (page: Page, ten: string) => page.locator("main section").filter({ has: page.getByRole("heading", { level: 2, name: ten, exact: true }) });

  test("tab Thẻ sản phẩm: bảng CÓ dữ liệu thật (không phải khu trống 'Chưa kết nối')", async ({ page }) => {
    await page.goto(`/marketing?tab=the-san-pham&${KY_QS}`);
    const bang = khoi(page, "Sản phẩm bán qua thẻ sản phẩm");
    await expect(bang.getByRole("table")).toBeVisible();
    await expect(bang.getByRole("columnheader", { name: "Doanh số" })).toBeVisible();
    // `Product.code` không khớp ⇒ `ten` rơi về chính id — ô CÓ THẬT trong bảng, không phải suy diễn.
    await expect(bang.getByRole("cell", { name: "E2E-SP-1" })).toBeVisible();
    // Ô SỐ THẬT: bảng có thể "— hết bảng" mà các phép kiểm trên vẫn xanh vì không chạm số nào. Doanh số của khối thẻ
    // trong fixture = 910000, khác số tổng 950000 nên đọc nhầm khối là đỏ.
    await expect(bang.getByRole("cell", { name: "910.000 ₫" })).toBeVisible();
  });

  test("tab Video shop: bảng video CÓ dòng thật (không chỉ tiêu đề rỗng)", async ({ page }) => {
    await page.goto(`/marketing?tab=video-shop&${KY_QS}`);
    const bang = khoi(page, "Video của shop");
    await expect(bang.getByRole("table")).toBeVisible();
    await expect(bang.getByRole("cell", { name: "Video test E2E marketing" })).toBeVisible();
    // Ô SỐ THẬT: "Lượt xem" fixture = 1000, doanh số = 700000.
    await expect(bang.getByRole("cell", { name: "1.000", exact: true })).toBeVisible();
    await expect(bang.getByRole("cell", { name: "700.000 ₫" })).toBeVisible();
    await expect(bang).toContainText("Số do TikTok báo");
  });

  test("Tổng quan: phễu và khối khách mua hàng", async ({ page }) => {
    await page.goto(`/marketing?${KY_QS}`);
    await expect(page.locator("main").getByRole("heading", { level: 2, name: "Phễu TikTok", exact: true })).toBeVisible();
    await expect(page.locator("main").getByRole("heading", { level: 2, name: "Khách mua hàng — TikTok" })).toBeVisible();
    // Số sàn luôn mang nhãn — kiểm vô điều kiện vì ở đây chắc chắn có số.
    await expect(page.locator('main [data-chi-so="luotTruyCap"] [title]')).toHaveAttribute("title", /Số do TikTok tự nhận công/);
  });

  test("tab KOC: dòng affiliate land qua đường ingest thật gắn vào đơn Pancake cùng mã", async ({ page }) => {
    await page.goto(`/marketing?tab=koc&${KY_QS}`);
    const dong = page.locator('main [data-koc="e2e_creator_1"]');
    await expect(dong).toContainText("201.300 ₫");
    // Nội dung `VIDEO` của dòng affiliate đưa đơn vào đúng nhóm; kỳ trước 04/2026 nên không có huy hiệu so kỳ.
    await expect(page.locator('main [data-nhom="koc-video"] td[data-n="Đơn"]')).toHaveText("1");
    await dong.getByRole("link", { name: "e2e_creator_1" }).click();
    await expect(page).toHaveURL(/creator=e2e_creator_1/);
    await expect(page.getByRole("dialog", { name: "e2e_creator_1" })).toContainText("Tất cả đơn (1)");
  });

  /**
   * Ruling P2-R42 mục 4: `KY_QS` (tu=den=NGAY) trùng đúng ngày đã land ⇒ `soNgayChuaSanSang = 0` ⇒
   * `ChuThichDoTuoiVaThieu` không bao giờ render câu #1 trong suốt bộ e2e — bug ở chính câu chữ đó
   * (vd sai `mocSanSang`/lệch stream) sẽ không một test nào bắt được. Mở kỳ tới `NGAY_SAU` (chưa land
   * gì) để `soNgayChuaSanSang = 1` và câu thật sự render.
   *
   * CÂU NÀO RENDER phụ thuộc "hôm nay" (đã cân nhắc — xem cảnh báo "test thối theo thời gian" ở B5):
   * `NGAY` cố định 2026-01-15 trong khi "hôm nay" là giờ thực khi test chạy. Backstop 7 ngày
   * (`cau-do-tuoi-du-lieu.ts`) so `mocSanSang` với "hôm nay − 7 ngày" — một khi "hôm nay" đã qua
   * ~22/01/2026 (đúng NGAY một lần, KHÔNG lặp lại: mọi lượt chạy sau đó mãi mãi ở phía "quá xa"), so
   * sánh này CHỈ CÓ THỂ ngả về nhánh "App chưa kéo được dữ liệu mới" — ổn định vĩnh viễn về sau, không
   * "tự đổi màu" thêm lần nào nữa (khác câu "Sàn mới có số tới ngày X" — câu đó cần `mocSanSang` mới
   * hơn "hôm nay − 7 ngày", không đạt được với fixture ngày cố định này).
   */
  test("tab Thẻ sản phẩm: câu độ tươi hiện đúng khi kỳ vượt mốc dữ liệu", async ({ page }) => {
    await page.goto(`/marketing?tab=the-san-pham&tu=${NGAY}&den=${NGAY_SAU}`);
    await expect(
      page.getByText("App chưa kéo được dữ liệu mới — kiểm lượt đồng bộ đêm (Cài đặt → Kết nối & Đồng bộ).")
    ).toBeVisible();
  });
});
