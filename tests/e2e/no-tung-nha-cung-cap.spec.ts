import { expect, test, type Locator, type Page } from "./fixture-cho-trang-stream-xong";
import { format, startOfMonth, subDays } from "date-fns";

import { formatVnd } from "@/lib/format";

import { SHOP_KHO } from "../helpers/shop-ids-fixture";
import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import { docTienVnd } from "./doc-so-tai-chinh";
import { testPrisma } from "./ingest-raw";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * Nợ nhập hàng theo TỪNG NƠI, đi trọn qua giao diện: phiếu Pancake có ghi chú → "Ghi nợ" (ô điền sẵn từ ghi chú) → trả
 * một nơi → nhập nợ cũ → sửa phần chia. Sau mỗi bước đối chiếu màn hình VÀ DB (dòng tiền + phần chia).
 *
 * Kỳ vọng số lấy từ seed (phiếu mới 28.000.000 = 14 + 2 + 12; phiếu cũ chưa rõ của ai 10.000.000), không đọc từ giao
 * diện rồi so với chính nó. Quỹ và "Sau khi trả hết nợ" đo chênh lệch so với trước khi ghi.
 *
 * Cần "đã bật theo dõi nợ" ⇒ ghi `Setting.noPhaiTraTuNgay` (đổi công thức quỹ của CẢ DB e2e): mốc do spec khác ghi,
 * hoặc còn phiếu nợ của spec khác (đổi tổng nợ và thứ tự rải tiền) ⇒ LOCAL bỏ qua, CI ném lỗi; `afterAll` gỡ sạch.
 */
const DAU = "E2E no tung noi";
const KEY_MOC = "noPhaiTraTuNgay";
const UUID_PHIEU = "e2e0b5a1-0000-4000-8000-00000000c001";
const REF_NO_CU = "E2E-NTN-PHIEU-CU";
const DISPLAY_MOI = 990_801;
const MA_MOI = `#${DISPLAY_MOI}`;
const MA_CU = "#990800";
const GHI_CHU = "vải An Bình 14tr, phụ liệu Tâm 2tr, May Cô Lan 12tr";
const TEN_DAI = "Xưởng may gia công Bình Minh Thịnh Vượng";
const TEN_NOI = ["An Bình", "Tâm", "Cô Lan", TEN_DAI];

const homNay = () => format(new Date(), "yyyy-MM-dd");
const luc = (ngay: string, gio = "00:00") => new Date(`${ngay}T${gio}:00+07:00`);
const TRIEU = 1_000_000;

let db: ReturnType<typeof testPrisma>;
let lyDoBoQua: string | null = null;
let specDaGhiMoc = false;

/** Xoá đúng dữ liệu của spec (và của lượt chạy trước chết giữa chừng). */
async function donDuLieu(): Promise<void> {
  const phieu = await db.phieuNhapNo.findMany({
    where: { OR: [{ refId: REF_NO_CU }, { refId: { endsWith: UUID_PHIEU } }] },
    select: { id: true },
  });
  const phieuIds = phieu.map((p) => p.id);
  const dong = { OR: [{ phieuNhapId: { in: phieuIds } }, { description: { startsWith: DAU } }] };
  const yeuCauIds = (
    await db.cashMovement.findMany({ where: { ...dong, yeuCauId: { not: null } }, select: { yeuCauId: true } })
  ).flatMap((c) => (c.yeuCauId === null ? [] : [c.yeuCauId]));
  await db.cashMovement.deleteMany({ where: dong });
  await db.yeuCauGhi.deleteMany({ where: { id: { in: yeuCauIds } } });
  await db.phieuNhapNo.deleteMany({ where: { id: { in: phieuIds } } });
  await db.nhaCungCap.deleteMany({ where: { ten: { in: TEN_NOI }, dong: { none: {} } } });
  await db.rawPancakePurchase.deleteMany({ where: { externalId: UUID_PHIEU } });
}

/** Phiếu cũ 10tr chưa rõ của ai + một phiếu Pancake mới 28tr có ghi chú, chờ ghi nợ. */
async function seed(): Promise<void> {
  await db.cashMovement.create({
    data: { date: subDays(new Date(), 3), kind: "CAPITAL_IN", amount: 100 * TRIEU, description: `${DAU} mở sổ` },
  });
  await db.phieuNhapNo.create({
    data: {
      refId: REF_NO_CU,
      shopId: SHOP_KHO,
      maPhieu: MA_CU,
      ngayPhieu: luc(format(startOfMonth(new Date()), "yyyy-MM-dd"), "08:00"),
      tongTien: 10 * TRIEU,
    },
  });
  await db.rawPancakePurchase.create({
    data: {
      shopId: SHOP_KHO,
      externalId: UUID_PHIEU,
      payloadHash: `e2e-ntn-${Date.now()}`,
      payload: {
        id: UUID_PHIEU,
        created_type: "actual_purchase",
        // Naive = giờ UTC (bất biến múi giờ): 03:00 UTC = 10:00 VN hôm nay.
        inserted_at: `${homNay()}T03:00:00`,
        display_id: DISPLAY_MOI,
        total_price: 28 * TRIEU,
        total_quantity: 200,
        items: [{ quantity: 200, imported_price: 140_000 }],
        status: 1,
        note: GHI_CHU,
      },
      fetchedAt: new Date(),
    },
  });
}

/** Ảnh chụp DB phần spec đụng tới: phần chia theo (phiếu, nơi) + mọi dòng tiền gắn hai phiếu + số đếm toàn cục. */
async function docSoNo() {
  const phieu = await db.phieuNhapNo.findMany({
    where: { OR: [{ refId: REF_NO_CU }, { refId: { endsWith: UUID_PHIEU } }] },
    select: {
      maPhieu: true,
      tongTien: true,
      daTraTruoc: true,
      dongTach: { select: { soTien: true, nhaCungCap: { select: { ten: true } } } },
      movements: {
        select: { kind: true, amount: true, date: true, phanNo: { select: { nhaCungCap: { select: { ten: true } } } } },
      },
    },
  });
  return {
    phieu: Object.fromEntries(phieu.map((p) => [p.maPhieu, [p.tongTien, p.daTraTruoc]])),
    chia: Object.fromEntries(
      phieu.map((p) => [p.maPhieu, Object.fromEntries(p.dongTach.map((d) => [d.nhaCungCap.ten, d.soTien]))]),
    ),
    tien: phieu.flatMap((p) =>
      p.movements.map((m) => ({
        maPhieu: p.maPhieu,
        noi: m.phanNo?.nhaCungCap.ten ?? null,
        kind: m.kind,
        amount: m.amount,
        ngay: m.date.toISOString(),
      })),
    ),
    soDongTien: await db.cashMovement.count(),
    soChiPhi: await db.expense.count(),
  };
}

async function docQuyVaSauTraNo(page: Page): Promise<{ quy: number; sauTraNo: number }> {
  await page.goto("/tai-chinh");
  return {
    quy: docTienVnd(await page.getByTestId("tong-quan-quy-hom-nay").innerText()),
    sauTraNo: docTienVnd(await page.getByTestId("so-quy-sau-khi-tra-het-no").innerText()),
  };
}

const khoiNcc = (page: Page) => page.getByTestId("khoi-nha-cung-cap");

/** Dòng của một nơi trong "Đang nợ ai" (phần đầu dòng, không gồm chi tiết xổ ra). */
const dongNoi = (page: Page, ten: string): Locator =>
  page
    .getByTestId("ncc-dong-noi")
    .filter({ has: page.getByText(ten, { exact: true }) })
    .locator("> div")
    .first();

/** Tổng nợ, còn nợ từng nơi và phần chưa rõ — so NGUYÊN chuỗi tiền ("4.000.000" không được khớp "14.000.000"). */
async function kiemManHinh(
  page: Page,
  k: { tong: number; noCu: number; noi: Record<string, number> },
): Promise<void> {
  await expect(page.getByTestId("ncc-tong-no")).toHaveText(formatVnd(k.tong));
  await expect(page.getByTestId("ncc-dong-noi")).toHaveCount(Object.keys(k.noi).length);
  for (const [ten, so] of Object.entries(k.noi)) {
    await expect(dongNoi(page, ten).getByText(formatVnd(so), { exact: true }), `còn nợ ${ten}`).toBeVisible();
  }
  await expect(page.getByTestId("ncc-no-cu").getByText(formatVnd(k.noCu), { exact: true })).toBeVisible();
}

async function chupAnh(page: Page, ten: string): Promise<void> {
  await page.screenshot({ path: test.info().outputPath(`${ten}.png`), fullPage: true, animations: "disabled" });
}

test.beforeAll(async () => {
  db = testPrisma();
  // Phiếu cũ của spec còn lại ⇒ mốc còn lại cũng là của lượt trước chết giữa chừng.
  if ((await db.phieuNhapNo.count({ where: { refId: REF_NO_CU } })) > 0) {
    await db.setting.deleteMany({ where: { key: KEY_MOC } });
  }
  await donDuLieu();
  const moc = await db.setting.findUnique({ where: { key: KEY_MOC } });
  const phieuLa = await db.phieuNhapNo.count();
  if (moc !== null && moc.value.trim() !== "") lyDoBoQua = `DB e2e đã có mốc nợ phải trả (${moc.value}) do spec khác ghi`;
  else if (phieuLa > 0) lyDoBoQua = `DB e2e còn ${phieuLa} phiếu nợ của spec khác — tổng nợ và thứ tự rải tiền sẽ khác`;
  if (lyDoBoQua !== null) {
    if (process.env.CI) throw new Error(lyDoBoQua);
    return;
  }
  const value = format(startOfMonth(new Date()), "yyyy-MM-dd");
  await db.setting.upsert({ where: { key: KEY_MOC }, create: { key: KEY_MOC, value }, update: { value } });
  specDaGhiMoc = true;
});

test.beforeEach(async () => {
  test.skip(lyDoBoQua !== null, lyDoBoQua ?? "");
  await donDuLieu();
  await seed();
});

test.afterAll(async () => {
  await donDuLieu();
  if (specDaGhiMoc) await db.setting.deleteMany({ where: { key: KEY_MOC } });
  await db.$disconnect();
});

test("ghi nợ từ ghi chú → trả một nơi → nhập nợ cũ → sửa phần chia", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
  const truoc = await docQuyVaSauTraNo(page);
  const dbTruoc = await docSoNo();
  const tabVayNo = () => page.goto("/tai-chinh?tab=vay-no");

  // ① Ghi nợ: ô điền sẵn từ ghi chú Pancake, ba tên đều là nơi mới.
  await tabVayNo();
  await expect(page.getByTestId("ncc-tong-no")).toHaveText(formatVnd(10 * TRIEU));
  await expect(page.getByTestId("ncc-phieu-moi")).toContainText(GHI_CHU);
  await khoiNcc(page).getByRole("button", { name: `Ghi nợ phiếu ${MA_MOI}` }).click();
  const formGhi = page.getByRole("dialog");
  await expect(formGhi.getByRole("heading", { name: `Ghi nợ phiếu ${MA_MOI}` })).toBeVisible();
  for (const [i, [ten, so]] of [
    ["An Bình", "14.000.000"],
    ["Tâm", "2.000.000"],
    ["Cô Lan", "12.000.000"],
  ].entries()) {
    await expect(formGhi.getByLabel(`Tên nơi mới ${i + 1}`)).toHaveValue(ten);
    await expect(formGhi.getByLabel(`Số tiền ${i + 1}`)).toHaveValue(so);
  }
  await expect(formGhi.getByTestId("ket-qua-kiem")).toContainText("Khớp với phiếu");
  // Mở form chưa ghi gì.
  expect(await docSoNo()).toEqual(dbTruoc);
  await chupAnh(page, "ncc-1440-ghi-no");
  await formGhi.getByRole("button", { name: "Ghi nợ", exact: true }).click();
  await expect(formGhi).toHaveCount(0);

  await kiemManHinh(page, { tong: 38 * TRIEU, noCu: 10 * TRIEU, noi: { "An Bình": 14 * TRIEU, "Tâm": 2 * TRIEU, "Cô Lan": 12 * TRIEU } });
  await expect(page.getByTestId("ncc-phieu-moi")).toHaveCount(0);
  const chiaBanDau = { "An Bình": 14 * TRIEU, "Tâm": 2 * TRIEU, "Cô Lan": 12 * TRIEU };
  const sauGhi = await docSoNo();
  expect(sauGhi).toEqual({
    phieu: { [MA_CU]: [10 * TRIEU, 0], [MA_MOI]: [28 * TRIEU, 0] },
    chia: { [MA_CU]: {}, [MA_MOI]: chiaBanDau },
    tien: [],
    soDongTien: dbTruoc.soDongTien,
    soChiPhi: dbTruoc.soChiPhi,
  });
  expect(await docQuyVaSauTraNo(page)).toEqual({ quy: truoc.quy, sauTraNo: truoc.sauTraNo - 28 * TRIEU });

  // ② Trả An Bình 10tr từ nút ở dòng của nơi đó.
  await tabVayNo();
  await khoiNcc(page).getByRole("button", { name: "Trả tiền cho An Bình" }).click();
  const formTra = page.getByRole("dialog");
  await expect(formTra.getByRole("heading", { name: "Trả tiền cho An Bình" })).toBeVisible();
  await formTra.getByLabel("Trả bao nhiêu").fill("10000000");
  const xem = formTra.getByTestId("tra-ncc-xem-truoc");
  await expect(xem.getByText(`${MA_MOI}: ${formatVnd(10 * TRIEU)}`, { exact: true })).toBeVisible();
  await expect(xem).not.toContainText("Lấy từ nợ cũ");
  await chupAnh(page, "ncc-1440-tra-tien");
  await formTra.getByRole("button", { name: "Ghi đã trả" }).click();
  await expect(formTra).toHaveCount(0);

  await kiemManHinh(page, { tong: 28 * TRIEU, noCu: 10 * TRIEU, noi: { "An Bình": 4 * TRIEU, "Tâm": 2 * TRIEU, "Cô Lan": 12 * TRIEU } });
  const tienDaTra = [
    { maPhieu: MA_MOI, noi: "An Bình", kind: "SUPPLIER_PAY", amount: 10 * TRIEU, ngay: luc(homNay()).toISOString() },
  ];
  expect(await docSoNo()).toEqual({ ...sauGhi, tien: tienDaTra, soDongTien: dbTruoc.soDongTien + 1 });
  const sauTra = { quy: truoc.quy - 10 * TRIEU, sauTraNo: truoc.sauTraNo - 28 * TRIEU };
  expect(await docQuyVaSauTraNo(page)).toEqual(sauTra);

  // ③ Nhập nợ cũ: Tâm nói còn nợ tổng 5tr (app đang ghi 2tr) ⇒ 3tr rời khỏi phần chưa rõ; tổng nợ đứng yên.
  await tabVayNo();
  await page.getByTestId("ncc-no-cu").getByRole("button", { name: "Nhập số" }).click();
  const formNoCu = page.getByRole("dialog");
  await formNoCu.getByLabel("Số nợ Tâm nói").fill("5000000");
  await expect(formNoCu.getByTestId("ket-qua-kiem")).toContainText(formatVnd(7 * TRIEU));
  await chupAnh(page, "ncc-1440-nhap-no-cu");
  await formNoCu.getByRole("button", { name: "Lưu", exact: true }).click();
  await expect(formNoCu).toHaveCount(0);

  await kiemManHinh(page, { tong: 28 * TRIEU, noCu: 7 * TRIEU, noi: { "An Bình": 4 * TRIEU, "Tâm": 5 * TRIEU, "Cô Lan": 12 * TRIEU } });
  expect(await docSoNo()).toEqual({
    ...sauGhi,
    chia: { [MA_CU]: { "Tâm": 3 * TRIEU }, [MA_MOI]: chiaBanDau },
    tien: tienDaTra,
    soDongTien: dbTruoc.soDongTien + 1,
  });
  expect(await docQuyVaSauTraNo(page)).toEqual(sauTra);

  // ④ Sửa phần chia phiếu mới: chuyển 1tr từ "Cô Lan" sang "Tâm". Nơi đã nhận tiền bị khoá ô.
  await tabVayNo();
  await khoiNcc(page).locator("summary").filter({ hasText: "Xem theo phiếu nhập" }).click();
  await khoiNcc(page).getByRole("button", { name: `Sửa phần chia phiếu ${MA_MOI}` }).click();
  const formChia = page.getByRole("dialog");
  const viTri: Record<string, number> = {};
  for (const i of [1, 2, 3]) {
    viTri[(await formChia.getByLabel(`Nơi nợ ${i}`).locator("option:checked").innerText()).trim()] = i;
  }
  expect(Object.keys(viTri).sort()).toEqual(["Cô Lan", "An Bình", "Tâm"].sort());
  await expect(formChia.getByLabel(`Nơi nợ ${viTri["An Bình"]}`)).toBeDisabled();
  await expect(formChia.getByRole("button", { name: `Bỏ dòng ${viTri["An Bình"]}` })).toBeDisabled();
  await formChia.getByLabel(`Số tiền ${viTri["Cô Lan"]}`).fill("11000000");
  await expect(formChia.getByTestId("ket-qua-kiem")).toContainText(`${formatVnd(TRIEU)} sẽ nằm lại`);
  await formChia.getByLabel(`Số tiền ${viTri["Tâm"]}`).fill("3000000");
  await expect(formChia.getByTestId("ket-qua-kiem")).toContainText("Khớp với phiếu");
  await formChia.getByRole("button", { name: "Lưu phần chia" }).click();
  await expect(formChia).toHaveCount(0);

  await kiemManHinh(page, { tong: 28 * TRIEU, noCu: 7 * TRIEU, noi: { "An Bình": 4 * TRIEU, "Tâm": 6 * TRIEU, "Cô Lan": 11 * TRIEU } });
  expect(await docSoNo()).toEqual({
    ...sauGhi,
    chia: { [MA_CU]: { "Tâm": 3 * TRIEU }, [MA_MOI]: { "An Bình": 14 * TRIEU, "Tâm": 3 * TRIEU, "Cô Lan": 11 * TRIEU } },
    tien: tienDaTra,
    soDongTien: dbTruoc.soDongTien + 1,
  });
  expect(await docQuyVaSauTraNo(page)).toEqual(sauTra);

  // Chi tiết một nơi: lần đã trả hiện đúng số.
  await tabVayNo();
  await khoiNcc(page).getByRole("button", { name: /^An Bình/ }).click();
  const chiTiet = page.locator('[id^="ncc-chi-tiet-"]');
  await expect(chiTiet).toContainText("Các lần đã trả");
  await expect(chiTiet.getByText(formatVnd(10 * TRIEU), { exact: true })).toBeVisible();
  await chupAnh(page, "ncc-1440-khoi");
});

test("khổ 390px: không cuộn ngang, mọi nút đủ 44px và bấm được", async ({ page }) => {
  test.setTimeout(90_000);
  const noi = await db.nhaCungCap.create({ data: { ten: TEN_DAI, tenChuan: `${DAU} ten dai`, moTa: "Gia công" } });
  const cu = await db.phieuNhapNo.findUniqueOrThrow({ where: { refId: REF_NO_CU } });
  await db.phieuNhapNoDong.create({ data: { phieuNhapId: cu.id, nhaCungCapId: noi.id, soTien: 4 * TRIEU } });

  await page.setViewportSize({ width: 390, height: 844 });
  await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
  await page.goto("/tai-chinh?tab=vay-no");
  const khoi = khoiNcc(page);

  const khongCuonNgang = async (cho: string) =>
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      `${cho}: trang cuộn ngang`,
    ).toBeLessThanOrEqual(0);
  const bamDuoc = async (nut: Locator, ten: string) => {
    await nut.click({ trial: true });
    const k = (await nut.boundingBox())!;
    expect(Math.round(k.height), `${ten}: cao`).toBeGreaterThanOrEqual(44);
    expect(k.x, `${ten}: lọt trái`).toBeGreaterThanOrEqual(0);
    expect(k.x + k.width, `${ten}: lọt phải`).toBeLessThanOrEqual(390);
  };
  /** Mở hộp thoại bằng nút đã cho, kiểm không tràn ngang + nút đóng và nút chính nằm trong màn, rồi đóng. */
  const moVaDong = async (nutMo: Locator, nutChinh: string, anh: string) => {
    await nutMo.click();
    const hop = page.getByRole("dialog");
    await expect(hop).toBeVisible();
    // Đợi hết hiệu ứng mở rồi mới đo.
    await expect(async () => {
      expect(await hop.evaluate((e) => e.scrollWidth - e.clientWidth), `${anh}: hộp tràn ngang`).toBeLessThanOrEqual(0);
      await bamDuoc(hop.getByRole("button", { name: "Đóng" }), `${anh}: Đóng`);
    }).toPass({ timeout: 5_000 });
    const chinh = hop.getByRole("button", { name: nutChinh, exact: true });
    const k = (await chinh.boundingBox())!;
    expect(k.x + k.width, `${anh}: nút chính lọt phải`).toBeLessThanOrEqual(390);
    expect(k.y + k.height, `${anh}: nút chính lọt đáy`).toBeLessThanOrEqual(844);
    await khongCuonNgang(anh);
    await page.screenshot({ path: test.info().outputPath(`${anh}.png`), animations: "disabled" });
    await hop.getByRole("button", { name: "Đóng" }).click();
    await expect(hop).toHaveCount(0);
  };

  await expect(khoi).toBeVisible();
  await khongCuonNgang("khối đóng");
  const nutTong = khoi.getByRole("button", { name: "Trả tiền", exact: true });
  const nutGhiNo = khoi.getByRole("button", { name: `Ghi nợ phiếu ${MA_MOI}` });
  const nutTraDong = khoi.getByRole("button", { name: `Trả tiền cho ${TEN_DAI}` });
  const nutNhapSo = khoi.getByRole("button", { name: "Nhập số" });
  for (const [ten, nut] of [
    ["Trả tiền (tổng)", nutTong],
    ["Ghi nợ", nutGhiNo],
    ["Trả tiền (dòng)", nutTraDong],
    ["Nhập số", nutNhapSo],
  ] as const) {
    await bamDuoc(nut, ten);
  }

  await khoi.getByRole("button", { name: new RegExp(`^${TEN_DAI}`) }).click();
  await khoi.locator("summary").filter({ hasText: "Xem theo phiếu nhập" }).click();
  const nutSuaTen = khoi.getByRole("button", { name: `Sửa tên ${TEN_DAI}` });
  const nutSuaChia = khoi.getByRole("button", { name: `Sửa phần chia phiếu ${MA_CU}` });
  await bamDuoc(nutSuaTen, "Sửa tên");
  await bamDuoc(nutSuaChia, "Sửa phần chia");
  await khongCuonNgang("khối xổ hết");
  await chupAnh(page, "ncc-390-khoi");

  await moVaDong(nutTong, "Ghi đã trả", "ncc-390-tra-chon-noi");
  await moVaDong(nutGhiNo, "Ghi nợ", "ncc-390-ghi-no");
  await moVaDong(nutNhapSo, "Lưu", "ncc-390-nhap-no-cu");
  await moVaDong(nutSuaChia, "Lưu phần chia", "ncc-390-sua-chia");
  await moVaDong(nutSuaTen, "Lưu", "ncc-390-sua-ten");

  // Một lượt ghi thật ở khổ điện thoại.
  await nutTraDong.click();
  const formTra = page.getByRole("dialog");
  await formTra.getByRole("button", { name: `Trả hết ${formatVnd(4 * TRIEU)}` }).click();
  await formTra.getByRole("button", { name: "Ghi đã trả" }).click();
  await expect(formTra).toHaveCount(0);
  await expect(dongNoi(page, TEN_DAI).getByText("Hết nợ", { exact: true })).toBeVisible();
  await khongCuonNgang("sau khi trả");
  expect((await docSoNo()).tien).toEqual([
    { maPhieu: MA_CU, noi: TEN_DAI, kind: "SUPPLIER_PAY", amount: 4 * TRIEU, ngay: luc(homNay()).toISOString() },
  ]);
});
