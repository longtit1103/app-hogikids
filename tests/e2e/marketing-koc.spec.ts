import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import { docTienVnd } from "./doc-so-tai-chinh";
import {
  DEN, KOC_CHINH, KOC_HOAN, KOC_IT, KOC_LO, KY, KY_NHIEU_KOC, NHAN_KY, SO_DUNG, SO_KOC_NHIEU, TU, donDuLieuMarketingKoc, maDon,
  seedMarketingKoc, seedNhieuKoc,
} from "./du-lieu-marketing-koc-e2e";
import { testPrisma } from "./ingest-raw";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";
import { tinhPnlCacKenh } from "./tinh-pnl-kenh-e2e";

/** Tab KOC của `/marketing` (chủ shop): số khớp `calcPnl`, ngăn chi tiết, sao chép, thao tác không rời tab — kỳ 05/2026. */

const URL_KOC = `/marketing?${KY}&tab=koc`;
const URL_NGAN = `${URL_KOC}&creator=${encodeURIComponent(KOC_CHINH)}`;

let loi: string[] = [];

test.beforeAll(async () => {
  const db = testPrisma();
  try {
    await seedMarketingKoc(db);
    await seedNhieuKoc(db);
  } finally {
    await db.$disconnect();
  }
});

test.afterAll(async () => {
  const db = testPrisma();
  try {
    await donDuLieuMarketingKoc(db);
  } finally {
    await db.$disconnect();
  }
});

test.beforeEach(async ({ page }) => {
  loi = [];
  page.on("console", (m) => {
    if (m.type() === "error") loi.push(m.text().slice(0, 200));
  });
  page.on("pageerror", (e) => loi.push(e.message.slice(0, 200)));
  await page.setViewportSize({ width: 1440, height: 900 });
  await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
});

test.afterEach(() => {
  expect(loi, "lỗi console / lỗi trang").toEqual([]);
});

/** Số chính của một thẻ hàng trên (dòng thứ hai, sau nhãn). */
const soThe = (page: Page, khoa: string) => page.locator(`main [data-the="${khoa}"] > p`).nth(1).innerText();

/** Số chính của một ô bảng "Đơn từ đâu" (bỏ huy hiệu so kỳ trước ở dòng dưới). */
async function oNhom(page: Page, nhom: string, cot: string): Promise<string> {
  return (await page.locator(`main [data-nhom="${nhom}"] td[data-n="${cot}"] > span`).innerText()).split("\n")[0];
}

const thuTu = (page: Page, thuocTinh: "data-koc" | "data-can-xem") =>
  page.locator(`main [${thuocTinh}]`).evaluateAll((ds, tt) => ds.map((d) => d.getAttribute(tt)), thuocTinh);

test("Σ các nhóm = dòng Tổng = hàng số Tổng quan = calcPnl kênh TikTok; thẻ KOC = Σ các nhóm KOC", async ({ page }) => {
  await page.goto(URL_KOC);
  await expect(page.locator("main [data-khoang-server]")).toHaveAttribute("data-khoang-server", `${TU}..${DEN}`);

  const nhom = Object.entries(SO_DUNG.nhom);
  expect(await page.locator("main [data-nhom]").count()).toBe(nhom.length + 1);
  for (const [ma, so] of nhom) {
    expect(docTienVnd(await oNhom(page, ma, "Đơn")), ma).toBe(so.don);
    expect(docTienVnd(await oNhom(page, ma, "Doanh thu")), ma).toBe(so.doanhThu);
    expect(docTienVnd(await oNhom(page, ma, "Lãi còn lại (trước quảng cáo)")), ma).toBe(so.lai);
  }
  expect(nhom.reduce((s, [, n]) => s + n.don, 0)).toBe(SO_DUNG.don);
  expect(nhom.reduce((s, [, n]) => s + n.doanhThu, 0)).toBe(SO_DUNG.doanhThu);
  expect(nhom.reduce((s, [, n]) => s + n.lai, 0)).toBe(SO_DUNG.lai);
  expect(docTienVnd(await oNhom(page, "tong", "Đơn"))).toBe(SO_DUNG.don);
  expect(docTienVnd(await oNhom(page, "tong", "Doanh thu"))).toBe(SO_DUNG.doanhThu);
  expect(await oNhom(page, "tong", "Tỉ lệ hoàn")).toBe("35,7%");
  expect(docTienVnd(await oNhom(page, "tong", "Lãi còn lại (trước quảng cáo)"))).toBe(SO_DUNG.lai);

  const quaKoc = nhom.filter(([ma]) => ma.startsWith("koc-"));
  const tong = (khoa: "don" | "doanhThu" | "lai") => quaKoc.reduce((s, [, n]) => s + n[khoa], 0);
  expect(docTienVnd(await soThe(page, "don"))).toBe(tong("don"));
  expect(docTienVnd(await soThe(page, "doanh-thu"))).toBe(tong("doanhThu"));
  expect(docTienVnd(await soThe(page, "lai"))).toBe(tong("lai"));
  expect(await soThe(page, "hoan")).toBe("37,5%");

  // Số ở đây không được lệch mục Kênh.
  const p = tinhPnlCacKenh(TU, DEN, ["tiktok"]).tiktok;
  expect(p.revenue - p.voucher).toBe(SO_DUNG.doanhThu);
  expect(p.grossProfit - p.returnedOrderFee).toBe(SO_DUNG.lai);
  expect(p.orderCount).toBe(SO_DUNG.don - SO_DUNG.hoan - 1);
  expect(p.ads).toBe(SO_DUNG.quangCao);

  await page.getByRole("link", { name: "Tổng quan", exact: true }).click();
  await expect(page.locator('main [data-the="don"]')).toContainText("Đơn TikTok");
  expect(docTienVnd(await soThe(page, "don"))).toBe(SO_DUNG.don);
  expect(docTienVnd(await soThe(page, "doanh-thu"))).toBe(SO_DUNG.doanhThu);
  expect(docTienVnd(await soThe(page, "lai"))).toBe(SO_DUNG.lai);
  expect(await soThe(page, "hoan")).toBe("35,7%");
  await expect(page.locator("main").getByText(/^Quảng cáo đã chi/)).toContainText("210.000 ₫");

  await page.getByRole("link", { name: "Quảng cáo", exact: true }).click();
  await expect(page.locator('main [data-chi-so="chi"]')).toContainText("210.000 ₫");
});

test("bảng KOC và 'cần xem lại': thứ tự theo lãi, lý do bằng lời, ít đơn, thiếu giá vốn, phụ thuộc", async ({ page }) => {
  await page.goto(URL_KOC);
  expect(await thuTu(page, "data-koc")).toEqual([KOC_CHINH, KOC_IT, KOC_HOAN, "", KOC_LO]);
  for (const [koc, lai] of Object.entries(SO_DUNG.koc)) {
    const o = page.locator(`main [data-koc="${koc}"] td[data-n="Lãi còn lại (trước quảng cáo)"] > span`);
    expect(docTienVnd((await o.innerText()).split("\n")[0]), koc).toBe(lai);
  }
  const itDon = page.locator(`main [data-koc="${KOC_IT}"]`);
  await expect(itDon).toContainText("Ít đơn, theo dõi thêm");
  await expect(itDon).toContainText("thiếu giá vốn");
  await expect(page.locator(`main [data-koc="${KOC_CHINH}"]`)).toContainText("trước: 2");
  await expect(page.locator('main [data-koc=""]')).toContainText("(TikTok không báo tên)");

  // Đang lỗ lên đầu, rồi theo tiền mất vì hoàn.
  expect(await thuTu(page, "data-can-xem")).toEqual([KOC_LO, KOC_CHINH, KOC_HOAN]);
  await expect(page.locator(`main [data-can-xem="${KOC_LO}"]`)).toContainText("Đang lỗ 28.666 ₫ trước quảng cáo");
  const chinh = page.locator(`main [data-can-xem="${KOC_CHINH}"]`);
  for (const cau of ["Hoàn 3/9 đơn (33,3%)", "thấp hơn mức chung 35,7%", "Hay hoàn nhất: E2E-KOC Váy A", "Mất vì hoàn 35.246 ₫ (1 đơn chưa ghi phí)", "vẫn lãi 482.039 ₫ trước quảng cáo"]) {
    await expect(chinh).toContainText(cau);
  }
  await expect(page.locator("main").getByText("Phụ thuộc một KOC:").locator("xpath=..")).toContainText("9/24 đơn KOC (37,5%)");
});

test("'Xem đơn hoàn' và link tên KOC mở ngăn đúng người; đóng ngăn thì bỏ creator, giữ kỳ", async ({ page }) => {
  await page.goto(URL_KOC);
  await page.locator(`main [data-can-xem="${KOC_CHINH}"]`).getByRole("link", { name: "Xem đơn hoàn" }).click();
  const ngan = page.getByRole("dialog", { name: KOC_CHINH });
  await expect(ngan).toBeVisible();
  expect(new URL(page.url()).searchParams.get("creator")).toBe(KOC_CHINH);
  await ngan.getByRole("button", { name: "Đóng" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get("creator")).toBeNull();
  expect(new URL(page.url()).searchParams.get("tu")).toBe(TU);

  await page.locator(`main [data-koc="${KOC_LO}"]`).getByRole("link", { name: KOC_LO }).click();
  await expect(page.getByRole("dialog", { name: KOC_LO })).toContainText("Đơn hoàn (2)");
});

test("mở thẳng ?creator= tên có & % emoji: bốn số, sản phẩm, đơn hoàn, quyết toán, sao chép", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(URL_NGAN);
  const ngan = page.getByRole("dialog", { name: KOC_CHINH });
  for (const chu of [`${NHAN_KY} · chủ yếu qua video`, "kỳ trước 2", "986.000 ₫", "3 (33,3%)", "mức chung 35,7%", "482.039 ₫"]) {
    await expect(ngan).toContainText(chu);
  }
  const sanPham = ngan.getByRole("region", { name: "Sản phẩm qua KOC này" }).locator("tbody tr");
  await expect(sanPham).toHaveText([/Váy A\s*5\s*2/, /Áo B\s*1\s*1/]);

  await expect(ngan.getByRole("button", { name: "Đơn hoàn (3)" })).toHaveAttribute("aria-pressed", "true");
  const don = ngan.locator("li[data-don]");
  expect(await don.evaluateAll((ds) => ds.map((d) => d.getAttribute("data-don")))).toEqual([maDon(8), maDon(7), maDon(6)]);
  await expect(don.nth(0)).toContainText("chưa chốt phí");
  await expect(don.nth(1)).toContainText("mất 13.729 ₫");
  await expect(don.nth(1)).toContainText("TikTok vẫn trả 115.670 ₫");
  await expect(don.nth(2)).toContainText("mất 21.517 ₫");
  await expect(don.nth(2)).toContainText("vẫn mất hoa hồng");

  await don.nth(1).getByRole("button").first().click();
  const quyetToan = don.nth(1).locator("[data-quyet-toan]");
  for (const chu of ["Hoa hồng−6.577 ₫", "Phí khác−11.634 ₫", "Vận chuyển−3.119 ₫", "TikTok quyết toán ròng115.670 ₫"]) {
    await expect(quyetToan).toContainText(chu);
  }
  await don.nth(0).getByRole("button").first().click();
  await expect(don.nth(0)).toContainText("TikTok chưa quyết toán đơn này");

  await ngan.getByRole("button", { name: "Sao chép danh sách đơn hoàn" }).click();
  await expect(ngan.getByRole("status")).toContainText("Đã sao chép");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    [
      `KOC: ${KOC_CHINH} (${NHAN_KY})`,
      `${maDon(8)} · 13/05 · E2E-KOC Váy A · chưa chốt phí`,
      `${maDon(7)} · 12/05 · E2E-KOC Áo B · mất 13.729 ₫ · TikTok vẫn trả 115.670 ₫`,
      `${maDon(6)} · 11/05 · E2E-KOC Váy A · mất 21.517 ₫`,
    ].join("\n"),
  );

  await ngan.getByRole("button", { name: "Tất cả đơn (9)" }).click();
  await expect(don).toHaveCount(9);
  await expect(ngan).not.toContainText("Khach");
});

/** Tab KOC, mục "Từng KOC": cả thanh tab, nút con lẫn URL. */
async function kiemOLaiTabKoc(page: Page, viec: string): Promise<void> {
  await expect(page.locator("main").getByRole("navigation", { name: "Lăng kính marketing" }).locator('[aria-current="page"]'), viec).toHaveText("KOC");
  await expect(page.locator("main").getByRole("navigation", { name: "Chọn cách xem KOC" }).locator('[aria-current="page"]'), viec).toHaveText("Từng KOC");
  await expect(page.locator("main").getByRole("region", { name: "Tất cả KOC" }), viec).toBeVisible();
}

const thamSo = (page: Page, ten: string) => new URL(page.url()).searchParams.get(ten);

/** Chờ URL mang đúng giá trị (`null` = không còn tham số). */
async function choThamSo(page: Page, ten: string, giaTri: string | null): Promise<void> {
  await expect.poll(() => thamSo(page, ten), { message: `tham số ${ten}` }).toBe(giaTri);
}

test("tìm, xếp, mở/đóng ngăn, sao chép đều ở lại tab KOC", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(URL_KOC);
  const timKoc = page.getByRole("searchbox", { name: "Tìm KOC" });

  await timKoc.fill("koc_lo");
  await timKoc.press("Enter");
  await choThamSo(page, "q", "koc_lo");
  await expect.poll(() => thuTu(page, "data-koc")).toEqual([KOC_LO]);
  await choThamSo(page, "tab", "koc");
  await kiemOLaiTabKoc(page, "tìm");

  await timKoc.fill("");
  await timKoc.press("Enter");
  await choThamSo(page, "q", null);
  await choThamSo(page, "tab", "koc");
  await kiemOLaiTabKoc(page, "xoá chữ tìm");

  await page.getByLabel("Xếp theo").selectOption("so-don");
  await choThamSo(page, "xep", "so-don");
  await expect.poll(async () => (await thuTu(page, "data-koc"))[0]).toBe(KOC_CHINH);
  await choThamSo(page, "tab", "koc");
  await kiemOLaiTabKoc(page, "xếp");

  await page.locator(`main [data-koc="${KOC_HOAN}"]`).getByRole("link", { name: KOC_HOAN }).click();
  const ngan = page.getByRole("dialog", { name: KOC_HOAN });
  await expect(ngan).toBeVisible();
  await choThamSo(page, "tab", "koc");
  const truocKhiChep = page.url();
  await ngan.getByRole("button", { name: "Sao chép danh sách đơn hoàn" }).click();
  await expect(ngan.getByRole("status")).toContainText("Đã sao chép");
  expect(page.url()).toBe(truocKhiChep);
  await ngan.getByRole("button", { name: "Đóng" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await choThamSo(page, "creator", null);
  await choThamSo(page, "tab", "koc");
  await choThamSo(page, "xep", "so-don");
  await kiemOLaiTabKoc(page, "đóng ngăn");

  await page.goto(`${URL_KOC}&creator=khong-co-ai`);
  await page.locator("main").getByRole("link", { name: "Bỏ chọn KOC này" }).click();
  await choThamSo(page, "creator", null);
  await choThamSo(page, "tab", "koc");
  await kiemOLaiTabKoc(page, "bỏ chọn KOC");

  const cachXem = page.locator("main").getByRole("navigation", { name: "Chọn cách xem KOC" });
  await cachXem.getByRole("link", { name: "Video của KOC" }).click();
  await choThamSo(page, "xem", "video");
  await choThamSo(page, "tab", "koc");
  await cachXem.getByRole("link", { name: "Từng KOC" }).click();
  await choThamSo(page, "xem", null);
  await choThamSo(page, "tab", "koc");
  await kiemOLaiTabKoc(page, "đổi mục");
});

test("sang trang, mở ngăn ở trang 2, đổi cách xếp đều ở lại tab KOC", async ({ page }) => {
  await page.goto(`/marketing?${KY_NHIEU_KOC}&tab=koc`);
  const bang = page.locator("main").getByRole("region", { name: "Tất cả KOC" });
  await expect(bang.locator("[data-koc]")).toHaveCount(20);
  await expect(bang).toContainText(`${SO_KOC_NHIEU} KOC · Trang 1/2`);

  await bang.getByRole("link", { name: "Trang sau" }).click();
  await expect(bang.locator("[data-koc]")).toHaveCount(SO_KOC_NHIEU - 20);
  await choThamSo(page, "trang", "2");
  await choThamSo(page, "tab", "koc");
  await kiemOLaiTabKoc(page, "sang trang");

  await bang.locator("[data-koc]").first().getByRole("link").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await choThamSo(page, "tab", "koc");
  await choThamSo(page, "trang", "2");
  await page.getByRole("dialog").getByRole("button", { name: "Đóng" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await choThamSo(page, "trang", "2");
  await choThamSo(page, "tab", "koc");
  await kiemOLaiTabKoc(page, "đóng ngăn ở trang 2");

  await bang.getByRole("link", { name: "Trang trước" }).click();
  await expect(bang.locator("[data-koc]")).toHaveCount(20);
  await choThamSo(page, "trang", null);
  await choThamSo(page, "tab", "koc");

  await bang.getByRole("link", { name: "Trang sau" }).click();
  await choThamSo(page, "trang", "2");
  await page.getByLabel("Xếp theo").selectOption("doanh-thu");
  await choThamSo(page, "xep", "doanh-thu");
  await choThamSo(page, "trang", null);
  await choThamSo(page, "tab", "koc");
  await expect(bang.locator("[data-koc]")).toHaveCount(20);
  await kiemOLaiTabKoc(page, "xếp từ trang 2");
});
