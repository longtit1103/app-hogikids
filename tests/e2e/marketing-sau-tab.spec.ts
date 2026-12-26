import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import { docTienVnd } from "./doc-so-tai-chinh";
import {
  KOC_CHINH, KOC_LO, KY, KY_NHIEU_KOC, SO_DUNG, SO_KOC_NHIEU, TU, DEN, donDuLieuMarketingKoc, seedMarketingKoc, seedNhieuKoc,
  ngayVnLui, seedHomQuaHomNay,
} from "./du-lieu-marketing-koc-e2e";
import { NGAY_KHONG_LIVE, SO_NGUON, seedSoTiktok, seedSoTiktokMotNgay } from "./du-lieu-marketing-nguon-e2e";
import { resetRawTiktokShopAnalytics, testPrisma } from "./ingest-raw";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * `/marketing` sáu tab theo nguồn đơn TikTok, có đủ đơn thật (kỳ 05/2026) và số TikTok báo: nội dung từng tab, sáu ô
 * nguồn, link cũ, số ở Tổng quan, kỳ "Hôm nay", bề rộng.
 */

const BE_RONG = [375, 390, 768, 1024, 1440] as const;
const GIAM_TRAM = /▼\s*100\s*%/;
const TAB = ["Tổng quan", "KOC", "Video shop", "Live shop", "Thẻ sản phẩm", "Quảng cáo"];

test.beforeAll(async () => {
  test.setTimeout(120_000);
  await seedSoTiktok();
  await seedSoTiktokMotNgay(ngayVnLui(1));
  const db = testPrisma();
  try {
    await seedMarketingKoc(db);
    await seedNhieuKoc(db);
    await seedHomQuaHomNay(db);
  } finally {
    await db.$disconnect();
  }
});

test.afterAll(async () => {
  await resetRawTiktokShopAnalytics();
  const db = testPrisma();
  try {
    await donDuLieuMarketingKoc(db);
  } finally {
    await db.$disconnect();
  }
});

let loi: string[] = [];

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

const main = (page: Page) => page.locator("main");
const tabDangChon = (page: Page) => main(page).getByRole("navigation", { name: "Lăng kính marketing" }).locator('[aria-current="page"]');
const cachXem = (page: Page) => main(page).getByRole("navigation", { name: "Chọn cách xem KOC" });
const tieuDe = (page: Page, ten: string) => main(page).getByRole("heading", { level: 2, name: ten, exact: true });
const khoi = (page: Page, ten: string) => main(page).locator("section").filter({ has: page.getByRole("heading", { level: 2, name: ten, exact: true }) });
const soChiSo = (page: Page, khoa: string) => main(page).locator(`[data-chi-so="${khoa}"] [data-so]`);
const oNguon = (page: Page, ma: string) => main(page).locator(`[data-nguon="${ma}"] > b`);

type Noi = "tong-quan" | "koc" | "koc-video" | "koc-live" | "video-shop" | "live-shop" | "the-san-pham" | "quang-cao";

/** Đúng tab đang chọn, đúng nút con của tab KOC, và khối chỉ nơi đó mới có. */
async function kiemDangO(page: Page, noi: Noi): Promise<void> {
  const tab = { "tong-quan": "Tổng quan", koc: "KOC", "koc-video": "KOC", "koc-live": "KOC", "video-shop": "Video shop", "live-shop": "Live shop", "the-san-pham": "Thẻ sản phẩm", "quang-cao": "Quảng cáo" }[noi];
  await expect(tabDangChon(page), noi).toHaveText(tab);
  if (tab === "KOC") {
    const nut = noi === "koc-video" ? "Video của KOC" : noi === "koc-live" ? "Live của KOC" : "Từng KOC";
    await expect(cachXem(page).locator('[aria-current="page"]'), noi).toHaveText(nut);
  } else await expect(cachXem(page), noi).toHaveCount(0);
  const dau = {
    "tong-quan": main(page).getByRole("region", { name: "Doanh số theo nguồn TikTok báo" }),
    koc: main(page).getByRole("region", { name: "Tất cả KOC" }),
    "koc-video": tieuDe(page, "Video của KOC"),
    "koc-live": tieuDe(page, "Các buổi live của KOC"),
    "video-shop": tieuDe(page, "Video của shop"),
    "live-shop": tieuDe(page, "Các buổi live của shop"),
    "the-san-pham": tieuDe(page, "Sản phẩm bán qua thẻ sản phẩm"),
    "quang-cao": main(page).getByRole("region", { name: "Số tổng quảng cáo" }),
  }[noi];
  await expect(dau, noi).toBeVisible();
}

test("sáu tab, mỗi tab mở đúng nội dung và đúng số của nguồn", async ({ page }) => {
  await page.goto(`/marketing?${KY}`);
  const thanh = main(page).getByRole("navigation", { name: "Lăng kính marketing" });
  await expect(thanh.getByRole("link")).toHaveText(TAB);
  await kiemDangO(page, "tong-quan");
  for (const ten of ["Quảng cáo góp sức", "KOC so với đơn không qua KOC"]) await expect(main(page).getByRole("region", { name: ten })).toBeVisible();
  await expect(tieuDe(page, "Phễu TikTok")).toBeVisible();
  await expect(tieuDe(page, "Khách mua hàng — TikTok")).toBeVisible();

  const moTab = async (ten: string, noi: Noi) => {
    await thanh.getByRole("link", { name: ten, exact: true }).click();
    await kiemDangO(page, noi);
    expect(new URL(page.url()).searchParams.get("tu"), ten).toBe(TU);
  };

  await moTab("KOC", "koc");
  await expect(main(page).getByRole("region", { name: "KOC cần xem lại" })).toBeVisible();
  await expect(main(page).locator('[data-the="don"]')).toContainText("Đơn qua KOC");
  await expect(main(page).getByRole("region", { name: "Doanh số theo nguồn TikTok báo" })).toHaveCount(0);

  await moTab("Video shop", "video-shop");
  await expect(soChiSo(page, "doanh-so")).toHaveText("1.500.000 ₫");
  await expect(soChiSo(page, "don")).toHaveText(String(SO_NGUON.donShop["shop-video"]));
  await expect(soChiSo(page, "luot-xem")).toHaveText("1.500");
  await expect(soChiSo(page, "so-video")).toHaveText(String(SO_NGUON.videoShop.soVideo));
  await expect(khoi(page, "Video của shop").locator("tbody tr")).toHaveCount(SO_NGUON.videoShop.soVideo);
  await expect(khoi(page, "Video của shop")).not.toContainText("Video KOC E2E");
  await expect(khoi(page, "Sản phẩm bán qua video của shop").getByRole("cell", { name: "1.500.000 ₫" })).toBeVisible();

  await moTab("Live shop", "live-shop");
  await expect(soChiSo(page, "doanh-so")).toHaveText("2.150.000 ₫");
  await expect(soChiSo(page, "don")).toHaveText(String(SO_NGUON.donShop["shop-live"]));
  await expect(soChiSo(page, "so-buoi")).toHaveText(String(SO_NGUON.liveShop.soBuoi));
  await expect(soChiSo(page, "khach-mua")).toHaveText(String(SO_NGUON.liveShop.khach));
  await expect(khoi(page, "Các buổi live của shop").locator("tbody tr")).toHaveCount(SO_NGUON.liveShop.soBuoi);
  await expect(khoi(page, "Sản phẩm bán qua live của shop").getByRole("cell", { name: "2.150.000 ₫" })).toBeVisible();

  await moTab("Thẻ sản phẩm", "the-san-pham");
  await expect(soChiSo(page, "doanh-so")).toHaveText("310.000 ₫");
  await expect(soChiSo(page, "don")).toHaveText(String(SO_NGUON.donShop["shop-the"]));
  await expect(soChiSo(page, "luot-hien")).toHaveText("4.100");
  await expect(soChiSo(page, "luot-bam")).toHaveText(String(SO_NGUON.theSanPham.luotBam));
  await expect(main(page).getByText("Khách tự vào trang sản phẩm, không qua video hay live.")).toBeVisible();

  await moTab("Quảng cáo", "quang-cao");
  await expect(soChiSo(page, "chi")).toHaveText("210.000 ₫");
  await expect(main(page).getByText(`${SO_NGUON.tiTrongGmvMax} doanh thu TikTok có quảng cáo GMV Max.`)).toBeVisible();

  await moTab("Tổng quan", "tong-quan");
});

test("sáu ô nguồn ở Tổng quan mở đúng tab và đúng mục, giữ kỳ", async ({ page }) => {
  const DICH: [ma: string, noi: Noi][] = [
    ["shop-video", "video-shop"],
    ["shop-live", "live-shop"],
    ["shop-the", "the-san-pham"],
    ["koc-video", "koc-video"],
    ["koc-live", "koc-live"],
    ["koc-khac", "koc"],
  ];
  for (const [ma, noi] of DICH) {
    await page.goto(`/marketing?${KY}`);
    await expect(main(page).locator("[data-nguon]")).toHaveCount(DICH.length);
    await main(page).locator(`[data-nguon="${ma}"]`).click();
    await kiemDangO(page, noi);
    const url = new URL(page.url());
    expect([url.searchParams.get("tu"), url.searchParams.get("den")], ma).toEqual([TU, DEN]);
  }
});

test("Tổng quan: đơn, doanh thu, lãi khớp dữ liệu nạp; tổng sáu ô bằng tổng TikTok báo", async ({ page }) => {
  await page.goto(`/marketing?${KY}`);
  const the = async (khoa: string) => (await main(page).locator(`[data-the="${khoa}"] > p`).nth(1).innerText()).trim();
  expect(docTienVnd(await the("don"))).toBe(SO_DUNG.don);
  expect(docTienVnd(await the("doanh-thu"))).toBe(SO_DUNG.doanhThu);
  expect(docTienVnd(await the("lai"))).toBe(SO_DUNG.lai);
  expect(await the("hoan")).toBe("35,7%");

  const hang = async (ma: string, cot: string) =>
    docTienVnd((await main(page).locator(`[data-nhom="${ma}"] td[data-n="${cot}"] > span`).innerText()).split("\n")[0]);
  const khongKoc = SO_DUNG.nhom["khong-koc"];
  expect(await hang("khong-koc", "Đơn")).toBe(khongKoc.don);
  expect(await hang("khong-koc", "Lãi còn lại (trước quảng cáo)")).toBe(khongKoc.lai);
  expect(await hang("qua-koc", "Đơn")).toBe(SO_DUNG.don - khongKoc.don);
  expect(await hang("qua-koc", "Lãi còn lại (trước quảng cáo)")).toBe(SO_DUNG.lai - khongKoc.lai);

  let tongSauO = 0;
  for (const [ma, doanhSo] of Object.entries(SO_NGUON.o)) {
    const hien = docTienVnd(await oNguon(page, ma).innerText());
    expect(hien, ma).toBe(doanhSo);
    tongSauO += hien;
  }
  expect(tongSauO).toBe(SO_NGUON.tong);
  for (const [ma, don] of Object.entries(SO_NGUON.donShop)) {
    await expect(main(page).locator(`[data-nguon="${ma}"]`)).toContainText(`${don} đơn`);
  }
  const nguon = main(page).getByRole("region", { name: "Doanh số theo nguồn TikTok báo" });
  await expect(nguon).toContainText("Tổng TikTok báo 5.440.000 ₫");
  await expect(nguon).toContainText("3.960.000 ₫, số do TikTok báo");
  await expect(nguon).toContainText(`1.480.000 ₫ · ${SO_NGUON.donKoc} đơn, số do TikTok báo`);
  await expect(nguon).toContainText("Tab Cửa hàng 640.000 ₫");
  await expect(nguon).not.toContainText("Chưa rõ nguồn");

  const quangCao = main(page).getByRole("region", { name: "Quảng cáo góp sức" });
  await expect(quangCao).toContainText("Đã chi 210.000 ₫");
  await expect(quangCao).toContainText(`${SO_NGUON.tiTrongGmvMax} doanh thu TikTok có quảng cáo GMV Max`);
});

test("link cũ mở đúng chỗ, và bấm tiếp vẫn rời được", async ({ page }) => {
  test.setTimeout(120_000);
  const CU: [them: string, noi: Noi][] = [
    ["tab=tong-quan", "tong-quan"],
    ["tab=khong-co-that", "tong-quan"],
    ["tab=creator", "koc"],
    ["tab=noi-dung", "koc-video"],
    ["tab=noi-dung&xem=video", "koc-video"],
    ["tab=noi-dung&xem=live", "koc-live"],
    ["tab=noi-dung&xem=san-pham", "the-san-pham"],
    ["tab=noi-dung&xem=luot-xem", "tong-quan"],
    ["tab=san-pham", "the-san-pham"],
    ["tab=san-pham&taikhoan=shop&nguon=affiliate_video", "the-san-pham"],
  ];
  for (const [them, noi] of CU) {
    await page.goto(`/marketing?${KY}&${them}`);
    await kiemDangO(page, noi);
    await expect(main(page).locator('a[href*="nguon="], a[href*="taikhoan="]'), them).toHaveCount(0);
  }

  // `?creator=` mở ngăn chi tiết trong tab KOC, dù URL không có `tab` hay đang ghi tab khác.
  for (const them of ["", "&tab=creator", "&tab=noi-dung&xem=live", "&tab=san-pham", "&tab=quang-cao"]) {
    await page.goto(`/marketing?${KY}${them}&creator=${encodeURIComponent(KOC_LO)}`);
    const ngan = page.getByRole("dialog", { name: KOC_LO });
    await expect(ngan, them).toBeVisible();
    await ngan.getByRole("button", { name: "Đóng" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await kiemDangO(page, "koc");
  }
  await page.goto(`/marketing?${KY}&creator=${encodeURIComponent(KOC_CHINH)}`);
  await expect(page.getByRole("dialog", { name: KOC_CHINH })).toBeVisible();
  await page.goto(`/marketing?${KY}&creator=`);
  await expect(page.getByRole("dialog", { name: "(TikTok không báo tên)" })).toBeVisible();

  // Số trang trong link cũ giữ nguyên nghĩa.
  await page.goto(`/marketing?${KY}&tab=noi-dung&trangvideo=2`);
  await expect(khoi(page, "Video của KOC")).toContainText(`${SO_NGUON.videoKoc} video · Trang 2/2`);
  await page.goto(`/marketing?${KY}&tab=noi-dung&xem=live&tranglive=2`);
  await expect(khoi(page, "Các buổi live của KOC")).toContainText(`${SO_NGUON.liveKoc} phiên live · Trang 2/2`);
  await page.goto(`/marketing?${KY_NHIEU_KOC}&tab=creator&trang=2`);
  await expect(main(page).getByRole("region", { name: "Tất cả KOC" })).toContainText(`${SO_KOC_NHIEU} KOC · Trang 2/2`);

  // Link cũ không đè lên lượt bấm sau.
  await page.goto(`/marketing?${KY}&tab=noi-dung&xem=san-pham`);
  await main(page).getByRole("link", { name: "KOC", exact: true }).click();
  await kiemDangO(page, "koc");
  await page.goto(`/marketing?${KY}&tab=noi-dung&xem=luot-xem`);
  await main(page).getByRole("link", { name: "Video shop", exact: true }).click();
  await kiemDangO(page, "video-shop");
  await page.goto(`/marketing?${KY}&tab=noi-dung`);
  await cachXem(page).getByRole("link", { name: "Từng KOC", exact: true }).click();
  await kiemDangO(page, "koc");
});

test("kỳ 'Hôm nay' chưa có số: hiện '—', không có '▼ 100%', Live không nói 'chưa live'", async ({ page }) => {
  test.setTimeout(120_000);
  // Đối chứng: hôm qua CÓ số (nạp ở `beforeAll`), thiếu nó thì "không báo giảm 100%" là xanh rỗng.
  await page.goto("/marketing?range=yesterday");
  await expect(oNguon(page, "shop-video")).toHaveText("1.240.000 ₫");
  await expect(main(page).getByRole("region", { name: "Quảng cáo góp sức" })).toContainText("Đã chi 70.000 ₫");
  const mo = async (them: string) => {
    await page.goto(`/marketing?range=today${them}`);
    // Khối stream sau phải về đủ rồi mới đọc chữ.
    await expect(main(page).locator("[data-khung-cho]")).toHaveCount(0);
    await expect(main(page)).not.toContainText(GIAM_TRAM);
    await expect(main(page)).not.toContainText(/chưa live/i);
  };
  const haiCham = async (...khoa: string[]) => {
    for (const k of khoa) await expect(soChiSo(page, k), k).toHaveText("—");
  };

  await mo("");
  await expect(main(page).locator("[data-nguon]")).toHaveCount(6);
  for (const ma of Object.keys(SO_NGUON.o)) await expect(oNguon(page, ma), ma).toHaveText("—");
  await expect(main(page).getByText("TikTok chưa có số cho kỳ này. Không phải bằng 0.")).toBeVisible();
  for (const ma of ["qua-koc", "khong-koc"]) await expect(main(page).locator(`[data-nhom="${ma}"] td[data-n="Đơn"]`)).toHaveText("—");

  await mo("&tab=koc");
  for (const k of ["don", "doanh-thu", "lai"]) await expect(main(page).locator(`[data-the="${k}"] > p`).nth(1), k).toHaveText("—");

  await mo("&tab=video-shop");
  await haiCham("doanh-so", "don", "luot-xem", "so-video");
  await mo("&tab=live-shop");
  await haiCham("doanh-so", "don", "so-buoi", "khach-mua");
  await mo("&tab=the-san-pham");
  await haiCham("doanh-so", "don", "luot-hien", "luot-bam");
  await mo("&tab=quang-cao");
  await haiCham("chi", "donSan", "chiMoiDon", "doanhSoMoiDong");
  await mo("&tab=koc&xem=video");
  await expect(khoi(page, "Video của KOC")).toContainText("TikTok chưa có số của kỳ này.");
  await mo("&tab=koc&xem=live");
  await expect(khoi(page, "Các buổi live của KOC")).toContainText("TikTok chưa có số của kỳ này.");
});

test("ngày có số mà shop không live: tab Live shop nói rõ và dẫn sang live của KOC", async ({ page }) => {
  await page.goto(`/marketing?tab=live-shop&tu=${NGAY_KHONG_LIVE}&den=${NGAY_KHONG_LIVE}`);
  await expect(tieuDe(page, "Shop chưa live buổi nào trong kỳ này")).toBeVisible();
  await main(page).getByRole("link", { name: "Xem live của KOC" }).click();
  await kiemDangO(page, "koc-live");
});

test("không cuộn ngang ở 375/390/768/1024/1440: sáu tab, hai danh sách của KOC và ngăn chi tiết", async ({ page }) => {
  test.setTimeout(240_000);
  const ngan = `/marketing?${KY}&tab=koc&creator=${encodeURIComponent(KOC_CHINH)}`;
  const urls = [
    ...["", "&tab=koc", "&tab=koc&xem=video", "&tab=koc&xem=live", "&tab=video-shop", "&tab=live-shop", "&tab=the-san-pham", "&tab=quang-cao"].map(
      (them) => `/marketing?${KY}${them}`,
    ),
    `/marketing?${KY_NHIEU_KOC}&tab=koc`,
    ngan,
  ];
  for (const rong of BE_RONG) {
    await page.setViewportSize({ width: rong, height: 900 });
    for (const url of urls) {
      await page.goto(url);
      await expect(main(page).locator("[data-khung-cho]")).toHaveCount(0);
      if (url === ngan) await expect(page.getByRole("dialog")).toBeVisible();
      const tran = await page.evaluate(() => {
        const ra: string[] = [];
        const html = document.documentElement;
        if (html.scrollWidth > html.clientWidth) ra.push(`trang ${html.scrollWidth}>${html.clientWidth}`);
        // Khối và ngăn chi tiết không được tự cuộn/tràn ngang; thanh tab `nav` cuộn ngang là chủ ý.
        for (const el of document.querySelectorAll<HTMLElement>("main section, main [data-nguon], main [data-chi-so], [role=dialog], [role=dialog] section, [role=dialog] li")) {
          if (el.offsetParent !== null && el.scrollWidth > el.clientWidth + 1) ra.push(`${el.tagName}[${el.getAttribute("aria-label") ?? el.getAttribute("data-nguon") ?? el.getAttribute("data-chi-so") ?? ""}] ${el.scrollWidth}>${el.clientWidth}`);
        }
        // Bảng đo theo từng Ô: hàng Tổng cố ý nới nền ra phần đệm của khối nên `scrollWidth` của bảng không nói lên gì.
        for (const o of document.querySelectorAll<HTMLElement>("main table :is(td, th), [role=dialog] table :is(td, th)")) {
          const r = o.getBoundingClientRect();
          const bang = o.closest("table")!.getBoundingClientRect();
          if (r.width > 0 && (r.right > bang.right + 1 || r.left < bang.left - 1)) ra.push(`ô "${o.innerText.slice(0, 30)}" lòi khỏi bảng`);
        }
        return ra;
      });
      expect(tran, `${rong}px ${url}`).toEqual([]);
    }
  }
});
