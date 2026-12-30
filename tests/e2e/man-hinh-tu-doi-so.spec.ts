import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import { ingestPancake, testPrisma } from "./ingest-raw";
import { dangNhap } from "./mobile-helpers";

/**
 * Trang đang mở tự hiện đơn mới, không ai bấm gì và KHÔNG tải lại trang (biến gắn trên `window` còn nguyên). Đang mở
 * hộp thoại thì chưa đổi, đóng lại mới đổi, chữ đã gõ còn nguyên.
 */

test.describe.configure({ mode: "serial" });

const MA = "TUDOISO";
const don = (seq: number) => ({
  id: `${MA}-${seq}`,
  status: 3,
  inserted_at: new Date(Date.now() - 60_000).toISOString().replace("Z", "000"),
  order_sources_name: "Shopee",
  marketplace_id: "-3",
  total_price: 100_000,
  total_discount: 0,
  fee_marketplace: 10_000,
  items: [],
});

/** Có ĐÚNG các dòng đơn này trên màn (bảng ở khổ máy tính). */
const dongDon = (page: Page, seq: number) => page.getByText(`${MA}-${seq}`, { exact: true }).filter({ visible: true }).first();

/** Mở trang rồi chờ trang lấy xong mốc nền — dữ liệu gửi sau lúc này mới phải tự hiện. */
async function moVaChoMocNen(page: Page): Promise<void> {
  const mocNen = page.waitForResponse((r) => r.url().endsWith("/api/moc-du-lieu") && r.ok());
  await page.goto(`/don-hang?q=${MA}`);
  await mocNen;
  await page.evaluate(() => Object.assign(window, { __chuaTaiLai: true }));
}
const chuaTaiLai = (page: Page) => page.evaluate(() => "__chuaTaiLai" in window);

test.beforeEach(async ({ page }) => {
  const prisma = testPrisma();
  try {
    await prisma.orderItem.deleteMany({ where: { order: { pancakeId: { startsWith: MA } } } });
    await prisma.order.deleteMany({ where: { pancakeId: { startsWith: MA } } });
    await prisma.rawPancakeOrder.deleteMany({ where: { externalId: { startsWith: MA } } });
  } finally {
    await prisma.$disconnect();
  }
  await ingestPancake({ orders: [don(1)] });
  await dangNhap(page);
});

test("đơn mới tự hiện trong 20 giây, không tải lại trang", async ({ page }) => {
  await moVaChoMocNen(page);
  await expect(dongDon(page, 1)).toBeVisible();
  await ingestPancake({ orders: [don(2)] });
  await expect(dongDon(page, 2)).toBeVisible({ timeout: 20_000 });
  expect(await chuaTaiLai(page)).toBe(true);
});

test("đang mở hộp thoại thì giữ nguyên màn; đóng lại thì đổi, chữ trong ô tìm còn nguyên", async ({ page }) => {
  await moVaChoMocNen(page);
  const o = page.locator("main input").filter({ visible: true }).first();
  await o.focus();
  const chu = await o.inputValue();
  // Hộp thoại giả, cùng `role` với mọi hộp thoại của app: phép đo là luật hoãn, không phải một hộp cụ thể.
  await page.evaluate(() => {
    const d = document.createElement("div");
    d.id = "hop-gia";
    d.setAttribute("role", "dialog");
    document.body.append(d);
  });
  await ingestPancake({ orders: [don(3)] });
  // Bốn lần hỏi: quá đủ để làm mới nếu không bị hoãn.
  for (let i = 0; i < 4; i++) await page.waitForResponse((r) => r.url().endsWith("/api/moc-du-lieu"));
  await expect(dongDon(page, 3)).toBeHidden();
  await page.evaluate(() => document.getElementById("hop-gia")!.remove());
  await expect(dongDon(page, 3)).toBeVisible({ timeout: 20_000 });
  expect(await o.inputValue()).toBe(chu);
  expect(await chuaTaiLai(page)).toBe(true);
});

test("lúc nghỉ không trang nào có sẵn hộp thoại hay menu — có là trang đó không bao giờ tự đổi số", async ({ page }) => {
  for (const duong of ["/", "/don-hang", "/san-pham", "/tai-chinh", "/kenh", "/marketing", "/cai-dat"]) {
    await page.goto(duong);
    await expect(page.locator('[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]'), duong).toHaveCount(0);
  }
});
