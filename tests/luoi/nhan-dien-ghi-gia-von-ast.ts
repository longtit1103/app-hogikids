import ts from "typescript";

/**
 * Nhận diện CÂU GHI giá vốn trong cây cú pháp — phần dùng chung của lưới "ghi giá vốn phải kiểm quyền"
 * (`nut-cap-file-ghi-gia-von-ast.ts` dựng nút cấp file, `luat-ghi-gia-von-phai-kiem-quyen.ts` dựng đồ thị + áp luật).
 *
 * Câu ghi trực tiếp (bảo thủ — thà báo nhầm còn hơn lọt):
 *  - lời gọi `X.variant.<op ghi>(…)` / `X["variant"].<op ghi>(…)` (đối số đầu là chuỗi/số thì không phải Prisma — vd
 *    `Set.delete("a")`);
 *  - lời gọi `<tên>.<op ghi>` / `<tên>(…)` khi `<tên>` mang model `variant` (gán, tách `{ variant }`) hoặc phương thức ghi
 *    tách khỏi model (`const { updateMany } = prisma.variant`) — bắt qua luật "model thoát" dưới;
 *  - model `variant` của client Prisma (`prisma`, `tx`, bí danh `const p = prisma`, `import { prisma as db }`, tham số
 *    kiểu `…TransactionClient`/`PrismaClient`, tham số callback của `$transaction`) RỜI chỗ truy cập: đối số, trả về,
 *    phần tử, spread, tách phương thức…;
 *  - lời gọi ghi model KHÁC mà dữ liệu ghi (theo cú pháp, không theo chữ — chú thích không tính) có khoá `costPrice` hoặc
 *    ghi lồng vào `variant`/`variants` (`data: { variants: { updateMany: … } }`);
 *  - chuỗi / template ở BẤT KỲ đâu chứa SQL ghi bảng `"Variant"` (`UPDATE [ONLY]`, `INSERT INTO`, `MERGE INTO`, chú
 *    thích xen giữa được). Tên bảng PHẢI có nháy — Postgres hạ chữ thường tên không nháy nên `update variant` là bảng khác.
 */

export const OP_GHI = new Set(["update", "updateMany", "updateManyAndReturn", "upsert", "create", "createMany", "createManyAndReturn", "delete", "deleteMany"]);
/** Khoá ghi lồng của Prisma bên trong `data`. */
const KHOA_GHI_LONG = new Set([...OP_GHI, "set", "connectOrCreate"]);
const XEN = String.raw`(?:\s|\/\*[\s\S]*?\*\/)+`;
export const SQL_GHI_VARIANT = new RegExp(String.raw`\b(?:UPDATE(?:${XEN}ONLY)?|INSERT${XEN}INTO|MERGE${XEN}INTO)${XEN}(?:"?app"?\.)?"Variant"`, "i");
const TEN_CLIENT_PRISMA = new Set(["prisma", "tx"]);
const KIEU_CLIENT_PRISMA = /\b(?:TransactionClient|PrismaClient)\b/;

/** Bỏ lớp bọc không đổi giá trị: `( … )`, `x!`, `x as T`, `<T>x`, `x satisfies T`. */
export function boBoc(e: ts.Expression): ts.Expression {
  for (;;) {
    if (ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e) || ts.isAsExpression(e) || ts.isTypeAssertionExpression(e) || ts.isSatisfiesExpression(e)) e = e.expression;
    else return e;
  }
}

/** Tên thuộc tính của `X.ten` hoặc `X["ten"]` (khoá chuỗi tĩnh); khác ⇒ null. */
export function tenThuocTinh(e: ts.Expression): { ten: string; doiTuong: ts.Expression } | null {
  const b = boBoc(e);
  if (ts.isPropertyAccessExpression(b)) return { ten: b.name.text, doiTuong: b.expression };
  if (ts.isElementAccessExpression(b) && ts.isStringLiteralLike(b.argumentExpression)) return { ten: b.argumentExpression.text, doiTuong: b.expression };
  return null;
}

const laModel = (e: ts.Expression, model: string): boolean => tenThuocTinh(e)?.ten === model;

/** Tên khoá tĩnh của thuộc tính / phần tử tách (`a`, `"a"`, `["a"]`). */
function tenKhoa(k: ts.PropertyName | ts.BindingName | undefined): string | null {
  if (!k) return null;
  if (ts.isIdentifier(k) || ts.isStringLiteralLike(k)) return k.text;
  if (ts.isComputedPropertyName(k) && ts.isStringLiteralLike(k.expression)) return k.expression.text;
  return null;
}

export type BienCuaFile = { variant: ReadonlySet<string>; client: ReadonlySet<string> };

/** Tên trong file mang model `variant` (gán / tách) và tên mang client Prisma. */
export function tenBienCuaFile(sf: ts.SourceFile): BienCuaFile {
  const variant = new Set<string>();
  const client = new Set(TEN_CLIENT_PRISMA);
  const di = (n: ts.Node): void => {
    if (ts.isImportSpecifier(n) && (n.propertyName ?? n.name).text === "prisma") client.add(n.name.text);
    if (ts.isVariableDeclaration(n) && n.initializer) {
      if (ts.isIdentifier(n.name)) {
        if (laModel(n.initializer, "variant")) variant.add(n.name.text);
        const goc = boBoc(n.initializer);
        if (ts.isIdentifier(goc) && TEN_CLIENT_PRISMA.has(goc.text)) client.add(n.name.text);
      } else if (ts.isObjectBindingPattern(n.name)) {
        for (const el of n.name.elements) if (tenKhoa(el.propertyName ?? el.name) === "variant" && ts.isIdentifier(el.name)) variant.add(el.name.text);
      }
    }
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isIdentifier(n.left) && laModel(n.right, "variant")) variant.add(n.left.text);
    if (ts.isParameter(n) && ts.isIdentifier(n.name) && n.type && KIEU_CLIENT_PRISMA.test(n.type.getText())) client.add(n.name.text);
    if (ts.isCallExpression(n) && tenThuocTinh(n.expression)?.ten === "$transaction") {
      for (const a of n.arguments) {
        const f = boBoc(a);
        if ((ts.isArrowFunction(f) || ts.isFunctionExpression(f)) && f.parameters[0] && ts.isIdentifier(f.parameters[0].name)) client.add(f.parameters[0].name.text);
      }
    }
    ts.forEachChild(n, di);
  };
  di(sf);
  return { variant, client };
}

/** `X.variant` của client Prisma mà giá trị rời chỗ truy cập (không phải để gọi/đọc thẳng một phương thức). */
function laVariantThoat(n: ts.Node, client: ReadonlySet<string>): boolean {
  if (!(ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) || !laModel(n, "variant")) return false;
  const dt = boBoc(tenThuocTinh(n)!.doiTuong);
  if (!ts.isIdentifier(dt) || !client.has(dt.text)) return false;
  let con: ts.Node = n;
  let p: ts.Node = n.parent;
  while (ts.isParenthesizedExpression(p) || ts.isNonNullExpression(p) || ts.isAsExpression(p) || ts.isSatisfiesExpression(p)) {
    con = p;
    p = p.parent;
  }
  if ((ts.isPropertyAccessExpression(p) || ts.isElementAccessExpression(p)) && p.expression === con) return false;
  if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return false; // tên đó được theo dõi riêng (`variant`)
  if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.EqualsToken && p.right === con && ts.isIdentifier(p.left)) return false;
  if (ts.isExpressionStatement(p)) return false;
  return true;
}

/** Chuỗi SQL (chuỗi thường hoặc CẢ template, kể cả phần `${…}`) có câu ghi bảng `"Variant"`. */
const vanBanSql = (n: ts.Node): string | null =>
  ts.isStringLiteralLike(n) ? n.text : ts.isTemplateExpression(n) ? n.getText() : null;

type DuLieuGhi = { giaVon: boolean; longVariant: boolean; khongTinh: boolean };

/**
 * Soi cây dữ liệu ghi THEO CÚ PHÁP: khoá `costPrice`, ghi lồng `variant(s): { update… }`, và phần không tĩnh (biến,
 * lời gọi, spread của biến) ở CHÍNH cấp dữ liệu ghi — giá trị vô hướng lồng bên trong (`stock: v.stock`) không tính.
 */
function soiDuLieuGhi(e: ts.Expression | undefined, kq: DuLieuGhi = { giaVon: false, longVariant: false, khongTinh: false }, capGhi = true): DuLieuGhi {
  if (!e) return kq;
  const b = boBoc(e);
  if (ts.isConditionalExpression(b)) {
    soiDuLieuGhi(b.whenTrue, kq, capGhi);
    soiDuLieuGhi(b.whenFalse, kq, capGhi);
  } else if (ts.isBinaryExpression(b) && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(b.operatorToken.kind)) {
    if (b.operatorToken.kind !== ts.SyntaxKind.AmpersandAmpersandToken) soiDuLieuGhi(b.left, kq, capGhi);
    soiDuLieuGhi(b.right, kq, capGhi);
  } else if (ts.isObjectLiteralExpression(b)) {
    for (const p of b.properties) {
      if (ts.isSpreadAssignment(p)) {
        soiDuLieuGhi(p.expression, kq, true);
        continue;
      }
      const khoa = tenKhoa(p.name);
      if (khoa === "costPrice") kq.giaVon = true;
      if (khoa === null && ts.isPropertyAssignment(p)) kq.khongTinh = true; // khoá động `[k]: …`
      if (ts.isShorthandPropertyAssignment(p) && capGhi && khoa !== "costPrice") continue;
      if (!ts.isPropertyAssignment(p)) continue;
      const gt = boBoc(p.initializer);
      if ((khoa === "variant" || khoa === "variants") && ts.isObjectLiteralExpression(gt) && gt.properties.some((x) => KHOA_GHI_LONG.has(tenKhoa(x.name) ?? ""))) kq.longVariant = true;
      soiDuLieuGhi(p.initializer, kq, false);
    }
  } else if (capGhi && !ts.isArrayLiteralExpression(b)) {
    kq.khongTinh = true;
  } else if (ts.isArrayLiteralExpression(b)) {
    for (const x of b.elements) soiDuLieuGhi(x, kq, capGhi);
  }
  return kq;
}

/** Thuộc tính `ten` của đối số object literal; đối số không tĩnh ⇒ trả chính đối số (soi cả). */
function thuocTinhCuaDoiSo(o: ts.Expression | undefined, ten: string): ts.Expression | undefined {
  if (!o) return undefined;
  const b = boBoc(o);
  if (!ts.isObjectLiteralExpression(b)) return o;
  for (const p of b.properties) {
    if (tenKhoa(p.name) !== ten) continue;
    if (ts.isPropertyAssignment(p)) return p.initializer;
    if (ts.isShorthandPropertyAssignment(p)) return p.name; // `{ data }` ⇒ biến ⇒ không tĩnh
  }
  return undefined;
}

/** Lời gọi ghi: model đích (`variant` / tên model khác) + đối số đầu; không phải lời gọi ghi Prisma ⇒ null. */
function loiGoiGhi(n: ts.CallExpression, bien: BienCuaFile): { variant: boolean; op: string; arg: ts.Expression | undefined } | null {
  const tt = tenThuocTinh(n.expression);
  if (!tt || !OP_GHI.has(tt.ten)) return null;
  const arg = n.arguments[0];
  if (arg && (ts.isStringLiteralLike(arg) || ts.isNumericLiteral(arg))) return null; // Prisma nhận đối tượng, không nhận chuỗi/số
  const dt = boBoc(tt.doiTuong);
  if (laModel(dt, "variant") || (ts.isIdentifier(dt) && bien.variant.has(dt.text))) return { variant: true, op: tt.ten, arg };
  if (tenThuocTinh(dt)) return { variant: false, op: tt.ten, arg };
  return null;
}

/** Vị trí câu ghi trực tiếp đầu tiên trong nút, hoặc null. */
export function viTriGhiTrucTiep(than: ts.Node, bien: BienCuaFile): number | null {
  let kq: number | null = null;
  const them = (n: ts.Node) => {
    const p = n.getStart();
    if (kq === null || p < kq) kq = p;
  };
  const di = (n: ts.Node): void => {
    if (ts.isCallExpression(n)) {
      const g = loiGoiGhi(n, bien);
      if (g?.variant) them(n);
      else if (g) {
        const d: DuLieuGhi = { giaVon: false, longVariant: false, khongTinh: false };
        for (const k of ["data", "create", "update"]) soiDuLieuGhi(thuocTinhCuaDoiSo(g.arg, k), d);
        if (d.giaVon || d.longVariant) them(n);
      }
    }
    const sql = vanBanSql(n);
    if (laVariantThoat(n, bien.client) || (sql !== null && SQL_GHI_VARIANT.test(sql))) them(n);
    ts.forEachChild(n, di);
  };
  di(than);
  return kq;
}

/**
 * Nhóm ngoại lệ (ingest/Bronze) chỉ được miễn khi KHÔNG ghi đè `costPrice` ở vế CẬP NHẬT: `data` của
 * `update*`, khoá `update` của `upsert` — theo cú pháp; dữ liệu không tĩnh (biến, `{ data }`, spread của biến) coi như
 * có thể mang `costPrice` ⇒ vi phạm. SQL `"Variant"` có `costPrice` sau một từ `UPDATE` (kể cả `ON CONFLICT DO
 * UPDATE SET`) cũng vậy. Vế TẠO được prefill (bất biến 5).
 */
export function viTriGhiDeGiaVonNgoaiLuat(sf: ts.SourceFile): number[] {
  const ra: number[] = [];
  const bien = tenBienCuaFile(sf);
  const di = (n: ts.Node): void => {
    if (ts.isCallExpression(n)) {
      const g = loiGoiGhi(n, bien);
      const veCapNhat = g?.op.startsWith("update") ? "data" : g?.op === "upsert" ? "update" : null;
      if (g && veCapNhat) {
        const d = soiDuLieuGhi(thuocTinhCuaDoiSo(g.arg, veCapNhat) ?? (g.arg && !ts.isObjectLiteralExpression(boBoc(g.arg)) ? g.arg : undefined));
        if (d.giaVon || (g.variant && d.khongTinh) || d.longVariant) ra.push(n.getStart());
      }
    }
    const sql = vanBanSql(n);
    if (sql !== null && SQL_GHI_VARIANT.test(sql) && /\bUPDATE\b[\s\S]*?\bcostPrice\b/i.test(sql)) ra.push(n.getStart());
    ts.forEachChild(n, di);
  };
  di(sf);
  return ra;
}
