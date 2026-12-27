import { expect, test } from "./fixture-cho-trang-stream-xong";

import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import { testPrisma } from "./ingest-raw";
import { dangNhap } from "./mobile-helpers";
import { taoTaiKhoanStaff } from "./tao-tai-khoan-staff";

/**
 * Khối "Hàng bán chưa có mã" ở trang Sản phẩm: thu gọn sẵn, mở ra thấy từng dòng, bấm mã đơn mở đúng đơn; người thiếu
 * quyền xem đơn không thấy mã đơn. Kỳ cố định 03/2025 để không lẫn dữ liệu spec khác.
 */
const DAU = "E2E-CCM";
const EMAIL = "staff-chua-co-ma@hogikids.test";
const MAT_KHAU = "Staff-Password-123!";
const URL_TRANG = "/san-pham?tu=2025-03-01&den=2025-03-31";

async function don() {
  const db = testPrisma();
  try {
    await db.order.deleteMany({ where: { pancakeId: { startsWith: DAU } } });
    await db.product.deleteMany({ where: { pancakeId: { startsWith: DAU } } });
    await db.user.deleteMany({ where: { email: EMAIL } });
  } finally {
    await db.$disconnect();
  }
}

test.beforeAll(async () => {
  await don();
  const db = testPrisma();
  try {
    // Trang cần ít nhất một sản phẩm để có bảng.
    await db.product.create({ data: { pancakeId: `${DAU}-P`, name: `${DAU} sản phẩm`, syncedAt: new Date() } });
    for (let i = 0; i < 23; i++) {
      const luc = new Date(Date.UTC(2025, 2, 3 + i, 3));
      await db.order.create({
        data: {
          pancakeId: `${DAU}-${i}`, code: `${DAU}-${i}`, channelId: i % 2 ? "shopee" : "tiktok", status: "COMPLETED", orderedAt: luc, syncedAt: luc, itemsTotal: 100_000,
          items: { create: { variantId: null, sku: "", productName: `Áo khoác bé trai lót nỉ có mũ mẫu dài số ${i}`, quantity: 1, unitPrice: 100_000 } },
        },
      });
    }
    await taoTaiKhoanStaff(db, { email: EMAIL, matKhau: MAT_KHAU, quyen: ["san-pham:xem"] });
  } finally {
    await db.$disconnect();
  }
});
test.afterAll(don);

for (const rong of [390, 1440]) {
  test(`${rong}px: mở danh sách, sang trang 2, bấm mã đơn mở đúng đơn, không tràn ngang`, async ({ page }) => {
    await page.setViewportSize({ width: rong, height: 900 });
    await dangNhap(page);
    await page.goto(URL_TRANG);
    const khoi = page.getByTestId("hang-ban-chua-co-ma");
    const nut = khoi.getByRole("button", { name: /^Hàng bán chưa có mã: 23 dòng/ });
    await expect(nut).toHaveAttribute("aria-expanded", "false");
    await nut.click();
    await expect(khoi.getByText("Đơn cũ: phải ghép tay")).toBeVisible();
    const dong = khoi.locator("[data-hang-chua-co-ma]");
    await expect(dong).toHaveCount(20);
    await expect(dong.first()).toContainText(/25\/03\/2025.*100\.000/);
    const tran = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(tran).toBeLessThanOrEqual(0);
    if (process.env.CHUP_ANH_CHUA_CO_MA) {
      // Khung cao hơn cả khối để thanh tab dưới của điện thoại không đè lên ảnh.
      await page.setViewportSize({ width: rong, height: 3600 });
      await khoi.screenshot({ path: `${process.env.CHUP_ANH_CHUA_CO_MA}/hang-chua-co-ma-${rong}.png` });
      await page.setViewportSize({ width: rong, height: 900 });
    }

    await khoi.getByRole("button", { name: "Trang 2" }).click();
    await expect(dong).toHaveCount(3);
    await dong.first().getByRole("link", { name: `${DAU}-2` }).click();
    await expect(page).toHaveURL(/\/don-hang\?ngay_tu=2025-03-01&ngay_den=2025-03-31&don=/);
    await expect(page.getByRole("dialog")).toContainText(`${DAU}-2`);
  });
}

test("người thiếu quyền xem đơn: đủ dòng, không mã đơn, không link", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await dangNhapVoi(page, EMAIL, MAT_KHAU);
  await page.goto(URL_TRANG);
  const khoi = page.getByTestId("hang-ban-chua-co-ma");
  await khoi.getByRole("button", { name: /^Hàng bán chưa có mã: 23 dòng/ }).click();
  await expect(khoi.locator("[data-hang-chua-co-ma]")).toHaveCount(20);
  await expect(khoi).not.toContainText(DAU);
  await expect(khoi.getByRole("link")).toHaveCount(0);
});
