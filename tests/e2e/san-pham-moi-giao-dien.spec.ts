import { expect, test, type Page } from "./fixture-cho-trang-stream-xong";

import { formatSoDem, formatVnd } from "../../src/lib/format";

import {
  CAC_KENH,
  DAU,
  SAN_PHAM,
  donDuLieuSanPhamMoi,
  kyQuery,
  seedSanPhamMoi,
  soNgayConBan,
  soSanPham,
  type KenhBan,
  type KetQuaSeedSanPhamMoi,
  type SoSanPham,
} from "./du-lieu-san-pham-moi-e2e";
import { testPrisma } from "./ingest-raw";
import { KHUNG_IPHONE, dangNhap } from "./mobile-helpers";

/**
 * Trang Sản phẩm mới — GIAO DIỆN và SỐ của chủ shop (không ghi DB).
 *
 * Đáp án tính ĐỘC LẬP từ chính dữ liệu seed (`soSanPham`, mô hình sắp xếp viết lại ở dưới theo đặc tả) — không gọi hàm
 * của trang. Mọi phép kiểm khoanh vào tập `?q=E2E-SPM` vì DB e2e còn dữ liệu của spec khác (số toàn trang không phải
 * đáp án tuyệt đối). Kỳ xem = 19 ngày liền trước hôm nay: đơn seed nằm trọn trong kỳ.
 */

let ids: KetQuaSeedSanPhamMoi;
const ky = () => kyQuery();
const LOC = `q=${DAU}`;
const nbsp = (t: string) => t.replace(/[\u00A0\u202F]/g, " ");
const tenSp = (khoa: string) => SAN_PHAM.find((s) => s.khoa === khoa)!.ten;
const khoaTheoId = (id: string) => Object.entries(ids.idSanPham).find(([, v]) => v === id)![0];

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
  } finally {
    await db.$disconnect();
  }
});

async function vaoTrang(page: Page, query: string, rong = 1440): Promise<void> {
  await page.setViewportSize({ width: rong, height: 900 });
  await dangNhap(page);
  await page.goto(`/san-pham?${query}`);
  await expect(page.locator("[data-sp]").first()).toBeVisible();
}

/** Thứ tự (khoá ngắn) các dòng sản phẩm đang hiện trên bảng. */
async function thuTuHang(page: Page): Promise<string[]> {
  const idCacHang = await page.locator("[data-sp]").evaluateAll((es) => es.map((e) => e.getAttribute("data-sp") ?? ""));
  return idCacHang.map(khoaTheoId);
}
const oHang = async (page: Page, khoa: string, o: string) => nbsp(await page.locator(`[data-sp="${ids.idSanPham[khoa]}"] [data-o="${o}"]`).innerText());

// ───────────────────────── mô hình sắp xếp viết lại theo đặc tả §4.2 (độc lập với hàm của trang) ─────────────────────────
type KhoaXep = "ten" | "daBan" | "doanhThu" | "lai" | "bien" | "ton" | "con";
function giaTriXep(s: SoSanPham, k: KhoaXep): { nhom: 0 | 1 | 2; v?: number | string } {
  switch (k) {
    case "ten":
      return { nhom: 0, v: s.ten };
    case "daBan":
      return { nhom: 0, v: s.daBan };
    case "doanhThu":
      return { nhom: 0, v: s.doanhThu };
    case "ton":
      return { nhom: 0, v: s.ton };
    case "lai":
      return s.lai === null ? { nhom: 2 } : { nhom: s.laiChuaDu ? 1 : 0, v: s.lai };
    case "bien":
      return s.bien === null ? { nhom: 2 } : { nhom: s.laiChuaDu ? 1 : 0, v: s.bien };
    case "con": {
      const n = soNgayConBan(s);
      if (n === null) return { nhom: 2 };
      return { nhom: 0, v: n === "vo-han" ? Infinity : n };
    }
  }
}
function thuTuKyVong(k: KhoaXep, chieu: "tang" | "giam"): string[] {
  return soSanPham()
    .map((s) => ({ s, g: giaTriXep(s, k) }))
    .sort((a, b) => {
      if (a.g.nhom !== b.g.nhom) return a.g.nhom - b.g.nhom;
      let c = 0;
      if (a.g.nhom !== 2) {
        const x = a.g.v!;
        const y = b.g.v!;
        c = typeof x === "string" ? x.localeCompare(y as string, "vi") : x < (y as number) ? -1 : x > (y as number) ? 1 : 0;
      }
      return (chieu === "tang" ? c : -c) || a.s.ten.localeCompare(b.s.ten, "vi");
    })
    .map((x) => x.s.khoa);
}

test.describe("chủ shop: thẻ số, việc cần làm, bảng", () => {
  test("đủ thẻ số + 4 thẻ việc; mỗi dòng bảng khớp số tính từ dữ liệu seed (đã bán, doanh thu, lãi, tồn); sản phẩm chưa bán ghi '—'", async ({ page }) => {
    await vaoTrang(page, `${ky()}&${LOC}`);
    for (const t of ["da-ban", "doanh-thu", "lai", "gia-tri-ton"]) await expect(page.locator(`[data-the="${t}"]`)).toBeVisible();
    await expect(page.getByText("Lãi trước phí sàn và voucher").first()).toBeVisible();
    const viec = page.getByRole("group", { name: "Việc cần làm" });
    for (const v of ["sapHet", "daBanThieuGiaVon", "lechPancake", "tonDong"]) await expect(viec.locator(`[data-viec="${v}"]`)).toBeVisible();

    expect(await thuTuHang(page)).toHaveLength(SAN_PHAM.length);
    for (const s of soSanPham()) {
      expect(await oHang(page, s.khoa, "da-ban"), `đã bán ${s.khoa}`).toContain(formatSoDem(s.daBan));
      expect(await oHang(page, s.khoa, "doanh-thu"), `doanh thu ${s.khoa}`).toContain(formatVnd(s.doanhThu));
      expect(await oHang(page, s.khoa, "ton"), `tồn ${s.khoa}`).toContain(formatSoDem(s.ton));
      const lai = await oHang(page, s.khoa, "lai");
      if (s.lai === null) expect(lai, `lãi ${s.khoa}`).toBe("—");
      else expect(lai, `lãi ${s.khoa}`).toContain(formatVnd(s.lai));
    }
    // Khăn có mã bán ra mà chưa có giá vốn ⇒ lãi đang tính dư, phải cảnh báo.
    expect(await oHang(page, "khan", "lai")).toContain("chưa đủ giá vốn");
    // Dòng tổng của tập đang lọc = Σ các dòng.
    const tong = nbsp(await page.locator("[data-tong]").innerText());
    expect(tong).toContain(`Tổng ${SAN_PHAM.length} sản phẩm đang lọc`);
    expect(tong).toContain(formatVnd(soSanPham().reduce((t, s) => t + s.doanhThu, 0)));
  });

  test("hết tồn mà không bán ⇒ ô 'Còn bán được' là '—'; còn tồn không bán ⇒ 'Không bán N ngày'; hết hàng mà còn bán ⇒ 'Hết hàng'", async ({ page }) => {
    await vaoTrang(page, `${ky()}&${LOC}`);
    expect(await oHang(page, "mu", "con")).toBe("—");
    expect(await oHang(page, "tat", "con")).toMatch(/^Không bán 60 ngày$/);
    expect(await oHang(page, "no", "con")).toMatch(/^Không bán 30 ngày$/);
    expect(await oHang(page, "vay", "con")).toBe("Hết hàng");
    expect(await oHang(page, "quan", "con")).toMatch(/^≈ 3 ngày/);
  });
});

test.describe("lọc kênh", () => {
  test("đổi kênh đổi số BÁN nhưng KHÔNG đổi tồn và nhãn; có ghi chú 'tồn kho, nhãn, việc cần làm tính mọi kênh'", async ({ page }) => {
    await vaoTrang(page, `${ky()}&${LOC}`);
    const nhomKenh = page.getByRole("group", { name: "Chọn kênh" });
    const tonTruoc = await oHang(page, "ao", "ton");
    const tenVaNhanTruoc = await oHang(page, "ao", "ten");
    expect(tenVaNhanTruoc).toContain(tenSp("ao"));
    await expect(page.getByText(/Đang xem số bán của/)).toHaveCount(0);

    await nhomKenh.getByRole("button", { name: "Shopee" }).click();
    await expect(page).toHaveURL(/[?&]kenh=shopee/);
    const shopee = soSanPham("shopee").find((s) => s.khoa === "ao")!;
    await expect(page.locator(`[data-sp="${ids.idSanPham.ao}"] [data-o="da-ban"]`)).toContainText(formatSoDem(shopee.daBan));
    await expect(page.getByText(/Đang xem số bán của/).first()).toBeVisible();
    expect(await oHang(page, "ao", "ton")).toBe(tonTruoc);
    // Tên + danh mục + nhãn tình trạng (tính trên mọi kênh) không đổi theo kênh.
    expect(await oHang(page, "ao", "ten")).toBe(tenVaNhanTruoc);
  });

  test("Σ các kênh = tất cả: đã bán và doanh thu từng sản phẩm; mọi kênh bán (kể cả facebook, website) đều có nút", async ({ page }) => {
    await vaoTrang(page, `${ky()}&${LOC}`);
    const nhomKenh = page.getByRole("group", { name: "Chọn kênh" });
    for (const ten of ["Tất cả kênh", "Shopee", "TikTok Shop", "Bán trực tiếp", "Facebook/Instagram", "Website/Khác"]) {
      await expect(nhomKenh.getByRole("button", { name: ten })).toBeVisible();
    }
    const tatCa = soSanPham();
    for (const k of CAC_KENH) {
      const s = soSanPham(k);
      await page.goto(`/san-pham?${ky()}&${LOC}&kenh=${k}`);
      await expect(page.locator("[data-sp]").first()).toBeVisible();
      for (const x of s) {
        expect(await oHang(page, x.khoa, "da-ban"), `${k}/${x.khoa} đã bán`).toContain(formatSoDem(x.daBan));
        expect(await oHang(page, x.khoa, "doanh-thu"), `${k}/${x.khoa} doanh thu`).toContain(formatVnd(x.doanhThu));
      }
    }
    // Đáp án độc lập: Σ kênh == tất cả, từng sản phẩm, trên chính dữ liệu seed.
    for (const x of tatCa) {
      const tong = CAC_KENH.reduce((t, k: KenhBan) => t + soSanPham(k).find((y) => y.khoa === x.khoa)!.daBan, 0);
      expect(tong, `Σ kênh ${x.khoa}`).toBe(x.daBan);
    }
    await page.goto(`/san-pham?${ky()}&${LOC}`);
    await expect(page.locator("[data-sp]").first()).toBeVisible();
    for (const x of tatCa) expect(await oHang(page, x.khoa, "da-ban")).toContain(formatSoDem(x.daBan));
  });
});

test.describe("sắp xếp", () => {
  for (const khoa of ["ten", "daBan", "doanhThu", "lai", "bien", "ton", "con"] as const) {
    for (const chieu of ["tang", "giam"] as const) {
      test(`xep=${khoa}.${chieu}: đúng thứ tự theo đặc tả (nhóm có số → chưa đủ giá vốn → "—" luôn cuối)`, async ({ page }) => {
        await vaoTrang(page, `${ky()}&${LOC}&xep=${khoa}.${chieu}`);
        expect(await thuTuHang(page)).toEqual(thuTuKyVong(khoa, chieu));
      });
    }
  }

  test("bấm tiêu đề cột: lần đầu theo chiều mặc định, bấm lại đảo chiều; mũi tên theo cột đang xếp", async ({ page }) => {
    await vaoTrang(page, `${ky()}&${LOC}`);
    const nhom = page.getByRole("group", { name: "Sắp xếp bảng" });
    await nhom.getByRole("button", { name: "Đã bán", exact: true }).click();
    await expect(page).toHaveURL(/xep=daBan\.giam/);
    expect(await thuTuHang(page)).toEqual(thuTuKyVong("daBan", "giam"));
    await nhom.getByRole("button", { name: "Đã bán", exact: true }).click();
    await expect(page).toHaveURL(/xep=daBan\.tang/);
    expect(await thuTuHang(page)).toEqual(thuTuKyVong("daBan", "tang"));
    await expect(nhom.getByRole("button", { name: "Đã bán", exact: true })).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("lọc theo chip, nhóm việc và link cũ", () => {
  test("chip nhãn lọc đúng tập + ghi lên URL; bấm lại bỏ lọc", async ({ page }) => {
    await vaoTrang(page, `${ky()}&${LOC}`);
    const chip = (ten: string) => page.getByRole("group", { name: "Lọc theo tình trạng" }).getByRole("button", { name: new RegExp(`^${ten}`) });
    await chip("Chưa có giá vốn").click();
    await expect(page).toHaveURL(/loc=chua-co-gia-von/);
    expect(await thuTuHang(page)).toEqual(["khan"]);
    await chip("Bán lỗ").click();
    await expect(page).toHaveURL(/loc=ban-lo/);
    expect(await thuTuHang(page)).toEqual(["gang"]);
    await chip("Bán lỗ").click();
    await expect(page).not.toHaveURL(/loc=/);
    expect(await thuTuHang(page)).toHaveLength(SAN_PHAM.length);
  });

  test("thẻ việc: sắp hết gồm Quần (còn 3 ngày) và Váy (đã hết); đã bán chưa có giá vốn = Khăn; tồn đọng gồm Tất", async ({ page }) => {
    await vaoTrang(page, `${ky()}&${LOC}`);
    const viec = page.getByRole("group", { name: "Việc cần làm" });
    await viec.locator('[data-viec="sapHet"] button[aria-pressed]').click();
    await expect(page).toHaveURL(/loc=viec-sapHet/);
    const sapHet = await thuTuHang(page);
    expect(sapHet).toEqual(expect.arrayContaining(["quan", "vay"]));
    expect(sapHet).not.toEqual(expect.arrayContaining(["ao"]));
    expect(sapHet).not.toContain("mu"); // hết tồn mà không bán ⇒ không "đang mất doanh thu"

    await viec.locator('[data-viec="daBanThieuGiaVon"] button[aria-pressed]').click();
    await expect(page).toHaveURL(/loc=viec-daBanThieuGiaVon/);
    expect(await thuTuHang(page)).toEqual(["khan"]);

    await viec.locator('[data-viec="tonDong"] button[aria-pressed]').click();
    await expect(page).toHaveURL(/loc=viec-tonDong/);
    const ton = await thuTuHang(page);
    expect(ton).toContain("tat");
    expect(ton).not.toContain("no"); // Nơ có bán ở 45 ngày trước ⇒ chưa phải tồn đọng 60 ngày
    expect(ton).not.toContain("ao");
  });

  test("link cũ ?loc=sap_het đổi sang nhóm việc mới và giữ kỳ trên URL", async ({ page }) => {
    await vaoTrang(page, `${ky()}&${LOC}&loc=sap_het`);
    await expect(page).toHaveURL(/loc=viec-sapHet/);
    const k = new URL(page.url()).searchParams;
    expect(k.get("tu")).toBe(ky().split("&")[0].slice(3));
    expect(k.get("den")).toBe(ky().split("&")[1].slice(4));
  });

  test("lọc ra tập rỗng ⇒ trạng thái trống có nút 'Xoá bộ lọc'", async ({ page }) => {
    await vaoTrang(page, `${ky()}&${LOC}`);
    await page.getByLabel("Tìm theo tên sản phẩm hoặc mã SKU").fill(`${DAU}-khong-co-ma-nay`);
    await expect(page.getByRole("status").filter({ hasText: /Xoá bộ lọc/ })).toBeVisible();
  });
});

test.describe("thanh chọn kỳ và dòng đếm", () => {
  test("thanh chọn kỳ hiện ở /san-pham, ẨN ở /san-pham/dong-bo-gia-von (màn đó dùng giá vốn hiện hành, không theo kỳ)", async ({ page }) => {
    await vaoTrang(page, `${ky()}&${LOC}`);
    const nhomKy = page.getByRole("group", { name: "Chọn khoảng thời gian" }).filter({ visible: true });
    await expect(nhomKy).toHaveCount(1);
    await page.goto("/san-pham/dong-bo-gia-von");
    await expect(page.getByRole("heading").first()).toBeVisible();
    await expect(page.getByRole("group", { name: "Chọn khoảng thời gian" }).filter({ visible: true })).toHaveCount(0);
  });

  test("dòng 'x sản phẩm · y SKU' hiện ở cả 1440 (dưới tiêu đề) lẫn 390 (nơi tiêu đề trang bị ẩn)", async ({ page }) => {
    const dem = /\d[\d.]* sản phẩm · \d[\d.]* SKU/;
    await vaoTrang(page, `${ky()}&${LOC}`);
    await expect(page.getByText(dem).filter({ visible: true })).toHaveCount(1);
    await page.setViewportSize(KHUNG_IPHONE);
    await page.goto(`/san-pham?${ky()}&${LOC}`);
    await expect(page.locator("[data-sp]").first()).toBeVisible();
    const dong = page.getByText(dem).filter({ visible: true });
    await expect(dong).toHaveCount(1);
    await expect(dong).toBeInViewport();
  });
});
