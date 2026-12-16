import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";
import { addMonths, subMonths } from "date-fns";

import { testPrisma } from "./ingest-raw";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * Sổ tiết kiệm GẮN khoản vay ⇒ hiện dòng phụ "Từ khoản vay … → chênh …" dưới dòng lãi suất của thẻ
 * sổ. Dòng lãi đã là một thẻ đoạn văn: nếu dòng phụ bị lồng vào trong nó thì HTML lồng đoạn trong
 * đoạn, trình duyệt tự đóng thẻ ngoài, cây DOM lệch HTML server gửi và React báo lỗi hydration.
 *
 * Spec này mở thẳng tab Vay & nợ với một sổ gắn khoản vay, tải lại nhiều lượt, đòi 0 lỗi hydration
 * ở console/pageerror — rồi khẳng định dòng phụ vẫn hiện trong thẻ sổ ở cả màn rộng lẫn màn hẹp
 * để chốt cách hiển thị không đổi.
 *
 * Dữ liệu seed thẳng bằng `testPrisma()` (guard chỉ cho đụng DB e2e): khoản vay kỳ hạn lãi 10%/năm,
 * sổ gửi lãi 5,2%/năm ⇒ có dữ liệu để so và dòng chênh hiện ra. Tên bắt đầu "E2E HYD"; dọn theo
 * đúng thứ tự khoá ngoại ở `beforeAll` lẫn `afterAll`.
 */

const TEN_VAY = "E2E HYD khoản vay";
const TEN_SO = "E2E HYD sổ tiết kiệm";
const DONG_PHU = `Từ khoản vay ${TEN_VAY}`;

/** Mẫu thông điệp lỗi hydration / HTML lồng sai của React 19 (bản dev lẫn production). */
const MAU_LOI_HYDRATION =
  /hydrat|cannot be a descendant|cannot contain a nested|validateDOMNesting|did not match|#418|#423|#425/i;

async function login(page: Page): Promise<void> {
  await page.goto("/dang-nhap");
  await page.getByLabel("Email").fill(TEST_USER_EMAIL);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(TEST_USER_PASSWORD);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL("/", { timeout: 15000 });
}

async function don(): Promise<void> {
  const prisma = testPrisma();
  try {
    await prisma.soTietKiem.deleteMany({ where: { name: { startsWith: "E2E HYD" } } });
    await prisma.loan.deleteMany({ where: { name: { startsWith: "E2E HYD" } } });
  } finally {
    await prisma.$disconnect();
  }
}

async function seed(): Promise<void> {
  const prisma = testPrisma();
  try {
    const homNay = new Date();
    const vay = await prisma.loan.create({
      data: {
        name: TEN_VAY,
        lender: "E2E",
        duNoMoSo: 100_000_000,
        startDate: subMonths(homNay, 1),
        annualRateBp: 1000,
        termMonths: 12,
        firstDueDate: addMonths(homNay, 1),
      },
    });
    await prisma.soTietKiem.create({
      data: {
        name: TEN_SO,
        bank: "E2E",
        principal: 50_000_000,
        startDate: subMonths(homNay, 1),
        termMonths: 6,
        maturityDate: addMonths(homNay, 5),
        annualRateBp: 520,
        loanId: vay.id,
      },
    });
  } finally {
    await prisma.$disconnect();
  }
}

/** Gom mọi dòng console loại error + pageerror cho tới lúc `lay()` được gọi. */
function batLoi(page: Page): string[] {
  const loi: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") loi.push(`console.error: ${msg.text()}`);
  });
  page.on("pageerror", (err) => loi.push(`pageerror: ${err.message}`));
  return loi;
}

test.describe("Sổ tiết kiệm gắn khoản vay — tab Vay & nợ", () => {
  test.beforeAll(async () => {
    await don();
    await seed();
  });
  test.afterAll(don);

  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("không lỗi hydration khi tải lại tab Vay & nợ; dòng 'Từ khoản vay' vẫn hiện ở màn rộng và màn hẹp", async ({
    page,
  }) => {
    const loi = batLoi(page);

    // Mở thẳng + tải lại 2 lượt: mỗi lượt là một lần hydrate lại từ HTML server.
    await page.goto("/tai-chinh?tab=vay-no");
    await page.reload();
    await page.reload();

    const khoi = page.locator("#tiet-kiem");
    await expect(khoi).toBeVisible();

    const loiHydration = loi.filter((l) => MAU_LOI_HYDRATION.test(l));
    expect(loiHydration, `lỗi hydration/HTML lồng sai:\n${loiHydration.join("\n")}`).toEqual([]);

    // Màn rộng: dòng phụ nằm trong thẻ của chính sổ đó.
    const theSo = khoi.locator('[data-testid^="the-so-tiet-kiem-"]').filter({ hasText: TEN_SO });
    await expect(theSo.getByText(DONG_PHU)).toBeVisible();

    // Màn hẹp: thẻ sổ vẫn phải hiện dòng phụ, và cũng không lỗi sau khi tải lại.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await expect(khoi).toBeVisible();
    await expect(theSo.getByText(DONG_PHU)).toBeVisible();

    const loiSauMobile = loi.filter((l) => MAU_LOI_HYDRATION.test(l));
    expect(loiSauMobile, `lỗi hydration/HTML lồng sai:\n${loiSauMobile.join("\n")}`).toEqual([]);
  });
});
