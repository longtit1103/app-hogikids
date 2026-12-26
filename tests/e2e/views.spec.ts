import { readFileSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";
import * as XLSX from "xlsx";

import { ingestPancake, resetRawPancake, testPrisma } from "./ingest-raw";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * E2E các view Phase 3 (Sản phẩm/Đơn hàng). beforeAll ingest fixture thật qua
 * chính luồng /api/ingest/raw (Bronze → Silver, không seed tay) — Task 4 viết case Sản phẩm,
 * Task 6 bổ sung case cách xem từng cỡ/màu + Đơn hàng.
 */

const fixture = (name: string) =>
  JSON.parse(readFileSync(path.resolve(process.cwd(), "tests/fixtures/pancake", name), "utf8")) as unknown[];

/**
 * Đặt giá vốn app của mọi biến thể fixture về ĐÚNG giá Pancake trong fixture (cùng luật với màn
 * đồng bộ: giá TB, không có thì giá nhập lần cuối). File này sửa giá vốn của 5 biến thể "Set Bộ Baby
 * Girl" (sửa tại chỗ + import Excel) mà `costPrice` là APP-OWNED — ingest không bao giờ đè lại. Không
 * trả lại thì lượt chạy SAU bắt đầu với 5 mã lệch: `dong-bo-gia-von.spec.ts` áp 6 mã thay vì 1 (#251),
 * còn chính test đầu file này giả định "5 biến thể cùng giá 100.000" chỉ đúng nhờ spec khác đã áp hộ.
 */
async function datGiaVonTheoFixture(): Promise<void> {
  const prisma = testPrisma();
  const sanPham = fixture("products-sample.json") as {
    variations?: { id: string; average_imported_price?: number; last_imported_price?: number }[];
  }[];
  for (const sp of sanPham) {
    for (const v of sp.variations ?? []) {
      const gia = v.average_imported_price || v.last_imported_price || 0;
      if (gia > 0) await prisma.variant.updateMany({ where: { pancakeId: v.id }, data: { costPrice: gia } });
    }
  }
}

test.beforeAll(async () => {
  // Xoá Bronze trước: raw sót lại từ lần chạy trước sẽ dedupe → không transform → Silver rỗng.
  await resetRawPancake();
  await ingestPancake({ products: fixture("products-sample.json"), orders: fixture("orders-sample.json") });
  await datGiaVonTheoFixture();
});

test.afterAll(async () => {
  await datGiaVonTheoFixture();
});

async function login(page: Page): Promise<void> {
  await page.goto("/dang-nhap");
  await page.getByLabel("Email").fill(TEST_USER_EMAIL);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(TEST_USER_PASSWORD);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL("/");
}

test.describe("Sản phẩm — giá vốn (ngăn kéo)", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("sửa giá vốn RIÊNG một mã trong ngăn kéo → thanh đáy báo lãi đổi, Lưu, reload còn giá trị", async ({ page }) => {
    // `?q=<đúng một SKU>` đổi hướng sang `?sp=<id>` ⇒ ngăn kéo của sản phẩm chứa mã đó mở sẵn.
    await page.goto("/san-pham?q=SB01130");
    await expect(page).toHaveURL(/[?&]sp=/);
    const input = page.getByLabel("Giá vốn mã SB01130");
    await input.fill("77777");
    await expect(page.locator("[data-thanh-day]")).toContainText("1 thay đổi chưa lưu");
    await page.locator("[data-nut-luu]").click();
    await expect(page.locator("[data-thanh-day]")).toBeHidden();
    await expect(input).toHaveValue("77.777");

    await page.reload();
    await expect(page.getByLabel("Giá vốn mã SB01130")).toHaveValue("77.777");
  });

  test('link cũ "?loc=thieu_gia_von" đổi hướng sang nhãn "chưa có giá vốn" của trang mới', async ({ page }) => {
    // Trang đã bắt đầu stream khi lệnh đổi hướng chạy nên mã HTTP là 200 + chỉ dẫn đổi hướng trong luồng; điều cần
    // khoá là ĐÍCH cuối cùng người dùng đứng ở, không phải mã trạng thái.
    await page.goto("/san-pham?loc=thieu_gia_von");
    await expect(page).toHaveURL(/loc=chua-co-gia-von/);
  });

  test('link cũ "?loc=da_ban_thieu_gia_von" đổi hướng; rỗng → chúc mừng ĐÚNG việc, KHÔNG xui đi đồng bộ', async ({ page }) => {
    // Rỗng ở bộ lọc này là ĐÍCH CẦN ĐẠT (nhập xong giá vốn cho mọi mã đã bán). Trước khi có nhánh riêng, màn rơi
    // xuống câu chốt "Chưa có sản phẩm — chờ đồng bộ Pancake" — sai sự thật và xui đi đồng bộ ngay sau khi vừa xong việc.
    // Seed e2e không có đơn hàng nào ⇒ tập "đã bán" rỗng, đúng cảnh cần chốt.
    await page.goto("/san-pham?loc=da_ban_thieu_gia_von");
    await expect(page).toHaveURL(/loc=viec-daBanThieuGiaVon/);
    await expect(page.getByText(/Mọi mã đã bán đều đã có giá vốn/)).toBeVisible();
    await expect(page.getByText(/Chưa có sản phẩm/)).toHaveCount(0);
  });

  test("import file 3 SKU → toast + giá vốn mới hiện ở ngăn kéo", async ({ page }) => {
    await page.goto("/san-pham");
    const wsData = [
      ["SKU", "Giá vốn", "Ngưỡng"],
      ["SB01100", "111000", ""],
      ["SB01110", "222000", "8"],
      ["SB01120", "333000", ""],
    ];
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

    await page.getByRole("button", { name: "Import giá vốn Excel" }).click();
    await page.locator('input[type="file"]').setInputFiles({
      name: "import-test.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: buf,
    });

    await expect(page.getByText("Bước 2/3")).toBeVisible();
    await page.getByRole("button", { name: "Tiếp tục" }).click();

    await expect(page.getByText("Bước 3/3")).toBeVisible();
    await expect(page.getByText(/Cập nhật 3 biến thể/)).toBeVisible();
    await page.getByRole("button", { name: "Áp giá vốn" }).click();

    await expect(page.getByText(/Đã cập nhật giá vốn 3 biến thể/)).toBeVisible();

    // Mở ngăn kéo của sản phẩm chứa SB01100 (đổi hướng theo SKU) → ô giá vốn của mã hiện giá mới.
    await page.goto("/san-pham?q=SB01100");
    await expect(page.getByLabel("Giá vốn mã SB01100")).toHaveValue("111.000");
  });
});

test.describe("Sản phẩm — từng cỡ/màu", () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
    await page.goto("/san-pham?xem=ma");
  });

  test('"loc=duoi-nguong" chỉ hiện mã dưới ngưỡng/hết hàng', async ({ page }) => {
    await page.goto("/san-pham?xem=ma&loc=duoi-nguong");
    const rows = page.locator("[data-dong-ma]");
    await expect(rows.first()).toBeVisible();
    const count = await rows.count();
    for (let i = 0; i < count; i++) {
      await expect(rows.nth(i)).toContainText(/Dưới ngưỡng|Hết hàng/);
    }
  });

  test("bấm tiêu đề cột Tồn → URL đổi sang sắp xếp theo tồn", async ({ page }) => {
    await page.getByRole("group", { name: "Sắp xếp bảng" }).getByRole("button", { name: "Tồn", exact: true }).click();
    await expect(page).toHaveURL(/xep=ton\./);
  });

  test("Xuất Excel trả về sheet từng mã đúng cột", async ({ page }) => {
    const res = await page.request.get("/api/export/san-pham?xem=ma");
    expect(res.ok()).toBe(true);
    expect(res.headers()["content-type"]).toContain("spreadsheetml");
    const wb = XLSX.read(await res.body(), { type: "buffer" });
    expect(wb.SheetNames).toEqual(["Tung ma", "Thong tin"]);
    expect(XLSX.utils.sheet_to_json<string[]>(wb.Sheets["Tung ma"], { header: 1 })[0]).toEqual([
      "SKU",
      "Sản phẩm",
      "Cỡ/màu",
      "Danh mục",
      "Tồn",
      "Ngưỡng",
      "Đã bán",
      "Tốc độ bán mỗi ngày",
      "Còn bán được (ngày)",
      "Không bán",
      "Tình trạng",
      "Giá vốn",
      "Giá trị tồn",
    ]);
  });
});

/**
 * Mốc `inserted_at` dạng Pancake (chuỗi naive = UTC) cách bây giờ `gio` giờ. Đơn fixture phải nằm trong
 * khoảng mặc định của /don-hang ("tháng này"): mốc cố định "2026-07-01" làm hai bài mở drawer hỏng
 * ngay khi sang tháng khác — chỉ vì đơn rơi khỏi danh sách, không phải lỗi tính năng.
 */
function gioNaiveUtcTruoc(gio: number): string {
  return new Date(Date.now() - gio * 3_600_000).toISOString().replace("Z", "000");
}

test.describe("Đơn hàng", () => {
  // Order/SKU riêng (không trùng orders-sample/products-sample) để đảm bảo item resolve
  // được Variant thật — cần cho case "sửa giá vốn → drawer đổi lãi".
  test.beforeAll(async () => {
    await ingestPancake({
      products: [
        {
          id: "E2E-DRAWER-P1",
          name: "SP Drawer Test",
          variations: [
            {
              id: "E2E-DRAWER-V1",
              display_id: "E2E-DRAWER-SKU",
              retail_price: 100000,
              remain_quantity: 10,
              average_imported_price: 40000,
            },
          ],
        },
      ],
      orders: [
        {
          id: "E2E-DRAWER-01",
          status: 3,
          inserted_at: gioNaiveUtcTruoc(2),
          order_sources_name: "Shopee",
          marketplace_id: "-3",
          total_price: 200000,
          total_discount: 0,
          fee_marketplace: 15000,
          items: [
            {
              quantity: 2,
              discount_each_product: 20000, // giảm giá MỖI ĐƠN VỊ → dòng giảm 2×20.000 = 40.000
              variation_info: { display_id: "E2E-DRAWER-SKU", name: "SP Drawer Test", retail_price: 100000 },
            },
          ],
        },
        // Đơn có `system_id` KHÁC `id` — để test cột "Mã sàn" không mù: mã Pancake (998877)
        // và mã sàn (id, = mã đơn Shopee) phải là HAI chuỗi khác nhau trên cùng một dòng.
        {
          id: "260800E2EMASAN1",
          system_id: 998877,
          status: 3,
          inserted_at: gioNaiveUtcTruoc(1),
          order_sources_name: "Shopee",
          marketplace_id: "-3",
          total_price: 50000,
          total_discount: 0,
          fee_marketplace: 5000,
          items: [
            {
              quantity: 1,
              variation_info: { display_id: "E2E-DRAWER-SKU", name: "SP Drawer Test", retail_price: 50000 },
            },
          ],
        },
        // Một đơn hoàn + một đơn hủy TRONG THÁNG NÀY cho bài lọc `trang_thai=hoan_hang,huy_bom`: kỳ mặc
        // định của /don-hang là Tháng này, còn `ingest.spec.ts` (chạy trước trong cùng lượt) xoá sạch đơn.
        ...[
          { id: "E2E-DRAWER-HOAN", status: 4 },
          { id: "E2E-DRAWER-HUY", status: 6 },
        ].map((d) => ({
          ...d,
          inserted_at: gioNaiveUtcTruoc(3),
          order_sources_name: "Shopee",
          marketplace_id: "-3",
          total_price: 60000,
          total_discount: 0,
          fee_marketplace: 6000,
          items: [
            {
              quantity: 1,
              variation_info: { display_id: "E2E-DRAWER-SKU", name: "SP Drawer Test", retail_price: 60000 },
            },
          ],
        })),
      ],
    });
  });

  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("banner hiển thị thời điểm đồng bộ sau khi ingest", async ({ page }) => {
    await page.goto("/don-hang");
    await expect(page.getByText(/đồng bộ Pancake lúc/i)).toBeVisible();
  });

  /**
   * Cột "Mã sàn" + tìm theo mã sàn. Đi qua `?q=` trên URL (không gõ ô tìm) để né debounce.
   * Neo dòng theo mã Pancake (998877) rồi khẳng định mã sàn ĐẦY ĐỦ xuất hiện cùng dòng —
   * hai chuỗi khác hẳn nhau nên phép kiểm không thể xanh nhờ trùng cột (bài học e2e mù 22/08).
   */
  test("mã sàn hiện dưới mã đơn, tìm được bằng mã sàn", async ({ page }) => {
    await page.goto("/don-hang?q=260800E2EMASAN1");
    const row = page.locator("tbody tr").filter({ hasText: "998877" });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("260800E2EMASAN1");
  });

  test('"?trang_thai=hoan_hang,huy_bom" chỉ hiện 2 trạng thái', async ({ page }) => {
    await page.goto("/don-hang?trang_thai=hoan_hang,huy_bom");
    // Viên thuốc trạng thái trong BẢNG (thẻ điện thoại cùng nằm trong DOM nhưng ẩn bằng CSS).
    const vien = page.locator("tbody").getByTestId("trang-thai-don");
    await expect(vien.first()).toBeVisible();
    const count = await vien.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      await expect(vien.nth(i)).toHaveText(/^(Hoàn|Hủy)$/);
    }
  });

  /**
   * Bài dưới GHI vào DB e2e (sửa giá vốn 40.000 → 60.000) trong khi chính nó mở đầu bằng khẳng định
   * "lãi = 65.000" (ứng 40.000). DB e2e SỐNG QUA NHIỀU LƯỢT CHẠY, nên nếu chỉ trả lại ở cuối thân
   * bài thì hỏng giữa chừng (hoặc retry của Playwright) sẽ để lại 60.000 và MỌI lượt sau đỏ ngay
   * dòng đầu — triệu chứng trỏ thẳng vào "công thức lãi sai", đi truy nhầm hướng rất lâu.
   * Vì vậy ép baseline TRƯỚC và dọn SAU bằng hook: hook chạy kể cả khi thân bài ném giữa chừng.
   */
  const datGiaVonDrawer = async (gia: number): Promise<void> => {
    // Ghi THẲNG DB, không qua UI: baseline/cleanup phải chạy được cả khi màn hình đang hỏng.
    const prisma = testPrisma();
    try {
      await prisma.variant.updateMany({ where: { sku: "E2E-DRAWER-SKU" }, data: { costPrice: gia } });
    } finally {
      await prisma.$disconnect();
    }
  };
  test.beforeEach(async () => {
    await datGiaVonDrawer(40_000);
  });
  test.afterEach(async () => {
    await datGiaVonDrawer(40_000);
  });

  test("click đơn → drawer hiện lãi khớp công thức; sửa giá vốn → lãi đổi", async ({ page }) => {
    // Tìm theo mã: DB e2e sống qua nhiều lượt và nhiều spec ghi đơn hôm nay, đơn fixture không còn nằm
    // ở trang đầu của danh sách mặc định.
    await page.goto("/don-hang?q=E2E-DRAWER-01");
    await page.getByRole("link", { name: "E2E-DRAWER-01" }).click();

    // itemsTotal = 200.000 − giảm giá dòng (2×20.000) = 160.000; − fee 15.000 − cogs (2×40.000) = 65.000
    // Khoanh trong hộp thoại: số lãi xuất hiện ở cả ô số đầu drawer lẫn cây "Tiền của đơn".
    const hop = page.getByRole("dialog");
    await expect(hop.getByText("65.000 ₫").first()).toBeVisible();
    // Lãi gộp dòng RÒNG = 200.000 − 40.000(giảm giá dòng) − 80.000(cogs) = 80.000 (khớp cơ sở itemsTotal)
    await expect(hop.getByTestId("line-profit")).toHaveText("80.000 ₫");

    // Đóng drawer đơn, sửa giá vốn ở NGĂN KÉO sản phẩm, mở lại đơn → lãi đổi (COGS hiện hành, không snapshot).
    // `?q=<đúng một SKU>` đổi hướng sang `?sp=<id>` nên ngăn kéo mở sẵn.
    await page.keyboard.press("Escape");
    await page.goto("/san-pham?q=E2E-DRAWER-SKU");
    await expect(page).toHaveURL(/[?&]sp=/);
    const input = page.getByLabel("Giá vốn mã E2E-DRAWER-SKU");
    await input.fill("60000");
    await page.locator("[data-nut-luu]").click();
    await expect(page.locator("[data-thanh-day]")).toBeHidden();
    await expect(input).toHaveValue("60.000");

    // Tìm theo mã: DB e2e sống qua nhiều lượt và nhiều spec ghi đơn hôm nay, đơn fixture không còn nằm
    // ở trang đầu của danh sách mặc định.
    await page.goto("/don-hang?q=E2E-DRAWER-01");
    await page.getByRole("link", { name: "E2E-DRAWER-01" }).click();
    // cogs mới = 2×60.000=120.000 → lãi = 160.000−0−15.000−120.000 = 25.000
    await expect(page.getByRole("dialog").getByText("25.000 ₫").first()).toBeVisible();

  });

  /**
   * Cây khoản mục "Lãi đơn" (Task cây drawer) — bảng gọn nhờ bung/thu theo nhóm +
   * chú thích nằm sau dấu "?", giống hệt quy ước bảng Lãi/Lỗ (`pnl-tab.tsx`).
   *
   * Bẫy tooltip: Playwright tự rê chuột tới phần tử TRƯỚC khi bấm — nếu khẳng định
   * "chưa mở" ngay từ đầu bài test (trước mọi thao tác chuột khác) thì phép kiểm
   * không chứng minh được gì, phải khẳng định NGAY TRƯỚC lúc rê chuột thật. Và chú
   * thích bản in luôn nằm sẵn trong DOM (chỉ ẩn bằng CSS `print:inline`) nên đếm
   * theo TEXT sẽ khớp cả bản ẩn — phải neo vào popup thật `[data-slot="popover-content"]`.
   */
  test('drawer chi tiết đơn — dòng "Lãi đơn", bung/thu gọn nhóm, dấu "?" chỉ mở khi rê chuột', async ({ page }) => {
    // Tìm theo mã: DB e2e sống qua nhiều lượt và nhiều spec ghi đơn hôm nay, đơn fixture không còn nằm
    // ở trang đầu của danh sách mặc định.
    await page.goto("/don-hang?q=E2E-DRAWER-01");
    await page.getByRole("link", { name: "E2E-DRAWER-01" }).click();

    const hop = page.getByRole("dialog");
    await expect(hop.getByText("Lãi đơn", { exact: true }).first()).toBeVisible();

    // Nhóm "Doanh thu đơn" mặc định BUNG HẾT — dòng con "Giá niêm yết" đang hiện.
    const listPrice = hop.getByText("Giá niêm yết", { exact: true });
    await expect(listPrice).toBeVisible();

    // Thu gọn nhóm (mũi tên đổi tên/hướng) → dòng con biến mất; bung lại → hiện lại.
    await page.getByRole("button", { name: "Thu gọn chi tiết Doanh thu đơn", exact: true }).click();
    await expect(listPrice).not.toBeVisible();
    await page.getByRole("button", { name: "Xem chi tiết Doanh thu đơn", exact: true }).click();
    await expect(listPrice).toBeVisible();

    // Dấu "?" cạnh "Doanh thu đơn": popup CHƯA CÓ trong DOM (không chỉ ẩn) trước
    // khi rê chuột thật.
    const nut = page.getByRole("button", { name: /^Giải thích: Doanh thu đơn$/ });
    const popup = page.locator('[data-slot="popover-content"]', { hasText: /Tiền hàng của đơn này/ });
    await expect(nut).toBeVisible();
    await expect(popup).toHaveCount(0);

    await nut.hover();
    await expect(popup).toBeVisible();
  });
});
