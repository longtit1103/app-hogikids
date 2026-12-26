import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { DUONG_DAN_NGOAI_LUAT, duongGhiGiaVonCuaAction, TEN_CONG_GIA_VON, viPhamGhiGiaVon } from "./luat-ghi-gia-von-phai-kiem-quyen";

/**
 * Lưới: mọi đường ghi giá vốn trong `src/` phải gọi `kiemQuyenXemGiaVon` trước câu ghi đầu tiên (luật + lý do ở
 * `luat-ghi-gia-von-phai-kiem-quyen.ts`). Phần cuối tự kiểm bằng MÃ ĐỘT BIẾN (cả mã mẫu lẫn chính mã thật trong bộ nhớ).
 */

const GOC = path.resolve(__dirname, "../..");
const DUOI_MA = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;

function docCayMa(thuMuc: string, ra: Map<string, string>): void {
  for (const ten of readdirSync(path.join(GOC, thuMuc))) {
    const rel = `${thuMuc}/${ten}`;
    const tuyetDoi = path.join(GOC, rel);
    if (statSync(tuyetDoi).isDirectory()) {
      if (rel === "src/generated") continue;
      docCayMa(rel, ra);
    } else if (DUOI_MA.test(ten)) ra.set(rel, readFileSync(tuyetDoi, "utf8"));
  }
}
const NGUON_THAT = (() => {
  const m = new Map<string, string>();
  docCayMa("src", m);
  return m;
})();

const ACTION = "src/lib/actions/mau.ts";
const IMPORT_CONG = `import { kiemQuyenXemGiaVon } from "@/lib/actions/cong-gia-von";`;
const mau = (...dong: string[]) => new Map<string, string>([[ACTION, [`"use server";`, IMPORT_CONG, ...dong].join("\n")]]);
const GHI = `  await prisma.variant.updateMany({ where: { sku: "A" }, data: { costPrice: 1 } });`;
const CONG = `  const g = await kiemQuyenXemGiaVon(nd);\n  if (!g.ok) return g;`;
const hamExport = (...than: string[]) => [`export async function sua(nd: unknown) {`, ...than, `  return 1;`, `}`];

describe("mã thật của repo", () => {
  it("không đường ghi giá vốn nào thiếu / đặt sai chỗ cổng kiemQuyenXemGiaVon", () => {
    expect(viPhamGhiGiaVon(NGUON_THAT)).toEqual([]);
  });

  it("lưới không xanh suông: nhận ra ĐÚNG ba đường ghi của action", () => {
    expect(duongGhiGiaVonCuaAction(NGUON_THAT)).toEqual([
      "src/lib/actions/cost-price.ts#importCostPrices",
      "src/lib/actions/dong-bo-gia-von-pancake.ts#apGiaVonTheoPancake",
      "src/lib/actions/luu-gia-von-nguong-san-pham.ts#luuGiaVonVaNguongSanPham",
    ]);
  });

  it("mỗi nhóm ngoại lệ còn tồn tại trong repo (không giữ ngoại lệ mồ côi)", () => {
    for (const nhom of Object.keys(DUONG_DAN_NGOAI_LUAT)) {
      expect([...NGUON_THAT.keys()].some((rel) => rel.startsWith(nhom)), nhom).toBe(true);
    }
  });
});

describe("mã mẫu — tự kiểm luật", () => {
  it("gọi cổng giá vốn rồi mới ghi ⇒ xanh", () => {
    expect(viPhamGhiGiaVon(mau(...hamExport(CONG, GHI)))).toEqual([]);
  });

  it("ghi mà không gọi cổng ⇒ đỏ", () => {
    expect(viPhamGhiGiaVon(mau(...hamExport(GHI)))).toEqual([`${ACTION}#sua: ghi giá vốn mà KHÔNG gọi ${TEN_CONG_GIA_VON}`]);
  });

  it("gọi cổng SAU câu ghi ⇒ đỏ", () => {
    expect(viPhamGhiGiaVon(mau(...hamExport(GHI, CONG)))).toEqual([`${ACTION}#sua: ${TEN_CONG_GIA_VON} đứng SAU câu ghi giá vốn đầu tiên`]);
  });

  it("ghi qua hàm nội bộ cùng file: không có cổng ⇒ đỏ; có cổng trước lời gọi ⇒ xanh", () => {
    const noiBo = [`async function ghi() {`, GHI, `}`];
    expect(viPhamGhiGiaVon(mau(...noiBo, ...hamExport(`  await ghi();`)))).toHaveLength(1);
    expect(viPhamGhiGiaVon(mau(...noiBo, ...hamExport(CONG, `  await ghi();`)))).toEqual([]);
  });

  it("câu SQL thô UPDATE \"Variant\" cũng là câu ghi", () => {
    const sql = "  await prisma.$executeRaw`UPDATE \"Variant\" SET \"costPrice\" = 1`;";
    expect(viPhamGhiGiaVon(mau(...hamExport(sql)))).toHaveLength(1);
    expect(viPhamGhiGiaVon(mau(...hamExport(CONG, sql)))).toEqual([]);
  });

  it("ghi thẳng Variant ngoài action (route) ⇒ đỏ; chỉ ĐỌC variant ⇒ xanh", () => {
    const route = new Map([["src/app/api/mau/route.ts", `export async function POST() {\n${GHI}\n}`]]);
    expect(viPhamGhiGiaVon(route)).toHaveLength(1);
    const doc = new Map([["src/app/api/mau/route.ts", `export async function GET() {\n  await prisma.variant.findMany({});\n}`]]);
    expect(viPhamGhiGiaVon(doc)).toEqual([]);
  });

  it("thư viện ghi ở src/lib/gia-von/**: action gọi nó KHÔNG có cổng ⇒ đỏ", () => {
    const thuVien = ["src/lib/gia-von/ghi-mau.ts", `export async function ghiMau() {\n${GHI}\n}`] as const;
    const action = (...than: string[]) =>
      new Map([thuVien, [ACTION, [`"use server";`, `import { ghiMau } from "@/lib/gia-von/ghi-mau";`, IMPORT_CONG, ...hamExport(...than)].join("\n")] as const]);
    expect(viPhamGhiGiaVon(action(`  await ghiMau();`))).toEqual([`${ACTION}#sua: ghi giá vốn mà KHÔNG gọi ${TEN_CONG_GIA_VON}`]);
    expect(viPhamGhiGiaVon(action(CONG, `  await ghiMau();`))).toEqual([]);
  });

  it("nhóm ingest được miễn cổng khi chỉ prefill giá vốn lúc TẠO; ghi đè costPrice ở vế CẬP NHẬT ⇒ đỏ", () => {
    const taoMoi = `  await prisma.variant.upsert({ where: { id: "a" }, create: { sku: "A", costPrice: 1 }, update: { sku: "A" } });`;
    expect(viPhamGhiGiaVon(new Map([["src/lib/ingest/mau.ts", `export async function up() {\n${taoMoi}\n}`]]))).toEqual([]);
    const deTrongUpsert = `  await prisma.variant.upsert({ where: { id: "a" }, create: { sku: "A" }, update: { costPrice: 1 } });`;
    expect(viPhamGhiGiaVon(new Map([["src/lib/ingest/mau.ts", `export async function up() {\n${deTrongUpsert}\n}`]]))).toHaveLength(1);
    expect(viPhamGhiGiaVon(new Map([["src/lib/bronze/mau.ts", `export async function up() {\n${GHI}\n}`]]))).toEqual([
      "src/lib/bronze/mau.ts:2: nhóm ngoại lệ ghi đè costPrice ở vế CẬP NHẬT (chỉ được prefill khi tạo)",
    ]);
  });
});

describe("các lối lách đo được 18/12 (soát đối kháng phase 07) — mỗi lối phải đỏ; có cổng đứng trước thì xanh", () => {
  const GHI_SET = `{ where: { sku: "A" }, data: { costPrice: 1 } }`;
  // [tên lối, các dòng cấp file đặt trước hàm, các dòng thân hàm ghi]
  const LOI: [string, string[], string[]][] = [
    ["1a. gán model vào biến trong hàm", [], [`  const v = prisma.variant;`, `  await v.updateMany(${GHI_SET});`]],
    ["1b. gán model vào biến cấp file", [`const v = prisma.variant;`], [`  await v.updateMany(${GHI_SET});`]],
    ["2. tách { variant } từ client", [], [`  const { variant } = prisma;`, `  await variant.updateMany(${GHI_SET});`]],
    ["2b. tách phương thức khỏi model", [], [`  const { updateMany } = prisma.variant;`, `  await updateMany(${GHI_SET});`]],
    ["3. truy cập bằng khoá chuỗi", [], [`  await prisma["variant"].updateMany(${GHI_SET});`]],
    ["4. Prisma.sql dựng riêng rồi truyền", [], ['  const q = Prisma.sql`UPDATE "Variant" SET "costPrice" = 1`;', `  await prisma.$executeRaw(q);`]],
    ["5. chuỗi SQL ở hằng cấp file", [`const SQL = 'UPDATE "Variant" SET "costPrice" = 1';`], [`  await prisma.$executeRawUnsafe(SQL);`]],
    ["truyền model của tx làm đối số", [], [`  await prisma.$transaction(async (tx) => ghiQua(tx.variant));`]],
  ];

  it.each(LOI)("%s", (_ten, capFile, than) => {
    const khong = viPhamGhiGiaVon(mau(...capFile, ...hamExport(...than)));
    expect(khong, "thiếu cổng phải đỏ").toEqual([`${ACTION}#sua: ghi giá vốn mà KHÔNG gọi ${TEN_CONG_GIA_VON}`]);
    expect(viPhamGhiGiaVon(mau(...capFile, ...hamExport(CONG, ...than))), "có cổng trước phải xanh").toEqual([]);
  });

  const THU_VIEN = ["src/lib/gia-von/ghi-mau.ts", `export async function ghiMau() {\n${GHI}\n}\nexport default ghiMau;`] as const;
  const actionNhap = (nhap: string, ...than: string[]) =>
    new Map<string, string>([THU_VIEN, ["src/lib/gia-von/index.ts", `export { ghiMau as ghiQuaBarrel } from "./ghi-mau";`], [ACTION, [`"use server";`, nhap, IMPORT_CONG, ...hamExport(...than)].join("\n")]]);

  it.each([
    ["6. helper qua import tương đối", `import { ghiMau } from "../gia-von/ghi-mau";`, `  await ghiMau();`],
    ["7. helper qua import namespace", `import * as gv from "@/lib/gia-von/ghi-mau";`, `  await gv.ghiMau();`],
    ["helper qua import mặc định", `import ghi from "@/lib/gia-von/ghi-mau";`, `  await ghi();`],
    ["helper qua barrel export … from", `import { ghiQuaBarrel } from "@/lib/gia-von";`, `  await ghiQuaBarrel();`],
    ["helper truyền làm callback (không gọi trực tiếp)", `import { ghiMau } from "@/lib/gia-von/ghi-mau";`, `  await prisma.$transaction(ghiMau);`],
  ])("%s", (_ten, nhap, goi) => {
    expect(viPhamGhiGiaVon(actionNhap(nhap, goi))).toEqual([`${ACTION}#sua: ghi giá vốn mà KHÔNG gọi ${TEN_CONG_GIA_VON}`]);
    expect(viPhamGhiGiaVon(actionNhap(nhap, CONG, goi))).toEqual([]);
  });

  it("8. action dạng export const s = boc(async () => …)", () => {
    const action = (...than: string[]) => mau(`export const sua = boc(async (nd: unknown) => {`, ...than, `});`);
    expect(viPhamGhiGiaVon(action(GHI))).toEqual([`${ACTION}#sua: ghi giá vốn mà KHÔNG gọi ${TEN_CONG_GIA_VON}`]);
    expect(viPhamGhiGiaVon(action(CONG, GHI))).toEqual([]);
  });

  it("9. route export const POST = congRoute(…, async () => …): ghi thẳng ⇒ đỏ; gọi thư viện giá vốn không cổng ⇒ đỏ", () => {
    const route = (ma: string) => new Map<string, string>([THU_VIEN, ["src/app/api/mau/route.ts", ma]]);
    expect(viPhamGhiGiaVon(route(`export const POST = congRoute("san-pham:sua", async () => {\n${GHI}\n});`))).toHaveLength(1);
    const goiThuVien = (...than: string[]) =>
      route([`import { ghiMau } from "@/lib/gia-von/ghi-mau";`, IMPORT_CONG, `export const POST = congRoute("san-pham:sua", async (nd: unknown) => {`, ...than, `  await ghiMau();`, `});`].join("\n"));
    expect(viPhamGhiGiaVon(goiThuVien())).toEqual([`src/app/api/mau/route.ts#POST: ghi giá vốn mà KHÔNG gọi ${TEN_CONG_GIA_VON}`]);
    expect(viPhamGhiGiaVon(goiThuVien(CONG))).toEqual([]);
  });

  it("10. ghi trong phương thức của đối tượng / lớp export", () => {
    expect(viPhamGhiGiaVon(mau(`export const api = {`, `  async sua() {`, GHI, `  },`, `};`))).toEqual([`${ACTION}#api.sua: ghi giá vốn mà KHÔNG gọi ${TEN_CONG_GIA_VON}`]);
    expect(viPhamGhiGiaVon(mau(`export class Api {`, `  async sua() {`, GHI, `  }`, `}`))).toEqual([`${ACTION}#Api.sua: ghi giá vốn mà KHÔNG gọi ${TEN_CONG_GIA_VON}`]);
  });

  it("11. gọi cổng rồi bỏ kết quả (hoặc gán mà không đọc) ⇒ không tính là qua cổng", () => {
    expect(viPhamGhiGiaVon(mau(...hamExport(`  await kiemQuyenXemGiaVon(nd);`, GHI)))).toHaveLength(1);
    expect(viPhamGhiGiaVon(mau(...hamExport(`  const g = await kiemQuyenXemGiaVon(nd);`, GHI)))).toHaveLength(1);
    expect(viPhamGhiGiaVon(mau(...hamExport(`  if (!(await kiemQuyenXemGiaVon(nd)).ok) return 0;`, GHI)))).toEqual([]);
  });

  it("cổng tự định nghĩa trùng tên (không import từ module cổng) ⇒ không tính", () => {
    const gia = new Map([[ACTION, [`"use server";`, `async function kiemQuyenXemGiaVon(_: unknown) { return { ok: true }; }`, ...hamExport(CONG, GHI)].join("\n")]]);
    expect(viPhamGhiGiaVon(gia)).toEqual([`${ACTION}#sua: ghi giá vốn mà KHÔNG gọi ${TEN_CONG_GIA_VON}`]);
  });

  it("câu lệnh cấp file chạm ghi (chạy lúc nạp module) ⇒ đỏ", () => {
    expect(viPhamGhiGiaVon(mau(`void (async () => {`, GHI, `})();`))).toHaveLength(1);
  });

  it("đọc dữ liệu quan hệ `it.variant` (không phải model) ⇒ không báo nhầm", () => {
    expect(viPhamGhiGiaVon(mau(...hamExport(`  const v = it.variant;`, `  dung(v, it.variant);`, `  return { variant: it.variant };`)))).toEqual([]);
  });
});

describe("đột biến chính mã thật trong bộ nhớ", () => {
  const dotBien = (rel: string, doi: (ma: string) => string) => {
    const ma = NGUON_THAT.get(rel);
    expect(ma, rel).toBeTruthy();
    const moi = doi(ma!);
    expect(moi).not.toBe(ma);
    return viPhamGhiGiaVon(new Map(NGUON_THAT).set(rel, moi));
  };

  it.each([
    ["src/lib/actions/luu-gia-von-nguong-san-pham.ts", "luuGiaVonVaNguongSanPham"],
    ["src/lib/actions/cost-price.ts", "importCostPrices"],
    ["src/lib/actions/dong-bo-gia-von-pancake.ts", "apGiaVonTheoPancake"],
  ])("bỏ lời gọi cổng giá vốn khỏi %s ⇒ đỏ đúng hàm %s", (rel, ham) => {
    const vp = dotBien(rel, (ma) => ma.replaceAll(`${TEN_CONG_GIA_VON}(`, "congKhacHan("));
    expect(vp.some((v) => v.startsWith(`${rel}#${ham}:`))).toBe(true);
  });

  it("chèn một câu ghi giá vốn lên ĐẦU thân action thật (trước mọi cổng) ⇒ đỏ", () => {
    const rel = "src/lib/actions/luu-gia-von-nguong-san-pham.ts";
    const vp = dotBien(rel, (ma) =>
      ma.replace(
        "export async function luuGiaVonVaNguongSanPham(dauVao: DauVaoLuuGiaVonNguong): Promise<ActionResult<KetQuaLuuGiaVonNguong>> {",
        (m) => `${m}\n  await prisma.variant.updateMany({ data: { costPrice: 1 } });`,
      ),
    );
    expect(vp).toEqual([`${rel}#luuGiaVonVaNguongSanPham: ${TEN_CONG_GIA_VON} đứng SAU câu ghi giá vốn đầu tiên`]);
  });

  it("thêm action mới ghi giá vốn không cổng vào file action thật ⇒ đỏ", () => {
    const rel = "src/lib/actions/cost-price.ts";
    const vp = dotBien(rel, (ma) => `${ma}\nexport async function suaLen(id: string) {\n  await prisma.variant.update({ where: { id }, data: { costPrice: 9 } });\n}\n`);
    expect(vp).toEqual([`${rel}#suaLen: ghi giá vốn mà KHÔNG gọi ${TEN_CONG_GIA_VON}`]);
  });
});
