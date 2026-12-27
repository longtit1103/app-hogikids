import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";
import { addDays, startOfMonth, subDays, subMonths } from "date-fns";

import { KEY_QUY_TOI_THIEU } from "@/lib/so-quy/du-bao-quy-queries";

import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import { docSoDongLaiLo, docTienVnd } from "./doc-so-tai-chinh";
import { testPrisma } from "./ingest-raw";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * Trang Tài chính 5 tab — SỐ không đổi giữa các nơi hiển thị, và LỜI NHẮC không lặp.
 *
 * Số: Lợi nhuận ròng tháng này đọc ở ba nơi (thẻ Tổng quan, dòng bảng Lãi/Lỗ, cột tháng này của biểu đồ 12 tháng)
 * phải bằng nhau; thêm một khoản chi X thì CẢ BA giảm đúng X. Quỹ hôm nay (Tổng quan = khối Quỹ tab Tiền & quỹ) và
 * "Sau khi trả hết nợ" tăng đúng Y − X khi góp vốn Y + chi X. Kỳ vọng là DELTA tính từ số seed — DB e2e tích luỹ
 * dữ liệu spec khác nên không giả định số tuyệt đối; góp vốn KHÔNG chạm Lãi/Lỗ (bất biến dòng tiền) nên LN chỉ
 * giảm đúng X.
 *
 * Lời nhắc: kỳ vay chờ duyệt + quỹ dự báo chạm ngưỡng ⇒ "Việc cần làm" (Tổng quan) có hai mục, dải vàng trên
 * `/tai-chinh` KHÔNG lặp hai dòng đó, sang `/kenh` dải vàng có lại; ví Shopee nhập cũ ⇒ khối Quỹ cảnh báo.
 *
 * Seed bằng `testPrisma()` (chỉ DB e2e), mang dấu `DAU`; ngưỡng quỹ là Setting dùng chung ⇒ chụp rồi trả lại.
 */

const DAU = "E2E TCM so";
const TEN_VAY = `${DAU} khoản vay`;
const VI_SHOPEE_CU = "E2E-TCM-VI-SHOPEE-CU";
const DON = ["E2E-TCM-DON-THANG-TRUOC", "E2E-TCM-DON-THANG-NAY"] as const;

async function donDuLieu(): Promise<void> {
  const db = testPrisma();
  await db.expense.deleteMany({ where: { description: { startsWith: DAU } } });
  await db.cashMovement.deleteMany({ where: { description: { startsWith: DAU } } });
  await db.cashMovement.deleteMany({ where: { loan: { name: TEN_VAY } } });
  await db.loan.deleteMany({ where: { name: TEN_VAY } });
  await db.order.deleteMany({ where: { pancakeId: { in: [...DON] } } });
  await db.shopeeSettlement.deleteMany({ where: { externalId: VI_SHOPEE_CU } });
}

async function dangNhapChu(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 800 });
  await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
}

test.beforeAll(donDuLieu);
test.afterAll(donDuLieu);

test.describe("Số không đổi giữa các nơi hiển thị", () => {
  test.beforeAll(async () => {
    // Biểu đồ 12 tháng có số ở cả tháng trước lẫn tháng này ⇒ một đơn tháng trước + một đơn tháng này.
    const db = testPrisma();
    const ngay = [addDays(startOfMonth(subMonths(new Date(), 1)), 5), new Date()];
    for (const [i, pancakeId] of DON.entries()) {
      await db.order.create({
        data: {
          pancakeId,
          code: pancakeId,
          channelId: "shopee",
          status: "COMPLETED",
          orderedAt: ngay[i],
          itemsTotal: 300_000,
          syncedAt: new Date(),
          items: { create: { sku: `${pancakeId}-SKU`, productName: `${DAU} sản phẩm`, quantity: 1, unitPrice: 300_000 } },
        },
      });
    }
    // Mở sổ quỹ chắc chắn (DB e2e mới tinh chưa có dòng tiền nào) TRƯỚC khi đọc mốc.
    await db.cashMovement.create({ data: { date: new Date(), kind: "CAPITAL_IN", amount: 1_000, description: `${DAU} mở sổ` } });
  });

  async function docLnRongBaNoi(page: Page): Promise<[number, number, number]> {
    await page.goto("/tai-chinh");
    const tongQuan = docTienVnd(await page.getByTestId("tong-quan-ln-rong").innerText());
    await page.goto("/tai-chinh?tab=loi-lo");
    const bang = await docSoDongLaiLo(page, "Lợi nhuận ròng");
    // Cột cuối của biểu đồ (tháng này): số chỉ có trong ô hiện khi rê chuột, chỉ số mặc định là Lợi nhuận ròng.
    const khung = page.getByTestId("bieu-do-12-thang");
    await khung.scrollIntoViewIfNeeded();
    const o = (await khung.boundingBox())!;
    await page.mouse.move(o.x + o.width - 24, o.y + o.height / 2);
    const chu = await page.getByTestId("tooltip-bieu-do-12-thang").innerText();
    const khop = /· Lợi nhuận ròng ([−-]?[\d.]+ ₫)/.exec(chu);
    expect(khop, chu).not.toBeNull();
    const cotBieuDo = docTienVnd(khop![1]);
    return [tongQuan, bang, cotBieuDo];
  }

  /**
   * `sauTraNo` null = chưa bật Nợ phải trả: thẻ "Sau khi trả hết nợ" hiện "—" (không có số để so) — kiểm luôn
   * rằng thẻ nói "—" chứ không im lặng mất.
   */
  async function docQuy(page: Page): Promise<{ tongQuan: number; khoiQuy: number; sauTraNo: number | null }> {
    await page.goto("/tai-chinh");
    const tongQuan = docTienVnd(await page.getByTestId("tong-quan-quy-hom-nay").innerText());
    let sauTraNo: number | null = null;
    if ((await page.getByTestId("so-quy-sau-khi-tra-het-no").count()) > 0) {
      sauTraNo = docTienVnd(await page.getByTestId("so-quy-sau-khi-tra-het-no").innerText());
    } else {
      const the = page.locator('[data-the-tong-quan="tien"]').filter({ hasText: "Sau khi trả hết nợ" });
      await expect(the).toContainText("—");
    }
    await page.goto("/tai-chinh?tab=tien");
    const khoiQuy = docTienVnd(await page.getByTestId("khoi-quy").getByText(/^−?[\d.]+ ₫$/).first().innerText());
    return { tongQuan, khoiQuy, sauTraNo };
  }

  test("Lợi nhuận ròng ba nơi bằng nhau, cùng giảm đúng khoản chi; quỹ + 'Sau khi trả hết nợ' đổi đúng Y − X", async ({
    page,
  }) => {
    const CHI = 1_111_000;
    const GOP_VON = 5_000_000;
    await dangNhapChu(page);

    const [a1, a2, a3] = await docLnRongBaNoi(page);
    expect(a2, "bảng Lãi/Lỗ = thẻ Tổng quan").toBe(a1);
    expect(a3, "cột tháng này của biểu đồ = thẻ Tổng quan").toBe(a1);
    const quyTruoc = await docQuy(page);
    expect(quyTruoc.khoiQuy, "Quỹ hôm nay: khối Quỹ = thẻ Tổng quan").toBe(quyTruoc.tongQuan);

    const db = testPrisma();
    await db.expense.create({ data: { date: new Date(), categoryId: "fixed", amount: CHI, description: `${DAU} chi` } });
    await db.cashMovement.create({ data: { date: new Date(), kind: "CAPITAL_IN", amount: GOP_VON, description: `${DAU} góp vốn` } });

    const sau = await docLnRongBaNoi(page);
    expect(sau, "cả ba nơi giảm đúng khoản chi, góp vốn không chạm Lãi/Lỗ").toEqual([a1 - CHI, a1 - CHI, a1 - CHI]);
    const quySau = await docQuy(page);
    expect(quySau).toEqual({
      tongQuan: quyTruoc.tongQuan + GOP_VON - CHI,
      khoiQuy: quyTruoc.tongQuan + GOP_VON - CHI,
      sauTraNo: quyTruoc.sauTraNo === null ? null : quyTruoc.sauTraNo + GOP_VON - CHI,
    });
  });
});

test.describe("Lời nhắc: Việc cần làm thay dải vàng trên /tai-chinh", () => {
  let nguongCu: string | null = null;
  /** Ví Shopee của spec khác mới nhập trong 15 ngày ⇒ không tạo được trạng thái "ví cũ" mà không xoá dữ liệu người khác. */
  let coViShopeeMoi = false;

  test.beforeAll(async () => {
    const db = testPrisma();
    nguongCu = (await db.setting.findUnique({ where: { key: KEY_QUY_TOI_THIEU } }))?.value ?? null;
    const homNay = new Date();
    await db.cashMovement.create({ data: { date: homNay, kind: "CAPITAL_IN", amount: 1_000, description: `${DAU} mở sổ nhắc` } });
    // Khoản vay khai lùi: kỳ đầu đã tới hạn 2 tháng trước, chưa duyệt ⇒ một kỳ chờ.
    await db.loan.create({
      data: {
        name: TEN_VAY,
        lender: "E2E",
        duNoMoSo: 12_000_000,
        startDate: subMonths(homNay, 3),
        annualRateBp: 1200,
        termMonths: 12,
        firstDueDate: subMonths(homNay, 2),
      },
    });
    // Ngưỡng gần trần ⇒ dự báo chắc chắn chạm.
    await db.setting.upsert({
      where: { key: KEY_QUY_TOI_THIEU },
      create: { key: KEY_QUY_TOI_THIEU, value: "1999999999" },
      update: { value: "1999999999" },
    });
    coViShopeeMoi = (await db.shopeeSettlement.count({ where: { txnTime: { gt: subDays(homNay, 15) } } })) > 0;
    if (coViShopeeMoi && process.env.CI) throw new Error("DB e2e CI có ví Shopee mới nhập — spec để rác cần dọn");
    if (!coViShopeeMoi) {
      await db.shopeeSettlement.create({
        data: {
          externalId: VI_SHOPEE_CU,
          shopId: "e2e",
          txnTime: subDays(homNay, 40),
          type: "REVENUE",
          amount: 1_000,
          status: "Completed",
          runningBalance: 0,
        },
      });
    }
  });

  test.afterAll(async () => {
    const db = testPrisma();
    if (nguongCu === null) await db.setting.deleteMany({ where: { key: KEY_QUY_TOI_THIEU } });
    else await db.setting.update({ where: { key: KEY_QUY_TOI_THIEU }, data: { value: nguongCu } });
  });

  test("kỳ vay chờ + quỹ chạm ngưỡng ⇒ Việc cần làm có 2 mục, dải vàng /tai-chinh không lặp, /kenh có lại; ví Shopee cũ ⇒ khối Quỹ cảnh báo", async ({
    page,
  }) => {
    await dangNhapChu(page);
    const daiKyVay = page.locator('a[href="/tai-chinh?tab=vay-no#khoan-vay"]', { hasText: /khoản vay có kỳ trả nợ tới hạn chưa ghi/ });
    const daiQuy = page.getByTestId("banner-du-bao-quy-sap-can");

    await page.goto("/tai-chinh");
    const viec = page.getByRole("region", { name: "Việc cần làm" });
    await expect(viec).toContainText(new RegExp(`Kỳ trả nợ ${TEN_VAY} — \\d{2}\\/\\d{2} chưa ghi`));
    await expect(viec).toContainText(/Quỹ dự kiến xuống dưới mức tối thiểu ngày \d{2}\/\d{2}/);
    await expect(daiKyVay).toHaveCount(0);
    await expect(daiQuy).toHaveCount(0);

    await page.goto("/kenh");
    await expect(daiKyVay).toBeVisible();
    await expect(daiQuy).toBeVisible();

    await page.goto("/tai-chinh?tab=tien");
    if (coViShopeeMoi) {
      test.info().annotations.push({ type: "bo-qua-mot-phan", description: "DB e2e local có ví Shopee mới nhập (spec khác) — bỏ kiểm câu ví cũ" });
    } else {
      await expect(page.getByTestId("khoi-quy")).toContainText(/ví Shopee mới nhập tới \d{2}\/\d{2}/);
    }
  });
});
