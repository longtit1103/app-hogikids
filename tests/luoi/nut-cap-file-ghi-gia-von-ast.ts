import path from "node:path";

import ts from "typescript";

import { boBoc, tenBienCuaFile, viTriGhiTrucTiep } from "./nhan-dien-ghi-gia-von-ast";

/**
 * Dựng "nút cấp file" cho lưới "ghi giá vốn phải kiểm quyền" (`luat-ghi-gia-von-phai-kiem-quyen.ts` nối đồ thị + áp luật).
 * Nút = hàm, hằng/biến (kể cả `export const x = boc(async () => …)`, tách `export const { a } = …`), TỪNG phương thức của
 * đối tượng/lớp cấp file (`api.sua` — cổng ở phương thức này không che phương thức khác), namespace, `export default`,
 * và câu lệnh chạy lúc nạp module. Mỗi nút mang:
 *  - `truc`: vị trí câu ghi trực tiếp đầu tiên;
 *  - `thamChieu`: mọi tham chiếu tên (gọi, truyền làm callback, dùng hằng SQL, `import("…")` động) — tên khai cục bộ
 *    trong nút (che tên cấp file) không tính;
 *  - `cong`: vị trí lời gọi cổng hợp lệ đầu tiên (xem `viTriCong`).
 */

export const TEN_CONG_GIA_VON = "kiemQuyenXemGiaVon";
/** Module của cổng — tên cổng chỉ được tính khi import từ đây (tự định nghĩa hàm trùng tên không phải cổng). */
export const MODULE_CONG_GIA_VON = "src/lib/actions/cong-gia-von";

/** `ns`: `ns.ten` qua import namespace / `export * as`; `tep`: cả một file (import động). */
export type ThamChieu = { ten: string; vitri: number; ns?: string; tep?: string };
export type NutTho = {
  ten: string;
  xuat: boolean;
  /** Câu lệnh chạy lúc nạp module. */
  capFile: boolean;
  /** Nút gộp của đối tượng/lớp: chỉ để lan "chạm ghi" khi bị tham chiếu nguyên khối; luật soi từng phương thức. */
  chiLan: boolean;
  truc: number | null;
  thamChieu: ThamChieu[];
  cong: number | null;
};
/** Tên cục bộ → (file nguồn, tên export ở file đó). */
export type BangNhap = Map<string, { rel: string; ten: string }>;
export type PhanTichFile = {
  nut: NutTho[];
  nhap: BangNhap;
  /** `import * as ns` → file nguồn. */
  khongGian: Map<string, string>;
  /** Re-export có tên: tên export → (file, tên ở file đó) — kể cả `export { a as b }` cục bộ. */
  biDanh: BangNhap;
  /** `export * from "…"`. */
  xuatHet: string[];
  /** `export * as ns from "…"`: tên → file. */
  xuatKhongGian: Map<string, string>;
};

const laHam = (n: ts.Node): n is ts.FunctionLikeDeclaration =>
  ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isMethodDeclaration(n) || ts.isGetAccessor(n) || ts.isSetAccessor(n) || ts.isConstructorDeclaration(n);

/** Định danh này là TÊN được khai / tên thuộc tính / tên kiểu — không phải tham chiếu giá trị. */
function laTenKhai(id: ts.Identifier): boolean {
  const p = id.parent;
  return (
    (ts.isPropertyAccessExpression(p) && p.name === id) ||
    ((ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p) || ts.isPropertyDeclaration(p) || ts.isPropertySignature(p) || ts.isGetAccessor(p) || ts.isSetAccessor(p) || ts.isEnumMember(p)) && p.name === id) ||
    (ts.isBindingElement(p) && (p.propertyName === id || p.name === id)) ||
    (ts.isParameter(p) && p.name === id) ||
    ((ts.isFunctionDeclaration(p) || ts.isFunctionExpression(p) || ts.isClassDeclaration(p) || ts.isClassExpression(p) || ts.isVariableDeclaration(p)) && p.name === id) ||
    ts.isJsxAttribute(p) ||
    ts.isTypeReferenceNode(p) ||
    ts.isQualifiedName(p) ||
    ts.isTypeQueryNode(p)
  );
}

/** Tên khai CỤC BỘ trong nút (biến, tham số, hàm/lớp lồng) — che tên cấp file cùng tên. */
function tenKhaiCucBo(than: ts.Node): Set<string> {
  const ra = new Set<string>();
  const di = (n: ts.Node): void => {
    if ((ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isBindingElement(n)) && ts.isIdentifier(n.name)) ra.add(n.name.text);
    if (n !== than && (ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n)) && n.name) ra.add(n.name.text);
    ts.forEachChild(n, di);
  };
  di(than);
  return ra;
}

function thamChieuTrong(than: ts.Node, timTep: (spec: string) => string | null): ThamChieu[] {
  const cucBo = tenKhaiCucBo(than);
  const ra: ThamChieu[] = [];
  const di = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) {
      const tep = timTep(n.arguments[0].text);
      if (tep) ra.push({ ten: "*", vitri: n.getStart(), tep });
    }
    if (ts.isPropertyAccessExpression(n) && ts.isIdentifier(n.expression) && !cucBo.has(n.expression.text)) {
      ra.push({ ten: n.name.text, vitri: n.getStart(), ns: n.expression.text });
    }
    if (ts.isIdentifier(n) && !laTenKhai(n) && !cucBo.has(n.text)) ra.push({ ten: n.text, vitri: n.getStart() });
    ts.forEachChild(n, di);
  };
  di(than);
  return ra;
}

/** Hàm "lối vào" của nút: chính nó nếu là hàm, hoặc hàm (cuối) được bọc trong lời gọi `boc(…, async () => …)`. */
function hamVao(than: ts.Node): ts.Node {
  if (laHam(than)) return than;
  if (ts.isVariableDeclaration(than) && than.initializer) return hamVao(boBoc(than.initializer));
  if (ts.isPropertyAssignment(than)) return hamVao(boBoc(than.initializer));
  if (ts.isCallExpression(than)) {
    for (let i = than.arguments.length - 1; i >= 0; i--) {
      const a = boBoc(than.arguments[i]);
      if (laHam(a) || ts.isCallExpression(a)) return hamVao(a);
    }
  }
  return than;
}

/**
 * Vị trí lời gọi cổng HỢP LỆ đầu tiên:
 *  - tên cổng import từ module cổng, không bị tên cục bộ trùng tên che;
 *  - nằm thẳng trong hàm lối vào (không trong hàm lồng — closure có thể không bao giờ chạy);
 *  - được `await` rồi KẾT QUẢ dùng tiếp: `const g = await kiem(…)` mà `g` còn được nhắc, hay nằm trong biểu thức
 *    (`if (!(await kiem(…)).ok)`). Không tính: câu lệnh trơn, `void`, `kiem(…).catch(…)`, phần tử `Promise.all([…])` /
 *    đối số lời gọi khác (chạy song song với câu ghi).
 */
function viTriCong(than: ts.Node, coImportCong: boolean): number | null {
  if (!coImportCong || tenKhaiCucBo(than).has(TEN_CONG_GIA_VON)) return null;
  const vao = hamVao(than);
  let kq: number | null = null;
  const thangTrongVao = (n: ts.Node): boolean => {
    for (let p = n.parent; p; p = p.parent) {
      if (p === vao) return true;
      if (laHam(p)) return false;
    }
    return vao === than && !laHam(than); // nút không phải hàm (hiếm): chấp nhận như cũ
  };
  const dungKetQua = (goi: ts.CallExpression): boolean => {
    if (ts.isPropertyAccessExpression(goi.parent) || ts.isElementAccessExpression(goi.parent)) return false; // `.catch(…)`/`.then(…)`
    let con: ts.Node = goi;
    let p: ts.Node = goi.parent;
    while (ts.isAwaitExpression(p) || ts.isParenthesizedExpression(p) || ts.isNonNullExpression(p)) {
      con = p;
      p = p.parent;
    }
    if (!ts.isAwaitExpression(con) && !(ts.isParenthesizedExpression(con) && ts.isAwaitExpression(con.expression))) return false;
    if (ts.isExpressionStatement(p) || ts.isVoidExpression(p) || ts.isArrayLiteralExpression(p) || (ts.isCallExpression(p) && p.expression !== con)) return false;
    if (ts.isVariableDeclaration(p)) {
      if (!ts.isIdentifier(p.name)) return true; // tách `{ ok }` ⇒ dùng
      const ten = p.name.text;
      let lan = 0;
      const dem = (n: ts.Node): void => {
        if (ts.isIdentifier(n) && n.text === ten && n !== p.name) lan++;
        ts.forEachChild(n, dem);
      };
      dem(vao);
      return lan > 0;
    }
    return true;
  };
  const di = (n: ts.Node): void => {
    if (ts.isCallExpression(n)) {
      const e = boBoc(n.expression);
      const ten = ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? e.name.text : null;
      if (ten === TEN_CONG_GIA_VON && thangTrongVao(n) && dungKetQua(n)) {
        const p = n.getStart();
        if (kq === null || p < kq) kq = p;
      }
    }
    ts.forEachChild(n, di);
  };
  di(vao);
  return kq;
}

/** Đặc tả module (`@/…`, `./…`, `../…`) → khoá file nguồn (bỏ đuôi `.js`…) trong `src/`, hoặc null nếu là gói ngoài. */
function khoaModule(rel: string, spec: string): string | null {
  const bo = spec.replace(/\.(?:js|jsx|mjs|cjs)$/, "");
  if (bo.startsWith("@/")) return `src/${bo.slice(2)}`;
  if (bo.startsWith("./") || bo.startsWith("../")) return path.posix.normalize(path.posix.join(path.posix.dirname(rel), bo));
  return null;
}

const coModifier = (n: ts.Node, k: ts.SyntaxKind) => ts.canHaveModifiers(n) && (ts.getModifiers(n)?.some((m) => m.kind === k) ?? false);

export function phanTichFile(rel: string, sf: ts.SourceFile, timFile: (goc: string) => string | null): PhanTichFile {
  const timTep = (spec: string) => {
    const goc = khoaModule(rel, spec);
    return goc ? timFile(goc) : null;
  };
  const nhap: BangNhap = new Map();
  const khongGian = new Map<string, string>();
  const biDanh: BangNhap = new Map();
  const xuatHet: string[] = [];
  const xuatKhongGian = new Map<string, string>();
  let coImportCong = false;

  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier)) {
      if (khoaModule(rel, st.moduleSpecifier.text) === MODULE_CONG_GIA_VON) coImportCong = true;
      const dich = timTep(st.moduleSpecifier.text);
      if (!dich || !st.importClause) continue;
      if (st.importClause.name) nhap.set(st.importClause.name.text, { rel: dich, ten: "default" });
      const nb = st.importClause.namedBindings;
      if (nb && ts.isNamespaceImport(nb)) khongGian.set(nb.name.text, dich);
      if (nb && ts.isNamedImports(nb)) for (const e of nb.elements) nhap.set(e.name.text, { rel: dich, ten: (e.propertyName ?? e.name).text });
    }
    if (ts.isExportDeclaration(st)) {
      const dich = st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) ? timTep(st.moduleSpecifier.text) : null;
      if (st.moduleSpecifier && !dich) continue;
      const nguon = dich ?? rel;
      if (!st.exportClause) xuatHet.push(nguon);
      else if (ts.isNamespaceExport(st.exportClause)) xuatKhongGian.set(st.exportClause.name.text, nguon);
      else for (const e of st.exportClause.elements) biDanh.set(e.name.text, { rel: nguon, ten: (e.propertyName ?? e.name).text });
    }
  }

  const bien = tenBienCuaFile(sf);
  const nut: NutTho[] = [];
  const them = (ten: string, xuat: boolean, than: ts.Node, loai: { capFile?: boolean; chiLan?: boolean } = {}) =>
    nut.push({
      ten,
      xuat,
      capFile: loai.capFile ?? false,
      chiLan: loai.chiLan ?? false,
      truc: viTriGhiTrucTiep(than, bien),
      thamChieu: thamChieuTrong(than, timTep),
      cong: viTriCong(than, coImportCong),
    });
  /** Đối tượng/lớp: một nút gộp (chỉ để lan) + mỗi phương thức/thuộc tính một nút được soi riêng. */
  const themThanhVien = (ten: string, xuat: boolean, goc: ts.Node, thanhVien: readonly ts.Node[]) => {
    them(ten, xuat, goc, { chiLan: true });
    for (const tv of thanhVien) {
      const k = (tv as { name?: ts.PropertyName }).name;
      const tenTv = k && (ts.isIdentifier(k) || ts.isStringLiteralLike(k) || ts.isPrivateIdentifier(k)) ? k.text : `#${tv.getStart()}`;
      them(`${ten}.${tenTv}`, xuat, tv);
    }
  };

  for (const st of sf.statements) {
    const xuat = coModifier(st, ts.SyntaxKind.ExportKeyword);
    const macDinh = coModifier(st, ts.SyntaxKind.DefaultKeyword);
    if (ts.isFunctionDeclaration(st) && st.body) {
      if (st.name) them(st.name.text, xuat, st);
      if (macDinh) them("default", true, st);
    } else if (ts.isClassDeclaration(st)) {
      const ten = st.name?.text ?? "default";
      themThanhVien(ten, xuat || macDinh, st, st.members);
      if (macDinh && st.name) them("default", true, st, { chiLan: true });
    } else if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        if (!d.initializer) continue;
        const gt = boBoc(d.initializer);
        if (ts.isIdentifier(d.name) && ts.isObjectLiteralExpression(gt)) themThanhVien(d.name.text, xuat, d.initializer, gt.properties);
        else if (ts.isIdentifier(d.name)) them(d.name.text, xuat, d.initializer);
        else for (const el of d.name.elements) if (ts.isBindingElement(el) && ts.isIdentifier(el.name)) them(el.name.text, xuat, d.initializer);
      }
    } else if (ts.isExportAssignment(st)) {
      them("default", true, st.expression);
    } else if (ts.isModuleDeclaration(st)) {
      them(st.name.text, xuat, st);
    } else if (!ts.isImportDeclaration(st) && !ts.isExportDeclaration(st) && !ts.isInterfaceDeclaration(st) && !ts.isTypeAliasDeclaration(st) && !ts.isEnumDeclaration(st)) {
      // Câu lệnh chạy lúc nạp module (IIFE, `await` cấp file…): không ai "gọi" nó nên soi riêng.
      them(`(cấp file, dòng ${sf.getLineAndCharacterOfPosition(st.getStart()).line + 1})`, false, st, { capFile: true });
    }
  }
  // `export { sua }` / `export { sua as default }` cuối file: nút khai không có từ khoá `export` vẫn là lối vào.
  for (const bd of biDanh.values()) {
    if (bd.rel !== rel) continue;
    for (const n of nut) if (n.ten === bd.ten || n.ten.startsWith(`${bd.ten}.`)) n.xuat = true;
  }
  return { nut, nhap, khongGian, biDanh, xuatHet, xuatKhongGian };
}
