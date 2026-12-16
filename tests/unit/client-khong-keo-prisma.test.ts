import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Component `"use client"` không được kéo `@/lib/prisma` vào gói trình duyệt qua import GIÁ TRỊ (kể cả bắc cầu
 * qua module lib). Lọt một lần là Turbopack báo "Module not found: Can't resolve 'dns'" (thư viện `pg`) và MỌI
 * trang dev hiện lỗi build — `tsc` + Vitest không bắt được vì chỉ bộ đóng gói phân biệt server/client.
 *
 * Đi theo import giá trị `@/…` (bỏ `import type`, bỏ specifier toàn `type`); DỪNG ở file `"use server"` (action là
 * ranh giới RPC, client gọi được dù action đọc DB).
 */
const GOC = path.resolve(__dirname, "../..");
const SRC = path.join(GOC, "src");
const DICH_CAM = path.join(SRC, "lib/prisma.ts");

const RE_IMPORT = /(?:^|\n)\s*(import|export)\s+(type\s+)?([\s\S]*?)\s*from\s*["']([^"']+)["']/g;
const RE_IMPORT_TRON = /(?:^|\n)\s*import\s+["']([^"']+)["']/g;

function laChiKieu(loaiType: string | undefined, phanDau: string): boolean {
  if (loaiType) return true;
  const ngoac = /^\{([\s\S]*)\}$/.exec(phanDau.trim());
  if (!ngoac) return false; // default / namespace import ⇒ giá trị
  const ten = ngoac[1].split(",").map((t) => t.trim()).filter(Boolean);
  return ten.length > 0 && ten.every((t) => t.startsWith("type "));
}

function giaiDuongDan(spec: string): string | null {
  if (!spec.startsWith("@/")) return null;
  const goc = path.join(SRC, spec.slice(2));
  for (const duoi of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    const f = goc + duoi;
    if (existsSync(f) && statSync(f).isFile()) return f;
  }
  return null;
}

const boNho = new Map<string, string>();
function doc(f: string): string {
  let s = boNho.get(f);
  if (s === undefined) {
    s = readFileSync(f, "utf8");
    boNho.set(f, s);
  }
  return s;
}

function importGiaTri(f: string): string[] {
  const ma = doc(f);
  const ra: string[] = [];
  for (const m of ma.matchAll(RE_IMPORT)) {
    if (laChiKieu(m[2], m[3])) continue;
    const dich = giaiDuongDan(m[4]);
    if (dich) ra.push(dich);
  }
  for (const m of ma.matchAll(RE_IMPORT_TRON)) {
    const dich = giaiDuongDan(m[1]);
    if (dich) ra.push(dich);
  }
  return ra;
}

const laUseServer = (f: string) => /^\s*["']use server["']/.test(doc(f));
const laUseClient = (f: string) => /^\s*["']use client["']/.test(doc(f));

/** Đường import từ `goc` tới `@/lib/prisma` (null = không có). */
function duongToiPrisma(goc: string): string[] | null {
  const truoc = new Map<string, string | null>([[goc, null]]);
  const hang = [goc];
  while (hang.length > 0) {
    const f = hang.shift() as string;
    if (f === DICH_CAM) {
      const duong: string[] = [];
      for (let c: string | null = f; c !== null; c = truoc.get(c) ?? null) duong.unshift(path.relative(GOC, c));
      return duong;
    }
    if (f !== goc && laUseServer(f)) continue;
    for (const d of importGiaTri(f)) {
      if (truoc.has(d)) continue;
      truoc.set(d, f);
      hang.push(d);
    }
  }
  return null;
}

function moiFile(thuMuc: string): string[] {
  return readdirSync(thuMuc, { recursive: true, encoding: "utf8" })
    .map((f) => path.join(thuMuc, f))
    .filter((f) => /\.tsx?$/.test(f) && statSync(f).isFile());
}

describe("client component không kéo Prisma vào gói trình duyệt", () => {
  const client = moiFile(SRC).filter(laUseClient);

  it("quét được component client (chặn lưới xanh rỗng)", () => {
    expect(client.length).toBeGreaterThan(50);
  });

  it("phát hiện đúng đường bắc cầu lib → prisma (tự kiểm của bộ dò)", () => {
    expect(duongToiPrisma(path.join(SRC, "lib/so-quy/doi-chieu-so-du-chot.ts"))).not.toBeNull();
  });

  it("không file \"use client\" nào import giá trị dẫn tới @/lib/prisma", () => {
    const vi = client.flatMap((f) => {
      const d = duongToiPrisma(f);
      return d === null ? [] : [d.join(" → ")];
    });
    expect(vi).toEqual([]);
  });
});
