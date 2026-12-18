import { expect, test } from "./fixture-cho-trang-stream-xong";

import { CHUOI_DO_GIA_VON, SKU_DO_GIA_VON, TEN_SP_DO_GIA_VON, seedDoGiaVon } from "./fixture-gia-von-do";
import { testPrisma } from "./ingest-raw";
import { KHUNG_IPHONE, dangNhap } from "./mobile-helpers";

/**
 * Hai việc chỉ trình duyệt thật mới kiểm được (jsdom không có CSS và không có nút Lùi thật):
 * - tiêu điểm lúc mở ngăn kéo ở màn rộng không rơi vào nút "Quay lại" bị ẩn bằng CSS;
 * - đang sửa dở mà bấm Lùi thì được hỏi, "Ở lại" giữ số đã gõ, "Bỏ thay đổi" mới đóng — cho ngăn kéo mở thẳng từ link
 *   và cho màn Điền nhanh. Chỉ ghi dữ liệu spec tự tạo (dọn ở afterAll), không sửa giá vốn nào.
 */

/**
 * Mã CHƯA CÓ giá vốn (`costPrice = 0`) mà chính spec này tạo, có một đơn đã bán trong kỳ mặc định ("Tháng này"): màn Điền nhanh
 * chỉ liệt kê mã loại này, nên ca Điền nhanh không được dựa vào mã còn sót từ dữ liệu chung — spec khác (nhập đơn, nghiệm thu)
 * xoá/làm lại sản phẩm nên mã sót đó có hay không tuỳ thứ tự chạy. Dọn lại ở afterAll.
 */
const TIEN_TO_DIEN_NHANH = "E2E-DIEN-NHANH-LUI";
const SKU_THIEU_GIA_VON = `${TIEN_TO_DIEN_NHANH}-SKU`;

async function donMaThieuGiaVon(prisma: ReturnType<typeof testPrisma>): Promise<void> {
  await prisma.order.deleteMany({ where: { pancakeId: { startsWith: TIEN_TO_DIEN_NHANH } } });
  await prisma.variant.deleteMany({ where: { pancakeId: { startsWith: TIEN_TO_DIEN_NHANH } } });
  await prisma.product.deleteMany({ where: { pancakeId: { startsWith: TIEN_TO_DIEN_NHANH } } });
}

async function seedMaThieuGiaVon(prisma: ReturnType<typeof testPrisma>): Promise<void> {
  await donMaThieuGiaVon(prisma);
  const bayGio = new Date();
  const sp = await prisma.product.create({
    data: { pancakeId: `${TIEN_TO_DIEN_NHANH}-SP`, name: `${TIEN_TO_DIEN_NHANH} Sản phẩm thiếu giá vốn`, syncedAt: bayGio },
  });
  const bienThe = await prisma.variant.create({
    data: {
      pancakeId: `${TIEN_TO_DIEN_NHANH}-BT`,
      productId: sp.id,
      sku: SKU_THIEU_GIA_VON,
      label: "Mặc định",
      sellPrice: 90_000,
      stock: 5,
      costPrice: 0,
      syncedAt: bayGio,
    },
  });
  // Sản phẩm 8 mã (giá vốn đã có) cho ca "Áp một giá vốn cho mọi mã": đủ dài để ô cuối nằm xa dưới nút Áp ở màn hẹp.
  const spNhieu = await prisma.product.create({
    data: { pancakeId: `${TIEN_TO_DIEN_NHANH}-NHIEU-SP`, name: `${TIEN_TO_DIEN_NHANH} Sản phẩm tám mã`, syncedAt: bayGio },
  });
  await prisma.variant.createMany({
    data: Array.from({ length: 8 }, (_, i) => ({
      pancakeId: `${TIEN_TO_DIEN_NHANH}-NHIEU-BT${i}`,
      productId: spNhieu.id,
      sku: `${TIEN_TO_DIEN_NHANH}-N${i}`,
      label: `Cỡ ${i + 1}`,
      sellPrice: 120_000,
      stock: 10 + i,
      costPrice: 40_000 + i,
      syncedAt: bayGio,
    })),
  });
  await prisma.order.create({
    data: {
      pancakeId: `${TIEN_TO_DIEN_NHANH}-DON`,
      code: `${TIEN_TO_DIEN_NHANH}-DON`,
      channelId: "shopee",
      status: "COMPLETED",
      orderedAt: bayGio,
      itemsTotal: 180_000,
      syncedAt: bayGio,
      items: { create: { variantId: bienThe.id, sku: SKU_THIEU_GIA_VON, productName: sp.name, quantity: 2, unitPrice: 90_000 } },
    },
  });
}

let idSp = "";
let idSpNhieuMa = "";
test.beforeAll(async () => {
  const prisma = testPrisma();
  try {
    await seedDoGiaVon(prisma);
    idSp = (await prisma.product.findFirstOrThrow({ where: { name: TEN_SP_DO_GIA_VON }, select: { id: true } })).id;
    await seedMaThieuGiaVon(prisma);
    idSpNhieuMa = (await prisma.product.findFirstOrThrow({ where: { pancakeId: `${TIEN_TO_DIEN_NHANH}-NHIEU-SP` }, select: { id: true } })).id;
  } finally {
    await prisma.$disconnect();
  }
});

test.afterAll(async () => {
  const prisma = testPrisma();
  try {
    await donMaThieuGiaVon(prisma);
  } finally {
    await prisma.$disconnect();
  }
});

const ONHAP = `[aria-label="Giá vốn mã ${SKU_DO_GIA_VON}"]`;

test.describe("tiêu điểm khi mở ngăn kéo", () => {
  test("màn rộng 1280: tiêu điểm vào trong ngăn kéo, không phải 'Quay lại' (md:hidden); Shift+Tab ở nút đầu quay về nút cuối", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await dangNhap(page);
    await page.goto(`/san-pham?sp=${idSp}`);
    const khung = page.getByRole("dialog", { name: "Chi tiết sản phẩm" });
    await expect(khung.locator(ONHAP)).toBeVisible();
    const dau = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      const k = document.querySelector('[role="dialog"][aria-label="Chi tiết sản phẩm"]');
      return { trongKhung: !!a && !!k && k.contains(a), laBody: a === document.body, ten: a?.getAttribute("aria-label") ?? a?.textContent ?? "" };
    });
    expect(dau.laBody).toBe(false);
    expect(dau.trongKhung).toBe(true);
    expect(dau.ten).not.toMatch(/Quay lại/);
    await page.keyboard.press("Shift+Tab");
    const sau = await page.evaluate(() => {
      const a = document.activeElement as HTMLElement | null;
      return !!a && !!document.querySelector('[role="dialog"][aria-label="Chi tiết sản phẩm"]')?.contains(a);
    });
    expect(sau).toBe(true);
  });

  test("màn hẹp 390: tiêu điểm vào 'Quay lại'", async ({ page }) => {
    await page.setViewportSize(KHUNG_IPHONE);
    await dangNhap(page);
    await page.goto(`/san-pham?sp=${idSp}`);
    await expect(page.getByRole("dialog", { name: "Chi tiết sản phẩm" }).locator(ONHAP)).toBeVisible();
    await expect(page.getByRole("button", { name: "Quay lại" })).toBeFocused();
  });
});

test.describe("nút Lùi khi đang sửa dở", () => {
  test("ngăn kéo mở thẳng từ link: Lùi hỏi, 'Ở lại' giữ số đã gõ, 'Bỏ thay đổi' đóng ngăn kéo mà vẫn ở /san-pham", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await dangNhap(page);
    await page.goto("/san-pham");
    await page.goto(`/san-pham?sp=${idSp}`);
    const o = page.getByRole("dialog", { name: "Chi tiết sản phẩm" }).locator(ONHAP);
    await expect(o).toBeVisible();
    await o.fill("5000");

    await page.goBack();
    await expect(page.getByRole("alertdialog", { name: "Bỏ thay đổi chưa lưu?" })).toBeVisible();
    await page.getByRole("button", { name: "Ở lại sửa tiếp" }).click();
    await expect(page).toHaveURL(new RegExp(`sp=${idSp}`));
    await expect(o).toHaveValue(/^5\.?000$/);
    expect(await page.evaluate(() => document.body.contains(document.activeElement) && document.activeElement !== document.body)).toBe(true);

    await page.goBack();
    await page.getByRole("button", { name: "Bỏ thay đổi" }).click();
    await expect(page.getByRole("dialog", { name: "Chi tiết sản phẩm" })).toHaveCount(0);
    await expect(page).toHaveURL(/\/san-pham(\?|$)/);
    expect(new URL(page.url()).searchParams.has("sp")).toBe(false);
  });

  test("Điền nhanh mở thẳng từ link ?dien=1: điền một ô rồi Lùi ⇒ hỏi; 'Ở lại' giữ số; 'Bỏ thay đổi' đóng màn", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await dangNhap(page);
    await page.goto("/san-pham");
    await page.goto("/san-pham?dien=1");
    const man = page.locator("[data-man-dien-nhanh]");
    await expect(man).toBeVisible();
    // Ô của mã spec tự tạo (đã bán trong kỳ mà chưa có giá vốn) — không lấy "ô đầu tiên" của dữ liệu chung.
    const o = man.locator(`[aria-label="Giá vốn mã ${SKU_THIEU_GIA_VON}"]`);
    await expect(o).toBeVisible();
    await o.fill("5000");

    await page.goBack();
    await expect(page.getByRole("alertdialog", { name: "Bỏ thay đổi chưa lưu?" })).toBeVisible();
    await page.getByRole("button", { name: "Ở lại sửa tiếp" }).click();
    await expect(page).toHaveURL(/dien=1/);
    await expect(o).toHaveValue(/^5\.?000$/);

    await page.goBack();
    await page.getByRole("button", { name: "Bỏ thay đổi" }).click();
    await expect(man).toHaveCount(0);
    expect(new URL(page.url()).searchParams.has("dien")).toBe(false);
  });
});

test.describe("điền hàng loạt không kéo ngăn kéo đi chỗ khác", () => {
  test("màn hẹp 390, sản phẩm 8 mã: bấm Áp một giá vốn ⇒ vùng cuộn không nhảy xuống ô cuối, nút Áp vẫn còn thấy, mọi ô nhận số", async ({ page }) => {
    await page.setViewportSize(KHUNG_IPHONE);
    await dangNhap(page);
    await page.goto(`/san-pham?sp=${idSpNhieuMa}`);
    const khung = page.getByRole("dialog", { name: "Chi tiết sản phẩm" });
    const o = khung.locator("#ap-mot-gia-von");
    await o.scrollIntoViewIfNeeded();
    await o.fill("50000");
    const nut = khung.getByRole("button", { name: "Áp", exact: true });
    await expect(nut).toBeVisible();
    const than = page.locator("[data-than-ngan-keo]");
    const truoc = await than.evaluate((e) => e.scrollTop);
    await nut.click();
    // Mọi ô giá vốn của 8 mã đã nhận 50.000 (nháp) ⇒ thanh "N thay đổi chưa lưu" hiện ra.
    await expect(page.locator("[data-thanh-day]")).toBeVisible();
    await expect(khung.locator('[aria-label^="Giá vốn mã"][data-da-sua="1"]')).toHaveCount(8);
    // Thanh đáy hiện ra thu hẹp vùng cuộn nên cho phép lệch nhỏ; lỗi cũ nhảy hơn 1.000px xuống mã cuối.
    const sau = await than.evaluate((e) => e.scrollTop);
    expect(Math.abs(sau - truoc)).toBeLessThan(120);
    const thay = await nut.evaluate((e) => {
      const r = e.getBoundingClientRect();
      const v = document.querySelector("[data-than-ngan-keo]")!.getBoundingClientRect();
      return r.top >= v.top - 0.5 && r.bottom <= v.bottom + 0.5;
    });
    expect(thay).toBe(true);
  });
});

// Giữ tham chiếu để lint không kêu: chuỗi dò giá vốn dùng ở spec khác, spec này chỉ cần seed.
void CHUOI_DO_GIA_VON;
