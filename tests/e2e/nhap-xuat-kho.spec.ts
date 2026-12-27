import { dongKhoThoGia, type SuKienKhoGia } from "../../scripts/seed-preview-nhap-xuat-kho/dong-kho-tho-gia";

import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import { testPrisma } from "./ingest-raw";
import { taoTaiKhoanStaff } from "./tao-tai-khoan-staff";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * Trang Nhập – xuất kho: vào từ trang Sản phẩm, lọc + tìm + lật trang giữ nguyên kỳ, xem riêng đúng một mã, che giá nhập
 * theo quyền, và vừa màn hình điện thoại. Mọi bản ghi mang dấu `E2E-NXK`; giá nhập là số lẻ riêng để "không lộ" không xanh vì trùng số.
 */
const DAU = "E2E-NXK";
const MAT_KHAU = "Staff-Password-123!";
const EMAIL_CHE = "staff-nxk-che@hogikids.test";
const EMAIL_KHONG = "staff-nxk-khong@hogikids.test";
const GIA_NHAP = 47_113;
const KY = "tu=2026-11-01&den=2026-11-30";
/** Tên CHỨA trọn tên sản phẩm kia: link từ ngăn kéo tìm theo tên thì lẫn hai món này. */
const BT2 = { id: `${DAU}-v2`, sku: `${DAU}-B1`, ten: `${DAU} Áo thun dài tay` };
const BT = { id: `${DAU}-v`, sku: `${DAU}-A1`, ten: `${DAU} Áo thun` };

async function don(db: ReturnType<typeof testPrisma>) {
  await db.rawPancakeInventoryHistory.deleteMany({ where: { externalId: { startsWith: "46900000000000" } } });
  await db.product.deleteMany({ where: { id: { in: [`${DAU}-p`, `${DAU}-p2`] } } });
}

test.beforeAll(async () => {
  const db = testPrisma();
  try {
    await don(db);
    const shopId = (await db.setting.findUniqueOrThrow({ where: { key: "pancakeShopIdKho" } })).value;
    await db.product.create({
      data: { id: `${DAU}-p`, pancakeId: `${DAU}-p`, name: BT.ten, syncedAt: new Date(), variants: { create: { id: BT.id, pancakeId: BT.id, sku: BT.sku, label: "Cỡ S", syncedAt: new Date() } } },
    });
    await db.product.create({
      data: { id: `${DAU}-p2`, pancakeId: `${DAU}-p2`, name: BT2.ten, syncedAt: new Date(), variants: { create: { id: BT2.id, pancakeId: BT2.id, sku: BT2.sku, label: "Cỡ M", syncedAt: new Date() } } },
    });
    let ton = 0;
    const sk = (i: number, them: Pick<SuKienKhoGia, "noteType" | "soLuong" | "moTa">): SuKienKhoGia => ({
      shopId, ma: `46900000000000${String(i).padStart(4, "0")}`, luc: new Date(Date.parse("2026-11-02T08:00:00+07:00") + i * 3_600_000),
      chungTu: `${DAU}-CT${i}`, bienThe: BT, ton: (ton += them.soLuong), avgPrice: GIA_NHAP, ...them,
    });
    const ds = [
      sk(0, { noteType: 5, soLuong: 100, moTa: "Nhập kho từ phiếu nhập" }),
      ...Array.from({ length: 24 }, (_, i) => sk(i + 1, { noteType: 6, soLuong: -1, moTa: "Thêm sản phẩm vào đơn hàng" })),
      sk(25, { noteType: 10, soLuong: 2, moTa: "Nhập kho" }),
    ];
    ds.push({ ...sk(26, { noteType: 14, soLuong: 0, moTa: "Xuất kho" }), soLuong: -3, ton: 4, bienThe: BT2 });
    await db.rawPancakeInventoryHistory.createMany({ data: ds.map(dongKhoThoGia) });
    await taoTaiKhoanStaff(db, { email: EMAIL_CHE, matKhau: MAT_KHAU, quyen: ["san-pham:xem"] });
    await taoTaiKhoanStaff(db, { email: EMAIL_KHONG, matKhau: MAT_KHAU, quyen: ["don-hang:xem"] });
  } finally {
    await db.$disconnect();
  }
});
test.afterAll(async () => {
  const db = testPrisma();
  try {
    await don(db);
    await db.user.deleteMany({ where: { email: { in: [EMAIL_CHE, EMAIL_KHONG] } } });
  } finally {
    await db.$disconnect();
  }
});

const the = (page: Page, ma: string) => page.locator(`[data-the="${ma}"]`);

test("chủ shop: từ Sản phẩm sang, tìm, lọc, lật trang; kỳ không đổi; ngày bị cắt đôi vẫn in tổng cả ngày", async ({ page }) => {
  await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/san-pham?${KY}`);
  await page.getByRole("link", { name: "Nhập – xuất kho" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Nhập – xuất kho" })).toBeVisible();

  await page.getByRole("searchbox").fill(BT.sku);
  await expect(page).toHaveURL(new RegExp(`q=${BT.sku}`));
  await expect(page).toHaveURL(/tu=2026-11-01&den=2026-11-30/);
  await expect(the(page, "vao")).toContainText("102");
  await expect(the(page, "vao")).toContainText("phần lớn do Nhập hàng");
  await expect(the(page, "ra")).toContainText("24");
  await expect(the(page, "chenh-lech")).toContainText("+78");

  const hang = page.locator("[data-dong-nhap-xuat]");
  await expect(hang).toHaveCount(20);
  await expect(hang.first()).toContainText("Hàng của đơn về lại kho");
  await expect(hang.first()).toContainText("76");
  await expect(hang.first()).toContainText("78");
  // Ngày 02/11 (16 lần từ 08:00) nằm ở cả hai trang.
  const ngay2 = page.locator('[data-ngay="2026-11-02"] [data-tong-ngay]');
  await expect(ngay2).toHaveText("vào 100 · ra 15");
  await page.getByRole("link", { name: "Trang sau" }).click();
  await expect(hang).toHaveCount(6);
  await expect(ngay2).toHaveText("vào 100 · ra 15");
  await expect(hang.last()).toContainText("giá nhập 47.113");
  await page.goBack();
  await expect(hang).toHaveCount(20);

  await page.getByRole("button", { name: "Hàng ra" }).click();
  await expect(the(page, "vao")).toContainText("không có lần nào vào");
  await expect(page.locator("[data-tom-tat-trang]")).toHaveText("1–20 / 24 lần");
  await page.getByRole("combobox", { name: "Lọc theo loại việc" }).selectOption("ban");
  await expect(page).toHaveURL(/chieu=ra&loai=ban&tu=2026-11-01/);
  await page.getByRole("button", { name: "Xoá lọc" }).click();
  await expect(page).toHaveURL(/nhap-xuat\?tu=2026-11-01&den=2026-11-30$/);
  await expect(page.getByRole("searchbox")).toHaveValue("");
});

test("xem riêng đúng mã: bấm dòng, đi từ ngăn kéo, bằng bàn phím; không lẫn hàng có tên chứa nhau; Back trả lại bộ lọc", async ({ page }) => {
  await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/san-pham/nhap-xuat?q=${DAU}&${KY}`);
  const tomTat = page.locator("[data-tom-tat-trang]");
  await expect(tomTat).toHaveText("1–20 / 27 lần");
  const linkB = page.locator("[data-dong-nhap-xuat]").first().getByRole("link");
  await linkB.focus();
  await page.keyboard.press("Enter");
  await expect(tomTat).toHaveText("1–1 / 1 lần");
  await expect(page.locator("[data-xem-rieng]")).toContainText(`Đang xem ${BT2.ten} · Cỡ M · ${BT2.sku}`);
  await page.goBack();
  await expect(tomTat).toHaveText("1–20 / 27 lần");
  await expect(page.getByRole("searchbox")).toHaveValue(DAU);

  await page.goto(`/san-pham?${KY}&sp=${DAU}-p`);
  await page.getByRole("dialog").getByRole("link", { name: /Xem nhập – xuất kho/ }).click();
  await expect(page).toHaveURL(new RegExp(`sp=${DAU}-p(&|$)`));
  await expect(page.locator("[data-xem-rieng]")).toContainText("mọi cỡ, màu");
  await page.goto(`/san-pham/nhap-xuat?sp=${DAU}-p&${KY}`);
  await expect(tomTat).toHaveText("1–20 / 26 lần");
  await page.getByRole("button", { name: "Bỏ, xem mọi sản phẩm" }).click();
  await expect(page.locator("[data-xem-rieng]")).toHaveCount(0);
});

test("nhân viên thiếu quyền giá vốn: thấy số lượng, HTML không có giá nhập; thiếu quyền Sản phẩm thì bị chặn", async ({ page, browser }) => {
  const url = `/san-pham/nhap-xuat?q=${DAU}&loai=nhap&${KY}`;
  await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
  expect(await (await page.request.get(url)).text(), "đối chứng: chủ shop có số này").toMatch(/47\.113|47113/);

  const mo = async (email: string) => {
    const p = await (await browser.newContext({ baseURL: "http://localhost:3000" })).newPage();
    await dangNhapVoi(p, email, MAT_KHAU);
    return p;
  };
  const che = await mo(EMAIL_CHE);
  const html = await (await che.request.get(url)).text();
  expect(html).toContain(BT.sku);
  expect(html).not.toMatch(/47\.113|47113|giaNhap|giá nhập/i);
  await che.context().close();

  const khong = await mo(EMAIL_KHONG);
  await khong.goto(url);
  await expect(khong).toHaveURL(/\/khong-co-quyen/);
  await khong.context().close();
});

test("điện thoại: không tràn ngang, dòng đầu tiên nằm trong màn đầu, vùng chạm đủ 44px", async ({ page }) => {
  await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`/san-pham/nhap-xuat?${KY}`);
    const dau = page.locator("[data-dong-nhap-xuat]").first();
    await expect(dau).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const o = (await dau.boundingBox())!;
    // Tính từ tiêu đề trang: dải nhắc vàng của app (tuỳ dữ liệu) không thuộc trang này. 156 = thanh trên, 24 = lề, 52 = thanh tab.
    const h1 = (await page.getByRole("heading", { name: "Nhập – xuất kho" }).boundingBox())!;
    expect(156 + 24 + (o.y + o.height - h1.y), `bề rộng ${width}`).toBeLessThanOrEqual(844 - 52);
    expect(o.height).toBeLessThanOrEqual(100);
    const chamNho = await page.locator("[data-thanh-loc], [data-danh-sach-nhap-xuat]").evaluateAll((ks) =>
      ks.flatMap((k) => [...k.querySelectorAll<HTMLElement>("a, button:not([aria-label^='Giải thích']), select, input")])
        .filter((e) => e.offsetParent !== null && e.getBoundingClientRect().height < 43.5)
        .map((e) => e.textContent || e.getAttribute("aria-label")),
    );
    expect(chamNho).toEqual([]);
  }
});
