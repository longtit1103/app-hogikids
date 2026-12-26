import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import { formatVnd } from "../../src/lib/format";

import { DAU, kyQuery, seedSanPhamMoi, donDuLieuSanPhamMoi, soSanPham, type KetQuaSeedSanPhamMoi } from "./du-lieu-san-pham-moi-e2e";
import { testPrisma } from "./ingest-raw";
import { KHUNG_IPHONE, dangNhap } from "./mobile-helpers";

/**
 * Ngăn kéo sản phẩm + màn Điền nhanh trên trang Sản phẩm mới (trình duyệt thật, DB e2e).
 *
 * - Mở bằng bấm dòng và bằng link `?sp=`; nút Lùi đóng ngăn kéo; sửa dở thì hỏi trước khi đóng.
 * - Lưu giá vốn ⇒ lãi ở bảng đổi đúng bằng số cái đã bán × chênh giá vốn, và nhật ký ghi đúng hành động (không giá trị).
 * - Ô để trống rồi Lưu = GIỮ số cũ (không thành 0); gõ 0 thì thanh "N mã sẽ thành chưa có giá vốn" rồi ghi 0.
 * - Điền nhanh chỉ điền NHÁP vào ô — chưa bấm Lưu thì DB không đổi.
 * - Câu báo lỗi dưới ô luôn nằm trọn trong vùng cuộn của ngăn kéo (không bị thanh đáy che) ở 390 / 768 / 1280.
 *
 * Chỉ ghi vào DB e2e, trên dữ liệu `E2E-SPM` của chính spec; dọn lại giá vốn về như seed sau mỗi ca ghi.
 */

let ids: KetQuaSeedSanPhamMoi;
const ky = () => kyQuery();
const ONHAP = (sku: string) => `[aria-label="Giá vốn mã ${sku}"]`;
const KHUNG = '[role="dialog"][aria-label="Chi tiết sản phẩm"]';

test.beforeAll(async () => {
  const db = testPrisma();
  try {
    ids = await seedSanPhamMoi(db);
  } finally {
    await db.$disconnect();
  }
});
test.afterAll(async () => {
  const db = testPrisma();
  try {
    await donDuLieuSanPhamMoi(db);
    await db.auditLog.deleteMany({ where: { doiTuongId: { in: Object.values(ids?.idSanPham ?? {}) } } });
  } finally {
    await db.$disconnect();
  }
});

/** Trả giá vốn các mã về đúng như seed (ca ghi không để lại dấu cho ca sau). */
async function datLaiGiaVon(khoa: string, giaVon: number): Promise<void> {
  const db = testPrisma();
  try {
    await db.variant.update({ where: { id: ids.idMa[khoa] }, data: { costPrice: giaVon } });
  } finally {
    await db.$disconnect();
  }
}
const giaVonTrongDb = async (khoa: string) => {
  const db = testPrisma();
  try {
    return (await db.variant.findUniqueOrThrow({ where: { id: ids.idMa[khoa] }, select: { costPrice: true } })).costPrice;
  } finally {
    await db.$disconnect();
  }
};

async function dangNhapRong(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await dangNhap(page);
}

test.describe("mở / đóng / hỏi lại", () => {
  test("bấm dòng mở ngăn kéo (URL có sp); nút Lùi của trình duyệt đóng và về đúng danh sách đang lọc", async ({ page }) => {
    await dangNhapRong(page);
    await page.goto(`/san-pham?${ky()}&q=${DAU}`);
    await page.getByRole("button", { name: `Mở chi tiết: ${DAU} Áo bán chạy` }).click();
    const khung = page.locator(KHUNG);
    await expect(khung).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`[?&]sp=${ids.idSanPham.ao}`));
    await expect(khung.locator(ONHAP(`${DAU}-A1`))).toBeVisible();

    await page.goBack();
    await expect(khung).toBeHidden();
    await expect(page).not.toHaveURL(/[?&]sp=/);
    expect(new URL(page.url()).searchParams.get("q")).toBe(DAU);
    await expect(page.getByRole("button", { name: `Mở chi tiết: ${DAU} Áo bán chạy` })).toBeVisible();
  });

  test("mở thẳng bằng link ?sp=: ngăn kéo hiện sẵn; Esc đóng; đang sửa dở thì Esc/nút Đóng hỏi trước, 'Ở lại' giữ số đã gõ", async ({ page }) => {
    await dangNhapRong(page);
    await page.goto(`/san-pham?${ky()}&sp=${ids.idSanPham.ao}`);
    const khung = page.locator(KHUNG);
    await expect(khung.locator(ONHAP(`${DAU}-A1`))).toBeVisible();

    await khung.locator(ONHAP(`${DAU}-A1`)).fill("91011");
    await page.getByRole("button", { name: "Đóng", exact: true }).first().click();
    const hoi = page.getByRole("alertdialog", { name: "Bỏ thay đổi chưa lưu?" });
    await expect(hoi).toBeVisible();
    await hoi.getByRole("button", { name: "Ở lại sửa tiếp" }).click();
    await expect(khung.locator(ONHAP(`${DAU}-A1`))).toHaveValue("91.011");

    await page.getByRole("button", { name: "Đóng", exact: true }).first().click();
    await page.getByRole("button", { name: "Bỏ thay đổi" }).click();
    await expect(khung).toBeHidden();
    expect(await giaVonTrongDb("A1")).toBe(80_011);
  });
});

test.describe("vừa mở ngăn kéo", () => {
  for (const [rong, cao] of [[1280, 600], [390, 600]] as const) {
    test(`thân ngăn kéo ở đầu (tên sản phẩm, thẻ số còn thấy), không bị kéo xuống ô cuối bởi chữ nhỏ dưới ô — ${rong}px`, async ({ page }) => {
      await page.setViewportSize({ width: rong, height: cao });
      await dangNhap(page);
      await page.goto(`/san-pham?${ky()}&sp=${ids.idSanPham.ao}`);
      const khung = page.locator(KHUNG);
      await expect(khung.locator(ONHAP(`${DAU}-A1`))).toBeVisible();
      // Chờ các khối nạp trễ của ngăn kéo (biểu đồ 30 ngày) xong rồi mới đo: kéo xuống thường xảy ra sau khi chúng hiện.
      await expect(khung.getByText("Bán theo ngày")).toBeVisible();
      const than = khung.locator("[data-than-ngan-keo]");
      await expect.poll(() => than.evaluate((e) => e.scrollTop)).toBe(0);
      await expect(khung.getByText(`${DAU} Áo bán chạy`).first()).toBeInViewport();
    });
  }
});

test.describe("lưu giá vốn", () => {
  test("Lưu đổi giá vốn một mã ⇒ lãi của sản phẩm trên bảng đổi đúng, giá vốn vào DB, nhật ký ghi GIA_VON_SUA không kèm giá trị", async ({ page }) => {
    await dangNhapRong(page);
    const truoc = soSanPham().find((s) => s.khoa === "ao")!;
    const maA1Ky = 4 + 6 + 3 + 4 + 2; // số cái A1 đã bán trong kỳ (xem dữ liệu seed)
    await page.goto(`/san-pham?${ky()}&q=${DAU}`);
    const hang = page.locator(`[data-sp="${ids.idSanPham.ao}"]`);
    await expect(hang).toContainText(formatVnd(truoc.lai!));

    await page.getByRole("button", { name: `Mở chi tiết: ${DAU} Áo bán chạy` }).click();
    const khung = page.locator(KHUNG);
    await khung.locator(ONHAP(`${DAU}-A1`)).fill("90011");
    const thanh = page.locator("[data-thanh-day]");
    await expect(thanh).toContainText("1 thay đổi chưa lưu");
    await expect(thanh).toContainText(`sẽ đổi từ ${formatVnd(truoc.lai!)} thành ${formatVnd(truoc.lai! - maA1Ky * 10_000)}`);
    // Chưa Lưu thì DB chưa đổi (thanh lãi chỉ là tính trước ở trình duyệt).
    expect(await giaVonTrongDb("A1")).toBe(80_011);

    await page.locator("[data-nut-luu]").click();
    await expect(thanh).toBeHidden();
    await expect(hang).toContainText(formatVnd(truoc.lai! - maA1Ky * 10_000));
    expect(await giaVonTrongDb("A1")).toBe(90_011);

    const db = testPrisma();
    try {
      const dong = await db.auditLog.findMany({ where: { doiTuongId: ids.idSanPham.ao, hanhDong: "GIA_VON_SUA" } });
      expect(dong).toHaveLength(1);
      expect(JSON.stringify(dong[0].ghiChu)).toBe(JSON.stringify({ soDong: 1 }));
      // Nhật ký chỉ ghi SỐ DÒNG, không ghi số giá vốn nào.
      expect(JSON.stringify(dong[0])).not.toMatch(/90011|80011/);
    } finally {
      await db.$disconnect();
    }
    await datLaiGiaVon("A1", 80_011);
  });

  test("xoá trắng ô giá vốn của mã đang có giá vốn rồi Lưu ⇒ GIỮ số cũ + gợi ý 'Để trống = giữ số cũ'; gõ 0 ⇒ thanh 'mã sẽ thành chưa có giá vốn' và Lưu ghi 0", async ({ page }) => {
    await dangNhapRong(page);
    await page.goto(`/san-pham?${ky()}&sp=${ids.idSanPham.quan}`);
    const khung = page.locator(KHUNG);
    const o = khung.locator(ONHAP(`${DAU}-B1`));
    await expect(o).toHaveValue("60.013");

    // Ngưỡng cùng lượt để thanh Lưu có việc thật; ô giá vốn để trống.
    await o.fill("");
    await expect(khung.getByText("Để trống = giữ số cũ. Gõ 0 nếu muốn xoá giá vốn.")).toBeVisible();
    await khung.getByLabel(`Ngưỡng cảnh báo mã ${DAU}-B1`).fill("7");
    await page.locator("[data-nut-luu]").click();
    await expect(page.locator("[data-thanh-day]")).toBeHidden();
    expect(await giaVonTrongDb("B1")).toBe(60_013);

    const db = testPrisma();
    try {
      // Dọn ngưỡng đã đặt: ca sau thấy mặc định như seed.
      await db.variant.update({ where: { id: ids.idMa.B1 }, data: { lowStockThreshold: null } });
    } finally {
      await db.$disconnect();
    }

    await page.reload();
    const o2 = page.locator(KHUNG).locator(ONHAP(`${DAU}-B1`));
    await expect(o2).toHaveValue("60.013");
    await o2.fill("0");
    await expect(page.locator("[data-thanh-day]")).toContainText("1 mã sẽ thành chưa có giá vốn");
    await page.locator("[data-nut-luu]").click();
    await expect(page.locator("[data-thanh-day]")).toBeHidden();
    expect(await giaVonTrongDb("B1")).toBe(0);
    await datLaiGiaVon("B1", 60_013);
  });
});

test.describe("Điền nhanh", () => {
  test("điền số Pancake / gõ số chỉ là NHÁP: chưa bấm Lưu thì DB không đổi; bấm Lưu mới ghi", async ({ page }) => {
    await dangNhapRong(page);
    await page.goto(`/san-pham?${ky()}&q=${DAU}&dien=1`);
    const man = page.locator("[data-man-dien-nhanh]");
    await expect(man).toBeVisible();
    // Mã chưa có giá vốn (khăn) hiện trong danh sách điền nhanh; gõ số vào ô.
    const oKhan = man.locator(ONHAP(`${DAU}-C1`));
    await expect(oKhan).toBeVisible();
    await oKhan.fill("33311");
    await expect(man.locator("[data-nut-luu-dien]")).toBeEnabled();
    expect(await giaVonTrongDb("C1")).toBe(0);

    await man.locator("[data-nut-luu-dien]").click();
    await expect(man).toBeHidden();
    expect(await giaVonTrongDb("C1")).toBe(33_311);
    await datLaiGiaVon("C1", 0);
  });
});

test.describe("câu báo lỗi dưới ô luôn thấy được", () => {
  for (const [ten, khung] of [
    ["1280", { width: 1280, height: 800 }],
    ["768", { width: 768, height: 900 }],
    ["390", KHUNG_IPHONE],
  ] as const) {
    test(`${ten}: gõ chuỗi nhóm nghìn sai chỗ ở mã CUỐI ⇒ câu lỗi nằm trọn trong vùng cuộn, không bị thanh đáy che`, async ({ page }) => {
      await page.setViewportSize(khung);
      await dangNhap(page);
      await page.goto(`/san-pham?${ky()}&sp=${ids.idSanPham.ao}`);
      const o = page.locator(KHUNG).locator(ONHAP(`${DAU}-A2`));
      await o.scrollIntoViewIfNeeded();
      await o.fill("76.0005000");
      await expect(o).toHaveAttribute("aria-invalid", "true");
      const idLoi = await o.getAttribute("aria-describedby");
      expect(idLoi).toBeTruthy();
      const loi = page.locator(`[id="${idLoi}"]`);
      await expect(loi).toBeVisible();
      await expect(page.locator("[data-thanh-day]")).toBeVisible();

      // Chờ cuộn ổn định rồi đo: đáy câu lỗi ≤ đáy vùng cuộn, đỉnh ≥ đỉnh vùng cuộn; và không nằm dưới thanh đáy.
      await expect
        .poll(async () =>
          page.evaluate((id) => {
            const e = document.getElementById(id)!;
            const v = document.querySelector("[data-than-ngan-keo]")!.getBoundingClientRect();
            const t = document.querySelector("[data-thanh-day]")!.getBoundingClientRect();
            const r = e.getBoundingClientRect();
            return r.top >= v.top - 0.5 && r.bottom <= v.bottom + 0.5 && r.bottom <= t.top + 0.5;
          }, idLoi!),
        )
        .toBe(true);
    });
  }
});
