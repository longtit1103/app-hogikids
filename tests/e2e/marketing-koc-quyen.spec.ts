import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import {
  KOC_CHINH, KOC_HOAN, KOC_IT, KOC_LO, KY, donDuLieuMarketingKoc, maDon, seedMarketingKoc,
} from "./du-lieu-marketing-koc-e2e";
import { seedSoTiktok } from "./du-lieu-marketing-nguon-e2e";
import { resetRawTiktokShopAnalytics, testPrisma } from "./ingest-raw";
import { taoTaiKhoanStaff } from "./tao-tai-khoan-staff";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * `/marketing` — người thiếu `gia-von-loi-nhuan:xem`: HTML + phản hồi RSC của cả sáu tab và ngăn chi tiết không mang SỐ
 * lãi, giá vốn, tiền mất vì hoàn, số quyết toán của dữ liệu mẫu; thứ tự dòng cũng không theo tiền. Đối chứng: chủ shop
 * CÓ nhận các số đó (phép kiểm không xanh vì số chưa từng được gửi cho ai).
 */

const EMAIL_CHE = "staff-marketing-koc@hogikids.test";
const MAT_KHAU = "Staff-Password-123!";

/** Số chủ shop nhận được (trong HTML hoặc RSC của một trong các URL kiểm). */
const SO_CHU_THAY = [
  // Lãi: từng KOC, từng nhóm, tổng.
  482_039, 119_883, 114_688, 57_590, 28_666, 601_922, 301_295, 1_046_829, 745_534,
  // Mất vì hoàn: theo KOC, tổng, từng đơn.
  35_246, 12_112, 9_130, 21_517, 13_729,
  // Giá vốn (đơn một cái) và số quyết toán trong ngăn chi tiết.
  58_271, 41_389, 115_670, 18_211, 6_577, 6_113,
];
/** Số không trang nào vẽ ra (lãi mỗi đơn chỉ có dạng tiền, giá vốn cộng dồn) — vẫn cấm lọt tới người bị che. */
const SO_CAM_THEM = [
  37_387, 54_720, 19_115, 75_324, 66_207, 889_315, 374_133, 332_744, 233_084, 157_931, 116_542, 82_778, 11_634,
  // Lãi mỗi đơn qua KOC; lãi của kỳ so sánh (tổng, qua KOC, không qua KOC, một đơn).
  31_064, 305_409, 162_187, 143_222, 81_729,
];

/** Khối tiền của một đơn/dòng trong dữ liệu gửi xuống trình duyệt (RSC trong HTML thì dấu nháy bị thoát). */
const KHOI_TIEN = /\\?"(?:tien|quyetToan)\\?":\{/;

/** URL kiểm và thứ CHỈ có khi trang đó dựng xong thật (không phải khung rỗng hay tab khác). */
const TRANG_KIEM: readonly (readonly [url: string, dau: string])[] = [
  [`/marketing?${KY}`, "Doanh số theo nguồn TikTok báo"],
  [`/marketing?${KY}&tab=koc`, KOC_LO],
  [`/marketing?${KY}&tab=koc&xep=lai`, KOC_LO],
  [`/marketing?${KY}&tab=koc&xep=mat-vi-hoan`, KOC_LO],
  [`/marketing?${KY}&tab=koc&xem=video`, "Video KOC E2E"],
  [`/marketing?${KY}&tab=koc&xem=live`, "koc_live_e2e_"],
  [`/marketing?${KY}&tab=video-shop`, "Video shop E2E"],
  [`/marketing?${KY}&tab=live-shop`, "Các buổi live của shop"],
  [`/marketing?${KY}&tab=the-san-pham`, "Sản phẩm bán qua thẻ sản phẩm"],
  [`/marketing?${KY}&tab=quang-cao`, "Số tổng quảng cáo"],
  // Link cũ đi đường chuẩn hoá tham số riêng.
  [`/marketing?${KY}&tab=noi-dung&xem=san-pham`, "Sản phẩm bán qua thẻ sản phẩm"],
  [`/marketing?${KY}&tab=noi-dung&xem=luot-xem`, "Doanh số theo nguồn TikTok báo"],
  [`/marketing?${KY}&creator=${encodeURIComponent(KOC_CHINH)}`, maDon(6)],
  [`/marketing?${KY}&creator=${encodeURIComponent(KOC_LO)}`, maDon(15)],
  [`/marketing?${KY}&creator=${encodeURIComponent(KOC_HOAN)}`, maDon(23)],
  [`/marketing?${KY}&creator=${encodeURIComponent(KOC_IT)}`, maDon(31)],
  [`/marketing?${KY}&creator=`, maDon(45)],
];

/**
 * Có số `v` đứng riêng (không phải mẩu của dãy số dài hơn): dạng tiền "35.246" hoặc dạng thô "35246". Số 4 chữ số ở
 * dạng thô chỉ tính khi đứng ở chỗ một GIÁ TRỊ trong payload (`:-6577,`) — đứng trơn thì trùng ngẫu nhiên với mã tệp.
 */
function chuaSo(noiDung: string, v: number): boolean {
  const tien = v.toLocaleString("vi-VN").replace(/\./g, "\\.");
  const dang = v >= 10_000 ? `(?:${v}|${tien})` : `(?:${tien})`;
  if (new RegExp(`(?<![\\d.])${dang}(?![\\d]|\\.\\d)`).test(noiDung)) return true;
  return v < 10_000 && new RegExp(`(?<=:-?)${v}(?=[,}\\]])`).test(noiDung);
}

async function taiHtmlVaRsc(page: Page, url: string): Promise<[string, string]> {
  const ra: string[] = [];
  for (const [headers, duong] of [
    [{}, url],
    [{ RSC: "1" }, `${url}&_rsc`],
  ] as const) {
    const res = await page.request.get(duong, { maxRedirects: 0, headers });
    expect(res.status(), duong).toBe(200);
    ra.push(await res.text());
  }
  return [ra[0], ra[1]];
}

test.beforeAll(async () => {
  test.setTimeout(120_000);
  await seedSoTiktok();
  const db = testPrisma();
  try {
    await seedMarketingKoc(db);
    await taoTaiKhoanStaff(db, {
      email: EMAIL_CHE,
      matKhau: MAT_KHAU,
      quyen: ["tong-quan:xem", "don-hang:xem", "san-pham:xem", "kenh:xem", "marketing:xem", "marketing:sua"],
    });
  } finally {
    await db.$disconnect();
  }
});

test.afterAll(async () => {
  await resetRawTiktokShopAnalytics();
  const db = testPrisma();
  try {
    await donDuLieuMarketingKoc(db);
    await db.user.deleteMany({ where: { email: EMAIL_CHE } });
  } finally {
    await db.$disconnect();
  }
});

test("đối chứng: chủ shop nhận các số đó trong payload", async ({ page }) => {
  test.setTimeout(90_000);
  await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
  let gop = "";
  for (const [url] of TRANG_KIEM) gop += (await taiHtmlVaRsc(page, url)).join("\n");
  expect(SO_CHU_THAY.filter((v) => !chuaSo(gop, v)), "số chủ shop phải nhận được").toEqual([]);
  expect(gop).toMatch(KHOI_TIEN);
});

test("người bị che: HTML + RSC của sáu tab và ngăn chi tiết không chứa số lãi, giá vốn, tiền mất", async ({ page }) => {
  test.setTimeout(120_000);
  await dangNhapVoi(page, EMAIL_CHE, MAT_KHAU);
  for (const [url, dau] of TRANG_KIEM) {
    const [html, rsc] = await taiHtmlVaRsc(page, url);
    for (const [loai, noiDung] of [["HTML", html], ["RSC", rsc]] as const) {
      const lo = [...SO_CHU_THAY, ...SO_CAM_THEM].filter((v) => chuaSo(noiDung, v));
      expect(lo, `${loai} ${url} lộ số`).toEqual([]);
      expect(noiDung, `${loai} ${url} mang khối tiền`).not.toMatch(KHOI_TIEN);
      expect(noiDung, `${loai} ${url} không phải trang cần kiểm`).toContain(dau);
    }
  }
});

test("người bị che: Tổng quan không có thẻ lãi, không cột lãi", async ({ page }) => {
  await dangNhapVoi(page, EMAIL_CHE, MAT_KHAU);
  await page.goto(`/marketing?${KY}`);
  const main = page.locator("main");
  await expect(main.locator("[data-the]")).toHaveCount(3);
  await expect(main.locator("[data-nhom]")).toHaveCount(2);
  await expect(main.getByRole("columnheader", { name: /Lãi|Mất vì hoàn/ })).toHaveCount(0);
  await expect(main.getByText(/thiếu giá vốn|Lãi còn lại|Lãi mỗi đơn/)).toHaveCount(0);
});

test("người bị che: không cột/khối lãi, không xếp theo tiền, 'cần xem lại' chỉ theo đơn hoàn, sao chép không có tiền", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await dangNhapVoi(page, EMAIL_CHE, MAT_KHAU);
  await page.goto(`/marketing?${KY}&tab=koc&xep=lai`);
  const main = page.locator("main");
  await expect(main.locator("[data-the]")).toHaveCount(3);
  await expect(main.getByRole("columnheader", { name: /Lãi|Mất vì hoàn/ })).toHaveCount(0);
  await expect(main.getByText(/thiếu giá vốn|vẫn lãi|Đang lỗ/)).toHaveCount(0);
  await expect(main.getByLabel("Xếp theo").locator("option")).toHaveText(["Xếp theo: Doanh thu", "Xếp theo: Số đơn"]);
  const thuTu = (tt: string) => main.locator(`[${tt}]`).evaluateAll((ds, a) => ds.map((d) => d.getAttribute(a)), tt);
  // Theo doanh thu (chủ shop xếp theo lãi thì KOC đang lỗ đứng cuối).
  expect(await thuTu("data-koc")).toEqual([KOC_CHINH, KOC_LO, KOC_HOAN, KOC_IT, ""]);
  // KOC đang lỗ mà chỉ 2 đơn hoàn không được lộ qua danh sách; thứ tự theo số đơn hoàn.
  expect(await thuTu("data-can-xem")).toEqual([KOC_HOAN, KOC_CHINH]);

  await main.locator(`[data-can-xem="${KOC_CHINH}"]`).getByRole("link", { name: "Xem đơn hoàn" }).click();
  const ngan = page.getByRole("dialog", { name: KOC_CHINH });
  await expect(ngan).toContainText("Đơn hoàn (3)");
  await expect(ngan).not.toContainText(/Lãi|mất |TikTok|chưa chốt phí|chưa ghi phí/);
  await expect(ngan.locator("li[data-don] button")).toHaveCount(0);
  await ngan.getByRole("button", { name: "Sao chép danh sách đơn hoàn" }).click();
  await expect(ngan.getByRole("status")).toContainText("Đã sao chép");
  const chu = await page.evaluate(() => navigator.clipboard.readText());
  expect(chu.split("\n")).toHaveLength(4);
  expect(chu).toContain(`${maDon(6)} · 11/05 · E2E-KOC Váy A`);
  expect(chu).not.toMatch(/₫|mất|chưa chốt|chưa ghi phí|TikTok vẫn trả/);
});
