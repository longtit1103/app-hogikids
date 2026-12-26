import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import { formatVnd } from "@/lib/format";

import { chonLoaiKhoanTien, chonTrongNhom, docTienVnd, moFormGhiKhoanTien, timDongSoQuy } from "./doc-so-tai-chinh";
import { testPrisma } from "./ingest-raw";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * E2E khối Sổ quỹ (dòng chạy) của tab "Tiền & quỹ" — `/tai-chinh?tab=tien`: mở sổ bằng một dòng ghi tay +
 * thêm một khoản chi qua UI ⇒ Sổ quỹ hiện đúng 2 dòng, số dư chạy đúng, cuối kỳ khớp khối Quỹ cùng tháng.
 *
 * DB e2e local tích luỹ CashMovement/Expense từ spec khác, còn DB e2e trên CI có thể CHƯA mở sổ
 * (mới tinh) — không giả định số tuyệt đối, chỉ so DELTA quanh khoản chi tự thêm SAU khi sổ đã mở. Trạng thái CHƯA MỞ SỔ CỐ Ý
 * không kiểm ở đây: tái tạo nó phải xoá TẠM cả bảng `CashMovement` của DB dùng chung, mà tiến trình bị
 * giết giữa chừng (timeout, Ctrl-C) thì `finally` không chạy ⇒ mọi spec Sổ quỹ khác đỏ không rõ lý do.
 * Ba trạng thái đã được test tích hợp của lõi phủ (`tests/so-quy/dong-chay-so-quy.integration.test.ts`).
 */

async function login(page: Page): Promise<void> {
  await page.goto("/dang-nhap");
  await page.getByLabel("Email").fill(TEST_USER_EMAIL);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(TEST_USER_PASSWORD);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL("/");
}

/**
 * Cuối kỳ sổ quỹ tháng này trên khối Quỹ: ô "Hôm nay" khi không có khoản ghi trước, hoặc số "cuối tháng dự kiến"
 * khi có — cả hai mang chung `so-quy-dong-chay-cuoi-ky`. Chỉ gọi khi sổ ĐÃ mở.
 */
async function docCuoiKyKhoiQuy(page: Page): Promise<number> {
  return docTienVnd((await page.getByTestId("khoi-quy").getByTestId("so-quy-dong-chay-cuoi-ky").innerText()).trim());
}

/** Số dòng nhóm "Đã ghi trước — chưa tới ngày (N)" (0 khi không có nhóm). */
async function soDongGhiTruoc(page: Page): Promise<number> {
  const nhom = page.locator("#so-quy").getByText(/^Đã ghi trước — chưa tới ngày \(\d+\)$/);
  if ((await nhom.count()) === 0) return 0;
  return Number(/\((\d+)\)/.exec(await nhom.innerText())?.[1] ?? "0");
}

test.describe("Sổ quỹ (dòng chạy) — tab Tiền & quỹ", () => {
  const descThu = `E2E so quy dong chay thu ${Date.now()}`;
  const descChi = `E2E so quy dong chay chi ${Date.now()}`;

  test.beforeAll(async () => {
    const prisma = testPrisma();
    await prisma.cashMovement.deleteMany({ where: { description: descThu } });
    await prisma.expense.deleteMany({ where: { description: descChi } });
    await prisma.$disconnect();
  });

  test.afterAll(async () => {
    const prisma = testPrisma();
    await prisma.cashMovement.deleteMany({ where: { description: descThu } });
    await prisma.expense.deleteMany({ where: { description: descChi } });
    await prisma.$disconnect();
  });

  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test("mở sổ bằng 1 dòng ghi tay + 1 khoản chi ⇒ Sổ quỹ hiện đúng 2 dòng, cuối kỳ khớp khối Quỹ", async ({
    page,
  }) => {
    // ① Thêm khoản Thu khác qua UI (ghi tay) — cùng luồng `tien-vao-khac.spec.ts`. Ghi TRƯỚC khi đọc
    // mốc: trên DB e2e mới tinh (CI) sổ CHƯA mở, và dòng ghi tay đầu tiên mở sổ với ngày mở = hôm nay
    // ⇒ mọi chi phí spec khác đã ghi hôm nay cũng vào quỹ cùng lúc. Mốc đọc trước khi mở sổ vì thế vô
    // nghĩa; mốc đọc SAU khi sổ đã mở thì delta quanh khoản chi dưới đây luôn đúng.
    const THU = 777_779;
    let dialog = await moFormGhiKhoanTien(page);
    await chonLoaiKhoanTien(dialog, "Tiền vào", "Thu khác");
    await dialog.getByPlaceholder("0").fill(String(THU));
    await dialog.locator("textarea").fill(descThu);
    await dialog.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText(/Đã ghi Thu khác/)).toBeVisible();

    // ② Cuối kỳ khối Quỹ khi sổ đã chắc chắn mở — mốc để tính delta, không giả định số tuyệt đối.
    await page.goto("/tai-chinh?tab=tien");
    const truoc = await docCuoiKyKhoiQuy(page);

    // ③ Thêm khoản chi phí qua UI — cùng luồng `chi-phi.spec.ts`.
    const CHI = 234_567;
    await page.goto("/tai-chinh?tab=chi-phi");
    await page.getByRole("button", { name: "+ Thêm chi phí" }).first().click();
    dialog = page.getByRole("dialog");
    await chonTrongNhom(dialog, "Danh mục", "Đóng gói");
    await dialog.getByPlaceholder("0").fill(String(CHI));
    await dialog.locator("textarea").fill(descChi);
    await dialog.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText(/Đã thêm chi phí/)).toBeVisible();

    // ④ Cuối kỳ khối Quỹ sau khoản chi = mốc − Chi.
    await page.goto("/tai-chinh?tab=tien");
    const sau = await docCuoiKyKhoiQuy(page);
    expect(sau).toBe(truoc - CHI);

    // ⑤ Không banner lệch. Số dư chạy đúng: dòng MỚI NHẤT của sổ (bất kể của ai) phải mang đúng cuối kỳ —
    // chứng minh chuỗi cộng dồn đầu kỳ→...→cuối kỳ không rớt dòng nào. Sổ xếp mới nhất trước, riêng nhóm
    // "Đã ghi trước" đứng đầu theo thứ tự ngày tăng ⇒ dòng mới nhất là dòng cuối nhóm đó (nếu có), không thì dòng đầu.
    await expect(page.getByTestId("so-quy-dong-chay-lech")).toHaveCount(0);
    const ghiTruoc = await soDongGhiTruoc(page);
    const dongMoiNhat = page.getByTestId("so-quy-dong-chay-row").nth(ghiTruoc > 0 ? ghiTruoc - 1 : 0);
    await expect(dongMoiNhat).toContainText(formatVnd(sau));

    // ⑥ Đúng 2 dòng mang tên mình, đúng nguồn + số tiền (tìm theo diễn giải — sổ phân trang 20 dòng).
    const rowThu = await timDongSoQuy(page, descThu);
    await expect(rowThu).toHaveCount(1);
    await expect(rowThu).toContainText("Ghi tay");
    await expect(rowThu).toContainText(formatVnd(THU));
    // ⑦a Ngày hôm nay ⇒ không mang dấu "dự kiến" (kiểm khi ô tìm còn đang lọc đúng dòng này).
    await expect(rowThu).not.toContainText("dự kiến");

    const rowChi = await timDongSoQuy(page, descChi);
    await expect(rowChi).toHaveCount(1);
    await expect(rowChi).toContainText("Chi phí");
    await expect(rowChi).toContainText(formatVnd(CHI));
    await expect(rowChi).not.toContainText("dự kiến");

    // ⑦ Bảo toàn nhánh thường (không tạo khoản ngày SAU hôm nay qua UI: server chặn future date cho
    // GHI_TAY/CHI_PHI ở `ngayGhiTaySchema`, chi phí định kỳ backfill cũng chỉ sinh tới hôm nay): hai dòng vừa thêm
    // đều ngày hôm nay ⇒ không mang dấu "dự kiến" (đã kiểm ở ⑥); và khi không có nhóm "Đã ghi trước" thì khối Quỹ
    // KHÔNG hiện "cuối tháng dự kiến" (cuối kỳ nằm ở ô "Hôm nay").
    if (ghiTruoc === 0) {
      await expect(page.getByTestId("khoi-quy")).not.toContainText("cuối tháng dự kiến");
    }

    // ⑧ Câu cảnh báo quỹ chỉ hiện MỘT chỗ trên tab (khối Quỹ và Sổ quỹ nay chung một tab — không lặp lại).
    // Không giả định nội dung cụ thể (DB tích luỹ, cảnh báo có/không tuỳ thời điểm chạy).
    await page.goto("/tai-chinh?tab=tien");
    const textTab = await page.locator("main").innerText();
    const CAU_CANH_BAO = [
      "lệnh TikTok đã trả nhưng thiếu ngày",
      "thiếu tiền rút Shopee trước đó",
      "ví Shopee mới nhập tới",
      "giao dịch Shopee chưa phân loại (toàn bộ)",
      "khoản chi định kỳ chưa ghi",
      "sàn trừ ví ads TikTok nhiều hơn ads đã ghi Sổ chi phí",
      "khoản vay có kỳ trả nợ chưa ghi",
    ];
    for (const cau of CAU_CANH_BAO) {
      expect(textTab.split(cau).length - 1, cau).toBeLessThanOrEqual(1);
    }
  });
});
