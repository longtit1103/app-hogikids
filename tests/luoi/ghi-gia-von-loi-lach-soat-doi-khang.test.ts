import { describe, expect, it } from "vitest";

import { viPhamGhiGiaVon } from "./luat-ghi-gia-von-phai-kiem-quyen";

/**
 * Lối lách + ca báo nhầm của lưới ghi giá vốn đo bằng soát đối kháng 21/12 (bản đầu bắt được 1/30 mẫu). Mỗi mẫu lách
 * PHẢI đỏ; mỗi mẫu vô hại PHẢI xanh. Luật + danh sách giới hạn chấp nhận ở `luat-ghi-gia-von-phai-kiem-quyen.ts`.
 */

const A = "src/lib/actions/mau.ts";
const IC = `import { kiemQuyenXemGiaVon } from "@/lib/actions/cong-gia-von";`;
const GHI = `await prisma.variant.updateMany({ where: { sku: "A" }, data: { costPrice: 1 } });`;
const CONG = `const g = await kiemQuyenXemGiaVon(nd); if (!g.ok) return g;`;
type Tep = [string, string];
const TV: Tep = ["src/lib/gia-von/ghi-mau.ts", `export async function ghiMau() { ${GHI} }`];
const act = (...l: string[]) => [`"use server";`, IC, ...l].join("\n");
const goiTV = (duongDan: string, than: string): Tep => [duongDan, `import { ghiMau } from "@/lib/gia-von/ghi-mau";\n${than}`];

const PHAI_DO: [string, [string, string][]][] = [
  ["export { sua } cuối file", [[A, act(`async function sua(nd: unknown) { ${GHI} }`, `export { sua };`)]]],
  ["export { sua as default }", [[A, act(`async function sua(nd: unknown) { ${GHI} }`, `export { sua as default };`)]]],
  ["đối tượng hai phương thức: cổng ở a, ghi ở b", [[A, act(`export const api = { async a(nd: unknown) { ${CONG} }, async b() { ${GHI} } };`)]]],
  ["cổng nằm trong closure không gọi", [[A, act(`export async function sua(nd: unknown) { const kiem = async () => { ${CONG} }; ${GHI} }`)]]],
  [
    "cổng và câu ghi chạy song song trong Promise.all",
    [[A, act(`export async function sua(nd: unknown) { const [g] = await Promise.all([kiemQuyenXemGiaVon(nd), prisma.variant.updateMany({ data: { costPrice: 1 } })]); if (!g.ok) return g; }`)]],
  ],
  ["cổng .catch nuốt kết quả", [[A, act(`export async function sua(nd: unknown) { await kiemQuyenXemGiaVon(nd).catch(() => null); ${GHI} }`)]]],
  ["tách biến khi export: export const { sua } = {...}", [[A, act(`export const { sua } = { sua: async () => { ${GHI} } };`)]]],
  [
    "route export const { POST } = taoHandler() từ thư viện giá vốn",
    [
      TV,
      ["src/lib/gia-von/tao.ts", `import { ghiMau } from "./ghi-mau";\nexport function taoHandler() { return { POST: async () => { await ghiMau(); } }; }`],
      ["src/app/api/mau/route.ts", `import { taoHandler } from "@/lib/gia-von/tao";\nexport const { POST } = taoHandler();`],
    ],
  ],
  ["import() động thư viện ghi", [TV, [A, act(`export async function sua(nd: unknown) { const m = await import("@/lib/gia-von/ghi-mau"); await m.ghiMau(); }`)]]],
  [
    "barrel export * as ns",
    [TV, ["src/lib/gia-von/index.ts", `export * as gv from "./ghi-mau";`], [A, act(`import { gv } from "@/lib/gia-von";`, `export async function sua(nd: unknown) { await gv.ghiMau(); }`)]],
  ],
  ["import có đuôi .js", [TV, [A, act(`import { ghiMau } from "@/lib/gia-von/ghi-mau.js";`, `export async function sua(nd: unknown) { await ghiMau(); }`)]]],
  [
    "thư viện ghi là file .js",
    [["src/lib/gia-von/ghi-mau.js", `export async function ghiMau() { ${GHI} }`], [A, act(`import { ghiMau } from "@/lib/gia-von/ghi-mau";`, `export async function sua(nd: unknown) { await ghiMau(); }`)]],
  ],
  ["server component src/components gọi thư viện ghi", [TV, goiTV("src/components/x.tsx", `export default async function X() { await ghiMau(); return null; }`)]],
  ["src/proxy.ts gọi thư viện ghi", [TV, goiTV("src/proxy.ts", `export async function proxy() { await ghiMau(); }`)]],
  [
    "thư viện trung gian (không ghi trực tiếp) gọi từ src/components",
    [TV, goiTV("src/lib/san-pham/dv.ts", `export async function capNhat() { await ghiMau(); }`), ["src/components/x.tsx", `import { capNhat } from "@/lib/san-pham/dv";\nexport default async function X() { await capNhat(); return null; }`]],
  ],
  [
    "action gọi helper ingest nhận data từ người gọi",
    [
      ["src/lib/ingest/ghi.ts", `export async function ghiBienThe(id: string, data: object) { await prisma.variant.update({ where: { id }, data }); }`],
      [A, act(`import { ghiBienThe } from "@/lib/ingest/ghi";`, `export async function sua(nd: unknown) { await ghiBienThe("x", { costPrice: 1 }); }`)],
    ],
  ],
  ["ingest: data viết tắt chứa costPrice", [["src/lib/ingest/m.ts", `export async function up() { const data = { costPrice: 1 }; await prisma.variant.update({ where: { id: "a" }, data }); }`]]],
  ["ingest: upsert vế update spread", [["src/lib/ingest/m.ts", `export async function up() { const u = { costPrice: 1 }; await prisma.variant.upsert({ where: { id: "a" }, create: {}, update: { ...u } }); }`]]],
  [
    "ingest: INSERT … ON CONFLICT DO UPDATE SET costPrice",
    [["src/lib/ingest/m.ts", 'export async function up() { await prisma.$executeRaw`INSERT INTO "Variant" ("id","costPrice") VALUES (1, 2) ON CONFLICT ("id") DO UPDATE SET "costPrice" = EXCLUDED."costPrice"`; }']],
  ],
  ["ingest gọi thư viện ghi giá vốn", [TV, goiTV("src/lib/ingest/m.ts", `export async function up() { await ghiMau(); }`)]],
  ['SQL UPDATE ONLY "Variant"', [[A, act('export async function sua(nd: unknown) { await prisma.$executeRaw`UPDATE ONLY "Variant" SET "costPrice" = 1`; }')]]],
  ['SQL MERGE INTO "Variant"', [[A, act('export async function sua(nd: unknown) { await prisma.$executeRaw`MERGE INTO "Variant" v USING (SELECT 1) s ON true WHEN MATCHED THEN UPDATE SET "costPrice" = 1`; }')]]],
  ["SQL chú thích giữa UPDATE và bảng", [[A, act('export async function sua(nd: unknown) { await prisma.$executeRaw`UPDATE /*x*/ "Variant" SET "costPrice" = 1`; }')]]],
  ["ghi lồng variant qua model khác", [[A, act(`export async function sua(nd: unknown) { await prisma.orderItem.update({ where: { id: "a" }, data: { variant: { update: { costPrice: 1 } } } }); }`)]]],
  [
    "ghi lồng variants qua product, data từ biến",
    [[A, act(`export async function sua(nd: { d: object }) { await prisma.product.update({ where: { id: "a" }, data: { variants: { updateMany: { where: {}, data: nd.d } } } }); }`)]],
  ],
  [
    "import { prisma as db } rồi truyền db.variant",
    [
      ["src/lib/khac/ghi.ts", `export async function ghiQua(m: any) { await m.updateMany({ data: { costPrice: 1 } }); }`],
      [A, act(`import { prisma as db } from "@/lib/db";`, `import { ghiQua } from "@/lib/khac/ghi";`, `export async function sua(nd: unknown) { await ghiQua(db.variant); }`)],
    ],
  ],
  [
    "tham số không khai kiểu của $transaction truyền t.variant",
    [
      ["src/lib/khac/ghi.ts", `export async function ghiQua(m: any) { await m.updateMany({ data: { costPrice: 1 } }); }`],
      [A, act(`import { ghiQua } from "@/lib/khac/ghi";`, `export async function sua(nd: unknown) { await prisma.$transaction(async (t) => ghiQua(t.variant)); }`)],
    ],
  ],
  ["namespace trong thư viện ghi thẳng", [["src/lib/khac/ns.ts", `export namespace api { export async function sua() { ${GHI} } }`]]],
  ["cổng giả cùng tên khai trong thân che cổng thật", [[A, act(`export async function sua(nd: unknown) { const kiemQuyenXemGiaVon = async (_: unknown) => ({ ok: true }); ${CONG} ${GHI} }`)]]],
];

const PHAI_XANH: [string, [string, string][]][] = [
  ["chuỗi log 'update variant' ở thư viện", [["src/lib/khac/log.ts", `export function f() { console.warn("Bỏ qua update variant vì thiếu SKU"); }`]]],
  ["chuỗi 'insert into variants' ở thư viện", [["src/lib/khac/log.ts", `export const NHAN = "insert into variants hàng loạt";`]]],
  [
    "product.update chỉ đổi tên, select costPrice",
    [[A, act(`export async function doiTen(id: string) { return prisma.product.update({ where: { id }, data: { name: "x" }, select: { variants: { select: { costPrice: true } } } }); }`)]],
  ],
  ["chú thích nhắc costPrice trong product.update", [["src/lib/khac/sp.ts", `export async function f(id: string) { await prisma.product.update({ where: { id }, data: { name: "x" /* không đụng costPrice */ } }); }`]]],
  ["ingest updateMany có chú thích nhắc costPrice", [["src/lib/ingest/m.ts", `export async function f() { await prisma.variant.updateMany({ where: {}, data: { stock: 1 /* không đụng costPrice */ } }); }`]]],
  ["Set tên variant .delete ở client component", [["src/components/loc.tsx", `export function Loc() { const chon = { variant: new Set<string>() }; chon.variant.delete("a"); return null; }`]]],
  [
    "biến cục bộ trùng tên hằng SQL cấp file",
    [
      [
        A,
        act(
          `const sql = 'UPDATE "Variant" SET "costPrice" = 1';`,
          `async function ghi(nd: unknown) { const g = await kiemQuyenXemGiaVon(nd); if (!g.ok) return; await prisma.$executeRawUnsafe(sql); }`,
          `export async function docBaoCao() { const sql = "SELECT 1"; return prisma.$queryRawUnsafe(sql); }`,
        ),
      ],
    ],
  ],
  [
    "route có hàm cục bộ trùng tên hàm ghi ở file khác",
    [
      ["src/lib/gia-von/x.ts", `export async function ghi() { await prisma.variant.updateMany({ data: { costPrice: 1 } }); }`],
      ["src/app/api/r/route.ts", `export async function GET() { const ghi = (s: string) => s; return ghi("ok"); }`],
    ],
  ],
  ["ingest prefill costPrice chỉ ở vế create", [["src/lib/ingest/m.ts", `export async function up() { await prisma.variant.upsert({ where: { sku: "A" }, create: { sku: "A", costPrice: 1 }, update: { stock: 2 } }); }`]]],
];

describe("lưới ghi giá vốn — lối lách đo bằng soát đối kháng phải đỏ", () => {
  it.each(PHAI_DO)("%s", (_ten, tep) => {
    expect(viPhamGhiGiaVon(new Map(tep)).length).toBeGreaterThan(0);
  });
  it("có cổng đứng trước thì cùng các mẫu đó xanh (đối chứng âm cho export { sua } / import() động)", () => {
    expect(viPhamGhiGiaVon(new Map([[A, act(`async function sua(nd: unknown) { ${CONG} ${GHI} }`, `export { sua };`)]]))).toEqual([]);
    expect(
      viPhamGhiGiaVon(new Map([TV, [A, act(`export async function sua(nd: unknown) { ${CONG} const m = await import("@/lib/gia-von/ghi-mau"); await m.ghiMau(); }`)]])),
    ).toEqual([]);
  });
});

describe("lưới ghi giá vốn — mẫu vô hại không báo nhầm", () => {
  it.each(PHAI_XANH)("%s", (_ten, tep) => {
    expect(viPhamGhiGiaVon(new Map(tep))).toEqual([]);
  });
});
