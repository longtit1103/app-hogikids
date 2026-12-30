import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import { ingestPancake, testPrisma } from "./ingest-raw";
import { dangNhap } from "./mobile-helpers";
import { taoTaiKhoanStaff } from "./tao-tai-khoan-staff";

/**
 * Hành vi trang Đơn hàng: kỳ mặc định Tháng này ↔ tất cả thời gian, tab trạng thái, chip lọc, sắp theo
 * lãi, mở drawer bằng bấm dòng + chuyển đơn kề bên, số cột theo khổ màn/quyền, sheet lọc điện thoại và
 * tải Excel. Đơn fixture mang mã riêng (`DHMOI-`), đặt trong vài giờ qua để luôn thuộc Tháng này; các
 * bài lọc thêm `q=DHMOI` vì DB e2e sống qua nhiều lượt và nhiều spec ghi đơn hôm nay.
 */

test.describe.configure({ mode: "serial" });

const MA = "DHMOI";
const SKU = "DHMOI-SKU";
const EMAIL_XEM = "xem-don-hang-moi@hogikids.test";
const MAT_KHAU = "Xem-Don-Hang-123!";

/** Mốc dạng Pancake (chuỗi naive = UTC) cách bây giờ `gio` giờ. */
const truoc = (gio: number) => new Date(Date.now() - gio * 3_600_000).toISOString().replace("Z", "000");

/**
 * Giá vốn 50.000/cái. Đơn lỗ: phí sàn vượt tiền hàng − giá vốn. Đủ 25 đơn (> 20 dòng/trang) để có
 * trang 2 khi xem cả nhóm.
 */
function donFixture(seq: number, status: number, tienHang: number, phiSan: number, returnedFee = 0) {
  return {
    id: `${MA}-${String(seq).padStart(2, "0")}`,
    status,
    inserted_at: truoc(1 + seq * 0.25),
    order_sources_name: "Shopee",
    marketplace_id: "-3",
    total_price: tienHang,
    total_discount: 0,
    fee_marketplace: phiSan,
    ...(returnedFee > 0 ? { advanced_platform_fee: { returned_fee: returnedFee } } : {}),
    items: [{ quantity: 1, discount_each_product: 0, variation_info: { display_id: SKU, name: "SP đơn hàng mới", retail_price: tienHang } }],
  };
}

const DON = [
  donFixture(1, 3, 200_000, 20_000),
  donFixture(2, 3, 100_000, 90_000), // lỗ 40.000
  donFixture(3, 2, 100_000, 70_000), // lỗ 20.000
  donFixture(4, 4, 150_000, 15_000, 12_000), // hoàn có phí sàn giữ
  donFixture(5, 6, 120_000, 0),
  ...Array.from({ length: 20 }, (_, i) => donFixture(10 + i, 3, 180_000 + i * 1_000, 18_000)),
];

/** Đơn mang tên sản phẩm dài: tên này là nhãn dòng con "Giá vốn" trong bảng "Tiền của đơn". Mã riêng để không lẫn nhóm `DHMOI`. */
const MA_TEN_DAI = "DHTENDAI";
const TEN_DAI = [
  "Bộ đồ mẫu thử tên thật dài cho bé trai và bé gái chất vải mềm thoáng mát co giãn bốn chiều phiên bản mùa hè",
  "MAU_THU_KHONG_CO_DAU_CACH_".repeat(5),
];
const donTenDai = (seq: number, nguon: Record<string, unknown>) => ({
  ...donFixture(seq, 3, 400_000, 0),
  id: `${MA_TEN_DAI}-${seq}`,
  ...nguon,
  items: TEN_DAI.map((name, i) => ({
    quantity: 1,
    discount_each_product: 0,
    variation_info: { display_id: `${MA_TEN_DAI}-SKU-${i}`, name, retail_price: 200_000 },
  })),
});
const DON_TEN_DAI = [
  donTenDai(1, { order_sources_name: "", marketplace_id: null, received_at_shop: true }),
  donTenDai(2, {}),
];

async function dangNhapChuShop(page: Page) {
  await dangNhap(page);
}

test.beforeAll(async () => {
  await ingestPancake({
    products: [
      {
        id: `${MA}-P`,
        name: "SP đơn hàng mới",
        variations: [{ id: `${MA}-V`, display_id: SKU, retail_price: 200_000, remain_quantity: 99, average_imported_price: 50_000 }],
      },
    ],
    orders: [...DON, ...DON_TEN_DAI],
  });
  const prisma = testPrisma();
  try {
    // Giá vốn app-owned: ép lại mỗi lượt (ingest không ghi đè khi biến thể đã có).
    await prisma.variant.updateMany({ where: { sku: SKU }, data: { costPrice: 50_000 } });
    await taoTaiKhoanStaff(prisma, { email: EMAIL_XEM, matKhau: MAT_KHAU, quyen: ["tong-quan:xem", "don-hang:xem"] });
  } finally {
    await prisma.$disconnect();
  }
});

test.afterAll(async () => {
  const prisma = testPrisma();
  try {
    await prisma.user.deleteMany({ where: { email: EMAIL_XEM } });
  } finally {
    await prisma.$disconnect();
  }
});

/** Id trong app của đơn theo mã Pancake — drawer mở bằng `?don=<id>`. */
async function idDon(pancakeId: string): Promise<string> {
  const prisma = testPrisma();
  try {
    return (await prisma.order.findFirstOrThrow({ where: { pancakeId }, select: { id: true } })).id;
  } finally {
    await prisma.$disconnect();
  }
}

const nhomKy = (page: Page) => page.getByRole("group", { name: "Chọn khoảng thời gian" });
const dongBang = (page: Page) => page.getByTestId("bang-don-hang").getByTestId("dong-don-hang");

/** "−40.000 ₫" → -40000 (dấu trừ U+2212); "—" → 0. */
function docTien(chu: string): number {
  const so = chu.replace(/[^\d]/g, "");
  if (so === "") return 0;
  return (chu.includes("−") || chu.includes("-") ? -1 : 1) * Number(so);
}

test.describe("chủ shop", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await dangNhapChuShop(page);
  });

  test("mặc định Tháng này; tab Hoàn lọc đúng; bấm lại Tháng này ⇒ tất cả thời gian", async ({ page }) => {
    await page.goto(`/don-hang?q=${MA}`);
    await expect(nhomKy(page).getByRole("button", { name: "Tháng này" })).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("the-so-don")).toBeVisible();

    await page.getByTestId("tab-hoan_hang").click();
    await expect(page).toHaveURL(/trang_thai=hoan_hang/);
    const vien = page.getByTestId("bang-don-hang").getByTestId("trang-thai-don");
    await expect(vien.first()).toBeVisible();
    const n = await vien.count();
    expect(n).toBeGreaterThan(0);
    for (let i = 0; i < n; i++) await expect(vien.nth(i)).toHaveText(/^Hoàn$/);

    await nhomKy(page).getByRole("button", { name: "Tháng này" }).click();
    await expect(page).toHaveURL(/ky=tat_ca/);
    await expect(page.getByTestId("dong-phu-don-hang")).toContainText("Tất cả thời gian");
    await expect(nhomKy(page).getByRole("button", { name: "Tháng này" })).toHaveAttribute("aria-pressed", "false");
  });

  test("chip Đơn lỗ chỉ còn đơn lỗ; sắp Lãi thấp nhất tăng dần", async ({ page }) => {
    await page.goto(`/don-hang?q=${MA}`);
    await page.getByTestId("chip-loc-lo").click();
    await expect(page).toHaveURL(/loc=lo/);
    const dong = dongBang(page);
    await expect(dong).toHaveCount(2);
    for (let i = 0; i < 2; i++) await expect(dong.nth(i)).toHaveAttribute("data-dong-lo", "true");

    await page.getByTestId("o-sap-xep").selectOption("lai_thap");
    await expect(page).toHaveURL(/sx=lai_thap/);
    const lai = page.getByTestId("bang-don-hang").getByTestId("lai-don");
    await expect(lai).toHaveCount(2);
    const a = docTien(await lai.nth(0).innerText());
    const b = docTien(await lai.nth(1).innerText());
    expect(a).toBe(-40_000);
    expect(b).toBe(-20_000);
    expect(a).toBeLessThanOrEqual(b);
  });

  test("bấm vào ô Sản phẩm mở drawer; ‹ › đổi đơn; ✕ đóng", async ({ page }) => {
    await page.goto(`/don-hang?q=${MA}`);
    // Ô thứ 4 ở 1440 = Sản phẩm (không phải mã đơn — mã đơn là link riêng).
    await dongBang(page).nth(1).locator("td").nth(3).click();
    await expect(page).toHaveURL(/don=/);
    const hop = page.getByRole("dialog");
    await expect(hop).toBeVisible();
    const donDau = new URL(page.url()).searchParams.get("don");

    await hop.getByRole("link", { name: "Đơn sau" }).click();
    await expect.poll(() => new URL(page.url()).searchParams.get("don")).not.toBe(donDau);
    await expect(hop.getByText(/^3 \/ \d+$/)).toBeVisible();

    await hop.getByRole("button", { name: "Đóng" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(new URL(page.url()).searchParams.get("don")).toBeNull();
  });

  for (const [ten, seq] of [["bán trực tiếp", 1], ["sàn", 2]] as const) {
    test(`chi tiết đơn ${ten}, tên sản phẩm dài ⇒ bảng Tiền của đơn hiện trọn cột Số tiền ở mọi khổ màn`, async ({ page }) => {
      await page.goto(`/don-hang?q=${MA_TEN_DAI}-${seq}&don=${await idDon(`${MA_TEN_DAI}-${seq}`)}`);
      const khoi = page
        .getByRole("dialog")
        .locator("section")
        .filter({ has: page.getByRole("heading", { name: "Tiền của đơn" }) });
      await expect(khoi.getByRole("cell", { name: new RegExp(TEN_DAI[0]) })).toBeVisible();
      for (const width of [390, 768, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        // Chờ khung vẽ lại ở cỡ mới (điện thoại phủ kín màn, còn lại rộng 640px) rồi mới đo.
        await expect
          .poll(() => page.getByRole("dialog").evaluate((h) => Math.round(h.getBoundingClientRect().width)))
          .toBe(Math.min(width, 640));
        const do_ = await khoi.evaluate((k) => {
          const mepPhai = k.getBoundingClientRect().right - parseFloat(getComputedStyle(k).paddingRight);
          const oTien = [...k.querySelectorAll("tr > :last-child")];
          return {
            soDong: oTien.length,
            tranMepPhai: Math.max(0, ...oTien.map((o) => Math.round(o.getBoundingClientRect().right - mepPhai))),
            soKhungCuonNgang: [...k.querySelectorAll("*")].filter(
              (e) => getComputedStyle(e).overflowX === "auto" && e.scrollWidth > e.clientWidth,
            ).length,
          };
        });
        expect(do_.soDong).toBeGreaterThan(5);
        expect.soft(do_, `màn ${width}`).toMatchObject({ tranMepPhai: 0, soKhungCuonNgang: 0 });
      }
    });
  }

  test("số cột: 1280 ⇒ 7, 1440 ⇒ 8", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/don-hang?q=${MA}`);
    await expect(page.getByTestId("bang-don-hang").locator("thead th:visible")).toHaveCount(7);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.getByTestId("bang-don-hang").locator("thead th:visible")).toHaveCount(8);
  });

  test("390px: không tràn ngang; sheet Lọc chỉ ghi URL khi Áp dụng", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/don-hang?q=${MA}`);
    const tran = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(tran).toBeLessThanOrEqual(0);

    await page.getByTestId("nut-loc-sheet").click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("button", { name: /Phí tạm tính/ }).click();
    expect(new URL(page.url()).searchParams.get("loc")).toBeNull();
    await sheet.getByTestId("ap-dung-loc").click();
    await expect(page).toHaveURL(/loc=phi_tam/);
  });

  test("Xuất Excel trả file xlsx", async ({ page }) => {
    const res = await page.request.get(`/api/export/don-hang?q=${MA}`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("spreadsheetml");
  });
});

/** Ba số trên chú thích biểu đồ và ba số suy từ tab trạng thái (bỏ dấu chấm ngăn nghìn). */
async function soBieuDoVaTab(page: Page): Promise<{ bieuDo: number[]; tab: number[] }> {
  const so = (chu: string) => Number(chu.replace(/\./g, "").match(/\d+/)?.[0] ?? "NaN");
  const bieuDo: number[] = [];
  for (const nhom of ["hopLe", "hoan", "huy"]) {
    bieuDo.push(so(await page.getByTestId("chu-thich-bieu-do-don").locator(`[data-nhom="${nhom}"]`).innerText()));
  }
  const tab: Record<string, number> = {};
  for (const slug of ["hoan_thanh", "dang_giao", "cho_xu_ly", "hoan_hang", "huy_bom"]) {
    tab[slug] = so(await page.getByTestId(`tab-${slug}`).innerText());
  }
  return { bieuDo, tab: [tab.hoan_thanh + tab.dang_giao + tab.cho_xu_ly, tab.hoan_hang, tab.huy_bom] };
}

test.describe("biểu đồ đơn", () => {
  test("số trên chú thích = số trên tab, kể cả khi đang lọc trạng thái; nút Hoàn không ghi URL, không đổi danh sách", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await dangNhapChuShop(page);
    await page.goto(`/don-hang?q=${MA}`);
    const khoi = page.getByTestId("bieu-do-don-hang");
    await expect(khoi.getByRole("heading", { name: "Đơn theo ngày" })).toBeVisible();
    const goc = await soBieuDoVaTab(page);
    expect(goc.bieuDo).toEqual(goc.tab);

    const urlTruoc = page.url();
    const soDong = await dongBang(page).count();
    await khoi.getByRole("button", { name: "Hoàn" }).click();
    await expect(khoi.getByRole("button", { name: "Hoàn" })).toHaveAttribute("aria-pressed", "true");
    expect(page.url()).toBe(urlTruoc);
    await expect(dongBang(page)).toHaveCount(soDong);

    // Số tuyệt đối đo ở "tất cả thời gian": rạng sáng mùng 1 đơn fixture rơi sang tháng trước.
    await page.goto(`/don-hang?q=${MA}&ky=tat_ca`);
    await expect(page.getByTestId("bieu-do-don-hang").getByRole("heading", { name: "Đơn theo tháng" })).toBeVisible();
    await expect(page.getByTestId("the-so-don")).toContainText("23 hợp lệ · 2 hoàn/hủy (8%)");
    await page.goto(`/don-hang?q=${MA}&ky=tat_ca&trang_thai=hoan_hang`);
    expect((await soBieuDoVaTab(page)).bieuDo).toEqual([23, 1, 1]);
    await expect(page.getByTestId("the-so-don")).toContainText("0 hợp lệ · 1 hoàn/hủy");
    await expect(page.getByTestId("the-so-don")).not.toContainText("%)");
  });

  test("kỳ không có đơn ⇒ một dòng chữ, không khung vẽ", async ({ page }) => {
    await dangNhapChuShop(page);
    await page.goto("/don-hang?ngay_tu=2020-01-01&ngay_den=2020-01-31");
    await expect(page.getByTestId("bieu-do-don-hang")).toHaveText("Chưa có đơn nào trong kỳ này");
    await expect(page.getByTestId("vung-ve-bieu-do-don")).toHaveCount(0);
  });

  test("không cuộn ngang ở mọi khổ màn; nút chọn cao ≥ 44px trên điện thoại", async ({ page }) => {
    await dangNhapChuShop(page);
    for (const rong of [375, 390, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width: rong, height: 844 });
      await page.goto(`/don-hang?q=${MA}`);
      await expect(page.getByTestId("vung-ve-bieu-do-don").locator("svg").first()).toBeVisible();
      const tran = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(tran, `${rong}px`).toBeLessThanOrEqual(0);
      if (rong >= 768) continue;
      for (const nut of await page.getByTestId("bieu-do-don-hang").getByRole("button").all()) {
        expect((await nut.boundingBox())!.height, `${rong}px`).toBeGreaterThanOrEqual(44);
      }
    }
  });
});

test.describe("biểu đồ đơn trên màn cảm ứng", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test("chạm một cột ⇒ hiện đủ ba số và tổng", async ({ page }) => {
    await dangNhapChuShop(page);
    await page.goto(`/don-hang?q=${MA}`);
    const cot = page.getByTestId("vung-ve-bieu-do-don").locator(".recharts-bar-rectangle path").last();
    // Cuộn cột vào GIỮA màn: `scrollIntoViewIfNeeded` coi cột nằm dưới thanh tab cố định ở đáy là "đã thấy" nên không cuộn,
    // cú chạm trúng nút của thanh tab. Biểu đồ cao thấp tuỳ các dải nhắc đầu trang (theo dữ liệu DB) nên lỗi lúc có lúc không.
    await cot.evaluate((c) => c.scrollIntoView({ block: "center" }));
    const o = (await cot.boundingBox())!;
    const diem = { x: o.x + o.width / 2, y: o.y + o.height / 2 };
    expect(await cot.evaluate((c, d) => document.elementFromPoint(d.x, d.y) === c, diem), "điểm chạm phải trúng cột").toBe(true);
    await page.touchscreen.tap(diem.x, diem.y);
    const chiTiet = page.getByTestId("o-chi-tiet-bieu-do-don");
    await expect(chiTiet).toBeVisible();
    await expect(chiTiet).toContainText(/Hợp lệ[\s\S]*Hoàn[\s\S]*Hủy[\s\S]*Tổng\s*\d+ đơn/);
  });
});

test.describe("biểu đồ đơn chạm ở đáy màn điện thoại", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 812 } });

  /** Cuộn để mép của khung vẽ nằm đúng `y` trong khung nhìn. */
  async function datKhungVe(page: Page, mep: "top" | "bottom", y: number) {
    await page.getByTestId("vung-ve-bieu-do-don").evaluate(
      (el, d) => window.scrollBy(0, el.getBoundingClientRect()[d.mep] - d.y),
      { mep, y },
    );
  }

  // `mep`/`y`: đặt mép khung vẽ ở đâu; `y` âm = tính từ đỉnh thanh menu đáy.
  for (const { ten, anh, mep, y } of [
    { ten: "khung vẽ chỉ ló một phần trên thanh menu đáy", anh: "lap-lo", mep: "top", y: -70 },
    { ten: "khung vẽ sát thanh menu đáy", anh: "sat-day", mep: "bottom", y: -2 },
    // 110 px: không đủ chỗ đặt ô phía trên, mà vẫn dưới băng cảnh báo dính đầu trang (nếu DB đang có lỗi đồng bộ).
    { ten: "khung vẽ sát đỉnh màn", anh: "sat-dinh", mep: "top", y: 110 },
  ] as const) {
    test(`${ten} ⇒ ô chi tiết thấy trọn, không đè cột đang chạm`, async ({ page }) => {
      await dangNhapChuShop(page);
      await page.goto(`/don-hang?q=${MA}`);
      // Đoạn "Hợp lệ" (đáy cột) của cột đầu: đủ cao để chạm trúng.
      const cot = page.getByTestId("vung-ve-bieu-do-don").locator(".recharts-bar-rectangle path").first();
      await expect(cot).toBeVisible();
      const dinhThanh = (await page.locator('[data-slot="bottom-tab-bar"]').boundingBox())!.y;
      await datKhungVe(page, mep, y < 0 ? dinhThanh + y : y);

      const o = (await cot.boundingBox())!;
      const diem = { x: o.x + o.width / 2, y: o.y + Math.min(20, o.height / 2) };
      expect(await cot.evaluate((c, d) => document.elementFromPoint(d.x, d.y) === c, diem), "điểm chạm phải trúng cột").toBe(true);
      await page.touchscreen.tap(diem.x, diem.y);

      const chiTiet = page.getByTestId("o-chi-tiet-bieu-do-don");
      await expect(chiTiet).toBeVisible();
      await expect(chiTiet, "đúng cột vừa chạm").toContainText("25 đơn");
      if (process.env.THU_MUC_ANH) await page.screenshot({ path: `${process.env.THU_MUC_ANH}/viec3-${anh}.png` });
      const h = (await chiTiet.boundingBox())!;
      expect(h.y, "không cụt mép trên").toBeGreaterThanOrEqual(0);
      expect(h.y + h.height, "không nằm sau thanh menu đáy").toBeLessThanOrEqual(dinhThanh);
      expect(h.x, "không cụt mép trái").toBeGreaterThanOrEqual(0);
      expect(h.x + h.width, "không cụt mép phải").toBeLessThanOrEqual(375);
      // Đỉnh cột = đoạn cao nhất trong các đoạn xếp chồng cùng hoành độ.
      const dinhCot = await page.getByTestId("vung-ve-bieu-do-don").locator(".recharts-bar-rectangle path").evaluateAll(
        (ds, x) => Math.min(...ds.map((d) => d.getBoundingClientRect()).filter((r) => r.left <= x && r.right >= x).map((r) => r.top)),
        diem.x,
      );
      const cheCot = h.x < o.x + o.width && h.x + h.width > o.x && h.y < o.y + o.height && h.y + h.height > dinhCot;
      expect(cheCot, "không đè cột đang chạm").toBe(false);

      // Ô phủ lên nút Hoàn/Hủy hoặc tab trạng thái: chạm khắp ô không được bấm trúng nút bên dưới.
      const diaChi = page.url();
      for (const tyLe of [0.1, 0.5, 0.9]) {
        await page.touchscreen.tap(h.x + h.width * tyLe, h.y + h.height / 2);
        await page.touchscreen.tap(h.x + h.width * tyLe, h.y + h.height * tyLe);
      }
      await expect(page.getByRole("group", { name: "Loại đơn trên biểu đồ" }).getByRole("button", { name: "Tất cả" })).toHaveAttribute("aria-pressed", "true");
      expect(page.url()).toBe(diaChi);
      await expect(chiTiet).toBeVisible();
    });
  }

  test("màn thấp (xoay ngang) ⇒ ô chi tiết đặt về phía rộng hơn, không nằm sau thanh menu đáy", async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 375 });
    await dangNhapChuShop(page);
    await page.goto(`/don-hang?q=${MA}`);
    const cot = page.getByTestId("vung-ve-bieu-do-don").locator(".recharts-bar-rectangle path").first();
    await expect(cot).toBeVisible();
    const dinhThanh = (await page.locator('[data-slot="bottom-tab-bar"]').boundingBox())!.y;
    await datKhungVe(page, "top", 125);
    const o = (await cot.boundingBox())!;
    await page.touchscreen.tap(o.x + o.width / 2, o.y + o.height / 2);
    const h = (await page.getByTestId("o-chi-tiet-bieu-do-don").boundingBox())!;
    expect(h.y).toBeGreaterThanOrEqual(0);
    expect(h.y + h.height).toBeLessThanOrEqual(dinhThanh);
  });
});

test("người không quyền giá vốn: 1440 còn 7 cột, không cột Lãi đơn", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await dangNhapVoi(page, EMAIL_XEM, MAT_KHAU);
  await page.goto(`/don-hang?q=${MA}`);
  const tieuDe = page.getByTestId("bang-don-hang").locator("thead th:visible");
  await expect(tieuDe).toHaveCount(7);
  await expect(page.getByTestId("bang-don-hang").locator("thead")).not.toContainText("Lãi đơn");
  await expect(page.getByTestId("the-so-lai")).toHaveCount(0);
});
