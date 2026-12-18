import ts from "typescript";

import { coUseServerBatKy, docCay, laFileUseServer } from "./phan-tich-cong-bang-ast";

/**
 * Luật lưới "mọi đường ghi giá vốn (`Variant.costPrice`) trong mã ứng dụng phải gọi `kiemQuyenXemGiaVon(...)` TRƯỚC câu
 * ghi đầu tiên". Vì sao cần: quyền `san-pham:sua` cho phép sửa sản phẩm, nhưng giá vốn là thông tin chỉ người có
 * `gia-von-loi-nhuan:xem` được thấy/đổi — nhân viên thiếu quyền xem mà ghi được giá vốn là rò + sửa số tiền ngoài tầm.
 * Cổng `congAction("san-pham:sua")` KHÔNG đủ; mỗi action ghi giá vốn phải tự gọi cổng giá vốn.
 *
 * Cách làm (cây cú pháp, không regex dòng):
 *  1. Mỗi hàm cấp file (khai báo hoặc `const f = () =>`) có "ghi trực tiếp" khi thân chứa lời gọi ghi vào `variant`
 *     (`.variant.update|updateMany|upsert|create…|delete…`), lời gọi ghi `product` mang khoá `costPrice`, hoặc câu SQL
 *     thô `UPDATE|INSERT INTO "Variant"`.
 *  2. "Chạm ghi" lan theo lời gọi hàm CÙNG FILE hoặc hàm import từ file khác của `src/` (điểm cố định) — action gọi
 *     `ghiGiaVonTheoPancake` ở `src/lib/gia-von/**` vẫn bị nhận ra.
 *  3. Hàm export của file `"use server"` mà chạm ghi: lời gọi `kiemQuyenXemGiaVon` phải đứng TRƯỚC (theo vị trí mã) lời
 *     gọi ghi/lời gọi hàm chạm ghi đầu tiên.
 *  4. File KHÔNG phải action `"use server"` (route, trang, thư viện) mà chạm ghi trực tiếp ⇒ vi phạm, trừ thư viện
 *     `src/lib/gia-von/**` (chỉ được gọi từ hàm đã qua bước 3 — bước 3 bắt người gọi) và nhóm ingest/Bronze (khai ở
 *     `DUONG_DAN_NGOAI_LUAT`, mỗi nhóm có lý do).
 *
 * Thuần: nhận bản đồ {đường dẫn tương đối → mã nguồn}, trả danh sách vi phạm — để tự kiểm bằng mã đột biến.
 */

export const TEN_CONG_GIA_VON = "kiemQuyenXemGiaVon";

/** Nhóm đường ghi giá vốn KHÔNG đi qua cổng người dùng — mỗi nhóm một lý do; thêm nhóm mới phải có lý do ở đây. */
export const DUONG_DAN_NGOAI_LUAT: Readonly<Record<string, string>> = {
  "src/lib/ingest/": "ingest Pancake: bearer INGEST_SECRET, không có người dùng; chỉ prefill costPrice khi TẠO, không bao giờ ghi đè khi UPDATE",
  "src/app/api/ingest/": "route ingest xác thực bearer INGEST_SECRET (lưới route-ingest riêng soi); không có người dùng",
  "src/lib/bronze/": "dựng lại Silver từ kho thô: chỉ cột máy, không đụng costPrice (APP-OWNED)",
};

const THU_VIEN_GHI_DUOC_PHEP = "src/lib/gia-von/";
const OP_GHI = new Set(["update", "updateMany", "updateManyAndReturn", "upsert", "create", "createMany", "createManyAndReturn", "delete", "deleteMany"]);
const SQL_GHI_VARIANT = /\b(?:UPDATE\s+"?(?:app"?\."?)?Variant"?|INSERT\s+INTO\s+"?(?:app"?\."?)?Variant"?)/i;

type HamCapFile = { ten: string; xuat: boolean; than: ts.Node; vitri: number };
type Nut = { rel: string; ten: string; xuat: boolean; than: ts.Node; truc: number | null; goi: { ten: string; vitri: number }[]; cong: number | null };

function tenCuoi(e: ts.Expression): string | null {
  if (ts.isIdentifier(e)) return e.text;
  if (ts.isPropertyAccessExpression(e)) return e.name.text;
  return null;
}

/** Vị trí lời gọi ghi trực tiếp đầu tiên trong nút, hoặc null. */
function viTriGhiTrucTiep(node: ts.Node): number | null {
  let kq: number | null = null;
  const them = (n: ts.Node) => {
    const p = n.getStart();
    if (kq === null || p < kq) kq = p;
  };
  const di = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)) {
      const op = n.expression.name.text;
      const doiTuong = n.expression.expression;
      const mo = ts.isPropertyAccessExpression(doiTuong) ? doiTuong.name.text : null;
      if (OP_GHI.has(op) && mo === "variant") them(n);
      else if (OP_GHI.has(op) && mo === "product" && /\bcostPrice\b/.test(n.getText())) them(n);
      else if ((op === "$executeRaw" || op === "$executeRawUnsafe" || op === "$queryRaw" || op === "$queryRawUnsafe") && SQL_GHI_VARIANT.test(n.getText())) them(n);
    }
    if (ts.isTaggedTemplateExpression(n) && ts.isPropertyAccessExpression(n.tag)) {
      const op = n.tag.name.text;
      if ((op === "$executeRaw" || op === "$queryRaw") && SQL_GHI_VARIANT.test(n.getText())) them(n);
    }
    ts.forEachChild(n, di);
  };
  di(node);
  return kq;
}

function hamCapFile(sf: ts.SourceFile): HamCapFile[] {
  const ra: HamCapFile[] = [];
  const xuat = (st: ts.Node) => ts.canHaveModifiers(st) && (ts.getModifiers(st)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ?? false);
  for (const st of sf.statements) {
    if (ts.isFunctionDeclaration(st) && st.body && st.name) ra.push({ ten: st.name.text, xuat: xuat(st), than: st.body, vitri: st.getStart() });
    if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.initializer && (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer))) {
          ra.push({ ten: d.name.text, xuat: xuat(st), than: d.initializer.body, vitri: st.getStart() });
        }
      }
    }
  }
  return ra;
}

function nhapKhau(sf: ts.SourceFile, co: (rel: string) => string | null): Map<string, { rel: string; ten: string }> {
  const kq = new Map<string, { rel: string; ten: string }>();
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    const spec = st.moduleSpecifier.text;
    if (!spec.startsWith("@/")) continue;
    const rel = co(`src/${spec.slice(2)}`);
    const nb = st.importClause?.namedBindings;
    if (!rel || !nb || !ts.isNamedImports(nb)) continue;
    for (const e of nb.elements) kq.set(e.name.text, { rel, ten: (e.propertyName ?? e.name).text });
  }
  return kq;
}

function loiGoi(than: ts.Node): { ten: string; vitri: number }[] {
  const ra: { ten: string; vitri: number }[] = [];
  const di = (n: ts.Node): void => {
    if (ts.isCallExpression(n)) {
      const t = tenCuoi(n.expression);
      if (t) ra.push({ ten: t, vitri: n.getStart() });
    }
    ts.forEachChild(n, di);
  };
  di(than);
  return ra;
}

/** Bộ nhớ đệm cây cú pháp theo (đường dẫn, mã): các mẫu đột biến chỉ đổi một file nên không phải dựng lại cả `src/`. */
const DEM_CAY = new Map<string, { ma: string; sf: ts.SourceFile }>();
function cayCua(rel: string, ma: string): ts.SourceFile {
  const c = DEM_CAY.get(rel);
  if (c && c.ma === ma) return c.sf;
  const sf = docCay(ma, rel);
  DEM_CAY.set(rel, { ma, sf });
  return sf;
}

export type KetQuaPhanTichGhiGiaVon = { viPham: string[]; duongAction: string[] };

export function viPhamGhiGiaVon(nguon: ReadonlyMap<string, string>): string[] {
  return phanTichGhiGiaVon(nguon).viPham;
}

/** Các hàm export của file `"use server"` chạm ghi (đếm đường — lưới không được xanh suông vì tập rỗng). */
export function duongGhiGiaVonCuaAction(nguon: ReadonlyMap<string, string>): string[] {
  return phanTichGhiGiaVon(nguon).duongAction;
}

export function phanTichGhiGiaVon(nguon: ReadonlyMap<string, string>): KetQuaPhanTichGhiGiaVon {
  const duoiDuocThu = ["", ".ts", ".tsx", "/index.ts"];
  const timFile = (goc: string): string | null => {
    for (const d of duoiDuocThu) if (nguon.has(goc + d)) return goc + d;
    return null;
  };
  const cay = new Map<string, ts.SourceFile>();
  for (const [rel, ma] of nguon) cay.set(rel, cayCua(rel, ma));

  const nut = new Map<string, Nut>();
  const nhapCuaFile = new Map<string, Map<string, { rel: string; ten: string }>>();
  for (const [rel, sf] of cay) {
    nhapCuaFile.set(rel, nhapKhau(sf, timFile));
    for (const h of hamCapFile(sf)) {
      const goi = loiGoi(h.than);
      const cong = goi.filter((g) => g.ten === TEN_CONG_GIA_VON).map((g) => g.vitri);
      nut.set(`${rel}#${h.ten}`, {
        rel,
        ten: h.ten,
        xuat: h.xuat,
        than: h.than,
        truc: viTriGhiTrucTiep(h.than),
        goi,
        cong: cong.length ? Math.min(...cong) : null,
      });
    }
  }

  /** Nút đích của một lời gọi: hàm cùng file hoặc hàm import từ file khác của `src/`. */
  const dich = (n: Nut, ten: string): string | null => {
    if (nut.has(`${n.rel}#${ten}`)) return `${n.rel}#${ten}`;
    const nb = nhapCuaFile.get(n.rel)?.get(ten);
    return nb && nut.has(`${nb.rel}#${nb.ten}`) ? `${nb.rel}#${nb.ten}` : null;
  };

  // Điểm cố định: nút "chạm ghi" = ghi trực tiếp hoặc gọi nút chạm ghi.
  const chamGhi = new Set<string>();
  for (const [k, n] of nut) if (n.truc !== null) chamGhi.add(k);
  for (let doi = true; doi; ) {
    doi = false;
    for (const [k, n] of nut) {
      if (chamGhi.has(k)) continue;
      if (n.goi.some((g) => { const d = dich(n, g.ten); return d !== null && chamGhi.has(d); })) {
        chamGhi.add(k);
        doi = true;
      }
    }
  }

  const ngoaiLuat = (rel: string) => Object.keys(DUONG_DAN_NGOAI_LUAT).some((p) => rel.startsWith(p));
  const vp: string[] = [];
  const duongAction: string[] = [];
  for (const [k, n] of nut) {
    if (!chamGhi.has(k) || ngoaiLuat(n.rel)) continue;
    const sf = cay.get(n.rel)!;
    const laAction = laFileUseServer(sf) || coUseServerBatKy(sf);
    const viTriGhi = Math.min(
      ...[n.truc, ...n.goi.map((g) => { const d = dich(n, g.ten); return d !== null && chamGhi.has(d) ? g.vitri : null; })].filter((x): x is number => x !== null),
    );
    if (laAction) {
      if (!n.xuat) continue; // hàm nội bộ: bị soi qua hàm export gọi nó
      duongAction.push(k);
      if (n.cong === null) vp.push(`${k}: ghi giá vốn mà KHÔNG gọi ${TEN_CONG_GIA_VON}`);
      else if (n.cong > viTriGhi) vp.push(`${k}: ${TEN_CONG_GIA_VON} đứng SAU câu ghi giá vốn đầu tiên`);
    } else if (n.truc !== null && !n.rel.startsWith(THU_VIEN_GHI_DUOC_PHEP)) {
      vp.push(`${k}: ghi thẳng Variant ngoài action "use server" và ngoài ${THU_VIEN_GHI_DUOC_PHEP}`);
    }
  }
  return { viPham: vp.sort(), duongAction: duongAction.sort() };
}
