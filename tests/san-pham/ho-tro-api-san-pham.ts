/**
 * Đồ dùng chung của test route Sản phẩm (chi tiết + xuất Excel): người dùng giả theo mức quyền, gọi route với URL giả,
 * đọc lại file xlsx theo TỪNG Ô (kiểu ô + giá trị + công thức) để khẳng định ô tiền là số và ô độc là chữ trơn.
 */
import * as XLSX from "xlsx";

import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import type { NguoiDung } from "@/lib/quyen/nguoi-dung-phien";

import { nguoiDungGia } from "../helpers/nguoi-dung-gia";

export const ACTOR_API_SAN_PHAM = "test-api-san-pham";

/** Chủ shop: mọi quyền, kể cả giá vốn. */
export const NGUOI_DAY_DU: NguoiDung = nguoiDungGia({ id: ACTOR_API_SAN_PHAM, email: "day-du@hogikids.test", role: "OWNER" });

/** Nhân viên thấy sản phẩm + xuất file nhưng KHÔNG thấy giá vốn. */
export function nguoiThieuGiaVon(quyen: readonly Quyen[] = ["san-pham:xem", "xuat-du-lieu"]): NguoiDung {
  return nguoiDungGia({ id: ACTOR_API_SAN_PHAM, email: "che@hogikids.test", role: "STAFF", quyen: new Set(quyen) });
}

export const req = (duongDan: string) => new Request(`http://localhost${duongDan}`);

export type OXlsx = { t: string; v: string | number | boolean | Date | undefined; f?: string };
export type BangXlsx = { tieuDe: string[]; dong: Record<string, OXlsx>[] };

/** Đọc một sheet theo từng ô; ô vắng ⇒ khoá vắng trong dòng (phân biệt "ô trống" với chuỗi rỗng). */
export function docXlsx(buf: ArrayBuffer): { tenSheet: string[]; bang: (ten: string) => BangXlsx } {
  const wb = XLSX.read(Buffer.from(buf));
  return {
    tenSheet: wb.SheetNames,
    bang(ten) {
      const ws = wb.Sheets[ten];
      const vung = XLSX.utils.decode_range(ws["!ref"] ?? "A1:A1");
      const tieuDe: string[] = [];
      for (let c = vung.s.c; c <= vung.e.c; c++) tieuDe.push(String(ws[XLSX.utils.encode_cell({ r: vung.s.r, c })]?.v ?? ""));
      const dong: Record<string, OXlsx>[] = [];
      for (let r = vung.s.r + 1; r <= vung.e.r; r++) {
        const d: Record<string, OXlsx> = {};
        for (let c = vung.s.c; c <= vung.e.c; c++) {
          const o = ws[XLSX.utils.encode_cell({ r, c })] as OXlsx | undefined;
          if (o) d[tieuDe[c - vung.s.c]] = o;
        }
        dong.push(d);
      }
      return { tieuDe, dong };
    },
  };
}

/** Mọi chuỗi trong mọi ô của mọi sheet (kể cả tiêu đề) + tên sheet — để dò token cấm. */
export function mocChuoiMoiO(buf: ArrayBuffer): string {
  const wb = XLSX.read(Buffer.from(buf));
  const ra: string[] = [...wb.SheetNames];
  for (const ten of wb.SheetNames) {
    for (const [diaChi, o] of Object.entries(wb.Sheets[ten])) {
      if (diaChi.startsWith("!")) continue;
      ra.push(String((o as OXlsx).v ?? ""));
    }
  }
  return ra.join("\n");
}

/** Mọi khoá của một giá trị JSON, đệ quy. */
export function moiKhoaJson(x: unknown, ra: Set<string> = new Set()): Set<string> {
  if (Array.isArray(x)) for (const p of x) moiKhoaJson(p, ra);
  else if (x && typeof x === "object") {
    for (const [k, v] of Object.entries(x)) {
      ra.add(k);
      moiKhoaJson(v, ra);
    }
  }
  return ra;
}
