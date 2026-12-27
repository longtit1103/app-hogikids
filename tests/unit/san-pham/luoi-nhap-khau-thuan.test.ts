/**
 * Lưới: `src/lib/san-pham/**` chia hai lớp.
 *  - Lớp TÍNH THUẦN (mọi tệp trực tiếp trong `src/lib/san-pham/`, trừ thư mục con `doc/`): không biết cơ sở dữ liệu, giao diện, framework, P&L hay báo
 *    cáo sản phẩm cũ. Chỉ được kéo vào: chính thư mục này (không kể lớp đọc), `format`, `chuan-hoa-search-params`, kiểu
 *    dùng chung của trang Kênh (`KetQuaKhoi`), KIỂU `DaChe` của `reports/pnl-che` và bộ định dạng ngày giờ VN thuần.
 *  - Lớp ĐỌC (thư mục con `src/lib/san-pham/doc/`): được nối Prisma và vài nguồn đọc có sẵn, nhưng vẫn cấm React/Next, P&L và
 *    báo cáo sản phẩm cũ; lớp tính không bao giờ import ngược lên lớp đọc.
 * Cũng cấm mã kế hoạch / tên phiên lọt vào mã và test.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const GOC = path.resolve(__dirname, "../../..");
const THU_MUC = ["src/lib/san-pham", "tests/unit/san-pham", "tests/fixtures/san-pham"];

/** Đường dẫn module được phép import ngoài thư mục san-pham (mọi import tương đối trong thư mục cũng hợp lệ). */
const CHO_PHEP = new Set([
  "@/lib/format",
  "@/lib/chuan-hoa-search-params",
  "@/lib/kenh/kieu-du-lieu-kenh",
  "@/lib/reports/pnl-che",
  // Định dạng ngày giờ VN thuần (Intl, không import gì) — tính tháng VN của một mốc cho link giữ kỳ.
  "@/lib/dinh-dang-ngay-gio-vn",
]);

/** Module ngoài thư mục mà lớp ĐỌC được kéo thêm (ngoài danh sách của lớp thuần). */
const CHO_PHEP_LOP_DOC = new Set([
  "date-fns",
  "@/generated/prisma/client",
  "@/lib/prisma",
  "@/lib/date-range",
  "@/lib/dinh-dang-ngay-gio-vn",
  "@/lib/gia-von/doc-de-xuat-gia-von",
  "@/lib/kenh/ky-va-khoi-trang-kenh",
  "@/lib/queries/che-gia-von-types",
  "@/lib/queries/variants",
  // Dựng link mở đơn ở trang Đơn hàng (hàm chuỗi, không đọc DB) — danh sách hàng bán chưa có mã.
  "@/lib/orders/doc-tham-so-don-hang",
]);

const THU_MUC_DOC = "src/lib/san-pham/doc/";
const laLopDoc = (file: string): boolean => file.startsWith(THU_MUC_DOC);

function docThuMuc(rel: string): { file: string; noiDung: string }[] {
  const abs = path.join(GOC, rel);
  return readdirSync(abs, { withFileTypes: true }).flatMap((e) => {
    const r = path.join(rel, e.name);
    if (e.isDirectory()) return docThuMuc(r);
    return /\.(ts|tsx|js)$/.test(e.name) ? [{ file: r, noiDung: readFileSync(path.join(GOC, r), "utf8") }] : [];
  });
}

function moduleDuocImport(noiDung: string): { spec: string; chiKieu: boolean }[] {
  const ra: { spec: string; chiKieu: boolean }[] = [];
  const re = /(?:^|\n)\s*(import|export)\s+(type\s+)?(?:[^"';]*?\s+from\s+)?["']([^"']+)["']/g;
  for (const m of noiDung.matchAll(re)) ra.push({ spec: m[3], chiKieu: !!m[2] });
  return ra;
}

describe("lưới nhập khẩu của lớp tính sản phẩm", () => {
  const tatCa = docThuMuc("src/lib/san-pham");
  const lib = tatCa.filter((f) => !laLopDoc(f.file));

  it("thư mục không rỗng", () => {
    expect(lib.length).toBeGreaterThanOrEqual(10);
  });

  it("chỉ import module trong danh sách cho phép", () => {
    const sai: string[] = [];
    for (const f of lib) {
      for (const { spec } of moduleDuocImport(f.noiDung)) {
        const hopLe = spec.startsWith("@/lib/san-pham/") || spec.startsWith("./") || CHO_PHEP.has(spec);
        const keoLopDoc = spec.startsWith("@/lib/san-pham/doc/") || spec.startsWith("./doc/");
        if (keoLopDoc) sai.push(`${f.file} → ${spec} (lớp tính không được import lớp đọc)`);
        if (!hopLe) sai.push(`${f.file} → ${spec}`);
      }
    }
    expect(sai).toEqual([]);
  });

  it("kiểu của reports/pnl-che chỉ được kéo vào bằng import type", () => {
    const sai: string[] = [];
    for (const f of lib) {
      for (const { spec, chiKieu } of moduleDuocImport(f.noiDung)) {
        if (spec === "@/lib/reports/pnl-che" && !chiKieu) sai.push(f.file);
      }
    }
    expect(sai).toEqual([]);
  });

  it("KHÔNG tệp nào ngoài doc/ import Prisma", () => {
    const sai = lib.filter((f) => moduleDuocImport(f.noiDung).some((m) => /prisma/i.test(m.spec))).map((f) => f.file);
    expect(sai).toEqual([]);
  });

  it("không đụng Prisma, React, Next, P&L hay báo cáo sản phẩm cũ (kể cả trong chú thích)", () => {
    const CAM = /@prisma\/client|@\/generated\/prisma|@\/lib\/prisma|from\s+["']react|from\s+["']next|reports\/pnl["']|reports\/pnl\.ts|product-report|prisma\./;
    expect(lib.filter((f) => CAM.test(f.noiDung)).map((f) => f.file)).toEqual([]);
  });
});

describe("lưới nhập khẩu của lớp đọc", () => {
  const doc = docThuMuc("src/lib/san-pham").filter((f) => laLopDoc(f.file));

  it("có tệp đọc để canh", () => expect(doc.length).toBeGreaterThanOrEqual(6));

  it("chỉ import module trong danh sách cho phép", () => {
    const sai: string[] = [];
    for (const f of doc) {
      for (const { spec } of moduleDuocImport(f.noiDung)) {
        if (!(spec.startsWith("@/lib/san-pham/") || spec.startsWith("./") || CHO_PHEP.has(spec) || CHO_PHEP_LOP_DOC.has(spec))) sai.push(`${f.file} → ${spec}`);
      }
    }
    expect(sai).toEqual([]);
  });

  it("không đụng React, Next, P&L hay báo cáo sản phẩm cũ (kể cả trong chú thích)", () => {
    const CAM = /from\s+["']react|from\s+["']next|reports\/pnl["']|reports\/pnl\.ts|product-report/;
    expect(doc.filter((f) => CAM.test(f.noiDung)).map((f) => f.file)).toEqual([]);
  });
});

describe("không mã kế hoạch / tên phiên trong mã và test", () => {
  const CAM = /\bphase[-\s]?\d|\bpha\s+[A-D]\b|agent-?\d|Agent-\d|\bPhase\b|plans\/\d{6}/;
  it("quét ba thư mục", () => {
    const tep = THU_MUC.flatMap(docThuMuc).filter((f) => !f.file.endsWith("luoi-nhap-khau-thuan.test.ts"));
    expect(tep.length).toBeGreaterThan(15);
    expect(tep.filter((f) => CAM.test(f.noiDung)).map((f) => f.file)).toEqual([]);
  });
});
