import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";
import { format } from "date-fns";

import { ingestPancake, resetRawPancake, testPrisma } from "./ingest-raw";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * Smoke — Dashboard / Lãi/Lỗ / Kênh + drill-down `/kenh/:id`.
 * Seed 1 đơn Shopee COMPLETED "hôm nay" (đơn gốc, không phải mirror kho) qua
 * chính luồng `/api/ingest/raw` (Bronze → Silver; không ghi Prisma tay để dựng dữ liệu
 * nghiệp vụ) — neo ngày "hôm nay" (không dùng fixture ngày cố định) để LUÔN rơi vào
 * "Tháng này" bất kể tháng chạy test, đưa Dashboard/`/kenh`/`/kenh/shopee` ra khỏi
 * empty-state. Assert PRESENCE (không assert tổng tiền chính xác) — chịu được dữ liệu
 * tích lũy từ các spec khác chạy chung test DB.
 */

const TODAY = format(new Date(), "yyyy-MM-dd");

/**
 * Id fixture mang dấu thời gian nên mỗi lượt chạy sinh một sản phẩm/đơn MỚI; không dọn thì DB e2e
 * (sống qua nhiều lượt) phình dần và đẩy sản phẩm của spec khác (views.spec mở "/san-pham" trang đầu,
 * sắp theo tên) sang trang 2. Dọn cả trước (sót từ lượt bị ngắt) lẫn sau.
 */
async function donDuLieuKenh(): Promise<void> {
  const prisma = testPrisma();
  try {
    await prisma.order.deleteMany({ where: { pancakeId: { startsWith: "E2E-KENH-ORDER-" } } });
    await prisma.product.deleteMany({ where: { pancakeId: { startsWith: "E2E-KENH-P-" } } });
  } finally {
    await prisma.$disconnect();
  }
}

test.afterAll(donDuLieuKenh);

test.beforeAll(async () => {
  await donDuLieuKenh();
  const stamp = Date.now();
  const sku = `E2E-KENH-SKU-${stamp}`;

  // Bronze dedupe theo hash payload: raw sót từ lần chạy trước ⇒ land 0 ⇒ transform không chạy.
  await resetRawPancake();
  await ingestPancake({
    products: [
      {
        id: `E2E-KENH-P-${stamp}`,
        name: "SP Kênh Test",
        variations: [
          {
            id: `E2E-KENH-V-${stamp}`,
            display_id: sku,
            retail_price: 150000,
            remain_quantity: 50,
            average_imported_price: 50000,
          },
        ],
      },
    ],
    orders: [
      {
        id: `E2E-KENH-ORDER-${stamp}`,
        status: 3, // delivered → COMPLETED, tính vào P&L
        inserted_at: `${TODAY}T10:00:00.000000`,
        order_sources_name: "Shopee",
        marketplace_id: "-3",
        total_price: 300000,
        total_discount: 0,
        fee_marketplace: 20000,
        customer: { name: "E2E Khách Kênh" },
        items: [
          {
            quantity: 2,
            discount_each_product: 0,
            variation_info: { display_id: sku, name: "SP Kênh Test", retail_price: 150000 },
          },
        ],
      },
    ],
  });
});

async function login(page: Page): Promise<void> {
  await page.goto("/dang-nhap");
  await page.getByLabel("Email").fill(TEST_USER_EMAIL);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(TEST_USER_PASSWORD);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL("/");
}

test.describe("Smoke — Dashboard / Lãi/Lỗ / Kênh", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("Dashboard hiện 4 thẻ số + tròn tình trạng đơn", async ({ page }) => {
    // Thẻ số là <button aria-pressed> — neo bằng role để chữ "Doanh số" ở nơi khác (khối Tiền đi đâu, Theo kênh)
    // không làm phép kiểm xanh kể cả khi hàng thẻ biến mất.
    for (const ten of ["Doanh số", "Chi phí", "Lợi nhuận", "Đơn hợp lệ"]) {
      await expect(page.getByRole("button", { name: new RegExp(`^${ten}`) })).toBeVisible();
    }
    await expect(page.getByText("Tình trạng đơn", { exact: true })).toBeVisible();
    await expect(page.getByText("Tiền bán hàng đi đâu", { exact: true })).toBeVisible();
    await expect(page.getByText("Theo kênh", { exact: true })).toBeVisible();
    // Thẻ đồng bộ đã rời trang chủ (chỉ còn ở /cai-dat).
    await expect(page.getByText("Tình trạng đồng bộ")).toHaveCount(0);
  });

  test("/tai-chinh?tab=loi-lo hiện dòng LN ròng + badge tạm tính", async ({ page }) => {
    await page.goto("/tai-chinh?tab=loi-lo");
    const dongLnRong = page.getByRole("region", { name: "Bảng Lãi/Lỗ" }).getByRole("row", { name: /^Lợi nhuận ròng/ });
    await expect(dongLnRong).toBeVisible();
    // Neo vào dấu "?" của nhãn "tạm tính" (chỉ có trên màn) — chú thích bản in ẩn trên màn cũng chứa cụm này.
    await expect(dongLnRong.getByRole("button", { name: "Giải thích: tạm tính" })).toBeVisible();
  });

  /**
   * Chú thích các khoản mục nằm sau dấu "?" (bảng gọn hơn hẳn khi không in mọi
   * lời giải thích ra màn). Nếu nút đó không mở được thì toàn bộ phần giải thích
   * biến mất khỏi app mà nhìn bảng vẫn thấy "bình thường".
   *
   * Phải khẳng định chú thích BAN ĐẦU KHÔNG hiện rồi mới rê chuột: bản test cũ
   * chỉ `click()` — mà Playwright tự di chuột tới nút trước khi bấm, nên hover đã
   * mở sẵn và phép kiểm xanh kể cả khi thao tác bấm hỏng hoàn toàn.
   */
  test("/tai-chinh?tab=loi-lo — dấu ? mở chú thích khi rê chuột, đóng khi rời", async ({ page }) => {
    await page.goto("/tai-chinh?tab=loi-lo");

    // Thẻ "Bốn số chính" phía trên cũng có dấu "?" cùng tên — kiểm dấu "?" của chính bảng Lãi/Lỗ.
    const nut = page.getByRole("region", { name: "Bảng Lãi/Lỗ" }).getByRole("button", { name: /^Giải thích: Doanh thu$/ });
    // Neo vào ĐÚNG popup, không phải text bất kỳ: bản sao chú thích dành cho máy
    // in luôn nằm sẵn trong DOM (chỉ ẩn trên màn) nên đếm theo text sẽ ra 1 kể cả
    // khi popup chưa mở — phép kiểm thành vô nghĩa.
    const popup = page.getByRole("tooltip").filter({ hasText: /Tiền hàng shop thực bán được/ });
    await expect(nut).toBeVisible();
    await expect(popup).toHaveCount(0); // chưa đụng vào thì không được hiện sẵn

    await nut.hover();
    await expect(popup).toBeVisible();

    // Rời chuột sang chỗ khác thì phải đóng — kẹt mở sẽ che mất các dòng bên dưới.
    await page.getByRole("heading", { name: "Tài chính" }).first().hover();
    await expect(popup).toHaveCount(0);
  });

  test("/bao-cao?tab=pnl (URL cũ) redirect sang hub Tài chính", async ({ page }) => {
    await page.goto("/bao-cao?tab=pnl");
    await expect(page).toHaveURL(/\/tai-chinh\?tab=loi-lo/);
    await expect(
      page.getByRole("region", { name: "Bảng Lãi/Lỗ" }).getByRole("row", { name: /^Lợi nhuận ròng/ }),
    ).toBeVisible();
  });

  test("/bao-cao (URL cũ) mở trang Sản phẩm, giữ kỳ; tab xu hướng mở Lãi/Lỗ, giữ kỳ", async ({ page }) => {
    await page.goto("/bao-cao?tab=san-pham&kenh=shopee&tu=2026-06-01&den=2026-06-30");
    await expect(page).toHaveURL(/\/san-pham\?kenh=shopee&tu=2026-06-01&den=2026-06-30$/);
    await page.goto("/bao-cao?tab=xu-huong&range=last_month");
    await expect(page).toHaveURL(/\/tai-chinh\?tab=loi-lo&range=last_month$/);
  });

  test("/kenh hiện kênh Shopee trong bảng xếp hạng", async ({ page }) => {
    await page.goto("/kenh");
    await expect(page.getByText("Shopee", { exact: true }).filter({ visible: true }).first()).toBeVisible();
    // Lối sang chi tiết quảng cáo (giữ từ trang cũ) nằm dưới thẻ Quảng cáo.
    await expect(page.getByRole("link", { name: "Xem quảng cáo ›" })).toHaveAttribute("href", "/marketing?tab=quang-cao");
  });

  // 8 thẻ KPI cũ thay bằng 4 thẻ số + thác "Từ doanh thu đến lợi nhuận" (đủ mọi số; chữ AOV/ROAS/LN đã đổi theo luật
  // chữ: "Giá trị đơn trung bình", "Doanh thu trên mỗi đồng quảng cáo", "Lợi nhuận kênh"); Hoàn/Bom ⇒ khối "Hoàn và huỷ".
  test("/kenh/shopee hiện 4 thẻ số, thác lợi nhuận và khối hoàn/huỷ", async ({ page }) => {
    await page.goto("/kenh/shopee");
    const the = page.getByRole("region", { name: "Số liệu chính của kênh" });
    for (const ten of ["Doanh thu", "Lợi nhuận kênh", "Số đơn", "Quảng cáo"]) {
      // Nhãn đi kèm nút "?" trong cùng khối ⇒ khớp chuỗi con, không `exact`.
      await expect(the.getByText(ten).first(), ten).toBeVisible();
    }
    await expect(the.getByText(/giá trị đơn trung bình/i).first()).toBeVisible();
    const thac = page.getByRole("region", { name: "Từ doanh thu đến lợi nhuận" });
    for (const ten of ["Giá vốn", "Phí sàn", "Quảng cáo", "Lợi nhuận kênh"]) {
      await expect(thac.getByText(ten).filter({ visible: true }).first(), ten).toBeVisible();
    }
    await expect(page.getByRole("heading", { name: /Hoàn và huỷ/ })).toBeVisible();
  });

  test("/kenh/shopee có khối sản phẩm trên kênh", async ({ page }) => {
    await page.goto("/kenh/shopee");
    await expect(page.getByRole("heading", { name: /Sản phẩm trên kênh này/ })).toBeVisible();
  });

  test("/kenh/shopee tab Đơn hàng: đơn sàn không có cột Khách, không lộ tên khách, ô tìm không nhắc tên khách", async ({ page }) => {
    await page.goto("/kenh/shopee");
    // Đơn seed có mã sàn nhưng tên khách "E2E Khách Kênh" — bảng phải hiện đơn mà KHÔNG hiện tên.
    await expect(page.getByRole("columnheader", { name: "Tổng tiền" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Khách", exact: true })).toHaveCount(0);
    await expect(page.getByText("E2E Khách Kênh")).toHaveCount(0);
    await expect(page.getByText("Khách sàn")).toHaveCount(0);
    await expect(page.getByPlaceholder("Tìm mã đơn, mã sàn…")).toBeVisible();
    await expect(page.getByPlaceholder("Tìm mã đơn, tên khách…")).toHaveCount(0);
  });

  test("picker toàn cục theo kịp URL khi drill client-side đổi tu/den (không kẹt nhãn cũ)", async ({ page }) => {
    // Bug: DateRangeProvider chỉ đọc URL lúc mount → điều hướng soft đổi
    // ?tu=&den= không cập nhật nhãn picker. Kịch bản thật: drill dòng P&L (Giá vốn hàng bán)
    // sang /san-pham?tu=&den= — cùng là route áp picker toàn cục.
    await page.goto("/tai-chinh?tab=loi-lo");
    const picker = page.getByRole("group", { name: "Chọn khoảng thời gian" });
    await expect(picker).toBeVisible();
    // Trước drill: đang ở preset "Tháng này" → CHƯA có nhãn khoảng ngày "dd/MM – dd/MM".
    const customLabel = picker.getByText(/\d{2}\/\d{2}\s*[–-]\s*\d{2}\/\d{2}/);
    await expect(customLabel).toHaveCount(0);

    // Dòng "Giá vốn hàng bán" luôn hiện khi tháng có doanh thu (đơn seed hôm nay) → là Next
    // <Link> (soft-nav, KHÔNG remount provider) sang /san-pham gắn
    // tu/den = trọn tháng đang xem. Soft-nav là điều kiện ĐANG được kiểm: chỉ
    // effect sync (không phải mount effect) mới cập nhật nhãn — nếu dòng giá vốn đổi
    // thành full-reload, mount effect sẽ che mất effect sync hỏng.
    await page.getByRole("link", { name: "Giá vốn hàng bán" }).click();
    await expect(page).toHaveURL(/\/san-pham\?/);
    await expect(page).toHaveURL(/tu=\d{4}-\d{2}-\d{2}/);

    // Sau fix: picker nhận tu/den từ URL → nhãn "Tùy chọn" đổi thành khoảng ngày.
    await expect(customLabel).toBeVisible();

    // Guard: drill soft-nav CHỈ đổi nhãn hiển thị, KHÔNG ghi lựa chọn đã lưu
    // (cookie `hogikids_khoang_ngay` — nếu ghi, phiên sau mở app URL sạch sẽ kẹt
    // range drill thay vì "Tháng này"). Cookie chỉ giữ lựa chọn CÓ CHỦ Ý trong bộ
    // chọn — test này chưa chọn gì (context mới) ⇒ KHÔNG được có cookie đó.
    const cookies = await page.context().cookies();
    expect(cookies.find((c) => c.name === "hogikids_khoang_ngay")).toBeUndefined();
  });

  test("giữ lựa chọn preset khi soft-nav sang route URL sạch (không âm thầm reset về Tháng này)", async ({
    page,
  }) => {
    // Chốt chặn nhánh "URL sạch → GIỮ lựa chọn in-memory" của effect sync: dễ
    // hồi quy nếu ai đó thêm else-branch reset. Dùng /kenh ↔ "/" (Dashboard) vì
    // cả hai đều có bộ chọn ngày toàn cục và điều hướng giữa chúng giữ URL sạch.
    // Đáp án số liệu lấy từ CHÍNH server trước (URL tường minh không đổi lựa chọn đã lưu).
    await page.goto("/?range=7d");
    const dung7d = await page.locator("[data-khoang-server]").getAttribute("data-khoang-server");
    await page.goto("/kenh");
    const sevenDays = page.getByRole("button", { name: "7 ngày" });
    await sevenDays.click();
    // Lựa chọn lưu vào cookie (URL giữ sạch) — nút đổi khi server trả nhãn + số liệu mới.
    await expect(sevenDays).toHaveClass(/bg-surface-card/); // active

    // Soft-nav sang Dashboard qua logo (Link href="/", KHÔNG mang ?range) → URL sạch.
    await page.getByRole("link", { name: "HogiKids" }).first().click();
    await expect(page).toHaveURL(/^http:\/\/localhost:3000\/$/);

    // Nút "7 ngày" vẫn active (lựa chọn dính), KHÔNG bị reset về "Tháng này" — và SỐ LIỆU server
    // cũng là 7 ngày (#254: nhãn và số luôn cùng một khoảng; đáp án lấy từ chính server).
    await expect(page.getByRole("button", { name: "7 ngày" })).toHaveClass(/bg-surface-card/);
    await expect(page.locator("[data-khoang-server]")).toHaveAttribute("data-khoang-server", dung7d ?? "");
  });

  test("/kenh/khong-ton-tai redirect về /kenh", async ({ page }) => {
    // KHÔNG assert toast "Không tìm thấy kênh" ở đây — sonner tự dismiss
    // (~4s) và ChannelNotFoundToast tự dọn `?loi=` khỏi URL ngay khi mount,
    // nên đến lúc assertion chạy có thể toast đã biến mất (flaky). Điều
    // khoản e2e chỉ yêu cầu "redirects to /kenh" — kiểm URL là đủ bằng chứng
    // route id-không-hợp-lệ đã redirect đúng.
    await page.goto("/kenh/khong-ton-tai");
    await expect(page).toHaveURL(/\/kenh(\?.*)?$/);
  });
});
