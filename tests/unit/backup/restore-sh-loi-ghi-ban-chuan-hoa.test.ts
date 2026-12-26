import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

/**
 * `assert_sql_only_schema` (deploy/restore.sh) ghi HAI bản chuẩn hoá của file SQL ra thư mục tạm rồi
 * mới soi: `$norm` (che chuỗi nháy — guard b/d/e/g) và `$normf` (giữ literal — guard f, chặn
 * `set_config('search_path', <khác rỗng>, …)`). Hàm luôn được gọi sau `|| {` / `|| exit 1` nên `set -e`
 * TẮT bên trong: lỗi GHI một trong hai bản (đầy đĩa, giới hạn cỡ tệp) mà không kiểm mã thoát thì guard
 * soi trên tệp CỤT — file chế tác giấu `set_config('search_path','auth',…)` ở cuối lọt tới DROP + nạp
 * bằng superuser.
 *
 * BẤT BIẾN: lỗi ghi bản chuẩn hoá ⇒ hàm TỪ CHỐI (≠ 0) với câu báo nói rõ là lỗi ghi thư mục tạm —
 * KHÔNG đổ cho "chuỗi nháy trải xuống dòng" (ca đa dòng mang mã riêng 3; awk tự thoát 2 khi lỗi ghi,
 * 128+n khi bị giết), và KHÔNG tự gợi ý cờ bỏ kiểm nội dung.
 *
 * Tái hiện lỗi ghi bằng `ulimit -f` trong tiến trình bash con, ở CẢ HAI cách hệ thống báo lỗi:
 *  - SIGXFSZ mặc định ⇒ awk bị GIẾT (mã 153) — đúng ca `ulimit -f`;
 *  - SIGXFSZ bị bỏ qua ⇒ write() trả lỗi, awk tự thoát 2 kèm "write error" — giống ca ENOSPC thật.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const RESTORE_SH = path.resolve(here, "../../..", "deploy/restore.sh");

const thuMucDaTao: string[] = [];
afterEach(() => {
  for (const d of thuMucDaTao.splice(0)) rmSync(d, { recursive: true, force: true });
});

/**
 * SQL toàn câu INSERT (không khối COPY) với literal dài: bản che nháy `$norm` chỉ còn ~1/6 cỡ, bản giữ
 * literal `$normf` gần trọn cỡ — nên một trần `ulimit -f` ở giữa cắt được RIÊNG `$normf`.
 * `searchPath` = giá trị đối số thứ hai của `set_config` ở câu áp chót.
 */
function sqlInsertKemSetConfig(searchPath: string): string {
  const literal = "x".repeat(200);
  const dong = Array.from({ length: 400 }, (_, i) => `INSERT INTO app."X" VALUES (${i}, '${literal}');\n`).join("");
  return (
    'CREATE TABLE app."X" (id integer, t text);\n' +
    dong +
    `SELECT pg_catalog.set_config('search_path', '${searchPath}', false);\n` +
    "DELETE FROM users;\n"
  );
}

type KetQua = { status: number | null; stderr: string; tepTamSot: string[] };

/**
 * Chạy `assert_sql_only_schema app <file>` trong bash con. `gioiHanKb` = `ulimit -f` (khối 1 KiB của
 * bash) đặt SAU khi file SQL đã ghi xong; `boQuaXfsz` = cha bỏ qua SIGXFSZ (write() trả lỗi thay vì
 * giết tiến trình).
 */
function chayGuard(sql: string, o: { gioiHanKb?: number; boQuaXfsz?: boolean } = {}): KetQua {
  const d = mkdtempSync(path.join(os.tmpdir(), "restore-sh-loi-ghi-chuan-hoa-"));
  thuMucDaTao.push(d);
  const tmp = path.join(d, "tmp");
  const sqlFile = path.join(d, "x.sql");
  writeFileSync(sqlFile, sql);
  mkdirSync(tmp);
  const truoc = [o.boQuaXfsz ? "trap '' XFSZ;" : "", o.gioiHanKb ? `ulimit -f ${o.gioiHanKb};` : ""].join(" ");
  // Gọi ĐÚNG ngữ cảnh của `main` (`assert_sql_only_schema … || { …; exit 1; }`): vế trái của `||` tắt
  // `set -e` bên trong hàm. Gọi trơn thì `set -e` (do `source`) giết bash ngay ở lệnh lỗi — test xanh
  // giả trong khi đường thật nuốt lỗi.
  const lenh = `${truoc} source "$1"; assert_sql_only_schema app "$2" || exit $?`;
  const r = spawnSync("bash", ["-c", lenh, "bash", RESTORE_SH, sqlFile], {
    env: { NODE_ENV: "test", PATH: process.env.PATH ?? "", HOME: d, TMPDIR: tmp, LANG: process.env.LANG ?? "C.UTF-8" },
    encoding: "utf8",
    timeout: 60_000,
  });
  return {
    status: r.status,
    stderr: r.stderr,
    tepTamSot: readdirSync(tmp).filter((f) => f.startsWith("hogikids-")),
  };
}

/**
 * Thân hàm `$$…$$` ~90 KB rồi `COPY … FROM PROGRAM` ở CUỐI. Bản `$norm` GIỮ thân dollar-quote (lớn), bản
 * `$normf` BỎ nó (nhỏ) ⇒ một trần `ulimit -f` ở giữa cắt RIÊNG `$norm` còn `$normf` lành. Câu chạy lệnh chỉ
 * guard (i) soi trên `$norm` bắt được, và nó nằm đúng phần bị cắt: bản sửa nào chỉ coi mã 2 là lỗi ghi
 * (bỏ qua 153 = awk bị giết) sẽ để guard soi `$norm` cụt và CHO QUA. Các ca cắt cả hai bản không bắt được
 * hồi quy đó vì nhánh `$normf` bắt thay.
 */
function sqlThanDollarLonRoiChayLenh(coCauChayLenh = true): string {
  const than = Array.from({ length: 2200 }, () => "+ 1234567890123456789012345678901234567890\n").join("");
  return (
    'CREATE TABLE app."X" (id integer);\n' +
    "CREATE FUNCTION app.f() RETURNS bigint LANGUAGE sql AS $$\nSELECT 0\n" +
    than +
    "$$;\n" +
    (coCauChayLenh ? 'COPY app."X" (id) FROM PROGRAM \'id\';\n' : "")
  );
}
/** Trần cắt `$norm` của `sqlThanDollarLonRoiChayLenh` (~90 KB) mà `$normf` (vài trăm byte) vẫn ghi trọn. */
const TRAN_CAT_RIENG_NORM_KB = 40;

/** Trần cắt `$normf` (~94 KB) mà `$norm` (~15 KB) vẫn ghi trọn. */
const TRAN_CAT_NORMF_KB = 40;
/** Trần cắt ngay `$norm`. */
const TRAN_CAT_NORM_KB = 4;

describe("restore.sh assert_sql_only_schema — lỗi ghi bản chuẩn hoá phải fail-closed", () => {
  it("đối chứng: không giới hạn, set_config('search_path','auth') cuối file ⇒ TỪ CHỐI ở guard (f)", () => {
    const r = chayGuard(sqlInsertKemSetConfig("auth"));
    expect(r.status, r.stderr).not.toBe(0);
    expect(r.stderr).toContain("set_config('search_path', …)");
  });

  it("đối chứng: cùng hình dạng nhưng search_path rỗng ⇒ QUA (fixture không bị guard khác chặn)", () => {
    const r = chayGuard(sqlInsertKemSetConfig(""));
    expect(r.status, r.stderr).toBe(0);
    expect(r.tepTamSot).toEqual([]);
  });

  it.each([
    ["SIGXFSZ mặc định (awk bị giết)", false],
    ["SIGXFSZ bị bỏ qua (awk báo write error, thoát 2)", true],
  ] as const)("ghi `$normf` bị cắt — %s ⇒ TỪ CHỐI, báo lỗi ghi thư mục tạm", (_ten, boQuaXfsz) => {
    const r = chayGuard(sqlInsertKemSetConfig("auth"), { gioiHanKb: TRAN_CAT_NORMF_KB, boQuaXfsz });
    expect(r.status, `guard (f) soi trên tệp cụt mà vẫn cho qua:\n${r.stderr}`).not.toBe(0);
    expect(r.stderr).toContain("không ghi được bản chuẩn hoá");
    expect(r.stderr).not.toContain("XUỐNG DÒNG");
    expect(r.tepTamSot).toEqual([]);
  });

  it.each([
    ["SIGXFSZ mặc định (awk bị giết)", false],
    ["SIGXFSZ bị bỏ qua (awk báo write error, thoát 2)", true],
  ] as const)("ghi `$norm` bị cắt — %s ⇒ TỪ CHỐI, KHÔNG báo nhầm chuỗi đa dòng", (_ten, boQuaXfsz) => {
    const r = chayGuard(sqlInsertKemSetConfig(""), { gioiHanKb: TRAN_CAT_NORM_KB, boQuaXfsz });
    expect(r.status, r.stderr).not.toBe(0);
    expect(r.stderr).toContain("không ghi được bản chuẩn hoá");
    expect(r.stderr).not.toContain("XUỐNG DÒNG");
    expect(r.tepTamSot).toEqual([]);
  });

  it("đối chứng: thân dollar lớn + COPY … FROM PROGRAM cuối, không giới hạn ⇒ TỪ CHỐI ở guard (i)", () => {
    const r = chayGuard(sqlThanDollarLonRoiChayLenh());
    expect(r.status, r.stderr).not.toBe(0);
    expect(r.stderr).toContain("FROM/TO PROGRAM");
  });

  it("đối chứng: cùng hình dạng, bỏ câu chạy lệnh ⇒ QUA (fixture không bị guard khác chặn)", () => {
    const r = chayGuard(sqlThanDollarLonRoiChayLenh(false));
    expect(r.status, r.stderr).toBe(0);
    expect(r.tepTamSot).toEqual([]);
  });

  it.each([
    ["SIGXFSZ mặc định (awk bị giết, mã 153)", false],
    ["SIGXFSZ bị bỏ qua (awk báo write error, thoát 2)", true],
  ] as const)("chỉ `$norm` bị cắt, `$normf` lành — %s ⇒ TỪ CHỐI, báo lỗi ghi, không để guard (i) soi bản cụt", (_ten, boQuaXfsz) => {
    const r = chayGuard(sqlThanDollarLonRoiChayLenh(), { gioiHanKb: TRAN_CAT_RIENG_NORM_KB, boQuaXfsz });
    expect(r.status, `guard (i) soi \`$norm\` cụt mà vẫn cho qua:\n${r.stderr}`).not.toBe(0);
    expect(r.stderr).toContain("không ghi được bản chuẩn hoá");
    expect(r.stderr).toContain("DB KHÔNG bị đụng");
    expect(r.stderr).not.toContain("XUỐNG DÒNG");
    expect(r.stderr).not.toContain("BO_QUA_KIEM_NOI_DUNG_DUMP");
    expect(r.tepTamSot).toEqual([]);
  });

  it("chuỗi nháy đa dòng thật (không lỗi ghi) ⇒ vẫn báo đúng 'TRẢI QUA XUỐNG DÒNG'", () => {
    const r = chayGuard("CREATE TABLE app.\"X\" (id integer);\nSELECT 'mot\nhai';\n");
    expect(r.status, r.stderr).not.toBe(0);
    expect(r.stderr).toContain("TRẢI QUA XUỐNG DÒNG");
    expect(r.stderr).not.toContain("không ghi được bản chuẩn hoá");
    expect(r.tepTamSot).toEqual([]);
  });
});
