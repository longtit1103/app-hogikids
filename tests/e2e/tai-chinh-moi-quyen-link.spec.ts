import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";
import { format, subDays } from "date-fns";

import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import { CHUOI_DO_GIA_VON, GIA_VON_DO, seedDoGiaVon } from "./fixture-gia-von-do";
import { testPrisma } from "./ingest-raw";
import { taoTaiKhoanStaff } from "./tao-tai-khoan-staff";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * Trang Tài chính 5 tab — link CŨ và QUYỀN.
 *
 * Link cũ (bookmark, link trong tin nhắn, lời nhắc cũ) phải mở đúng tab + đúng khối trong khung nhìn + giữ bộ lọc
 * và kỳ; neo khối Vay & nợ chỉ chuyển tab khi người xem được xem tab đó. Quyền: mỗi tài khoản phụ chỉ thấy tab /
 * khối / mục "+ Ghi" của quyền mình, và trang không lộ số giá vốn cho người thiếu quyền Lãi/Lỗ (soi cả HTML lẫn
 * luồng RSC như `che-gia-von-payload.spec.ts`).
 *
 * Dữ liệu tự seed bằng `testPrisma()` (chỉ DB e2e), mang dấu `DAU` / id riêng; Setting nhắc phiếu nhập là ô dùng
 * chung ⇒ chụp giá trị cũ rồi trả lại trong `afterAll`.
 */

const DAU = "E2E TCM link";
const MAT_KHAU = "Staff-Password-123!";
const EMAIL_CHI_PHI = "staff-tcm-chi-phi@hogikids.test";
const EMAIL_SO_QUY = "staff-tcm-so-quy@hogikids.test";
const EMAIL_DONG_TIEN = "staff-tcm-dong-tien@hogikids.test";
const DANH_MUC_AN = "e2e-tcm-an";
const LAI_TIET_KIEM = 54_321;
/** Ba ô Setting của lời nhắc phiếu nhập (`trang-thai-phieu-nhap.ts`). */
const KEY_PHIEU = ["purchaseUnbookedCount", "purchaseFollowUpCount", "purchaseCheckedAt"] as const;

let settingPhieuCu: { key: string; value: string }[] = [];

async function dangNhapChu(page: Page): Promise<void> {
  await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
}

const thanhTab = (page: Page) => page.getByRole("navigation", { name: "Các mục Tài chính" });
const tabDangMo = (page: Page) => thanhTab(page).locator('a[aria-current="page"]');

async function donDuLieu(): Promise<void> {
  const db = testPrisma();
  await db.expense.deleteMany({ where: { description: { startsWith: DAU } } });
  await db.expenseCategory.deleteMany({ where: { id: DANH_MUC_AN } });
  await db.thuNhap.deleteMany({ where: { description: { startsWith: DAU } } });
  await db.user.deleteMany({ where: { email: { in: [EMAIL_CHI_PHI, EMAIL_SO_QUY, EMAIL_DONG_TIEN] } } });
}

test.beforeAll(async () => {
  const db = testPrisma();
  await donDuLieu();
  settingPhieuCu = await db.setting.findMany({ where: { key: { in: [...KEY_PHIEU] } }, select: { key: true, value: true } });
  await seedDoGiaVon(db);
  await taoTaiKhoanStaff(db, { email: EMAIL_CHI_PHI, matKhau: MAT_KHAU, quyen: ["chi-phi:sua"] });
  await taoTaiKhoanStaff(db, { email: EMAIL_SO_QUY, matKhau: MAT_KHAU, quyen: ["tai-chinh-so-quy:xem"] });
  await taoTaiKhoanStaff(db, { email: EMAIL_DONG_TIEN, matKhau: MAT_KHAU, quyen: ["tai-chinh-dong-tien:xem"] });
  // Danh mục ĐÃ ẨN (không còn chip trong form) — link cũ lọc theo nó vẫn phải lọc đúng.
  await db.expenseCategory.create({ data: { id: DANH_MUC_AN, name: `${DAU} danh mục ẩn`, isHidden: true } });
  await db.expense.create({
    data: { date: subDays(new Date(), 3), categoryId: DANH_MUC_AN, amount: 12_345, description: `${DAU} chi danh mục ẩn` },
  });
  // Lãi tiết kiệm trong tháng: hiện ở khối Dự kiến tháng cho người có Sổ quỹ, bị bỏ với người chỉ có Dòng tiền.
  await db.thuNhap.create({
    data: { date: new Date(), kind: "LAI_TIET_KIEM", amount: LAI_TIET_KIEM, description: `${DAU} lãi tiết kiệm` },
  });
});

test.afterAll(async () => {
  const db = testPrisma();
  await donDuLieu();
  await db.setting.deleteMany({ where: { key: { in: [...KEY_PHIEU] } } });
  if (settingPhieuCu.length > 0) await db.setting.createMany({ data: settingPhieuCu });
});

test.describe("Link cũ", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    await dangNhapChu(page);
  });

  test("neo khối Vay & nợ của tab Dòng tiền cũ ⇒ tab Vay & nợ, khối nằm trong khung nhìn", async ({ page }) => {
    for (const neo of ["khoan-vay", "tiet-kiem"]) {
      await page.goto(`/tai-chinh?tab=dong-tien#${neo}`);
      await expect(page).toHaveURL(new RegExp(`tab=vay-no#${neo}$`));
      await expect(tabDangMo(page)).toHaveAttribute("data-tab", "vay-no");
      await expect(page.locator(`#${neo}`)).toBeInViewport();
    }
  });

  test("?tab=so-quy và #ghi-tay ⇒ tab Tiền & quỹ, khối Sổ quỹ trong khung nhìn", async ({ page }) => {
    await page.goto("/tai-chinh?tab=so-quy");
    await expect(tabDangMo(page)).toHaveAttribute("data-tab", "tien");
    await expect(page.locator("#so-quy")).toBeInViewport();

    await page.goto("/tai-chinh?tab=dong-tien#ghi-tay");
    await expect(page).toHaveURL(/tab=tien#so-quy$/);
    await expect(tabDangMo(page)).toHaveAttribute("data-tab", "tien");
    await expect(page.locator("#so-quy")).toBeInViewport();
  });

  test("?tab=so-chi-phi lọc danh mục ĐÃ ẨN + tu/den ⇒ tab Sổ chi phí giữ bộ lọc và kỳ", async ({ page }) => {
    const tu = format(subDays(new Date(), 10), "yyyy-MM-dd");
    const den = format(new Date(), "yyyy-MM-dd");
    await page.goto(`/tai-chinh?tab=so-chi-phi&danh_muc=${DANH_MUC_AN}&tu=${tu}&den=${den}`);
    await expect(tabDangMo(page)).toHaveAttribute("data-tab", "chi-phi");
    await expect(page.locator("[data-khoang-server]")).toHaveAttribute("data-khoang-server", `${tu}..${den}`);
    const dong = page.locator("tbody tr");
    await expect(dong.filter({ hasText: `${DAU} chi danh mục ẩn` })).toHaveCount(1);
    // Bộ lọc thật sự áp: mọi dòng đều thuộc danh mục ẩn đó (đúng một dòng seed).
    await expect(dong).toHaveCount(1);
  });

  test("?tab=loi-lo&tu&den tháng cũ ⇒ tab Lãi/Lỗ đúng tháng 10/2026", async ({ page }) => {
    await page.goto("/tai-chinh?tab=loi-lo&tu=2026-10-01&den=2026-10-31");
    await expect(tabDangMo(page)).toHaveAttribute("data-tab", "loi-lo");
    await expect(page.locator("[data-khoang-server]")).toHaveAttribute("data-khoang-server", "2026-10-01..2026-10-31");
    await expect(page.locator("[data-khoang-server] h1 + p")).toHaveText(/^Tháng 10\/2026/, { useInnerText: true });
  });

  test("/chi-phi và /bao-cao?tab=pnl ⇒ đúng tab của trang Tài chính", async ({ page }) => {
    await page.goto("/chi-phi");
    await expect(page).toHaveURL(/\/tai-chinh\?tab=so-chi-phi$/);
    await expect(tabDangMo(page)).toHaveAttribute("data-tab", "chi-phi");

    await page.goto("/bao-cao?tab=pnl");
    await expect(page).toHaveURL(/\/tai-chinh\?tab=loi-lo/);
    await expect(tabDangMo(page)).toHaveAttribute("data-tab", "loi-lo");
  });

  test("nhân viên không được xem Vay & nợ mở ?tab=dong-tien#khoan-vay ⇒ ở yên tab Tiền & quỹ", async ({ page }) => {
    await page.context().clearCookies();
    await dangNhapVoi(page, EMAIL_DONG_TIEN, MAT_KHAU);
    await page.goto("/tai-chinh?tab=dong-tien#khoan-vay");
    await expect(tabDangMo(page)).toHaveAttribute("data-tab", "tien");
    // Chờ một nhịp cho bộ chuyển neo phía client chạy xong — URL KHÔNG bị đổi sang tab=vay-no.
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/tab=dong-tien#khoan-vay$/);
    await expect(page.locator("#khoan-vay")).toHaveCount(0);
  });
});

test.describe("Quyền", () => {
  test("chủ shop thấy đủ 5 tab", async ({ page }) => {
    await dangNhapChu(page);
    await page.goto("/tai-chinh");
    const tabs = thanhTab(page).locator("a[data-tab]");
    await expect(tabs).toHaveCount(5);
    expect(await tabs.evaluateAll((ds) => ds.map((d) => d.getAttribute("data-tab")))).toEqual([
      "tong-quan",
      "loi-lo",
      "tien",
      "vay-no",
      "chi-phi",
    ]);
  });

  test("nhân viên chi phí: chỉ Sổ chi phí, '+ Ghi' mở thẳng form chi phí, dải vàng phiếu nhập vẫn hiện, Lãi/Lỗ bị từ chối", async ({
    page,
  }) => {
    // Lời nhắc phiếu nhập ở mức "có việc": 2 phiếu chờ duyệt, vừa kiểm (không trễ).
    const db = testPrisma();
    const giaTri: Record<(typeof KEY_PHIEU)[number], string> = {
      purchaseUnbookedCount: "2",
      purchaseFollowUpCount: "0",
      purchaseCheckedAt: new Date().toISOString(),
    };
    for (const key of KEY_PHIEU) {
      await db.setting.upsert({ where: { key }, create: { key, value: giaTri[key] }, update: { value: giaTri[key] } });
    }

    await page.setViewportSize({ width: 1280, height: 800 });
    await dangNhapVoi(page, EMAIL_CHI_PHI, MAT_KHAU);
    await page.goto("/tai-chinh");
    await expect(thanhTab(page).locator("a[data-tab]")).toHaveCount(1);
    await expect(tabDangMo(page)).toHaveAttribute("data-tab", "chi-phi");

    // Nhân viên không có Tổng quan (Việc cần làm) ⇒ dải vàng phiếu nhập KHÔNG được ẩn trên /tai-chinh.
    await expect(page.locator('a[href="/tai-chinh/chi-phi-nhap-hang"]', { hasText: /phiếu/ }).first()).toBeVisible();

    await page.getByTestId("nut-ghi-nhanh").click();
    await expect(page.getByTestId("menu-ghi-nhanh")).toHaveCount(0);
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Thêm chi phí" })).toBeVisible();
    await page.keyboard.press("Escape");

    await page.goto("/tai-chinh?tab=loi-lo");
    await expect(page).toHaveURL(/\/khong-co-quyen/);
  });

  test("nhân viên Sổ quỹ (không Lãi/Lỗ): không thẻ Lợi nhuận ròng, HTML + RSC không chứa số giá vốn", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await dangNhapVoi(page, EMAIL_SO_QUY, MAT_KHAU);
    await page.goto("/tai-chinh");
    await expect(tabDangMo(page)).toHaveAttribute("data-tab", "tong-quan");
    await expect(page.getByRole("link", { name: /^Lợi nhuận ròng tháng/ })).toHaveCount(0);
    await expect(page.getByTestId("tong-quan-ln-rong")).toHaveCount(0);

    const dinhDang = GIA_VON_DO.toLocaleString("vi-VN");
    for (const url of ["/tai-chinh", "/tai-chinh?tab=tien", "/tai-chinh?tab=vay-no"]) {
      for (const [ten, headers, duong] of [
        ["HTML", {}, url],
        ["RSC", { RSC: "1" }, `${url}${url.includes("?") ? "&" : "?"}_rsc`],
      ] as const) {
        const res = await page.request.get(duong, { maxRedirects: 0, headers });
        expect(res.status(), `${ten} ${url}`).toBe(200);
        const noiDung = await res.text();
        expect(noiDung.includes(CHUOI_DO_GIA_VON) || noiDung.includes(dinhDang), `${ten} ${url} lộ giá vốn`).toBe(false);
      }
    }
  });

  test("nhân viên chỉ Dòng tiền: không có dòng lãi tiết kiệm (chủ shop thì có)", async ({ page }) => {
    const cauLai = `lãi tiết kiệm +`;
    await dangNhapChu(page);
    await page.goto("/tai-chinh?tab=tien");
    await expect(page.getByTestId("khoi-du-kien-thang")).toContainText(cauLai);

    await page.context().clearCookies();
    await dangNhapVoi(page, EMAIL_DONG_TIEN, MAT_KHAU);
    await page.goto("/tai-chinh?tab=tien");
    await expect(page.getByTestId("khoi-du-kien-thang")).toBeVisible();
    await expect(page.getByTestId("khoi-du-kien-thang")).not.toContainText(cauLai);
    await expect(page.locator("main")).not.toContainText(`${DAU} lãi tiết kiệm`);
  });
});
