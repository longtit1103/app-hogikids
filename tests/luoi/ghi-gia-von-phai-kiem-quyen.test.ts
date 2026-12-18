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

  it("nhóm ingest được ngoại lệ", () => {
    expect(viPhamGhiGiaVon(new Map([["src/lib/ingest/mau.ts", `export async function up() {\n${GHI}\n}`]]))).toEqual([]);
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
