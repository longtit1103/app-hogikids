import * as XLSX from "xlsx";

import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import { formatVnd } from "../../src/lib/format";

import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import { DAU, SAN_PHAM, donDuLieuSanPhamMoi, kyQuery, seedSanPhamMoi, soSanPham, type KetQuaSeedSanPhamMoi } from "./du-lieu-san-pham-moi-e2e";
import { testPrisma } from "./ingest-raw";
import { taoTaiKhoanStaff } from "./tao-tai-khoan-staff";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * Trang Sản phẩm mới — SỐ ĐỎ thanh bên, QUYỀN và XUẤT EXCEL.
 *
 * - Người thiếu `gia-von-loi-nhuan:xem` (vai nhân viên) nhận HTML, luồng RSC, JSON chi tiết và Excel KHÔNG chứa giá vốn, lãi
 *   suy ra từ giá vốn, giá trị tồn, trong khi CHỦ SHOP thì có — phép kiểm đối chứng để "không chứa" không xanh vì số chưa từng vẽ.
 *   Các số giá vốn của seed đều lẻ và ≥ 5 chữ số nên không trùng ngẫu nhiên với chuỗi khác trong trang.
 * - Chỉ có `san-pham:xem` vẫn thấy tồn, còn bán được, thẻ việc về kho; có thêm `san-pham:sua` thì sửa được ngưỡng nhưng không có ô giá vốn.
 * - Số đỏ cạnh "Sản phẩm" ở thanh bên == số trên thẻ việc "Đã bán mà chưa có giá vốn" cùng kỳ; đổi kỳ thì cả hai đổi; thiếu quyền giá vốn thì không có số đỏ.
 * - Excel xuất đúng TẬP đang lọc (mọi trang) theo đúng thứ tự sắp xếp; thiếu quyền giá vốn thì không có cột giá vốn/lãi/biên/giá trị tồn
 *   ở cả sheet sản phẩm lẫn sheet từng mã.
 */

const MAT_KHAU = "Staff-Password-123!";
const EMAIL_CHE = "staff-spm-che@hogikids.test"; // xem + xuất, KHÔNG giá vốn
const EMAIL_NGUONG = "staff-spm-nguong@hogikids.test"; // xem + sửa, KHÔNG giá vốn
const EMAIL_CHI_XEM = "staff-spm-chi-xem@hogikids.test"; // chỉ san-pham:xem

let ids: KetQuaSeedSanPhamMoi;
const ky = () => kyQuery();
const LOC = `q=${DAU}`;
const nbsp = (t: string) => t.replace(/[\u00A0\u202F]/g, " ");

test.beforeAll(async () => {
  const db = testPrisma();
  try {
    ids = await seedSanPhamMoi(db);
    await taoTaiKhoanStaff(db, { email: EMAIL_CHE, matKhau: MAT_KHAU, quyen: ["tong-quan:xem", "san-pham:xem", "xuat-du-lieu"] });
    await taoTaiKhoanStaff(db, { email: EMAIL_NGUONG, matKhau: MAT_KHAU, quyen: ["tong-quan:xem", "san-pham:xem", "san-pham:sua"] });
    await taoTaiKhoanStaff(db, { email: EMAIL_CHI_XEM, matKhau: MAT_KHAU, quyen: ["san-pham:xem"] });
  } finally {
    await db.$disconnect();
  }
});
test.afterAll(async () => {
  const db = testPrisma();
  try {
    await donDuLieuSanPhamMoi(db);
    await db.user.deleteMany({ where: { email: { in: [EMAIL_CHE, EMAIL_NGUONG, EMAIL_CHI_XEM] } } });
  } finally {
    await db.$disconnect();
  }
});

/** Mọi chuỗi mà người không có quyền giá vốn TUYỆT ĐỐI không được thấy: giá vốn từng mã, lãi suy ra, giá trị tồn của từng sản phẩm. */
function chuoiCam(): string[] {
  const so = new Set<number>();
  for (const sp of SAN_PHAM) {
    for (const m of sp.ma) if (m.giaVon > 0) so.add(m.giaVon);
    const s = soSanPham().find((x) => x.khoa === sp.khoa)!;
    if (s.lai !== null) so.add(Math.abs(s.lai));
    so.add(s.giaVonKy);
    const giaTriTon = sp.ma.reduce((t, m) => t + m.ton * m.giaVon, 0);
    if (giaTriTon > 0) so.add(giaTriTon);
    // Cách xem từng cỡ/màu và sheet `Tung ma` cộng giá trị tồn theo TỪNG MÃ.
    for (const m of sp.ma) if (m.ton * m.giaVon > 0) so.add(m.ton * m.giaVon);
  }
  // Số TRÙNG một số được phép hiện (doanh thu, giá bán, tổng) thì không dùng làm dấu dò: vd lãi của Khăn (giá vốn 0) == doanh thu của nó.
  const duocHien = new Set<number>([soSanPham().reduce((t, x) => t + x.doanhThu, 0)]);
  for (const x of soSanPham()) duocHien.add(x.doanhThu);
  for (const sp of SAN_PHAM) for (const m of sp.ma) duocHien.add(m.giaBan);
  const ra: string[] = [];
  for (const n of so) {
    if (duocHien.has(n)) continue;
    if (n < 10_000) continue; // số quá ngắn dễ trùng ngẫu nhiên với chuỗi khác trong trang
    ra.push(String(n), formatVnd(n).replace(/ ₫$/, ""));
  }
  return ra;
}
const CHUA_SO = (chuoi: string, so: string) => new RegExp(`(?<![\\d.])${so.replace(/\./g, "\\.")}(?![\\d.])`).test(chuoi);
const KHOA_JSON_GIA_VON = /\\?"(costPrice|giaVon[A-Za-z]*|lai[A-Za-z]*|bien[A-Za-z]*|giaTriTon[A-Za-z]*)\\?"\s*:/;

function khongLo(noiDung: string, ten: string): void {
  for (const c of chuoiCam()) expect(CHUA_SO(noiDung, c), `${ten} lộ số "${c}"`).toBe(false);
  expect(KHOA_JSON_GIA_VON.test(noiDung), `${ten} lộ khoá giá vốn/lãi`).toBe(false);
}

async function layHtmlVaRsc(page: Page, url: string): Promise<{ ten: string; noiDung: string }[]> {
  const ra: { ten: string; noiDung: string }[] = [];
  for (const [ten, headers, duongDan] of [
    ["HTML", undefined, url],
    ["RSC", { RSC: "1" }, `${url}${url.includes("?") ? "&" : "?"}_rsc`],
  ] as const) {
    const res = await page.request.get(duongDan, { maxRedirects: 0, headers });
    expect(res.status(), `${ten} ${url}`).toBe(200);
    const noiDung = await res.text();
    expect(noiDung.length).toBeGreaterThan(500);
    ra.push({ ten, noiDung });
  }
  return ra;
}

test.describe("người thiếu quyền giá vốn (nhân viên)", () => {
  test("HTML + RSC của danh sách và của ngăn kéo (?sp=) không chứa giá vốn, lãi suy ra, giá trị tồn; chủ shop thì CÓ", async ({ page }) => {
    // Đối chứng trước: chủ shop thấy chính những số đó.
    await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
    const chu = await layHtmlVaRsc(page, `/san-pham?${ky()}&${LOC}`);
    const coSoGiaVon = chu.some(({ noiDung }) => chuoiCam().some((c) => CHUA_SO(noiDung, c)));
    expect(coSoGiaVon, "đối chứng: chủ shop phải thấy số giá vốn/lãi trong HTML hoặc RSC").toBe(true);
    expect(chu.some(({ noiDung }) => KHOA_JSON_GIA_VON.test(noiDung)), "đối chứng: payload của chủ shop có khoá giá vốn").toBe(true);

    const nv = await page.context().browser()!.newContext({ baseURL: "http://localhost:3000" });
    const trangNv = await nv.newPage();
    try {
      await dangNhapVoi(trangNv, EMAIL_CHE, MAT_KHAU);
      for (const url of [`/san-pham?${ky()}&${LOC}`, `/san-pham?${ky()}&${LOC}&xem=ma`, `/san-pham?${ky()}&${LOC}&sp=${ids.idSanPham.ao}`]) {
        for (const { ten, noiDung } of await layHtmlVaRsc(trangNv, url)) {
          expect(noiDung, `${ten} ${url} phải có dữ liệu sản phẩm`).toContain(`${DAU} Áo bán chạy`);
          khongLo(noiDung, `${ten} ${url}`);
        }
      }
    } finally {
      await nv.close();
    }
  });

  test("DOM của nhân viên: không có cột lãi/vốn, không thẻ lãi/giá trị tồn, không nhóm việc giá vốn, không data-* mang số giá vốn; vẫn có tồn + còn bán được", async ({ page }) => {
    await dangNhapVoi(page, EMAIL_CHE, MAT_KHAU);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/san-pham?${ky()}&${LOC}`);
    await expect(page.locator("[data-sp]").first()).toBeVisible();
    await expect(page.locator('[data-o="lai"], [data-o="von"]')).toHaveCount(0);
    for (const t of ["lai", "gia-tri-ton"]) await expect(page.locator(`[data-the="${t}"]`)).toHaveCount(0);
    for (const v of ["daBanThieuGiaVon", "lechPancake"]) await expect(page.locator(`[data-viec="${v}"]`)).toHaveCount(0);
    await expect(page.locator('[data-viec="sapHet"]')).toBeVisible();
    await expect(page.locator('[data-viec="tonDong"]')).toBeVisible();
    await expect(page.locator('[data-the="tong-ton"]')).toBeVisible();
    await expect(page.getByRole("group", { name: "Lọc theo tình trạng" }).getByRole("button", { name: /^(Chưa có giá vốn|Bán lỗ)/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Lãi trước phí sàn và voucher/ })).toHaveCount(0);

    // Không thuộc tính data-* nào trên trang mang số giá vốn / lãi.
    const giaTriData = await page.evaluate(() =>
      [...document.querySelectorAll("*")].flatMap((e) => [...e.attributes].filter((a) => a.name.startsWith("data-")).map((a) => a.value)),
    );
    for (const c of chuoiCam()) expect(giaTriData.some((v) => CHUA_SO(v, c)), `data-* lộ "${c}"`).toBe(false);

    const ao = soSanPham().find((s) => s.khoa === "ao")!;
    expect(nbsp(await page.locator(`[data-sp="${ids.idSanPham.ao}"] [data-o="ton"]`).innerText())).toContain(String(ao.ton));
    expect(nbsp(await page.locator(`[data-sp="${ids.idSanPham.quan}"] [data-o="con"]`).innerText())).toMatch(/≈ 3 ngày/);
  });

  test("JSON chi tiết của ngăn kéo: nhân viên không có giá vốn/lãi; chủ shop có; Điền nhanh bị từ chối", async ({ page }) => {
    await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
    const chu = await page.request.get(`/api/san-pham/chi-tiet?sp=${ids.idSanPham.ao}&${ky()}`, { maxRedirects: 0 });
    expect(chu.status()).toBe(200);
    const chuText = await chu.text();
    expect(chuoiCam().some((c) => CHUA_SO(chuText, c)) || KHOA_JSON_GIA_VON.test(chuText), "đối chứng: chi tiết của chủ shop có giá vốn").toBe(true);

    const nv = await page.context().browser()!.newContext({ baseURL: "http://localhost:3000" });
    const trangNv = await nv.newPage();
    try {
      await dangNhapVoi(trangNv, EMAIL_CHE, MAT_KHAU);
      const r = await trangNv.request.get(`/api/san-pham/chi-tiet?sp=${ids.idSanPham.ao}&${ky()}`, { maxRedirects: 0 });
      expect(r.status()).toBe(200);
      const t = await r.text();
      expect(t).toContain(`${DAU}-A1`);
      khongLo(t, "JSON chi tiết");
      expect((await trangNv.request.get("/api/san-pham/dien-nhanh", { maxRedirects: 0 })).status()).toBe(403);
    } finally {
      await nv.close();
    }
  });

  test("chỉ có san-pham:xem: vẫn thấy tồn, còn bán được và thẻ việc kho (số tồn đi theo quyền xem Sản phẩm)", async ({ page }) => {
    await dangNhapVoi(page, EMAIL_CHI_XEM, MAT_KHAU);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/san-pham?${ky()}&${LOC}`);
    await expect(page.locator("[data-sp]").first()).toBeVisible();
    const quan = soSanPham().find((s) => s.khoa === "quan")!;
    expect(nbsp(await page.locator(`[data-sp="${ids.idSanPham.quan}"] [data-o="ton"]`).innerText())).toContain(String(quan.ton));
    expect(nbsp(await page.locator(`[data-sp="${ids.idSanPham.quan}"] [data-o="con"]`).innerText())).toMatch(/≈ 3 ngày/);
    await expect(page.locator('[data-viec="sapHet"]')).toBeVisible();
    await expect(page.locator('[data-viec="tonDong"]')).toBeVisible();
    await expect(page.locator('[data-the="tong-ton"]')).toBeVisible();
    // Không có quyền xuất ⇒ không có nút, và route từ chối.
    await expect(page.getByRole("link", { name: "Xuất Excel" })).toHaveCount(0);
    expect((await page.request.get(`/api/export/san-pham?${ky()}&${LOC}`, { maxRedirects: 0 })).status()).toBe(403);
  });
});

test.describe("ngưỡng cảnh báo khi có san-pham:sua mà không có quyền giá vốn", () => {
  test("ngăn kéo có ô ngưỡng sửa được, KHÔNG có ô giá vốn; Lưu ngưỡng ghi vào DB", async ({ page }) => {
    await dangNhapVoi(page, EMAIL_NGUONG, MAT_KHAU);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/san-pham?${ky()}&sp=${ids.idSanPham.quan}`);
    const khung = page.getByRole("dialog", { name: "Chi tiết sản phẩm" });
    const o = khung.getByLabel(`Ngưỡng cảnh báo mã ${DAU}-B1`);
    await expect(o).toBeVisible();
    await expect(khung.locator('[aria-label^="Giá vốn mã"]')).toHaveCount(0);
    await o.fill("9");
    await page.locator("[data-nut-luu]").click();
    await expect(page.locator("[data-thanh-day]")).toBeHidden();

    const db = testPrisma();
    try {
      const v = await db.variant.findUniqueOrThrow({ where: { id: ids.idMa.B1 }, select: { lowStockThreshold: true, costPrice: true } });
      expect(v.lowStockThreshold).toBe(9);
      expect(v.costPrice).toBe(60_013); // không đụng giá vốn
      await db.variant.update({ where: { id: ids.idMa.B1 }, data: { lowStockThreshold: null } });
    } finally {
      await db.$disconnect();
    }
  });
});

// ───────────────────────── số đỏ thanh bên ↔ thẻ việc ─────────────────────────
async function soDoThanhBen(page: Page): Promise<number> {
  const lienKet = page.locator("aside").getByRole("link", { name: /^Sản phẩm/ });
  const huyHieu = lienKet.locator("span.rounded-full");
  return (await huyHieu.count()) === 0 ? 0 : Number((await huyHieu.first().innerText()).replace(/\D/g, ""));
}
async function soTheViec(page: Page): Promise<number> {
  const nhan = (await page.locator('[data-viec="daBanThieuGiaVon"] button[aria-pressed]').getAttribute("aria-label")) ?? "";
  const m = /: (?:(\d[\d.]*) mã|không có)\./.exec(nhan);
  expect(m, `nhãn thẻ việc: ${nhan}`).not.toBeNull();
  return m![1] ? Number(m![1].replace(/\./g, "")) : 0;
}
async function chonPreset(page: Page, nhan: string): Promise<void> {
  const nhom = page.getByRole("group", { name: "Chọn khoảng thời gian" }).filter({ visible: true });
  await nhom.getByRole("button", { name: nhan, exact: true }).click();
  await expect(nhom.locator("button[class*='bg-surface-card']")).toHaveText(nhan);
}

test.describe("số đỏ cạnh 'Sản phẩm' ở thanh bên", () => {
  test("== số trên thẻ việc 'Đã bán mà chưa có giá vốn' cùng kỳ; đổi kỳ thì cả hai đổi cùng nhau", async ({ page }) => {
    await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/san-pham");
    await expect(page.locator('[data-viec="daBanThieuGiaVon"]')).toBeVisible();

    const doc = async () => {
      await page.goto("/san-pham");
      await expect(page.locator('[data-viec="daBanThieuGiaVon"]')).toBeVisible();
      return { bar: await soDoThanhBen(page), the: await soTheViec(page) };
    };
    await chonPreset(page, "30 ngày");
    const k30 = await doc();
    expect(k30.bar, "30 ngày: số đỏ == thẻ").toBe(k30.the);
    await chonPreset(page, "7 ngày");
    const k7 = await doc();
    expect(k7.bar, "7 ngày: số đỏ == thẻ").toBe(k7.the);
    // Khăn: C1 bán trong 7 ngày gần nhất, C2 chỉ bán ở 12 ngày trước ⇒ 30 ngày nhiều hơn 7 ngày ít nhất 1 mã.
    expect(k30.the).toBeGreaterThan(k7.the);
    expect(k30.bar).toBeGreaterThan(k7.bar);
  });

  test("không có quyền giá vốn ⇒ không có số đỏ", async ({ page }) => {
    await dangNhapVoi(page, EMAIL_CHE, MAT_KHAU);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/san-pham");
    await expect(page.locator("[data-sp]").first()).toBeVisible();
    await expect(page.locator("aside").getByRole("link", { name: /^Sản phẩm/ })).toBeVisible();
    expect(await soDoThanhBen(page)).toBe(0);
    await expect(page.locator('[data-viec="daBanThieuGiaVon"]')).toHaveCount(0);
  });
});

// ───────────────────────── xuất Excel ─────────────────────────
type Dong = Record<string, string | number>;
type Bang = { header: string[]; rows: Dong[] };
const docSheet = (sheet: XLSX.WorkSheet): Bang => ({
  header: (XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1 })[0] ?? []) as string[],
  rows: XLSX.utils.sheet_to_json<Dong>(sheet),
});

async function taiXlsx(page: Page, url: string): Promise<XLSX.WorkBook> {
  const res = await page.request.get(url, { maxRedirects: 0 });
  expect(res.status(), url).toBe(200);
  expect(res.headers()["content-type"]).toContain("spreadsheetml");
  return XLSX.read(await res.body(), { type: "buffer" });
}

/** File của cách xem Sản phẩm: bảng sản phẩm, bảng từng mã của chính các sản phẩm đó, trang thông tin. */
async function docXlsx(page: Page, url: string): Promise<Bang & { ma: Bang; thongTin: string }> {
  const wb = await taiXlsx(page, url);
  expect(wb.SheetNames).toEqual(["San pham", "Tung ma", "Thong tin"]);
  return { ...docSheet(wb.Sheets["San pham"]), ma: docSheet(wb.Sheets["Tung ma"]), thongTin: XLSX.utils.sheet_to_csv(wb.Sheets["Thong tin"]) };
}

/** SKU của file cách xem từng cỡ/màu, theo đúng thứ tự dòng. */
async function skuXlsxTungMa(page: Page, url: string): Promise<string[]> {
  const wb = await taiXlsx(page, url);
  expect(wb.SheetNames).toEqual(["Tung ma", "Thong tin"]);
  return docSheet(wb.Sheets["Tung ma"]).rows.map((d) => String(d.SKU));
}

const SKU_SEED = SAN_PHAM.flatMap((sp) => sp.ma.map((m) => m.sku)).sort();

test.describe("xuất Excel", () => {
  test("chủ shop: đúng tập đang lọc + đúng thứ tự sắp xếp + đúng số; có cột giá vốn/lãi/biên/giá trị tồn", async ({ page }) => {
    await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
    // Lọc kênh shopee, sắp theo đã bán giảm dần: chỉ sản phẩm có bán ở shopee, theo thứ tự đã bán.
    const shopee = soSanPham("shopee").filter((s) => s.daBan > 0).sort((a, b) => b.daBan - a.daBan || a.ten.localeCompare(b.ten, "vi"));
    const day = await docXlsx(page, `/api/export/san-pham?${ky()}&${LOC}&kenh=shopee&xep=daBan.giam`);
    expect(day.header).toEqual(expect.arrayContaining(["Giá vốn kỳ này", "Lãi trước phí sàn và voucher", "Biên lãi (%)", "Giá trị tồn"]));
    expect(day.rows.map((d) => d["Sản phẩm"])).toEqual(
      soSanPham("shopee").sort((a, b) => b.daBan - a.daBan || a.ten.localeCompare(b.ten, "vi")).map((s) => s.ten),
    );
    for (const s of shopee) {
      const d = day.rows.find((x) => x["Sản phẩm"] === s.ten)!;
      expect(d["Đã bán"], `đã bán ${s.khoa}`).toBe(s.daBan);
      expect(d["Doanh thu"], `doanh thu ${s.khoa}`).toBe(s.doanhThu);
    }
    // Sản phẩm CHƯA bán ở shopee vẫn có trong file (tồn kho là của mọi kênh) với đã bán 0.
    expect(day.rows.find((x) => x["Sản phẩm"] === `${DAU} Mũ hết tồn không bán`)!["Đã bán"]).toBe(0);
    expect(day.thongTin).toContain("Shopee");
    // Sheet từng mã: đủ mọi mã của các sản phẩm trong file, đi theo thứ tự sản phẩm, có giá vốn.
    expect(day.ma.header).toEqual(expect.arrayContaining(["SKU", "Sản phẩm", "Cỡ/màu", "Giá vốn", "Giá trị tồn"]));
    expect(day.ma.rows.map((d) => String(d.SKU)).sort()).toEqual(SKU_SEED);
    expect([...new Set(day.ma.rows.map((d) => d["Sản phẩm"]))]).toEqual(day.rows.map((d) => d["Sản phẩm"]));
    expect(day.ma.rows.find((d) => d.SKU === `${DAU}-A1`)).toMatchObject({ "Giá vốn": 80_011, "Giá trị tồn": 120 * 80_011 });

    // Lọc nhãn: chỉ sản phẩm "Chưa có giá vốn"; lãi bỏ trống + ghi chú vì chưa đủ giá vốn.
    const khan = await docXlsx(page, `/api/export/san-pham?${ky()}&${LOC}&loc=chua-co-gia-von`);
    expect(khan.rows.map((d) => d["Sản phẩm"])).toEqual([`${DAU} Khăn chưa có giá vốn`]);
    expect(khan.rows[0]["Lãi trước phí sàn và voucher"]).toBeUndefined();
    expect(String(khan.rows[0]["Ghi chú giá vốn"])).toContain("Lãi chưa đủ giá vốn");

    // Số đủ giá vốn: Áo — lãi và giá trị tồn khớp tính độc lập.
    const ao = soSanPham().find((s) => s.khoa === "ao")!;
    const tatCa = await docXlsx(page, `/api/export/san-pham?${ky()}&${LOC}`);
    const dAo = tatCa.rows.find((x) => x["Sản phẩm"] === `${DAU} Áo bán chạy`)!;
    expect(dAo["Lãi trước phí sàn và voucher"]).toBe(ao.lai);
    expect(dAo["Giá vốn kỳ này"]).toBe(ao.giaVonKy);
    expect(dAo["Giá trị tồn"]).toBe(120 * 80_011 + 80 * 90_017);
    expect(tatCa.rows).toHaveLength(SAN_PHAM.length);
  });

  test("nhân viên có quyền xuất: file KHÔNG có cột giá vốn/lãi/biên/giá trị tồn và không chứa số suy ra từ giá vốn; lọc/sắp theo lãi bị bỏ", async ({ page }) => {
    await dangNhapVoi(page, EMAIL_CHE, MAT_KHAU);
    const f = await docXlsx(page, `/api/export/san-pham?${ky()}&${LOC}`);
    expect(f.header).toEqual(expect.arrayContaining(["Sản phẩm", "Đã bán", "Doanh thu", "Tồn"]));
    for (const cot of ["Giá vốn kỳ này", "Lãi trước phí sàn và voucher", "Biên lãi (%)", "Giá trị tồn", "Ghi chú giá vốn"]) {
      expect(f.header, `không được có cột ${cot}`).not.toContain(cot);
    }
    expect(f.rows).toHaveLength(SAN_PHAM.length);
    expect(f.ma.header).toEqual(expect.arrayContaining(["SKU", "Sản phẩm", "Cỡ/màu", "Tồn", "Đã bán"]));
    for (const cot of ["Giá vốn", "Giá trị tồn"]) expect(f.ma.header, `sheet từng mã không được có cột ${cot}`).not.toContain(cot);
    expect(f.ma.rows.map((d) => String(d.SKU)).sort()).toEqual(SKU_SEED);
    const toanBo = JSON.stringify(f.rows) + JSON.stringify(f.ma.rows) + f.thongTin;
    for (const c of chuoiCam()) expect(CHUA_SO(toanBo, c), `Excel lộ "${c}"`).toBe(false);

    // Lọc theo nhãn giá vốn và sắp theo lãi bị bỏ y như trang: không suy được lãi qua tập dòng hay thứ tự dòng.
    const loc = await docXlsx(page, `/api/export/san-pham?${ky()}&${LOC}&loc=chua-co-gia-von&xep=lai.giam`);
    expect(loc.rows).toHaveLength(SAN_PHAM.length);

    // Cách xem từng cỡ/màu: sắp theo giá trị tồn / giá vốn cũng bị bỏ ⇒ thứ tự dòng y như mặc định.
    const macDinh = await skuXlsxTungMa(page, `/api/export/san-pham?${ky()}&${LOC}&xem=ma`);
    expect([...macDinh].sort()).toEqual(SKU_SEED);
    for (const xep of ["gt.giam", "von.giam"]) {
      expect(await skuXlsxTungMa(page, `/api/export/san-pham?${ky()}&${LOC}&xem=ma&xep=${xep}`), xep).toEqual(macDinh);
    }
  });
});
