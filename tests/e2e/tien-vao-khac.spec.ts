import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import { chonLoaiKhoanTien, moFormGhiKhoanTien, timDongSoQuy } from "./doc-so-tai-chinh";
import { testPrisma } from "./ingest-raw";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * E2E "Ghi khoản tiền (ghi tay)" — tab Tiền & quỹ (trước 15/12: "Nhập quỹ / rút quỹ" ở tab Dòng tiền). Đi CẢ
 * luồng qua UI: mở form từ Sổ quỹ → chọn chiều + loại → nhập tiền → Lưu (server action qua webServer → DB e2e) →
 * dòng hiện ở Sổ quỹ với số đã format + khối Dự kiến tháng nêu phần "vào khác" → xoá qua menu dòng → dòng biến mất.
 *
 * Dùng loại "Thu khác" chứ KHÔNG phải "Vay vốn": từ 09/2026 hai loại gốc vay bắt buộc gắn `loanId`
 * (zod + CHECK ở DB), luồng đó có spec riêng `so-quy-khoan-vay.spec.ts`.
 *
 * Cách ly: ngày mặc định = hôm nay (lọt view mặc định tab Tiền & quỹ = tháng hiện tại); ghi chú mang tiền
 * tố "E2E" + timestamp; `beforeAll` dọn dòng E2E cũ bằng `testPrisma()` (guard chỉ cho đụng DB e2e).
 * KHÔNG assert số dư tuyệt đối — dữ liệu e2e tích luỹ từ spec khác.
 */

async function login(page: Page): Promise<void> {
  await page.goto("/dang-nhap");
  await page.getByLabel("Email").fill(TEST_USER_EMAIL);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(TEST_USER_PASSWORD);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL("/");
}

test.describe("Ghi khoản tiền — tab Tiền & quỹ", () => {
  test.beforeAll(async () => {
    const prisma = testPrisma();
    await prisma.cashMovement.deleteMany({
      where: { description: { startsWith: "E2E" }, loanId: null },
    });
    await prisma.$disconnect();
  });

  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("Thêm Thu khác qua UI → toast + dòng hiện + phần vào khác; xoá qua dialog → dòng mất", async ({ page }) => {
    const desc = `E2E thu khac ${Date.now()}`;
    const dialog = await moFormGhiKhoanTien(page);

    await chonLoaiKhoanTien(dialog, "Tiền vào", "Thu khác");
    // Gợi ý theo loại hiện dưới ô chọn.
    await expect(dialog.getByText(/Khoản thu không thuộc loại nào ở trên/)).toBeVisible();
    await dialog.getByPlaceholder("0").fill("1234567");
    await dialog.locator("textarea").fill(desc);
    await dialog.getByRole("button", { name: "Lưu" }).click();

    await expect(page.getByText(/Đã ghi Thu khác/)).toBeVisible();

    const row = (await timDongSoQuy(page, desc)).first();
    await expect(row).toContainText("1.234.567");
    await expect(row).toContainText("Thu khác");
    // Khối Dự kiến tháng (thay ô "Vào khác" + card Số dư cũ) nói rõ phần vào khác trong chênh lệch dự kiến.
    await expect(page.getByTestId("khoi-du-kien-thang").getByText(/trong đó vào khác \+/)).toBeVisible();

    // Xoá qua menu dòng ghi tay ⇒ dialog.
    await row.getByRole("button", { name: "Thao tác dòng ghi tay" }).click();
    await page.getByRole("menuitem", { name: "Xoá", exact: true }).click();
    const xoa = page.getByRole("dialog");
    await expect(xoa.getByText("Xóa khoản tiền")).toBeVisible();
    await xoa.getByRole("button", { name: "Xóa", exact: true }).click();
    await expect(page.getByText("Đã xóa")).toBeVisible();
    await expect(page.locator("#so-quy").getByTestId("so-quy-dong-chay-row").filter({ hasText: desc })).toHaveCount(0);
  });

  test("Chưa chọn loại → nút Lưu bị khoá", async ({ page }) => {
    const dialog = await moFormGhiKhoanTien(page);
    await dialog.getByPlaceholder("0").fill("500000");
    await expect(dialog.getByRole("button", { name: "Lưu" })).toBeDisabled();
  });

  // Ô Ngày xoá trống: trước đây vẫn Lưu được, dòng rơi về 01/01/1970 mà toast vẫn xanh.
  test("Xoá trống ô Ngày → nút Lưu bị khoá", async ({ page }) => {
    const dialog = await moFormGhiKhoanTien(page);

    await chonLoaiKhoanTien(dialog, "Tiền vào", "Thu khác");
    await dialog.getByPlaceholder("0").fill("500000");
    await expect(dialog.getByRole("button", { name: "Lưu" })).toBeEnabled();

    await dialog.locator('input[type="date"]').fill("");
    await expect(dialog.getByRole("button", { name: "Lưu" })).toBeDisabled();
  });
});
