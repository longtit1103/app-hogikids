import { format, subDays } from "date-fns";

import type { PrismaClient, SyncLog } from "../../src/generated/prisma/client";
import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import { choTrangStreamXong, expect, test, type Page } from "./fixture-cho-trang-stream-xong";
import { testPrisma } from "./ingest-raw";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * E2E hai chỗ giao diện của lượt báo lỗi n8n + cảnh báo hoá đơn TikTok trễ:
 *  (a) `/cai-dat` — khối cảnh báo từng luồng nêu CÂU LỖI lượt n8n mới nhất trong 48h
 *      (`SyncLog` ERROR có `stats.mode = "loi-luot-n8n"`, testid `loi-luot-n8n-<KIND>`);
 *  (b) khối Thẻ tín dụng ở `/tai-chinh?tab=vay-no` (trước 15/12 nằm ở tab Dòng tiền) — câu "Chưa có hoá đơn TikTok trừ thẻ từ …" kèm
 *      chỉ dẫn xem lỗi lượt TikTok Business ở Cài đặt (testid `the-canh-bao-hoa-don-tiktok`).
 * Mỗi chỗ có ca dương và ca ngược (không có dữ liệu kích hoạt ⇒ không hiện).
 *
 * Cô lập dữ liệu (DB e2e dùng chung, 1 worker, spec khác chạy trước/sau): dòng spec tự seed mang dấu
 * `E2E-423` và bị xoá đúng theo id/dấu trong `afterEach`/`afterAll`. Dữ liệu CÓ SẴN mà ca cần "trống" thì
 * chụp lại rồi trả đúng nguyên trạng ở `afterAll` — `SyncLog` kind TIKTOK_ADS (đọc bởi khối cảnh báo) và
 * `Setting.noPhaiTraTuNgay` (đổi công thức Sổ quỹ cả DB nên không được để lại). Ngày tính TƯƠNG ĐỐI theo
 * giờ VN (container `TZ=Asia/Ho_Chi_Minh`), không cứng ngày.
 */
const DAU = "E2E-423";
const CAU_LOI_MOI = `${DAU} token TikTok BC het han: code 40105 cau moi`;
const CAU_LOI_CU = `${DAU} cau cu hon khong duoc hien o khoi canh bao`;
const KEY_MOC_NO_PHAI_TRA = "noPhaiTraTuNgay";
const TEN_THE = `Visa ${DAU}`;
const TIEN_TO_REF = `TIKTOK_ADS:`;
const TIEN_TO_HOA_DON = "e2e423-hd-";
const GIO_MS = 3600_000;
const STATS_LUOT = { mode: "loi-luot-n8n", workflow: "tiktok-business-nightly" };

/** Mốc 00:00 giờ VN của một ngày (neo cùng cách `Expense.date` của dòng ads). */
const dauNgayVn = (d: Date) => new Date(`${format(d, "yyyy-MM-dd")}T00:00:00+07:00`);

async function dangNhap(page: Page): Promise<void> {
  await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
  await expect(page).toHaveURL("/");
}

test.describe("Cài đặt — câu lỗi lượt n8n ở khối cảnh báo luồng", () => {
  test.describe.configure({ mode: "serial" });
  let prisma: PrismaClient;
  let logCoSan: SyncLog[] = [];
  const idLogCuaToi: string[] = [];

  test.beforeAll(async () => {
    prisma = testPrisma();
    // Chụp rồi gỡ dòng TIKTOK_ADS có sẵn (spec khác/ingest) để các ca "không có lỗi" đo đúng; trả lại ở afterAll.
    logCoSan = await prisma.syncLog.findMany({ where: { kind: "TIKTOK_ADS" } });
    await prisma.syncLog.deleteMany({ where: { kind: "TIKTOK_ADS" } });
  });

  test.afterEach(async () => {
    await prisma.syncLog.deleteMany({ where: { id: { in: idLogCuaToi.splice(0) } } });
  });

  test.afterAll(async () => {
    await prisma.syncLog.deleteMany({ where: { kind: "TIKTOK_ADS" } });
    if (logCoSan.length > 0) {
      await prisma.syncLog.createMany({
        data: logCoSan.map((l) => ({ ...l, stats: l.stats ?? undefined })),
      });
    }
    await prisma.$disconnect();
  });

  async function themLog(luiGio: number, error: string, stats?: object): Promise<void> {
    const dong = await prisma.syncLog.create({
      data: { kind: "TIKTOK_ADS", status: "ERROR", startedAt: new Date(Date.now() - luiGio * GIO_MS), error, stats },
    });
    idLogCuaToi.push(dong.id);
  }

  test("không có SyncLog lỗi ⇒ không khối lỗi lượt, không banner luồng TikTok Ads", async ({ page }) => {
    await dangNhap(page);
    await page.goto("/cai-dat");
    await choTrangStreamXong(page); // ca "vắng" chỉ có nghĩa khi nội dung stream đã vào trang
    await expect(page.getByTestId("loi-luot-n8n-TIKTOK_ADS")).toHaveCount(0);
    await expect(page.getByText(/Đồng bộ TikTok Ads có lỗi trong \d+ giờ gần đây/)).toHaveCount(0);
  });

  test("ERROR TIKTOK_ADS không mang stats.mode=loi-luot-n8n ⇒ banner luồng có, câu lỗi lượt không", async ({ page }) => {
    await themLog(1, `${DAU} loi thuong khong phai luot n8n`, { mode: "khac" });
    await dangNhap(page);
    await page.goto("/cai-dat");
    await choTrangStreamXong(page); // ca "vắng" chỉ có nghĩa khi nội dung stream đã vào trang
    await expect(page.getByText(/Đồng bộ TikTok Ads có lỗi trong \d+ giờ gần đây/)).toBeVisible();
    await expect(page.getByTestId("loi-luot-n8n-TIKTOK_ADS")).toHaveCount(0);
  });

  test("dòng lỗi lượt n8n quá 48h ⇒ không banner, không khối lỗi lượt", async ({ page }) => {
    await themLog(60, CAU_LOI_MOI, STATS_LUOT);
    await dangNhap(page);
    await page.goto("/cai-dat");
    await choTrangStreamXong(page); // ca "vắng" chỉ có nghĩa khi nội dung stream đã vào trang
    // Dòng cũ vẫn nằm trong BẢNG nhật ký bên dưới — chỉ khối cảnh báo phải vắng.
    await expect(page.getByText(/Đồng bộ TikTok Ads có lỗi trong \d+ giờ gần đây/)).toHaveCount(0);
    await expect(page.getByTestId("loi-luot-n8n-TIKTOK_ADS")).toHaveCount(0);
  });

  test("lỗi lượt n8n trong 48h ⇒ khối cảnh báo nêu đúng câu của dòng MỚI NHẤT", async ({ page }) => {
    await themLog(20, CAU_LOI_CU, STATS_LUOT);
    await themLog(2, CAU_LOI_MOI, STATS_LUOT);
    await dangNhap(page);
    await page.goto("/cai-dat");
    await choTrangStreamXong(page); // ca "vắng" chỉ có nghĩa khi nội dung stream đã vào trang
    const khoi = page.getByTestId("loi-luot-n8n-TIKTOK_ADS");
    await expect(khoi).toBeVisible();
    await expect(khoi).toContainText("Lượt n8n hỏng gần nhất");
    await expect(khoi).toContainText(CAU_LOI_MOI);
    // Dòng cũ chỉ còn ở bảng nhật ký, không ở khối cảnh báo.
    await expect(khoi).not.toContainText(CAU_LOI_CU);
  });
});

test.describe("Khối Thẻ tín dụng — cảnh báo hoá đơn TikTok trễ", () => {
  test.describe.configure({ mode: "serial" });
  let prisma: PrismaClient;
  /** Giá trị `Setting.noPhaiTraTuNgay` có sẵn (null = chưa bật) — trả lại nguyên trạng ở afterAll. */
  let mocCoSan: string | null = null;

  async function donDuLieuCuaToi(): Promise<void> {
    await prisma.expense.deleteMany({ where: { refId: { startsWith: `${TIEN_TO_REF}${DAU}` } } });
    await prisma.tiktokAdsHoaDon.deleteMany({ where: { transactionId: { startsWith: TIEN_TO_HOA_DON } } });
    const the = await prisma.theTinDung.findMany({ where: { ten: TEN_THE }, select: { id: true } });
    await prisma.ganNenTangThe.deleteMany({ where: { cardId: { in: the.map((t) => t.id) } } });
    await prisma.theTinDung.deleteMany({ where: { ten: TEN_THE } });
  }

  test.beforeAll(async () => {
    prisma = testPrisma();
    mocCoSan = (await prisma.setting.findUnique({ where: { key: KEY_MOC_NO_PHAI_TRA } }))?.value ?? null;
    await donDuLieuCuaToi(); // rác của lượt chạy trước chết giữa chừng
  });

  test.afterEach(donDuLieuCuaToi);

  test.afterAll(async () => {
    await donDuLieuCuaToi();
    if (mocCoSan === null) await prisma.setting.deleteMany({ where: { key: KEY_MOC_NO_PHAI_TRA } });
    else {
      await prisma.setting.upsert({
        where: { key: KEY_MOC_NO_PHAI_TRA },
        create: { key: KEY_MOC_NO_PHAI_TRA, value: mocCoSan },
        update: { value: mocCoSan },
      });
    }
    await prisma.$disconnect();
  });

  /**
   * Đã bật Nợ phải trả từ 20 ngày trước, thẻ gánh TIKTOK_ADS từ mốc đó, ads TikTok hôm qua + hôm kia mỗi ngày
   * 1.200.000đ (≫ sàn 300.000đ chi trả tiền). `coHoaDon` = có hoá đơn trừ thẻ hôm qua (≥ D − 2) hay không.
   */
  async function dungDuLieu(coHoaDon: boolean): Promise<void> {
    const homNay = new Date();
    const moc = subDays(homNay, 20);
    await prisma.setting.upsert({
      where: { key: KEY_MOC_NO_PHAI_TRA },
      create: { key: KEY_MOC_NO_PHAI_TRA, value: format(moc, "yyyy-MM-dd") },
      update: { value: format(moc, "yyyy-MM-dd") },
    });
    const the = await prisma.theTinDung.create({ data: { ten: TEN_THE, ngayChotSaoKe: 20, ngayHanTra: 5 } });
    await prisma.ganNenTangThe.create({ data: { cardId: the.id, nenTang: "TIKTOK_ADS", tuNgay: dauNgayVn(moc) } });
    for (const lui of [1, 2]) {
      const ngay = subDays(homNay, lui);
      const khoa = format(ngay, "yyyy-MM-dd");
      await prisma.expense.create({
        data: {
          date: dauNgayVn(ngay),
          categoryId: "ads",
          adsSource: "TIKTOK_ADS",
          channelId: "tiktok",
          amount: 1_200_000,
          description: `${DAU} GMV Max ${khoa}`,
          source: "ADS_API",
          refId: `${TIEN_TO_REF}${DAU}:${khoa}:${lui}`,
        },
      });
    }
    if (coHoaDon) {
      await prisma.tiktokAdsHoaDon.create({
        data: {
          transactionId: `${TIEN_TO_HOA_DON}1`,
          bcId: "bc",
          advertiserId: "adv",
          createTime: subDays(homNay, 1),
          amount: 500_000,
          transactionType: "BILL_PAYMENT",
          billingType: "CASH",
          amountType: "POSITIVE",
        },
      });
    }
  }

  test("chi tiêu TikTok vẫn về, không hoá đơn trừ thẻ ⇒ câu cảnh báo kèm chỉ dẫn xem lỗi lượt ở Cài đặt", async ({ page }) => {
    await dungDuLieu(false);
    await dangNhap(page);
    await page.goto("/tai-chinh?tab=vay-no");
    await choTrangStreamXong(page); // ca "vắng" chỉ có nghĩa khi nội dung stream đã vào trang
    const canhBao = page.getByTestId("the-canh-bao-hoa-don-tiktok");
    await expect(canhBao).toBeVisible();
    await expect(canhBao).toContainText("Chưa có hoá đơn TikTok trừ thẻ từ");
    await expect(canhBao).toContainText("xem lỗi lượt TikTok Business ở Cài đặt");
  });

  test("có hoá đơn trừ thẻ từ D − 2 ⇒ khối Thẻ hiện thẻ nhưng không cảnh báo", async ({ page }) => {
    await dungDuLieu(true);
    await dangNhap(page);
    await page.goto("/tai-chinh?tab=vay-no");
    await choTrangStreamXong(page); // ca "vắng" chỉ có nghĩa khi nội dung stream đã vào trang
    await expect(page.locator("#the-tin-dung").getByText(TEN_THE).first()).toBeVisible();
    await expect(page.getByTestId("the-canh-bao-hoa-don-tiktok")).toHaveCount(0);
  });
});
