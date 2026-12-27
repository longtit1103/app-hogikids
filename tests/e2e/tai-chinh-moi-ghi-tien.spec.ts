import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";
import { addDays, format, startOfMonth, subDays, subMonths } from "date-fns";

import { cauDongTienTruocM } from "@/lib/no-phai-tra/chan-dong-tien-truoc-m";
import { formatVnd } from "@/lib/format";

import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import { chonLoaiKhoanTien, chonTrongNhom, docTienVnd, kiemChanFormDinhDay, moFormGhiKhoanTien, timDongSoQuy } from "./doc-so-tai-chinh";
import { testPrisma } from "./ingest-raw";
import { taoTaiKhoanStaff } from "./tao-tai-khoan-staff";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";
import { SHOP_KHO } from "../helpers/shop-ids-fixture";

/**
 * Trang Tài chính 5 tab — ĐƯỜNG GHI TIỀN và thao tác Sổ quỹ đi qua giao diện mới.
 *
 * Chưa bật Nợ phải trả: "+ Ghi › Chi phí" lưu ⇒ dòng ở Sổ chi phí; "+ Ghi › Chốt số dư cuối tháng" lưu ⇒ thẻ chốt
 * tháng trước hiện kết quả + Sửa/Xoá; sửa dòng ghi tay ⇒ số mới + số dư cuối khớp khối Quỹ; xoá ⇒ thùng rác.
 *
 * Đã bật (mốc M = đầu tháng này, chỉ ghi `Setting.noPhaiTraTuNgay`): "Trả thẻ" điền sẵn thẻ + số phải trả, lưu
 * ⇒ dư nợ thẻ và quỹ cùng giảm đúng số đó; ghi khoản tiền ngày < M ⇒ câu khoá cũ nguyên văn; "Trả tiền" nhà cung cấp
 * trừ phiếu cũ trước; nạp ví ads bằng thẻ nằm ở nhóm "không đi qua quỹ" và sửa/xoá được; dòng điều chỉnh mở
 * sổ (CUTOVER) không có menu với nhân viên; nhân viên sổ quỹ có quyền sửa thấy nút "Trả tiền".
 *
 * Kỳ vọng số lấy từ seed (thẻ 3.000.000, phiếu 1.000.000 × 2), không đọc từ giao diện rồi so với chính nó.
 * Mốc M đổi công thức quỹ của CẢ DB e2e ⇒ mốc do spec khác ghi thì LOCAL bỏ qua, CI ném lỗi; `afterAll` gỡ mốc.
 */

const DAU = "E2E TCM ghi";
const TEN_THE = `${DAU} thẻ`;
const REF_PHIEU = ["E2E-TCM-PHIEU-1", "E2E-TCM-PHIEU-2"] as const;
const MA_PHIEU = ["#990601", "#990602"] as const;
const KEY_MOC = "noPhaiTraTuNgay";
const MAT_KHAU = "Staff-Password-123!";
const EMAIL_SO_QUY_SUA = "staff-tcm-so-quy-sua@hogikids.test";
const THANG_TRUOC = startOfMonth(subMonths(new Date(), 1));

const ngayVn = (d: Date) => format(d, "yyyy-MM-dd");
const luc = (ngay: string, gio = "00:00") => new Date(`${ngay}T${gio}:00+07:00`);

async function donDuLieu(): Promise<void> {
  const db = testPrisma();
  const the = await db.theTinDung.findMany({ where: { ten: { startsWith: DAU } }, select: { id: true } });
  const cardIds = the.map((t) => t.id);
  await db.cashMovement.deleteMany({
    where: {
      OR: [
        { description: { startsWith: DAU } },
        { cardId: { in: cardIds } },
        { phieuNhap: { refId: { in: [...REF_PHIEU] } } },
      ],
    },
  });
  await db.expense.deleteMany({ where: { description: { startsWith: DAU } } });
  await db.banGhiDaXoa.deleteMany({ where: { nhan: { contains: DAU } } });
  await db.kySaoKeThe.deleteMany({ where: { cardId: { in: cardIds } } });
  await db.theTinDung.deleteMany({ where: { id: { in: cardIds } } });
  await db.phieuNhapNo.deleteMany({ where: { refId: { in: [...REF_PHIEU] } } });
  await db.viAdsTraTruoc.deleteMany({ where: { note: { startsWith: DAU }, movements: { none: {} } } });
  await db.user.deleteMany({ where: { email: EMAIL_SO_QUY_SUA } });
}

async function dangNhapChu(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 800 });
  await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
}

/** Số dư cuối kỳ của khối Quỹ (ô "Hôm nay" hoặc "cuối tháng dự kiến"). */
async function docCuoiKyKhoiQuy(page: Page): Promise<number> {
  return docTienVnd((await page.getByTestId("khoi-quy").getByTestId("so-quy-dong-chay-cuoi-ky").innerText()).trim());
}

/** Số dòng nhóm "Đã ghi trước — chưa tới ngày (N)" (0 khi không có nhóm). */
async function soDongGhiTruoc(page: Page): Promise<number> {
  const nhom = page.locator("#so-quy").getByText(/^Đã ghi trước — chưa tới ngày \(\d+\)$/);
  if ((await nhom.count()) === 0) return 0;
  return Number(/\((\d+)\)/.exec(await nhom.innerText())?.[1] ?? "0");
}

/** Tổng quan: "Quỹ hôm nay" + "Sau khi trả hết nợ" (chỉ có số khi đã bật Nợ phải trả). */
async function docQuyVaSauTraNo(page: Page): Promise<{ quy: number; sauTraNo: number }> {
  await page.goto("/tai-chinh");
  return {
    quy: docTienVnd(await page.getByTestId("tong-quan-quy-hom-nay").innerText()),
    sauTraNo: docTienVnd(await page.getByTestId("so-quy-sau-khi-tra-het-no").innerText()),
  };
}

test.beforeAll(async () => {
  await donDuLieu();
  // Sổ quỹ mở từ đầu tháng trước: chốt số dư tháng trước cần tháng đó ≥ tháng mở sổ.
  await testPrisma().cashMovement.create({
    data: { date: addDays(THANG_TRUOC, 1), kind: "CAPITAL_IN", amount: 1_000, description: `${DAU} mở sổ` },
  });
});
test.afterAll(donDuLieu);

test.describe("Chưa bật Nợ phải trả — + Ghi và Sổ quỹ", () => {
  let lyDoBoQua: string | null = null;
  let chotCu: Awaited<ReturnType<ReturnType<typeof testPrisma>["soDuChotThang"]["findUnique"]>> = null;

  test.beforeAll(async () => {
    const db = testPrisma();
    const moc = await db.setting.findUnique({ where: { key: KEY_MOC } });
    if (moc !== null && moc.value.trim() !== "") {
      lyDoBoQua = `DB e2e còn mốc nợ phải trả (${moc.value}) do spec khác ghi — các ca "chưa bật" không đo được`;
      if (process.env.CI) throw new Error(lyDoBoQua);
      return;
    }
    // "+ Ghi › Chốt số dư" nhắm tháng trước khi tháng đó chưa chốt ⇒ cất bản chốt sẵn có, trả lại ở afterAll.
    chotCu = await db.soDuChotThang.findUnique({ where: { thang: THANG_TRUOC } });
    if (chotCu !== null) await db.soDuChotThang.delete({ where: { thang: THANG_TRUOC } });
  });

  test.beforeEach(() => {
    test.skip(lyDoBoQua !== null, lyDoBoQua ?? "");
  });

  test.afterAll(async () => {
    if (lyDoBoQua !== null) return;
    const db = testPrisma();
    await db.soDuChotThang.deleteMany({ where: { thang: THANG_TRUOC } });
    if (chotCu !== null) await db.soDuChotThang.create({ data: chotCu });
  });

  test("+ Ghi › Chi phí lưu ⇒ dòng ở Sổ chi phí", async ({ page }) => {
    const moTa = `${DAU} chi phí ${Date.now()}`;
    await dangNhapChu(page);
    await page.goto("/tai-chinh");
    await page.getByTestId("nut-ghi-nhanh").click();
    await page.getByRole("menuitem", { name: /^Chi phí/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Thêm chi phí")).toBeVisible();
    await chonTrongNhom(dialog, "Danh mục", "Đóng gói");
    await kiemChanFormDinhDay(dialog);
    await dialog.getByPlaceholder("0").fill("246000");
    await dialog.locator("textarea").fill(moTa);
    await dialog.getByRole("button", { name: "Lưu" }).click();
    await expect(page.getByText(/Đã thêm chi phí/)).toBeVisible();

    await page.goto(`/tai-chinh?tab=chi-phi&q=${encodeURIComponent(moTa)}`);
    const dong = page.locator("tbody tr").filter({ hasText: moTa });
    await expect(dong).toHaveCount(1);
    await expect(dong).toContainText("246.000");
  });

  test("+ Ghi › Chốt số dư cuối tháng lưu ⇒ thẻ chốt tháng trước có kết quả, Sửa/Xoá được", async ({ page }) => {
    await dangNhapChu(page);
    await page.goto("/tai-chinh?tab=tien");
    await page.getByTestId("nut-ghi-nhanh").click();
    await page.getByRole("menuitem", { name: /^Chốt số dư cuối tháng/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText(format(THANG_TRUOC, "MM/yyyy"));
    await kiemChanFormDinhDay(dialog);
    await dialog.getByLabel("Số dư ngân hàng", { exact: true }).fill("0");
    await dialog.getByLabel("Tiền mặt", { exact: true }).fill("0");
    await dialog.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(dialog.getByTestId("so-du-chot-hoi-ca-hai-khong")).toBeVisible();
    await dialog.getByRole("button", { name: "Lưu (xác nhận 0)" }).click();
    await expect(page.getByText(/Đã chốt số dư tháng/)).toBeVisible();

    await page.goto("/tai-chinh?tab=tien&range=last_month");
    const card = page.getByTestId("so-du-chot-card");
    await expect(card.getByTestId("so-du-chot-cuoi-ky")).toBeVisible();
    await expect(card.getByTestId("so-du-chot-chenh-lech")).toBeVisible();

    await card.getByRole("button", { name: "Sửa" }).click();
    await expect(page.getByRole("dialog").getByLabel("Số dư ngân hàng", { exact: true })).toHaveValue(/^0?$/);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await card.getByRole("button", { name: "Xoá" }).click();
    const xoa = page.getByRole("dialog");
    await expect(xoa.getByText(/Xoá bản chốt tháng/)).toBeVisible();
    await xoa.getByRole("button", { name: "Xoá", exact: true }).click();
    await expect(card.getByTestId("so-du-chot-chenh-lech")).toHaveCount(0);
    expect(await testPrisma().soDuChotThang.count({ where: { thang: THANG_TRUOC } })).toBe(0);
  });

  test("Sửa dòng ghi tay ⇒ số mới + số dư cuối khớp khối Quỹ; xoá ⇒ thùng rác", async ({ page }) => {
    const moTa = `${DAU} sửa xoá ${Date.now()}`;
    await testPrisma().cashMovement.create({
      data: { date: luc(ngayVn(new Date()), "08:00"), kind: "OTHER_IN", amount: 10_000, description: moTa },
    });
    await dangNhapChu(page);
    await page.goto("/tai-chinh?tab=tien");
    const truoc = await docCuoiKyKhoiQuy(page);

    const dong = (await timDongSoQuy(page, moTa)).first();
    await expect(dong).toContainText("10.000");
    await dong.getByRole("button", { name: "Thao tác dòng ghi tay" }).click();
    await page.getByRole("menuitem", { name: "Sửa", exact: true }).click();
    const sua = page.getByRole("dialog");
    await expect(sua.getByRole("heading", { name: "Sửa khoản tiền" })).toBeVisible();
    await kiemChanFormDinhDay(sua);
    await sua.getByPlaceholder("0").fill("25000");
    await sua.getByRole("button", { name: "Lưu" }).click();
    await expect(sua).toHaveCount(0);

    await expect((await timDongSoQuy(page, moTa)).first()).toContainText("25.000");
    await expect.poll(() => docCuoiKyKhoiQuy(page)).toBe(truoc + 15_000);
    // Dòng cuối của sổ (mới nhất; có nhóm "Đã ghi trước" thì là dòng xa nhất của nhóm) mang số dư = khối Quỹ.
    await page.locator("#so-quy").getByRole("searchbox").fill("");
    const ghiTruoc = await soDongGhiTruoc(page);
    await expect(
      page.locator("#so-quy").getByTestId("so-quy-dong-chay-row").nth(ghiTruoc > 0 ? ghiTruoc - 1 : 0),
    ).toContainText(formatVnd(truoc + 15_000));

    const dongSua = (await timDongSoQuy(page, moTa)).first();
    await dongSua.getByRole("button", { name: "Thao tác dòng ghi tay" }).click();
    await page.getByRole("menuitem", { name: "Xoá", exact: true }).click();
    const xoa = page.getByRole("dialog");
    await xoa.getByRole("button", { name: "Xóa", exact: true }).click();
    await expect(page.getByText("Đã xóa")).toBeVisible();
    await expect(page.locator("#so-quy").getByTestId("so-quy-dong-chay-row").filter({ hasText: moTa })).toHaveCount(0);

    await page.goto("/tai-chinh/thung-rac");
    await expect(page.getByText(moTa).first()).toBeVisible();
  });
});

test.describe("Đã bật Nợ phải trả — trả thẻ, khoá ngày trước mốc, trả nhà cung cấp, dòng không qua quỹ", () => {
  const moc = ngayVn(startOfMonth(new Date()));
  let lyDoBoQua: string | null = null;
  let specDaGhiMoc = false;
  let cardId = "";

  test.beforeAll(async () => {
    const db = testPrisma();
    // Rác lượt trước của CHÍNH spec (còn thẻ mang dấu) ⇒ mốc còn lại cũng là của spec.
    const racLuotTruoc = (await db.theTinDung.count({ where: { ten: { startsWith: DAU } } })) > 0;
    if (racLuotTruoc) await db.setting.deleteMany({ where: { key: KEY_MOC } });
    const mocCoSan = await db.setting.findUnique({ where: { key: KEY_MOC } });
    if (mocCoSan !== null && mocCoSan.value.trim() !== "") {
      lyDoBoQua = `DB e2e đã có mốc nợ phải trả (${mocCoSan.value}) do spec khác ghi — không đè lên`;
      if (process.env.CI) throw new Error(lyDoBoQua);
      return;
    }
    await db.setting.upsert({ where: { key: KEY_MOC }, create: { key: KEY_MOC, value: moc }, update: { value: moc } });
    specDaGhiMoc = true;

    const the = await db.theTinDung.create({ data: { ten: TEN_THE, ngayChotSaoKe: 20, ngayHanTra: 5 } });
    cardId = the.id;
    const homNay = new Date();
    await db.kySaoKeThe.create({
      data: {
        cardId,
        ngayChot: luc(ngayVn(subDays(homNay, 1))),
        soDu: 3_000_000,
        hanTra: luc(ngayVn(addDays(homNay, 10))),
        laNeoMoSo: false,
        note: DAU,
      },
    });
    for (const [i, refId] of REF_PHIEU.entries()) {
      await db.phieuNhapNo.create({
        data: {
          refId,
          shopId: SHOP_KHO,
          maPhieu: MA_PHIEU[i],
          ngayPhieu: luc(moc, i === 0 ? "08:00" : "09:00"),
          tongTien: 1_000_000,
          note: DAU,
        },
      });
    }
    await taoTaiKhoanStaff(db, {
      email: EMAIL_SO_QUY_SUA,
      matKhau: MAT_KHAU,
      quyen: ["tai-chinh-dong-tien:sua", "tai-chinh-so-quy:sua"],
    });
  });

  test.afterAll(async () => {
    await donDuLieu();
    if (specDaGhiMoc) await testPrisma().setting.deleteMany({ where: { key: KEY_MOC } });
  });

  test.beforeEach(() => {
    test.skip(lyDoBoQua !== null, lyDoBoQua ?? "");
  });

  test("Trả thẻ điền sẵn thẻ + số phải trả; lưu ⇒ dư nợ thẻ và quỹ cùng giảm đúng số đó, 'Sau khi trả hết nợ' đứng yên", async ({ page }) => {
    const PHAI_TRA = 3_000_000;
    await dangNhapChu(page);
    const truoc = await docQuyVaSauTraNo(page);

    await page.goto("/tai-chinh?tab=vay-no");
    const the = page.getByTestId(`the-tin-dung-${cardId}`);
    const duNo = the.locator('p:has-text("Dư nợ ước tính") + p');
    await expect(duNo).toHaveText(formatVnd(PHAI_TRA));
    await the.getByRole("button", { name: "Trả thẻ" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Ghi khoản tiền" })).toBeVisible();
    await expect(dialog).toContainText(TEN_THE);
    expect(docTienVnd(await dialog.getByPlaceholder("0").inputValue())).toBe(PHAI_TRA);
    await dialog.locator("textarea").fill(`${DAU} trả thẻ`);
    await dialog.getByRole("button", { name: "Lưu" }).click();
    await expect(dialog).toHaveCount(0);

    await page.goto("/tai-chinh?tab=vay-no");
    await expect(duNo).toHaveText(formatVnd(0));
    // Trả thẻ: quỹ giảm đúng số trả, nợ thẻ giảm cùng số ⇒ "Sau khi trả hết nợ" đứng yên.
    expect(await docQuyVaSauTraNo(page)).toEqual({ quy: truoc.quy - PHAI_TRA, sauTraNo: truoc.sauTraNo });
  });

  test("Form chi phí: tạo mới không có danh mục Nhập hàng (đã khoá), có câu chỉ sang tab Vay & nợ", async ({ page }) => {
    await dangNhapChu(page);
    await page.goto("/tai-chinh?tab=chi-phi");
    await page.getByTestId("nut-ghi-nhanh").click();
    await page.getByRole("menuitem", { name: /^Chi phí/ }).click();
    const danhMuc = page.getByRole("dialog").getByRole("group", { name: "Danh mục", exact: true });
    await expect(danhMuc.getByRole("button", { name: "Đóng gói", exact: true })).toBeVisible();
    await expect(danhMuc.getByRole("button", { name: "Nhập hàng", exact: true })).toHaveCount(0);
    await expect(page.getByTestId("expense-nhap-hang-di-so-no")).toBeVisible();
  });

  test("Ghi khoản tiền ngày trước mốc ⇒ câu khoá cũ nguyên văn dưới ô Ngày", async ({ page }) => {
    await dangNhapChu(page);
    const dialog = await moFormGhiKhoanTien(page);
    await chonLoaiKhoanTien(dialog, "Tiền vào", "Thu khác");
    await dialog.getByPlaceholder("0").fill("1000");
    await dialog.locator("textarea").fill(`${DAU} trước mốc`);
    await dialog.locator('input[type="date"]').fill(ngayVn(subDays(luc(moc), 1)));
    await dialog.getByRole("button", { name: "Lưu" }).click();
    await expect(dialog.getByText(cauDongTienTruocM(luc(moc)), { exact: true })).toBeVisible();
    expect(await testPrisma().cashMovement.count({ where: { description: `${DAU} trước mốc` } })).toBe(0);
  });

  test("Trả tiền nhà cung cấp trừ phiếu cũ trước", async ({ page }) => {
    const db = testPrisma();
    const phieuKhacCuHon = await db.phieuNhapNo.count({
      where: { refId: { notIn: [...REF_PHIEU] }, daHuy: false, ngayPhieu: { lte: luc(moc, "09:00") } },
    });
    if (phieuKhacCuHon > 0) {
      const lyDo = `DB e2e còn ${phieuKhacCuHon} phiếu nhập khác cũ hơn phiếu seed — gợi ý "cũ trước" sẽ rót vào đó`;
      if (process.env.CI) throw new Error(lyDo);
      test.skip(true, lyDo);
    }
    await dangNhapChu(page);
    await page.goto("/tai-chinh?tab=vay-no");
    await page.locator("#no-phieu-nhap").getByRole("button", { name: "Trả tiền", exact: true }).click();
    const dialog = page.getByRole("dialog");
    // Hai phiếu chưa chia cho ai ⇒ trả cho một nơi gõ tên; chỉ xem trước, không ghi.
    await dialog.getByRole("radio", { name: /^Nơi khác/ }).check();
    await dialog.getByLabel("Tên nơi nhận tiền").fill(`${DAU} nơi`);
    await dialog.getByLabel("Trả bao nhiêu").fill("1500000");
    const xem = dialog.getByTestId("tra-ncc-xem-truoc");
    await expect(xem).toContainText(`${MA_PHIEU[0]}: ${formatVnd(1_000_000)}`);
    await expect(xem).toContainText(`${MA_PHIEU[1]}: ${formatVnd(500_000)}`);
    await expect(xem).toContainText(`Lấy từ nợ cũ chưa rõ của ai: ${formatVnd(1_500_000)}`);
    await kiemChanFormDinhDay(dialog);
  });

  test("Nạp ví ads bằng thẻ nằm ở nhóm 'không đi qua quỹ', sửa/xoá được", async ({ page }) => {
    const db = testPrisma();
    const moTa = `${DAU} nạp ví`;
    const vi =
      (await db.viAdsTraTruoc.findUnique({ where: { nenTang: "SHOPEE_ADS" } })) ??
      (await db.viAdsTraTruoc.create({
        data: { nenTang: "SHOPEE_ADS", soDuNeo: 0, ngayNeo: luc(moc), nguonNap: "CARD", note: DAU },
      }));
    await db.cashMovement.create({
      data: { date: luc(ngayVn(new Date()), "08:00"), kind: "ADS_TOPUP", amount: 77_000, description: moTa, viAdsId: vi.id, cardId },
    });

    await dangNhapChu(page);
    await page.goto("/tai-chinh?tab=tien");
    await expect(page.locator("#so-quy").getByTestId("so-quy-dong-chay-row").filter({ hasText: moTa })).toHaveCount(0);
    const nhom = page.getByTestId("ghi-tay-khong-qua-quy");
    await nhom.locator("summary").click();
    const dong = nhom.getByTestId("so-quy-khong-qua-quy-row").filter({ hasText: moTa });
    await expect(dong).toContainText("77.000");

    await dong.getByRole("button", { name: "Thao tác dòng ghi tay" }).click();
    await page.getByRole("menuitem", { name: "Sửa", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: "Sửa khoản tiền" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await dong.getByRole("button", { name: "Thao tác dòng ghi tay" }).click();
    await page.getByRole("menuitem", { name: "Xoá", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Xóa", exact: true }).click();
    await expect(page.getByText("Đã xóa")).toBeVisible();
    await expect(page.getByTestId("so-quy-khong-qua-quy-row").filter({ hasText: moTa })).toHaveCount(0);
  });

  test("Dòng điều chỉnh mở sổ: chủ shop chỉ có Sửa, nhân viên không có menu; nhân viên sửa sổ quỹ thấy nút 'Trả tiền'", async ({
    page,
  }) => {
    const moTa = `${DAU} điều chỉnh mở sổ`;
    await testPrisma().cashMovement.create({
      data: { date: luc(moc), kind: "CUTOVER_ADJ_IN", amount: 1_000, description: moTa },
    });

    await dangNhapChu(page);
    await page.goto("/tai-chinh?tab=tien");
    const dongChu = (await timDongSoQuy(page, moTa)).first();
    await dongChu.getByRole("button", { name: "Thao tác dòng ghi tay" }).click();
    await expect(page.getByRole("menuitem", { name: "Sửa", exact: true })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Xoá", exact: true })).toHaveCount(0);
    await page.keyboard.press("Escape");

    await page.context().clearCookies();
    await dangNhapVoi(page, EMAIL_SO_QUY_SUA, MAT_KHAU);
    await page.goto("/tai-chinh?tab=tien");
    const dongNv = await timDongSoQuy(page, moTa);
    await expect(dongNv).toHaveCount(1);
    await expect(dongNv.getByRole("button", { name: "Thao tác dòng ghi tay" })).toHaveCount(0);

    await page.goto("/tai-chinh?tab=vay-no");
    await expect(page.locator("#no-phieu-nhap").getByRole("button", { name: "Trả tiền", exact: true })).toBeEnabled();
  });
});
