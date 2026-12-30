import { expect, test, type Locator, type Page } from "./fixture-cho-trang-stream-xong";

import { ingestPancake, testPrisma } from "./ingest-raw";
import { dangNhap } from "./mobile-helpers";

/**
 * Huy hiệu so kỳ rút gọn "hơn 10 lần" trên điện thoại: chạm phải xem được số đủ mà KHÔNG kích hoạt thẻ/hàng chứa nó.
 * Dữ liệu riêng đầu 2019 (mã `HHSK-`): 09/03 bán 1 cái, 10/03 bán 20 cái ⇒ so theo ngày tăng 1.900%; 10/02 bán 1 cái
 * ⇒ bảng Lãi/Lỗ (tính trọn tháng) tăng 2.000%.
 */

test.describe.configure({ mode: "serial" });
test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });

const MA = "HHSK";
const SKU = "HHSK-SKU";
const TEN = "SP so kỳ quá lớn";
const NGAY = "2019-03-10";

const don = (seq: number, ngay: string, soLuong: number) => ({
  id: `${MA}-${seq}`,
  status: 3,
  inserted_at: `${ngay}T05:00:00.000000`,
  order_sources_name: "Shopee",
  marketplace_id: "-3",
  total_price: soLuong * 10_000,
  total_discount: 0,
  fee_marketplace: 0,
  items: [{ quantity: soLuong, discount_each_product: 0, variation_info: { display_id: SKU, name: TEN, retail_price: 10_000 } }],
});

test.beforeAll(async () => {
  await ingestPancake({
    products: [
      {
        id: `${MA}-P`,
        name: TEN,
        variations: [{ id: `${MA}-V`, display_id: SKU, retail_price: 10_000, remain_quantity: 99, average_imported_price: 1_000 }],
      },
    ],
    orders: [don(1, "2019-03-09", 1), don(2, NGAY, 20), don(3, "2019-02-10", 1)],
  });
  const prisma = testPrisma();
  try {
    await prisma.variant.updateMany({ where: { sku: SKU }, data: { costPrice: 1_000 } });
  } finally {
    await prisma.$disconnect();
  }
});

/** Chạm huy hiệu rút gọn đầu tiên trong `vung`, kiểm ô số đủ nằm trọn màn; `anh` = tên ảnh chụp (tuỳ chọn). */
async function chamHuyHieu(page: Page, vung: Locator, anh: string, muc = /1\.900%/) {
  const nut = vung.getByRole("button", { name: muc }).first();
  await expect(nut).toContainText("hơn 10 lần");
  await nut.evaluate((n) => n.scrollIntoView({ block: "center" }));
  await nut.tap();
  const o = page.getByRole("tooltip");
  await expect(o).toContainText(muc);
  await expect(o).toContainText("Số đầy đủ:");
  if (process.env.THU_MUC_ANH) await page.screenshot({ path: `${process.env.THU_MUC_ANH}/viec1-${anh}.png` });
  const h = (await o.boundingBox())!;
  expect(h.x).toBeGreaterThanOrEqual(0);
  expect(h.x + h.width).toBeLessThanOrEqual(375);
  return nut;
}

test("trang chủ: chạm huy hiệu không đổi chỉ số đang chọn; chạm thẻ vẫn đổi", async ({ page }) => {
  await dangNhap(page);
  await page.goto(`/?tu=${NGAY}&den=${NGAY}`);
  const theLai = page.getByRole("button", { name: /^Lợi nhuận:/ });
  await expect(theLai).toHaveAttribute("aria-pressed", "false");
  await chamHuyHieu(page, theLai.locator(".."), "trang-chu");
  await expect(theLai).toHaveAttribute("aria-pressed", "false");

  // Chạm vào số lớn của thẻ (ngoài huy hiệu) ⇒ trúng nút phủ.
  await page.keyboard.press("Escape");
  const so = (await theLai.locator("..").locator("span.truncate").first().boundingBox())!;
  await page.touchscreen.tap(so.x + 4, so.y + so.height / 2);
  await expect(theLai).toHaveAttribute("aria-pressed", "true");
});

test("đơn hàng: chạm huy hiệu ở thẻ số hiện số đủ", async ({ page }) => {
  await dangNhap(page);
  await page.goto(`/don-hang?ngay_tu=${NGAY}&ngay_den=${NGAY}`);
  await chamHuyHieu(page, page.getByTestId("the-so-tien-hang"), "don-hang");
});

test("lãi lỗ: chạm huy hiệu trong dòng nhóm không thu/bung dòng", async ({ page }) => {
  await dangNhap(page);
  await page.goto(`/tai-chinh?tab=loi-lo&tu=${NGAY}&den=${NGAY}`);
  const dong = page.getByRole("row").filter({ has: page.getByRole("button", { name: /^(Bung|Thu gọn) / }) }).filter({
    has: page.getByRole("button", { name: /2\.000%/ }),
  });
  const dongDau = dong.first();
  const gap = dongDau.getByRole("button", { name: /^(Bung|Thu gọn) / });
  const truoc = await gap.getAttribute("aria-expanded");
  await chamHuyHieu(page, dongDau, "lai-lo", /2\.000%/);
  await page.getByRole("tooltip").tap();
  await expect(gap).toHaveAttribute("aria-expanded", truoc!);
});

test("sản phẩm: chạm huy hiệu trong hàng không mở ngăn kéo", async ({ page }) => {
  await dangNhap(page);
  await page.goto(`/san-pham?tu=${NGAY}&den=${NGAY}&q=${MA}`);
  const hang = page.locator("[data-sp]").filter({ hasText: TEN });
  await chamHuyHieu(page, hang, "san-pham");
  await expect(page.getByRole("dialog", { name: "Chi tiết sản phẩm" })).toHaveCount(0);

  // Chỗ khác của hàng vẫn mở ngăn kéo.
  await page.keyboard.press("Escape");
  await hang.getByRole("button", { name: /^Mở chi tiết/ }).tap({ position: { x: 20, y: 20 } });
  await expect(page.getByRole("dialog", { name: "Chi tiết sản phẩm" })).toBeVisible();
});
