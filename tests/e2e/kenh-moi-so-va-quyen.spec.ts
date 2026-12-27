import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import type { PnlBreakdown } from "@/lib/reports/pnl";

import { dangNhapVoi } from "./dang-nhap-voi-tai-khoan";
import { docSoDongLaiLo, docTienVnd } from "./doc-so-tai-chinh";
import { CHI_PHI_VAN_CHUYEN, DEN, KY, TU, donDuLieuKenhMoi, seedKenhMoi } from "./du-lieu-kenh-moi-e2e";
import { testPrisma } from "./ingest-raw";
import { taoTaiKhoanStaff } from "./tao-tai-khoan-staff";
import { tinhPnlCacKenh } from "./tinh-pnl-kenh-e2e";
import { TEST_USER_EMAIL, TEST_USER_PASSWORD } from "./test-constants";

/**
 * Trang Kênh mới — SỐ và QUYỀN.
 *
 * Số: mọi số tiền trên `/kenh` và `/kenh/:id` phải bằng `calcPnl(kỳ, { channelId })` trên cùng DB e2e (kỳ 03/2025
 * riêng của spec — xem `du-lieu-kenh-moi-e2e.ts`); dòng cuối cầu nối = Lợi nhuận ròng bảng Lãi/Lỗ cùng kỳ; dòng
 * "Chênh lệch chưa giải thích" không hiện. Kỳ vọng tính bằng `calcPnl` SAU khi trang tải (loader có thể sinh chi phí
 * định kỳ cho tháng của kỳ — cùng DB nên vẫn khớp).
 *
 * Quyền: người thiếu `gia-von-loi-nhuan:xem` (vai Marketing) nhận HTML + luồng RSC không chứa số giá vốn, lợi nhuận,
 * chi phí khác của dữ liệu seed — kiểm đối chứng: CHỦ SHOP thì có các số đó (phép kiểm không xanh vì số chưa từng vẽ).
 */

const EMAIL_CHE = "staff-kenh-moi-marketing@hogikids.test";
const MAT_KHAU = "Staff-Password-123!";
const KENH = ["shopee", "tiktok", "direct", "facebook"] as const;

let idDonVoucherSan = "";

/** `calcPnl(kỳ)` + `calcPnl(kỳ, { channelId })` cho từng kênh — tính trong tiến trình con trên DB e2e. */
function tinhPnl(kenh: readonly string[] = []): Record<string, PnlBreakdown> {
  return tinhPnlCacKenh(TU, DEN, kenh);
}

const doanhThu = (p: PnlBreakdown) => p.revenue - p.voucher;
const chiPhiKhac = (p: PnlBreakdown) => p.shipping + p.packaging + p.returnBom + p.other;

async function dangNhapChu(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1440, height: 900 });
  await dangNhapVoi(page, TEST_USER_EMAIL, TEST_USER_PASSWORD);
}

/** Số trong nhãn đọc của thẻ số A2: "Doanh thu: 1.234.000 ₫. Bấm để xem…". */
async function soTheA2(page: Page, nhan: string): Promise<number> {
  const nhanDoc = await page.getByRole("button", { name: new RegExp(`^${nhan}:`) }).getAttribute("aria-label");
  return docTienVnd((nhanDoc ?? "").split(":")[1].split(". Bấm")[0]);
}

async function soDongCauNoi(page: Page, ma: string): Promise<number> {
  return docTienVnd(await page.locator(`[data-dong="${ma}"] > span`).last().innerText());
}

async function soHangThac(page: Page, khoa: string): Promise<number> {
  return docTienVnd(await page.locator(`[data-hang="${khoa}"] > div.col-start-2.row-start-1`).innerText());
}

test.beforeAll(async () => {
  const db = testPrisma();
  try {
    ({ idDonVoucherSan } = await seedKenhMoi(db));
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

test.describe("Số = calcPnl", () => {
  test.beforeEach(async ({ page }) => dangNhapChu(page));

  test("/kenh: thẻ số, từng hàng xếp hạng, cầu nối khớp calcPnl từng đồng; dòng cuối = Lãi/Lỗ cùng kỳ", async ({ page }) => {
    await page.goto(`/kenh?${KY}`);
    await expect(page.locator("[data-khoang-server]")).toHaveAttribute("data-khoang-server", `${TU}..${DEN}`);

    // Kênh trên bảng = mọi kênh có phát sinh trong kỳ (seed 4 kênh; chi phí định kỳ loader sinh có thể thêm kênh).
    const cacKenh = (await page.locator("[data-hang-kenh]").evaluateAll((ds) => ds.map((d) => d.getAttribute("data-hang-kenh")))).filter(
      (id): id is string => !!id && id !== "tong",
    );
    expect(cacKenh).toEqual(expect.arrayContaining([...KENH]));
    const b = tinhPnl(cacKenh);
    const t = b[""];
    const sum = (f: (p: PnlBreakdown) => number) => cacKenh.reduce((s, k) => s + f(b[k]), 0);

    expect(await soTheA2(page, "Doanh thu")).toBe(sum(doanhThu));
    expect(await soTheA2(page, "Lợi nhuận các kênh")).toBe(sum((p) => p.netProfit));
    expect(await soTheA2(page, "Quảng cáo")).toBe(sum((p) => p.ads));
    const soDon = await page.getByRole("button", { name: /^Số đơn:/ }).getAttribute("aria-label");
    expect(soDon).toContain(`${sum((p) => p.orderCount)} đơn`);

    for (const k of cacKenh) {
      const hang = page.locator(`[data-hang-kenh="${k}"] span.text-lg`);
      expect(docTienVnd(await hang.nth(0).innerText()), `lợi nhuận ${k}`).toBe(b[k].netProfit);
      expect(docTienVnd(await hang.nth(1).innerText()), `doanh thu ${k}`).toBe(doanhThu(b[k]));
      expect(await soDongCauNoi(page, `kenh-${k}`), `cầu nối ${k}`).toBe(b[k].netProfit);
    }

    expect(await soDongCauNoi(page, "tong-kenh")).toBe(sum((p) => p.netProfit));
    expect(await soDongCauNoi(page, "chi-phi-chung")).toBe(sum((p) => p.netProfit) + t.financialIncome - t.netProfit);
    expect(await soDongCauNoi(page, "thu-nhap-tai-chinh")).toBe(t.financialIncome);
    const loiNhuanRong = docTienVnd(await page.locator('[data-dong="loi-nhuan-rong"]').innerText());
    expect(loiNhuanRong).toBe(t.netProfit);
    await expect(page.locator('[data-dong="chenh-lech"]')).toHaveCount(0);
    await expect(page.getByText("Chênh lệch chưa giải thích")).toHaveCount(0);

    await page.goto(`/tai-chinh?tab=loi-lo&${KY}`);
    expect(await docSoDongLaiLo(page, "Lợi nhuận ròng")).toBe(loiNhuanRong);
  });

  for (const k of ["shopee", "tiktok", "direct"] as const) {
    test(`/kenh/${k}: thác từ doanh thu đến lợi nhuận khớp calcPnl({ channelId })`, async ({ page }) => {
      await page.goto(`/kenh/${k}?${KY}`);
      const p = tinhPnl([k])[k];
      expect(await soHangThac(page, "doanh-thu")).toBe(doanhThu(p));
      expect(await soHangThac(page, "gia-von")).toBe(p.cogs);
      expect(await soHangThac(page, "phi-san")).toBe(p.platformFee);
      expect(await soHangThac(page, "quang-cao")).toBe(p.ads);
      expect(await soHangThac(page, "chi-phi-khac")).toBe(chiPhiKhac(p));
      expect(await soHangThac(page, "phi-don-hoan")).toBe(p.returnedOrderFee);
      expect(await soHangThac(page, "loi-nhuan")).toBe(p.netProfit);
    });
  }
});

test.describe("Link cũ và lọc đơn", () => {
  test.beforeEach(async ({ page }) => dangNhapChu(page));

  test("link cũ ?tab&q&trang vượt&trang_thai ⇒ đúng tab, giữ tìm + lọc, về trang cuối", async ({ page }) => {
    await page.goto(`/kenh/shopee?tab=don-hang&q=E2E-KM&trang=9&trang_thai=hoan_hang&${KY}`);
    await expect(page).toHaveURL(/\/kenh\/shopee\?/);
    await expect(page.getByRole("searchbox").or(page.getByPlaceholder(/Tìm mã đơn/))).toHaveValue("E2E-KM");
    const loc = page.getByRole("group", { name: "Lọc theo trạng thái" });
    await expect(loc.getByRole("link", { name: /^Hoàn hàng/ })).toHaveAttribute("aria-current", "true");
    const dong = page.locator("#don-hang tbody tr");
    await expect(dong).toHaveCount(1);
    await expect(dong.first()).toContainText("E2E-KM-S-HOAN");
  });

  test("?loi=khong_tim_thay và ?so_sanh= cũ không làm hỏng trang", async ({ page }) => {
    await page.goto("/kenh/khong-co-kenh-nay");
    await expect(page).toHaveURL(/\/kenh(\?|$)/);
    // Toast tự dọn `?loi=` khỏi URL ngay khi hiện — dấu hiệu component đã chạy.
    await page.goto("/kenh?loi=khong_tim_thay");
    await expect(page).not.toHaveURL(/loi=/);

    for (const url of [`/kenh?so_sanh=1&${KY}`, `/kenh/shopee?so_sanh=0&${KY}`]) {
      const res = await page.goto(url);
      expect(res?.status(), url).toBe(200);
      await expect(page.locator("[data-khoang-server]")).toHaveAttribute("data-khoang-server", `${TU}..${DEN}`);
    }
  });

  test("'Xem các đơn hoàn/huỷ' lọc đúng hai trạng thái", async ({ page }) => {
    await page.goto(`/kenh/shopee?${KY}`);
    await page.getByRole("link", { name: /Xem các đơn hoàn\/huỷ/ }).click();
    await expect(page).toHaveURL(/trang_thai=hoan_hang(,|%2C)huy_bom/);
    const dong = page.locator("#don-hang tbody tr");
    await expect(dong).toHaveCount(2);
    for (const tt of await dong.locator("td:nth-child(4)").allInnerTexts()) expect(tt).toMatch(/Hoàn hàng|Hủy\/Bom/);
  });

  test("'Voucher sàn hỗ trợ' ở /kenh, bảng Lãi/Lỗ, ngăn kéo đơn — không còn 'Sàn trợ giá thêm'", async ({ page }) => {
    for (const url of [`/kenh?${KY}`, `/tai-chinh?tab=loi-lo&${KY}`, `/don-hang?ky=tat_ca&don=${idDonVoucherSan}`]) {
      await page.goto(url);
      await expect(page.getByText("Voucher sàn hỗ trợ", { exact: false }).filter({ visible: true }).first(), url).toBeVisible();
      await expect(page.getByText(/Sàn trợ giá thêm/i), url).toHaveCount(0);
    }
  });
});

test.describe("Bản che (thiếu quyền giá vốn/lợi nhuận)", () => {
  /** Số nhạy cảm của seed: giá vốn, lợi nhuận, chi phí khác — bỏ số trùng số được phép hiện (doanh thu, phí, quảng cáo…). */
  function soNhayCam(): number[] {
    const ps = Object.values(tinhPnl(KENH));
    const duocHien = new Set(ps.flatMap((p) => [p.revenue, p.voucher, doanhThu(p), p.platformFee, p.ads, p.orderCount]));
    const nhay = new Set<number>([61_379, 47_113, CHI_PHI_VAN_CHUYEN]);
    for (const p of ps) for (const v of [p.cogs, p.netProfit, p.grossProfit, chiPhiKhac(p)]) nhay.add(Math.abs(v));
    return [...nhay].filter((v) => v >= 10_000 && !duocHien.has(v));
  }

  /** Có số `v` (dạng thô hoặc dạng tiền "61.379") đứng riêng — không phải mẩu của một dãy số dài hơn (id, mốc giờ). */
  function chuaSo(noiDung: string, v: number): boolean {
    const dang = `(?:${v}|${v.toLocaleString("vi-VN").replace(/\./g, "\\.")})`;
    return new RegExp(`(?<![\\d.])${dang}(?![\\d]|\\.\\d)`).test(noiDung);
  }

  const URL_KIEM = [`/kenh?${KY}`, `/kenh/shopee?${KY}`, `/kenh/tiktok?${KY}`, `/kenh/direct?${KY}`, `/kenh/shopee?tab=quang-cao&${KY}`];

  async function taiHtmlVaRsc(page: Page, url: string): Promise<string[]> {
    const ra: string[] = [];
    for (const [headers, duong] of [
      [{}, url],
      [{ RSC: "1" }, `${url}&_rsc`],
    ] as const) {
      const res = await page.request.get(duong, { maxRedirects: 0, headers });
      expect(res.status(), duong).toBe(200);
      ra.push(await res.text());
    }
    return ra;
  }

  test("đối chứng: chủ shop nhận các số đó trong payload", async ({ page }) => {
    await dangNhapChu(page);
    await page.goto(`/kenh?${KY}`); // cho loader sinh định kỳ trước khi tính
    const nhay = soNhayCam();
    expect(nhay.length).toBeGreaterThan(6);
    const [html] = await taiHtmlVaRsc(page, `/kenh/shopee?${KY}`);
    expect(nhay.filter((v) => chuaSo(html, v)).length).toBeGreaterThan(3);
    expect(chuaSo(html, CHI_PHI_VAN_CHUYEN)).toBe(true);
  });

  test("HTML + RSC của trang Kênh không chứa số giá vốn/lợi nhuận/chi phí khác; không thẻ/khối chỉ chủ shop", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await dangNhapVoi(page, EMAIL_CHE, MAT_KHAU);
    await page.goto(`/kenh?${KY}`);
    await expect(page.getByRole("button", { name: /^Lợi nhuận các kênh:/ })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Từ lợi nhuận các kênh đến lợi nhuận ròng của shop" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Lợi nhuận", exact: true })).toHaveCount(0);
    await page.goto(`/kenh/shopee?${KY}`);
    await expect(page.locator("#thac-loi-nhuan")).toHaveCount(0);
    await expect(page.getByRole("columnheader", { name: /Lãi trước quảng cáo/ })).toHaveCount(0);

    const nhay = soNhayCam();
    for (const url of URL_KIEM) {
      for (const noiDung of await taiHtmlVaRsc(page, url)) {
        const lo = nhay.filter((v) => chuaSo(noiDung, v));
        expect(lo, `${url} lộ số nhạy cảm`).toEqual([]);
      }
    }
  });
});
