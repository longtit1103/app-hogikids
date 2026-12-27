import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import { DEN, KY, TU, donDuLieuKenhMoi, seedKenhMoi } from "./du-lieu-kenh-moi-e2e";
import { testPrisma } from "./ingest-raw";
import { taoTaiKhoanStaff } from "./tao-tai-khoan-staff";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * Trang Kênh mới — kiểm GIAO DIỆN tự động trên dữ liệu kỳ 03/2025 riêng của spec (`du-lieu-kenh-moi-e2e.ts`):
 * không cuộn ngang (trang + khung bên trong) ở 7 bề rộng, vệt thanh luôn có bề rộng, số "?" nhìn thấy ≥ sàn đo trên
 * bản mẫu, mọi "?" mở ra chữ, vùng chạm ≥ 44px ở 390, không lỗi console, không chữ viết tắt cấm, và các tương tác
 * (thẻ số ⇒ biểu đồ, xếp theo, chú giải, chip sản phẩm, chip trạng thái đơn, bung chi phí).
 */

const EMAIL_CHE = "staff-kenh-moi-giao-dien@hogikids.test";
const MAT_KHAU = "Staff-Password-123!";
const BE_RONG = [375, 390, 768, 1024, 1280, 1366, 1440] as const;
/** Chữ viết tắt / thuật ngữ cấm trên trang Kênh (spec §6). */
const CHU_CAM = /\b(LN|ROAS|AOV|COGS|GMV|CPO|Ads)\b|\bbiên\b/;
/** Khung cuộn ngang CÓ CHỦ Ý (như bản mẫu): bộ chuyển kênh + thanh tab trên điện thoại. */
const CUON_CO_Y = "nav[aria-label='Chuyển kênh'], nav[aria-label='Tab kênh']";

test.beforeAll(async () => {
  const db = testPrisma();
  try {
    await seedKenhMoi(db);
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
  const db = testPrisma();
  try {
    await donDuLieuKenhMoi(db);
    await db.user.deleteMany({ where: { email: EMAIL_CHE } });
  } finally {
    await db.$disconnect();
  }
});

/** Gom lỗi console + lỗi trang trong suốt test; cuối test phải rỗng. */
function ngheLoi(page: Page): string[] {
  const loi: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") loi.push(m.text().slice(0, 200));
  });
  page.on("pageerror", (e) => loi.push(e.message.slice(0, 200)));
  return loi;
}

async function dangNhap(page: Page, che = false): Promise<void> {
  await dangNhapVoi(page, che ? EMAIL_CHE : TEST_USER_EMAIL, che ? MAT_KHAU : TEST_USER_PASSWORD);
}

/** Đo bố cục: cuộn ngang trang, khung bên trong cuộn/cắt ngang, vệt thanh 0px. */
async function doBoCuc(page: Page) {
  return page.evaluate((cuonCoY) => {
    const html = document.documentElement;
    const khungTran: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("main section, main [class*='overflow-x-auto'], main table")) {
      if (el.closest(cuonCoY) || el.offsetParent === null) continue;
      if (el.scrollWidth > el.clientWidth + 1) khungTran.push(`${el.tagName}[${el.getAttribute("aria-label") ?? el.id ?? ""}] ${el.scrollWidth}>${el.clientWidth}`);
    }
    const thanh0 = [...document.querySelectorAll<HTMLElement>("#thac-loi-nhuan [data-thanh], [data-doan-thanh]")]
      .filter((el) => el.offsetParent !== null && el.getBoundingClientRect().width <= 0)
      .map((el) => el.dataset.doanThanh ?? el.closest("[data-hang]")?.getAttribute("data-hang") ?? "?");
    const soThanh = document.querySelectorAll("#thac-loi-nhuan [data-thanh], [data-doan-thanh]").length;
    return { cuonTrang: html.scrollWidth - html.clientWidth, khungTran, thanh0, soThanh };
  }, CUON_CO_Y);
}

test.describe("Bố cục 7 bề rộng", () => {
  for (const url of [`/kenh?${KY}`, `/kenh/tiktok?${KY}`, `/kenh/shopee?${KY}`]) {
    test(`${url.split("?")[0]}: không cuộn ngang, không khung nào tràn, mọi vệt thanh rộng > 0`, async ({ page }) => {
      const loi = ngheLoi(page);
      await dangNhap(page);
      for (const rong of BE_RONG) {
        await page.setViewportSize({ width: rong, height: 900 });
        await page.goto(url);
        const r = await doBoCuc(page);
        expect(r.cuonTrang, `${rong}px cuộn ngang trang`).toBeLessThanOrEqual(0);
        expect(r.khungTran, `${rong}px khung tràn ngang`).toEqual([]);
        expect(r.thanh0, `${rong}px vệt thanh 0px`).toEqual([]);
        expect(r.soThanh, `${rong}px có vệt thanh để đo`).toBeGreaterThan(0);
      }
      expect(loi).toEqual([]);
    });
  }
});

test.describe("Dấu '?'", () => {
  // Bấm lần lượt ~30 "?" trên dev server — vượt mặc định 30s.
  test.describe.configure({ timeout: 180_000 });
  // Sàn đo trên bản mẫu (spec §6, số NHÌN THẤY ở máy tính).
  const SAN = [
    { ten: "A chủ shop", url: `/kenh?${KY}`, che: false, san: 26 },
    { ten: "A bản che", url: `/kenh?${KY}`, che: true, san: 17 },
    { ten: "B Shopee", url: `/kenh/shopee?${KY}`, che: false, san: 24 },
    { ten: "B TikTok", url: `/kenh/tiktok?${KY}`, che: false, san: 26 },
    { ten: "B Bán trực tiếp", url: `/kenh/direct?${KY}`, che: false, san: 20 },
    { ten: "B Shopee bản che", url: `/kenh/shopee?${KY}`, che: true, san: 11 },
  ];
  for (const c of SAN) {
    test(`${c.ten}: ≥ ${c.san} "?" nhìn thấy, mỗi cái mở ra chữ không rỗng, không chữ cấm`, async ({ page }) => {
      const loi = ngheLoi(page);
      await page.setViewportSize({ width: 1440, height: 900 });
      await dangNhap(page, c.che);
      await page.goto(c.url);
      const hoi = page.locator("main").getByRole("button", { name: /^Giải thích:/ }).filter({ visible: true });
      const n = await hoi.count();
      expect(n, `số "?" nhìn thấy`).toBeGreaterThanOrEqual(c.san);
      const chu: string[] = [];
      for (let i = 0; i < n; i++) {
        const nut = hoi.nth(i);
        const nhan = await nut.getAttribute("aria-label", { timeout: 10_000 });
        await nut.scrollIntoViewIfNeeded({ timeout: 10_000 });
        await nut.click({ timeout: 10_000 });
        const o = page.getByRole("tooltip").filter({ visible: true });
        await expect(o, `"?" thứ ${i + 1} (${nhan})`).toHaveCount(1);
        const t = (await o.innerText()).trim();
        expect(t.length, `"?" thứ ${i + 1} rỗng`).toBeGreaterThan(10);
        chu.push(t);
        await page.keyboard.press("Escape");
        await expect(o).toHaveCount(0);
        // Rời chuột khỏi "?" vừa đóng: còn rê trên nó thì ô giải thích hiện lại theo hover và che "?" kế bên.
        await page.mouse.move(0, 0);
      }
      const mainChu = await page.locator("main").innerText();
      expect(mainChu.match(CHU_CAM)?.[0] ?? null, "chữ cấm trên trang").toBeNull();
      expect(chu.find((t) => CHU_CAM.test(t)) ?? null, "chữ cấm trong ô giải thích").toBeNull();
      expect(loi).toEqual([]);
    });
  }
});

test.describe("Điện thoại 390", () => {
  for (const url of [`/kenh?${KY}`, `/kenh/tiktok?${KY}`, `/kenh/direct?${KY}`]) {
    test(`${url.split("?")[0]}: mọi a/button vùng chạm ≥ 44px`, async ({ page }) => {
      const loi = ngheLoi(page);
      await page.setViewportSize({ width: 390, height: 844 });
      await dangNhap(page);
      await page.goto(url);
      const nho = await page.evaluate(() => {
        const ra: string[] = [];
        for (const el of document.querySelectorAll<HTMLElement>("main a, main button")) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0 || getComputedStyle(el).visibility === "hidden") continue;
          // Vùng chạm mở rộng bằng `::before` tuyệt đối có inset âm (nút "?" 18px + 13px mỗi phía).
          const b = getComputedStyle(el, "::before");
          const mo = b.content !== "none" && b.position === "absolute" ? Math.max(0, -parseFloat(b.top) || 0) : 0;
          const w = r.width + 2 * mo;
          const h = r.height + 2 * mo;
          if (w < 43.5 || h < 43.5) ra.push(`${(el.getAttribute("aria-label") ?? el.innerText).trim().slice(0, 40)} ${Math.round(w)}×${Math.round(h)}`);
        }
        return ra;
      });
      expect(nho).toEqual([]);
      expect(loi).toEqual([]);
    });
  }
});

test.describe("Tương tác", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await dangNhap(page);
  });

  test("/kenh: thẻ số đổi biểu đồ, xếp theo đổi thứ tự + URL, chú giải ẩn/hiện, bung chi phí chung", async ({ page }) => {
    const loi = ngheLoi(page);
    await page.goto(`/kenh?${KY}`);
    await expect(page.locator("[data-khoang-server]")).toHaveAttribute("data-khoang-server", `${TU}..${DEN}`);
    const bieuDo = page.getByRole("region", { name: "Biểu đồ theo ngày" });
    await expect(bieuDo.getByRole("heading")).toHaveText("Lợi nhuận các kênh theo ngày");
    await page.getByRole("button", { name: /^Doanh thu:/ }).click();
    await expect(bieuDo.getByRole("heading")).toHaveText("Doanh thu theo ngày");
    await expect(page.getByRole("button", { name: /^Doanh thu:/ })).toHaveAttribute("aria-pressed", "true");

    // Chú giải: bấm một kênh ⇒ ẩn đường của kênh đó, bấm lại ⇒ hiện.
    const chuGiai = page.getByRole("group", { name: "Chọn kênh hiển thị trên biểu đồ" }).getByRole("button", { name: "Shopee" });
    const soDuong = () => bieuDo.locator(".recharts-line").count();
    const truoc = await soDuong();
    await chuGiai.click();
    await expect(chuGiai).toHaveAttribute("aria-pressed", "false");
    await expect.poll(soDuong).toBe(truoc - 1);
    await chuGiai.click();
    await expect.poll(soDuong).toBe(truoc);

    // Xếp theo doanh thu: hàng theo doanh thu giảm dần, URL mang ?xep= (không tải lại).
    const xep = page.getByRole("group", { name: "Xếp theo" });
    await xep.getByRole("button", { name: "Doanh thu" }).click();
    await expect(page).toHaveURL(/xep=doanh-thu/);
    const doanhThu = await page
      .locator("[data-hang-kenh]:not([data-hang-kenh='tong'])")
      .evaluateAll((ds) => ds.map((d) => Number((d.querySelectorAll("span.text-lg")[1]?.textContent ?? "").replace(/[^\d]/g, ""))));
    expect(doanhThu).toEqual([...doanhThu].sort((a, b) => b - a));
    await xep.getByRole("button", { name: "Số đơn" }).click();
    await expect(page).toHaveURL(/xep=so-don/);
    await expect(xep.getByRole("button", { name: "Số đơn" })).toHaveAttribute("aria-pressed", "true");

    // Chi phí chung (cầu nối) mặc định BUNG; bấm ⇒ thu, dòng con biến mất.
    const bung = page.getByRole("button", { name: "Chi phí chung chưa chia về kênh", exact: true });
    await expect(bung).toHaveAttribute("aria-expanded", "true");
    const cauNoi = page.getByRole("region", { name: "Từ lợi nhuận các kênh đến lợi nhuận ròng của shop" });
    await expect(cauNoi.getByText("Mặt bằng - cố định")).toBeVisible();
    await bung.click();
    await expect(bung).toHaveAttribute("aria-expanded", "false");
    await expect(cauNoi.getByText("Mặt bằng - cố định")).toHaveCount(0);
    expect(loi).toEqual([]);
  });

  test("/kenh/shopee: bung chi phí khác, chip sản phẩm, chip trạng thái đơn", async ({ page }) => {
    const loi = ngheLoi(page);
    await page.goto(`/kenh/shopee?${KY}`);
    const thac = page.locator("#thac-loi-nhuan");
    const nutKhac = thac.getByRole("button", { name: /^Chi phí khác/ });
    // Số vận chuyển seed (43.183 ₫) là toàn bộ "Chi phí khác" của Shopee: một lần ở cột số tiền, thêm một lần ở dòng chi tiết khi bung.
    const soVanChuyen = thac.locator('[data-hang="chi-phi-khac"]').getByText("43.183 ₫", { exact: true });
    await expect(nutKhac).toHaveAttribute("aria-expanded", "false");
    await expect(soVanChuyen).toHaveCount(1);
    await nutKhac.click();
    await expect(nutKhac).toHaveAttribute("aria-expanded", "true");
    await expect(soVanChuyen).toHaveCount(2);

    const chip = page.getByRole("group", { name: "Lọc và sắp xếp sản phẩm" });
    await chip.getByRole("button", { name: /^Bán chạy/ }).click();
    await expect(chip.getByRole("button", { name: /^Bán chạy/ })).toHaveAttribute("aria-pressed", "true");
    await expect(chip.getByRole("button", { name: /^Lãi nhiều nhất/ })).toHaveAttribute("aria-pressed", "false");

    await page.getByRole("group", { name: "Lọc theo trạng thái" }).getByRole("link", { name: /^Hoàn thành/ }).click();
    await expect(page).toHaveURL(/trang_thai=hoan_thanh/);
    const dong = page.locator("#don-hang tbody tr");
    await expect(dong).toHaveCount(4);
    for (const tt of await dong.locator("td:nth-child(4)").allInnerTexts()) expect(tt).toContain("Hoàn thành");
    expect(loi).toEqual([]);
  });
});
