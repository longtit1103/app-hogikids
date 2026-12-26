import * as XLSX from "xlsx";

import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import { formatVnd } from "../../src/lib/format";
import { VAI_TRO_MAU } from "../../src/lib/quyen/vai-tro-mau";

import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import { testPrisma } from "./ingest-raw";
import { dangNhap } from "./mobile-helpers";
import { taoTaiKhoanStaff } from "./tao-tai-khoan-staff";

/**
 * Cách xem "Từng cỡ/màu" của trang Sản phẩm (trang Tồn kho đã gộp vào đây), trên trình duyệt thật + DB e2e:
 * địa chỉ cũ chuyển hướng, khối "Sắp hết hàng" trang chủ ra cùng con số, đổi cách xem + lọc + tải lại, bấm dòng cuộn
 * tới đúng mã, lưu ngưỡng làm mã rời bộ lọc, người thiếu quyền giá vốn, bề rộng màn hình, quyền xuất file.
 *
 * Dữ liệu `E2E-TCM` 20 mã (vừa một trang), ngưỡng riêng 5 cho mọi mã nên không phụ thuộc ngưỡng mặc định của DB:
 *  - `Đầm nhiều cỡ`: 16 mã tồn dư dả — ngăn kéo đủ dài để phải cuộn tới cỡ cuối;
 *  - `Áo sắp hết`: T1 tồn 3 (đang bán, còn 3 ngày), T2 tồn 2 (không bán);
 *  - `Quần hết`: H1 hết mà đang bán, H2 hết và ngừng bán.
 * Giá vốn là số 7 chữ số lẻ, không trùng giá bán — thấy nó trong phản hồi nghĩa là giá vốn đã lọt.
 */

const DAU = "E2E-TCM";
const NGUONG = 5;
const EMAIL_CHE = "staff-tcm-che@hogikids.test";
const EMAIL_KHO = "staff-tcm-kho@hogikids.test";
const MAT_KHAU = "Staff-Password-123!";
const KHUNG = '[role="dialog"][aria-label="Chi tiết sản phẩm"]';

type Ma = { khoa: string; nhan: string; ton: number; giaVon: number; daBan?: number };
const haiSo = (n: number) => String(n).padStart(2, "0");
const SAN_PHAM: { khoa: string; ten: string; ma: Ma[] }[] = [
  {
    khoa: "dam",
    ten: `${DAU} Đầm nhiều cỡ`,
    ma: Array.from({ length: 16 }, (_, i) => ({
      khoa: `N${haiSo(i + 1)}`,
      nhan: `Cỡ ${haiSo(i + 1)}`,
      ton: 30 + i,
      giaVon: 4_113_007 + i * 1_009,
      ...(i === 0 ? { daBan: 1 } : {}),
    })),
  },
  {
    khoa: "ao",
    ten: `${DAU} Áo sắp hết`,
    ma: [
      { khoa: "T1", nhan: "Đỏ", ton: 3, giaVon: 2_221_019, daBan: 30 },
      { khoa: "T2", nhan: "Xanh", ton: 2, giaVon: 2_223_037 },
    ],
  },
  {
    khoa: "quan",
    ten: `${DAU} Quần hết`,
    ma: [
      { khoa: "H1", nhan: "Đang bán", ton: 0, giaVon: 1_117_013, daBan: 3 },
      { khoa: "H2", nhan: "Ngừng bán", ton: 0, giaVon: 1_119_029 },
    ],
  },
];
const MOI_MA = SAN_PHAM.flatMap((sp) => sp.ma);
const sku = (khoa: string) => `${DAU}-${khoa}`;
const idSanPham: Record<string, string> = {};
const idMa: Record<string, string> = {};

async function voiDb<T>(viec: (db: ReturnType<typeof testPrisma>) => Promise<T>): Promise<T> {
  const db = testPrisma();
  try {
    return await viec(db);
  } finally {
    await db.$disconnect();
  }
}

const donDuLieu = () =>
  voiDb(async (db) => {
    await db.order.deleteMany({ where: { pancakeId: { startsWith: `${DAU}-DON-` } } });
    await db.variant.deleteMany({ where: { pancakeId: { startsWith: `${DAU}-BT-` } } });
    await db.product.deleteMany({ where: { pancakeId: { startsWith: `${DAU}-SP-` } } });
  });

test.beforeAll(async () => {
  await donDuLieu();
  await voiDb(async (db) => {
    const bayGio = new Date();
    const baNgayTruoc = new Date(bayGio.getTime() - 3 * 86_400_000);
    for (const sp of SAN_PHAM) {
      const p = await db.product.create({ data: { pancakeId: `${DAU}-SP-${sp.khoa}`, name: sp.ten, syncedAt: bayGio }, select: { id: true } });
      idSanPham[sp.khoa] = p.id;
      for (const m of sp.ma) {
        const v = await db.variant.create({
          data: {
            pancakeId: `${DAU}-BT-${m.khoa}`,
            productId: p.id,
            sku: sku(m.khoa),
            label: m.nhan,
            sellPrice: 150_000,
            stock: m.ton,
            costPrice: m.giaVon,
            lowStockThreshold: NGUONG,
            syncedAt: bayGio,
          },
          select: { id: true },
        });
        idMa[m.khoa] = v.id;
        if (!m.daBan) continue;
        await db.order.create({
          data: {
            pancakeId: `${DAU}-DON-${m.khoa}`,
            code: `${DAU}-${m.khoa}`,
            channelId: "shopee",
            status: "COMPLETED",
            orderedAt: baNgayTruoc,
            itemsTotal: m.daBan * 150_000,
            syncedAt: bayGio,
            items: { create: { variantId: v.id, sku: sku(m.khoa), productName: sp.ten, quantity: m.daBan, unitPrice: 150_000 } },
          },
        });
      }
    }
    await taoTaiKhoanStaff(db, { email: EMAIL_CHE, matKhau: MAT_KHAU, quyen: ["san-pham:xem"] });
    await taoTaiKhoanStaff(db, { email: EMAIL_KHO, matKhau: MAT_KHAU, quyen: [...VAI_TRO_MAU.kho.quyen] });
  });
});

test.afterAll(async () => {
  await donDuLieu();
  await voiDb(async (db) => {
    await db.user.deleteMany({ where: { email: { in: [EMAIL_CHE, EMAIL_KHO] } } });
    await db.auditLog.deleteMany({ where: { doiTuongId: { in: Object.values(idSanPham) } } });
  });
});

const dongMa = (page: Page) => page.locator("[data-dong-ma]");
const skuDangHien = async (page: Page): Promise<string[]> => {
  const ids = await dongMa(page).evaluateAll((ds) => ds.map((d) => d.getAttribute("data-dong-ma")));
  return ids.map((id) => Object.keys(idMa).find((k) => idMa[k] === id) ?? `ngoài bộ: ${id}`);
};
const nhomTinhTrang = (page: Page) => page.getByRole("group", { name: "Lọc theo tình trạng" });
const chip = (page: Page, ten: string) => nhomTinhTrang(page).getByRole("button", { name: new RegExp(`^${ten}`) });
const nutCachXem = (page: Page, ten: string) =>
  page.getByRole("group", { name: "Chọn cách xem" }).getByRole("button", { name: new RegExp(`^${ten}`) });
/** Tham số trên URL, bỏ dấu kỹ thuật `tra` (báo server đừng coi ô tìm là tra SKU) vì nó không phải bộ lọc. */
const thamSo = (page: Page) => {
  const { tra: _tra, ...conLai } = Object.fromEntries(new URL(page.url()).searchParams);
  return conLai;
};

test.describe("địa chỉ cũ /ton-kho", () => {
  test("chuyển sang cách xem từng cỡ/màu, mang theo ô tìm và bộ lọc sắp hết, bỏ tham số khác", async ({ page }) => {
    await dangNhap(page);
    await page.goto("/ton-kho");
    await expect(page).toHaveURL(/\/san-pham\?xem=ma$/);

    await page.goto(`/ton-kho?loc=sap_het&q=${DAU}`);
    await expect(page).toHaveURL(/\/san-pham\?/);
    expect(thamSo(page)).toEqual({ xem: "ma", loc: "duoi-nguong", q: DAU });
    await expect(chip(page, "Dưới ngưỡng")).toHaveAttribute("aria-pressed", "true");
    expect((await skuDangHien(page)).sort()).toEqual(["H1", "H2", "T1", "T2"]);

    // Khoá lặp + số trang cũ: lấy giá trị đầu, không lỗi, không mang trang sang.
    await page.goto(`/ton-kho?q=${DAU}&q=khac&loc=sap_het&trang=9&sap_xep=ton`);
    await expect(page).toHaveURL(/\/san-pham\?/);
    expect(thamSo(page)).toEqual({ xem: "ma", loc: "duoi-nguong", q: DAU });
    await expect(dongMa(page)).toHaveCount(4);
  });
});

test.describe("khối 'Sắp hết hàng' ở trang chủ", () => {
  test("bấm một dòng ⇒ bảng từng cỡ/màu lọc dưới ngưỡng, cùng con số mã", async ({ page }) => {
    await dangNhap(page);
    const khoi = page.getByTestId("khoi-sap-het-hang");
    await expect(khoi.getByTestId("danh-sach-sap-het")).toBeVisible();
    const so = (await khoi.getByText(/^[\d.]+ mã$/).innerText()).replace(/ mã$/, "");

    await khoi.getByRole("link").first().click();
    await expect(page).toHaveURL(/\/san-pham\?xem=ma&loc=duoi-nguong/);
    await expect(chip(page, "Dưới ngưỡng")).toHaveText(`Dưới ngưỡng${so.replace(/\./g, "")}`);
    await expect(page.locator("[data-tong]")).toContainText(`Tổng ${so} mã đang lọc`);
  });
});

test.describe("đổi cách xem và lọc", () => {
  test("giữ ô tìm, lọc tình trạng đúng tập mã, tải lại vẫn nguyên, về Sản phẩm thì bỏ lọc tình trạng", async ({ page }) => {
    await dangNhap(page);
    await page.goto(`/san-pham?q=${DAU}`);
    await expect(page.locator("[data-sp]")).toHaveCount(3);

    await nutCachXem(page, "Từng cỡ/màu").click();
    await expect(dongMa(page)).toHaveCount(MOI_MA.length);
    expect(thamSo(page)).toEqual({ q: DAU, xem: "ma" });
    // Mặc định: hết mà đang bán → ít ngày nhất → nhiều ngày → còn hàng không bán → hết và ngừng bán.
    const thuTu = await skuDangHien(page);
    expect(thuTu.slice(0, 3)).toEqual(["H1", "T1", "N01"]);
    expect(thuTu.at(-1)).toBe("H2");

    await chip(page, "Dưới ngưỡng").click();
    await expect(dongMa(page)).toHaveCount(4);
    expect(thamSo(page)).toEqual({ q: DAU, xem: "ma", loc: "duoi-nguong" });

    await page.reload();
    await expect(chip(page, "Dưới ngưỡng")).toHaveAttribute("aria-pressed", "true");
    await expect(nutCachXem(page, "Từng cỡ/màu")).toHaveAttribute("aria-pressed", "true");
    expect((await skuDangHien(page)).sort()).toEqual(["H1", "H2", "T1", "T2"]);

    await chip(page, "Hết hàng").click();
    await expect(dongMa(page)).toHaveCount(2);
    expect((await skuDangHien(page)).sort()).toEqual(["H1", "H2"]);
    expect(thamSo(page)).toEqual({ q: DAU, xem: "ma", loc: "het-hang" });

    await nutCachXem(page, "Sản phẩm").click();
    await expect(page.locator("[data-sp]")).toHaveCount(3);
    await expect(dongMa(page)).toHaveCount(0);
    // Bảng sản phẩm có sẵn dữ liệu nên hiện ngay; URL chỉ đổi khi lượt gọi server của `router.replace` về.
    await expect.poll(() => thamSo(page)).toEqual({ q: DAU });
  });

  test("đang chờ server dựng dòng từng mã thì bảng sản phẩm vẫn còn, không trắng", async ({ page }) => {
    await dangNhap(page);
    await page.goto(`/san-pham?q=${DAU}`);
    await expect(page.locator("[data-sp]")).toHaveCount(3);

    let tha: () => void = () => {};
    const giu = new Promise<void>((r) => (tha = r));
    let daChan = 0;
    await page.route(
      (url) => url.pathname === "/san-pham" && url.searchParams.get("xem") === "ma",
      async (route) => {
        daChan += 1;
        await giu;
        await route.continue();
      },
    );
    await nutCachXem(page, "Từng cỡ/màu").click();
    await expect.poll(() => daChan).toBeGreaterThan(0);
    await expect(nutCachXem(page, "Từng cỡ/màu")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("[data-sp]")).toHaveCount(3);
    tha();
    await expect(dongMa(page)).toHaveCount(MOI_MA.length);
  });
});

/** Giữ mọi lượt server của `/san-pham` khớp `khop` tới khi gọi hàm trả về — giả lập mạng chậm mà không phải đoán giờ. */
async function giuServer(page: Page, khop: (p: URLSearchParams) => boolean): Promise<() => void> {
  let tha: () => void = () => {};
  const giu = new Promise<void>((r) => (tha = r));
  await page.route(
    (url) => url.pathname === "/san-pham" && khop(url.searchParams),
    async (route) => {
      await giu;
      await route.continue().catch(() => {}); // lượt đã bị trình duyệt huỷ thì thôi
    },
  );
  return tha;
}

test.describe("thao tác trong lúc server chưa trả lời, và quay lại trang", () => {
  test("đổi cách xem rồi gõ tìm ngay: vẫn ra bảng từng cỡ/màu với đúng ô tìm", async ({ page }) => {
    await dangNhap(page);
    await page.goto(`/san-pham?q=${DAU}`);
    await expect(page.locator("[data-sp]")).toHaveCount(3);
    const tha = await giuServer(page, (p) => p.get("xem") === "ma");
    await nutCachXem(page, "Từng cỡ/màu").click();
    await page.getByLabel("Tìm theo tên sản phẩm hoặc mã SKU").fill(`${DAU} Áo`);
    await page.waitForTimeout(600); // quá 300ms chờ gõ xong của ô tìm: thay đổi đã được áp khi server còn im
    tha();
    await expect(dongMa(page)).toHaveCount(2);
    expect((await skuDangHien(page)).sort()).toEqual(["T1", "T2"]);
    await expect(page.locator("[data-sp]")).toHaveCount(0);
    expect(thamSo(page)).toEqual({ q: `${DAU} Áo`, xem: "ma" });
  });

  test("đổi kênh rồi gõ tìm ngay: số Đã bán là của kênh vừa chọn, không phải của kênh cũ", async ({ page }) => {
    await dangNhap(page);
    // Kênh chỉ có nút lọc khi có đơn: thêm một đơn TikTok 2 cái cho T1 (Shopee của T1 là 30 cái).
    await voiDb((db) =>
      db.order.create({
        data: {
          pancakeId: `${DAU}-DON-T1-TT`, code: `${DAU}-T1-TT`, channelId: "tiktok", status: "COMPLETED",
          orderedAt: new Date(Date.now() - 3 * 86_400_000), itemsTotal: 300_000, syncedAt: new Date(),
          items: { create: { variantId: idMa.T1, sku: sku("T1"), productName: `${DAU} Áo sắp hết`, quantity: 2, unitPrice: 150_000 } },
        },
      }),
    );
    try {
      await page.goto(`/san-pham?xem=ma&range=30d&q=${DAU}`);
      await expect(dongMa(page)).toHaveCount(MOI_MA.length);
      const tha = await giuServer(page, (p) => p.get("kenh") === "tiktok");
      await page.getByRole("group", { name: "Chọn kênh" }).getByRole("button", { name: "TikTok Shop" }).click();
      await page.getByLabel("Tìm theo tên sản phẩm hoặc mã SKU").fill(sku("T1"));
      await page.waitForTimeout(600);
      tha();
      await expect(dongMa(page)).toHaveCount(1);
      await expect(page.locator("[data-tong]")).toContainText(/Đã bán\s*2(?!\d)/);
    } finally {
      await voiDb((db) => db.order.deleteMany({ where: { pancakeId: `${DAU}-DON-T1-TT` } }));
    }
  });

  test("tìm đúng một SKU rồi về Sản phẩm: ra bảng một sản phẩm, ngăn kéo không tự bật", async ({ page }) => {
    await dangNhap(page);
    await page.goto(`/san-pham?xem=ma&q=${sku("T1")}`);
    await expect(dongMa(page)).toHaveCount(1);
    await nutCachXem(page, "Sản phẩm").click();
    await expect.poll(() => thamSo(page)).toEqual({ q: sku("T1") });
    await expect(page.locator("[data-sp]")).toHaveCount(1);
    await expect(page.locator(KHUNG)).toBeHidden();
  });

  test("sang Đơn hàng rồi Lùi: bộ lọc tình trạng và ô tìm còn nguyên cả trên URL lẫn trong bảng", async ({ page }) => {
    await dangNhap(page);
    await page.goto(`/san-pham?xem=ma&q=${DAU}`);
    await expect(dongMa(page)).toHaveCount(MOI_MA.length);
    await chip(page, "Dưới ngưỡng").click();
    await expect(dongMa(page)).toHaveCount(4);
    await page.getByRole("link", { name: "Đơn hàng" }).first().click();
    await expect(page).toHaveURL(/\/don-hang/);
    await page.goBack();
    await expect(chip(page, "Dưới ngưỡng")).toHaveAttribute("aria-pressed", "true");
    await expect(dongMa(page)).toHaveCount(4);
    expect(thamSo(page)).toEqual({ q: DAU, xem: "ma", loc: "duoi-nguong" });
  });
});

test.describe("bấm một dòng cỡ/màu", () => {
  for (const [rong, cao] of [
    [1280, 600],
    [390, 600],
  ] as const) {
    test(`${rong}px: ngăn kéo của sản phẩm mở ra và cuộn tới đúng mã đã bấm`, async ({ page }) => {
      await page.setViewportSize({ width: rong, height: cao });
      await dangNhap(page);
      await page.goto(`/san-pham?xem=ma&q=${DAU}`);
      await page.getByRole("button", { name: `Mở chi tiết: ${DAU} Đầm nhiều cỡ, Cỡ 16` }).click();
      const khung = page.locator(KHUNG);
      await expect(khung.locator(`[data-ma="${idMa.N16}"]`)).toBeInViewport();
      await expect(khung.locator(`[data-ma="${idMa.N01}"]`)).not.toBeInViewport();
    });
  }
});

test.describe("lưu ngưỡng khi đang lọc 'Dưới ngưỡng'", () => {
  const datLaiNguong = () => voiDb((db) => db.variant.updateMany({ where: { id: { in: [idMa.T1, idMa.T2] } }, data: { lowStockThreshold: NGUONG } }));
  test.afterEach(datLaiNguong);

  async function luuNguong0(page: Page, khoa: string): Promise<void> {
    await page.locator(KHUNG).getByLabel(`Ngưỡng cảnh báo mã ${sku(khoa)}`).fill("0");
    await page.locator("[data-nut-luu]").click();
    await expect(page.locator("[data-thanh-day]")).toBeHidden();
  }

  test("mã rời bảng, ngăn kéo vẫn mở, nút sản phẩm trước/sau vẫn đi được", async ({ page }) => {
    const loi: string[] = [];
    page.on("pageerror", (e) => loi.push(e.message));
    await page.setViewportSize({ width: 1280, height: 800 });
    await dangNhap(page);
    await page.goto(`/san-pham?xem=ma&loc=duoi-nguong&q=${DAU}`);
    await expect(dongMa(page)).toHaveCount(4);

    await page.getByRole("button", { name: `Mở chi tiết: ${DAU} Áo sắp hết, Đỏ` }).click();
    const khung = page.locator(KHUNG);
    await luuNguong0(page, "T1");
    await expect(page.locator(`[data-dong-ma="${idMa.T1}"]`)).toHaveCount(0);
    await expect(dongMa(page)).toHaveCount(3);
    await expect(khung.locator(`[data-ma="${idMa.T1}"]`)).toBeVisible();

    // Áo vẫn còn một mã trong tập lọc (T2) và nay đứng sau Quần: lùi một sản phẩm rồi tiến lại.
    await khung.getByRole("button", { name: "Sản phẩm trước trong bảng" }).click();
    await expect(khung.getByRole("heading", { name: `${DAU} Quần hết` })).toBeVisible();
    await khung.getByRole("button", { name: "Sản phẩm sau trong bảng" }).click();
    await expect(khung.getByRole("heading", { name: `${DAU} Áo sắp hết` })).toBeVisible();
    expect(loi).toEqual([]);
  });

  test("sản phẩm rời hẳn tập lọc: bảng trống, ngăn kéo vẫn mở và đóng được", async ({ page }) => {
    const loi: string[] = [];
    page.on("pageerror", (e) => loi.push(e.message));
    await page.setViewportSize({ width: 1280, height: 800 });
    await dangNhap(page);
    await page.goto(`/san-pham?xem=ma&loc=duoi-nguong&q=${sku("T2")}`);
    await expect(dongMa(page)).toHaveCount(1);

    await page.getByRole("button", { name: `Mở chi tiết: ${DAU} Áo sắp hết, Xanh` }).click();
    const khung = page.locator(KHUNG);
    await luuNguong0(page, "T2");
    await expect(page.getByText("Không có mã nào khớp bộ lọc.")).toBeVisible();
    await expect(khung.getByRole("heading", { name: `${DAU} Áo sắp hết` })).toBeVisible();
    await expect(khung.getByRole("button", { name: "Sản phẩm trước trong bảng" })).toBeDisabled();
    await expect(khung.getByRole("button", { name: "Sản phẩm sau trong bảng" })).toBeDisabled();
    await khung.getByRole("button", { name: "Đóng", exact: true }).click();
    await expect(khung).toBeHidden();
    expect(loi).toEqual([]);
  });
});

test.describe("người thiếu quyền giá vốn", () => {
  /** Giá vốn từng mã + giá trị tồn từng mã, ở cả dạng thô lẫn dạng tiền. */
  const chuoiCam = () =>
    MOI_MA.flatMap((m) => [m.giaVon, m.ton * m.giaVon])
      .filter((n) => n > 0)
      .flatMap((n) => [String(n), formatVnd(n).replace(/\s*₫$/, "")]);
  const URL_KIEM = [`/san-pham?xem=ma&q=${DAU}`, `/san-pham?xem=ma&q=${DAU}&xep=gt.giam`, `/san-pham?xem=ma&q=${DAU}&loc=duoi-nguong&xep=von.giam`];

  test("HTML và RSC không chứa giá vốn hay giá trị tồn; chủ shop thì có", async ({ page }) => {
    await dangNhapVoi(page, EMAIL_CHE, MAT_KHAU);
    for (const url of URL_KIEM) {
      for (const [ten, headers, duongDan] of [
        ["HTML", undefined, url],
        ["RSC", { RSC: "1" }, `${url}&_rsc`],
      ] as const) {
        const res = await page.request.get(duongDan, { maxRedirects: 0, headers });
        expect(res.status(), `${ten} ${url}`).toBe(200);
        const noiDung = await res.text();
        expect(noiDung, `${ten} ${url} phải có dòng mã`).toContain(sku("H1"));
        for (const c of chuoiCam()) expect(noiDung.includes(c), `${ten} ${url} lộ "${c}"`).toBe(false);
        expect(/\\?"(giaVon|giaTriTon|costPrice)\\?"\s*:/.test(noiDung), `${ten} ${url} lộ khoá giá vốn`).toBe(false);
      }
    }

    // Đối chứng: cùng địa chỉ, phiên chủ shop (context riêng) phải thấy giá vốn.
    const ctx = await page.context().browser()!.newContext({ baseURL: "http://localhost:3000" });
    try {
      const chu = await ctx.newPage();
      await dangNhap(chu);
      const html = await (await chu.request.get(URL_KIEM[0], { maxRedirects: 0 })).text();
      expect(chuoiCam().some((c) => html.includes(c)), "chủ shop phải thấy giá vốn").toBe(true);
    } finally {
      await ctx.close();
    }
  });

  test("gõ tay xep=gt.giam: thứ tự y như mặc định, bảng không có cột giá vốn/giá trị tồn", async ({ page, browser, baseURL }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await dangNhapVoi(page, EMAIL_CHE, MAT_KHAU);
    await page.goto(`/san-pham?xem=ma&q=${DAU}`);
    await expect(dongMa(page)).toHaveCount(MOI_MA.length);
    const macDinh = await skuDangHien(page);

    await page.goto(`/san-pham?xem=ma&q=${DAU}&xep=gt.giam`);
    await expect(dongMa(page)).toHaveCount(MOI_MA.length);
    expect(await skuDangHien(page)).toEqual(macDinh);
    const sapXep = page.getByRole("group", { name: "Sắp xếp bảng" });
    await expect(sapXep.getByRole("button", { name: "Tồn", exact: true })).toBeVisible();
    await expect(sapXep.getByRole("button", { name: /Giá vốn|Giá trị tồn/ })).toHaveCount(0);
    await expect(dongMa(page).filter({ hasText: /Giá vốn|Giá trị tồn/ })).toHaveCount(0);

    // Đối chứng: chủ shop mở đúng địa chỉ đó thì thứ tự đổi theo giá trị tồn.
    const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
    try {
      const chu = await ctx.newPage();
      await dangNhap(chu);
      await chu.goto(`/san-pham?xem=ma&q=${DAU}&xep=gt.giam`);
      await expect(dongMa(chu)).toHaveCount(MOI_MA.length);
      expect((await skuDangHien(chu))[0]).toBe("N16");
    } finally {
      await ctx.close();
    }
  });
});

test.describe("bề rộng màn hình", () => {
  for (const rong of [360, 390, 768, 1024, 1280, 1440]) {
    test(`${rong}px: cách xem từng cỡ/màu không cuộn ngang${rong < 768 ? ", nút chạm cao ≥ 44" : ""}`, async ({ page }) => {
      await page.setViewportSize({ width: rong, height: 844 });
      await dangNhap(page);
      await page.goto(`/san-pham?xem=ma&q=${DAU}`);
      await expect(dongMa(page)).toHaveCount(MOI_MA.length);
      const tran = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(tran).toBeLessThanOrEqual(0);
      if (rong >= 768) return;
      for (const nut of [nutCachXem(page, "Sản phẩm"), nutCachXem(page, "Từng cỡ/màu"), chip(page, "Dưới ngưỡng"), chip(page, "Hết hàng")]) {
        expect((await nut.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
    });
  }
});

test.describe("xuất Excel từng cỡ/màu theo quyền", () => {
  const URL_XUAT = `/api/export/san-pham?xem=ma&q=${DAU}`;
  const COT_GIA_VON = ["Giá vốn", "Giá trị tồn"];

  async function docTungMa(noiDung: Buffer) {
    const wb = XLSX.read(noiDung, { type: "buffer" });
    expect(wb.SheetNames).toEqual(["Tung ma", "Thong tin"]);
    const bang = wb.Sheets["Tung ma"];
    return {
      header: XLSX.utils.sheet_to_json<string[]>(bang, { header: 1 })[0] as string[],
      rows: XLSX.utils.sheet_to_json<Record<string, string | number>>(bang),
    };
  }

  test("Kho: 403 khi chưa có xuất dữ liệu; chủ shop bật quyền ⇒ 200, không cột giá vốn; chủ shop có giá vốn", async ({ page, browser, baseURL }) => {
    // Hai phiên độc lập: chủ shop ở `page`, nhân sự kho ở context riêng (cookie không lẫn).
    const ctxKho = await browser.newContext({ baseURL });
    try {
      const trangKho = await ctxKho.newPage();
      await dangNhapVoi(trangKho, EMAIL_KHO, MAT_KHAU);

      const tuChoi = await trangKho.request.get(URL_XUAT);
      expect(tuChoi.status(), "mẫu Kho chưa có xuất dữ liệu").toBe(403);
      expect(await tuChoi.text()).not.toContain(sku("H1"));

      // Chủ shop thêm quyền "Xuất dữ liệu ra file" bằng giao diện /quan-tri.
      await dangNhap(page);
      await page.goto("/quan-tri");
      await page.getByRole("button", { name: `Thao tác với ${EMAIL_KHO}` }).click();
      await page.getByRole("menuitem", { name: "Sửa quyền" }).click();
      const hopThoai = page.getByRole("dialog");
      const oXuat = hopThoai.getByRole("checkbox", { name: "Xuất dữ liệu ra file" });
      await expect(oXuat).not.toBeChecked();
      await oXuat.click();
      await hopThoai.getByRole("button", { name: "Lưu quyền" }).click();
      await expect(page.getByText("Đã lưu quyền.")).toBeVisible();

      // Nhân sự kho (cùng phiên, không đăng nhập lại): đọc quyền mới ⇒ 200, không cột/số giá vốn.
      const duoc = await trangKho.request.get(URL_XUAT);
      expect(duoc.status(), "có xuất dữ liệu nhưng không giá vốn").toBe(200);
      const kho = await docTungMa(await duoc.body());
      expect(kho.rows).toHaveLength(MOI_MA.length); // có dòng dữ liệu thật, không phải file rỗng
      for (const cot of COT_GIA_VON) expect(kho.header).not.toContain(cot);
      const moiO = new Set(kho.rows.flatMap((d) => Object.values(d)).map(String));
      for (const m of MOI_MA) {
        expect(moiO.has(String(m.giaVon)), `lộ giá vốn ${m.khoa}`).toBe(false);
        if (m.ton > 0) expect(moiO.has(String(m.ton * m.giaVon)), `lộ giá trị tồn ${m.khoa}`).toBe(false);
      }
    } finally {
      await ctxKho.close();
    }

    // Đối chứng: chủ shop có giá vốn ⇒ thêm 2 cột và đúng số.
    const chu = await page.request.get(URL_XUAT);
    expect(chu.status()).toBe(200);
    const f = await docTungMa(await chu.body());
    expect(f.header.slice(-2)).toEqual(COT_GIA_VON);
    expect(f.rows.find((d) => d.SKU === sku("T1"))).toMatchObject({ "Giá vốn": 2_221_019, "Giá trị tồn": 3 * 2_221_019 });
  });
});
