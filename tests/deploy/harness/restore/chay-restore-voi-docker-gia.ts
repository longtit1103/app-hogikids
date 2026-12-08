import { spawn } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/**
 * Harness chạy TRỌN `deploy/restore.sh` với `docker` GIẢ (`docker-gia.sh`) đứng đầu PATH.
 *
 * Không chạm Postgres/Docker thật nào: stub chỉ ghi lại lời gọi + trả lời từ máy trạng thái trong thư
 * mục tạm. Thêm hai lớp an toàn phòng stub lỡ không được dùng (PATH sai): `DOCKER_HOST` trỏ socket
 * không tồn tại (docker thật nếu có cũng không nối được đâu) và `HOME` là thư mục tạm (tệp đánh dấu
 * mặc định không bao giờ rơi vào `~/docker/backups` của máy chạy test).
 *
 * Chạy bằng `spawn` (bất đồng bộ), KHÔNG `spawnSync`: ca "gửi SIGTERM giữa lượt" cần pipe stdout/stderr
 * còn mở sau tín hiệu — `spawnSync` hết `timeout` thì đóng pipe, bash chết vì SIGPIPE ở dòng echo kế
 * tiếp TRƯỚC khi kịp chạy trap (đo 28/10 trên bash 3.2: status null, signal SIGPIPE) ⇒ test đỏ oan.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../../..");
/**
 * Script dưới test. `RESTORE_SH_DUOI_TEST` CHỈ để chứng minh test đỏ trên một bản khác của script (vd bản
 * `main` chép ra thư mục tạm, cạnh nó phải có `thu-hoi-phien-sau-phuc-hoi.sql`) — không đặt khi chạy thường.
 */
export const RESTORE_SH = process.env.RESTORE_SH_DUOI_TEST ?? path.join(repoRoot, "deploy/restore.sh");
export const DOCKER_GIA = path.join(here, "docker-gia.sh");

export type KichBanDockerGia = {
  /** `datacl` của DB đích trước lượt: "NULL" (mặc định) hoặc chuỗi `{…}` nguyên văn. */
  aclBanDau?: string;
  /** rolcanlogin của role app trước lượt (mặc định "t"). */
  loginBanDau?: "t" | "f";
  /** Tên container thêm vào kết quả `docker ps` (vd `hogikids-app`). */
  containerDangChay?: string[];
  /** Số lần đếm phiên đầu tiên còn trả > 0 (mặc định 0 = sạch ngay). */
  phienConLai?: number;
  /** Nhãn sự kiện (xem docker-gia.sh) bị tiêm lỗi. */
  loiKhi?: string[];
  /** Mã thoát của lời gọi bị tiêm lỗi (mặc định 1; > 128 = lệnh chết vì tín hiệu, vd 130 Ctrl-C). */
  maLoi?: number;
  /** Nhãn sự kiện mà stub NGỦ 2s trước khi trả lời (để gửi tín hiệu giữa chừng). */
  nguO?: string;
  /** Kết quả kiểm cột User.sessionEpoch: "1" (mặc định) hay "0" (dump đời trước phân quyền ⇒ mã 3). */
  cotSessionEpoch?: "0" | "1";
  /** Sau REVOKE quyền hiệu lực vẫn còn (grant từ grantor khác / role cha). */
  conQuyenSauRevoke?: boolean;
  /**
   * Nhãn của lệnh bọc dấu chốt mà docker exec thoát 0 nhưng KHÔNG có dấu chốt hoàn tất — docker CLI bị
   * SIGINT thoát 0 trong khi lệnh trong container chưa xong (đo trên host 04/11, docker 29.4.1).
   */
  thieuDauChotO?: string;
  /** Nhãn lệnh mà stdout docker exec có thêm dòng nhiễu trước dấu chốt thật (phải KHÔNG được tin). */
  nhieuStdoutO?: string;
  /** Nhãn của lệnh bọc dấu chốt mà dấu chốt mang mã `rc` ≠ 0 trong khi docker exec thoát 0. */
  dauChotRcO?: { nhan: string; rc: number };
  /** `ALTER ROLE … LOGIN` thoát 0 nhưng rolcanlogin vẫn là f (đọc lại `DOC_LOGIN_SAU_MO` ra f). */
  loginKhongHieuLuc?: boolean;
  /** `ALTER ROLE … NOLOGIN` thoát 0 nhưng rolcanlogin vẫn là t (đọc lại `DOC_LOGIN_SAU_KHOA` ra t). */
  nologinKhongHieuLuc?: boolean;
  /** Lượt đọc lại rolcanlogin ngay sau NOLOGIN thoát 0 nhưng in đúng chuỗi này (vd "" hay rác). */
  raDocLoginSauKhoa?: string;
  /** Lượt đọc lại rolcanlogin sau câu mở LOGIN thoát 0 nhưng in đúng chuỗi này. */
  raDocLoginSauMo?: string;
  /** Số dòng chú thích SQL `pg_restore -f -` giả in thêm sau câu chính — làm bản bung `.dump` LỚN. */
  bungThemDong?: number;
  /** Một dòng SQL `pg_restore -f -` giả in ở CUỐI bản bung (vd `COPY … FROM PROGRAM` để guard nội dung từ chối). */
  bungDongCuoi?: string;
};

/**
 * `awk` GIẢ bọc awk thật (đặt cạnh `docker` giả trong PATH) — chỉ can thiệp lượt CHUẨN HOÁ SQL của
 * `assert_sql_only_schema` (nhận diện bằng biến `multiline` trong chương trình awk); mọi lời gọi awk khác
 * chạy awk thật nguyên vẹn. Lượt chuẩn hoá đếm từ 1: lượt 1 = bản `$norm`, lượt 2 = bản `$normf`.
 *  - `{ luot, hong: <mã> }`: lượt đó không in gì, thoát `<mã>` — 2 = awk tự báo lỗi ghi stdout (ENOSPC),
 *    153 = bị giết vì SIGXFSZ.
 *  - `{ luot, hong: "mat-dong-cuoi" }`: lượt đó chạy awk thật nhưng MẤT dòng cuối mà vẫn thoát 0 — giả lập
 *    awk nuốt lỗi ở lần xả bộ đệm cuối lúc thoát.
 *  - `{ nguLuotDau: true }`: tạo tệp tín hiệu `dang-ngu` rồi ngủ 2s trước lượt chuẩn hoá đầu (cùng tệp
 *    tín hiệu với stub docker — dùng với `guiTermKhiStubNgu` để ngắt lúc guard đang chạy).
 */
export type AwkGia = { luot: 1 | 2; hong: number | "mat-dong-cuoi" } | { nguLuotDau: true };

const AWK_GIA_SH = `#!/usr/bin/env bash
# awk GIẢ cho harness restore.sh — xem kiểu AwkGia trong chay-restore-voi-docker-gia.ts.
S="\${GIA_TRANG_THAI:?}"
la_chuan_hoa=0
for a in "$@"; do case "$a" in *multiline*) la_chuan_hoa=1 ;; esac; done
[[ "$la_chuan_hoa" == 1 ]] || exec "\${GIA_AWK_THAT:?}" "$@"
n=$(( $(cat "$S/awk-chuan-hoa-dem" 2>/dev/null || echo 0) + 1 ))
printf '%s' "$n" > "$S/awk-chuan-hoa-dem"
if [[ "$n" == 1 && "\${GIA_AWK_NGU_LUOT_DAU:-}" == 1 ]]; then : > "$S/dang-ngu"; sleep 2; fi
if [[ "$n" == "\${GIA_AWK_LUOT:-}" ]]; then
  if [[ "\${GIA_AWK_HONG:?}" == mat-dong-cuoi ]]; then
    "\${GIA_AWK_THAT:?}" "$@" | sed '$d'
    exit 0
  fi
  echo "awk: write error on /dev/stdout (gia lap)" >&2
  exit "\${GIA_AWK_HONG}"
fi
exec "\${GIA_AWK_THAT:?}" "$@"
`;

/** Đường dẫn awk THẬT theo PATH của tiến trình test (awk giả đứng trước nó trong PATH của restore.sh). */
function timAwkThat(): string {
  for (const d of (process.env.PATH ?? "").split(path.delimiter)) {
    const p = path.join(d, "awk");
    if (d && existsSync(p)) return p;
  }
  throw new Error("Không tìm thấy awk thật trong PATH.");
}

/**
 * `df` GIẢ (đặt cạnh `docker` giả trong PATH) — chỉ khi test yêu cầu; mặc định dùng `df` thật của máy.
 *  - `conTrongKb`: in đúng định dạng `df -Pk` POSIX với cột Available = số này.
 *  - `loi`: thoát 1, không in gì ra stdout (lệnh đo hỏng).
 *  - `rac`: thoát 0 nhưng in chuỗi không phải định dạng `df -Pk`.
 */
export type DfGia = { conTrongKb: number } | { loi: true } | { rac: true };

const DF_GIA_SH = `#!/usr/bin/env bash
# df GIẢ cho harness restore.sh — xem kiểu DfGia trong chay-restore-voi-docker-gia.ts.
# Ghi lại tham số mỗi lời gọi (mỗi tham số kết thúc bằng NUL, mỗi lời gọi một dòng) — test soi restore.sh
# đo ĐÚNG thư mục tạm bằng ĐÚNG cờ, vì số in ra dưới đây không phụ thuộc tham số.
{ printf '%s\\0' "$@"; printf '\\n'; } >> "\${GIA_TRANG_THAI:?}/df-goi"
case "\${GIA_DF:-}" in
  loi) echo "df: loi gia lap" >&2; exit 1 ;;
  rac) echo "khong phai dinh dang df"; exit 0 ;;
esac
printf '%s\\n' 'Filesystem 1024-blocks Used Available Capacity Mounted on'
printf '%s %s %s %s %s%% %s\\n' /dev/gia 999999999 1 "\${GIA_DF:?}" 1 /
`;

export type TuyChonChay = {
  dinhDang: "custom" | "gzip";
  db: string;
  schema?: string;
  kichBan?: KichBanDockerGia;
  /** Nội dung có sẵn của tệp đánh dấu (giả lập lượt trước dừng dở). */
  tepDangDoCoSan?: string;
  /** Số lần chờ hết phiên (mặc định 3, nghỉ 0s giữa hai lần). */
  hanChoLan?: number;
  /**
   * Gửi SIGTERM cho tiến trình restore.sh ĐÚNG lúc stub đang "chạy lâu" ở nhãn `kichBan.nguO`
   * (giả lập Ctrl-C / kill giữa lượt). Chờ tệp tín hiệu của stub chứ không hẹn giờ — máy CI chậm
   * thì hẹn giờ có thể bắn trước khi khoá, test đỏ/xanh theo tốc độ máy.
   */
  guiTermKhiStubNgu?: boolean;
  /** Nội dung SQL của dump `.sql.gz` (mặc định một bảng hợp lệ trong schema app). */
  sqlGzip?: string;
  /** Ghi đè `CONTAINER_DB_DICH` (stack diễn tập song song). */
  containerDb?: string;
  /**
   * Tín hiệu bị IGNORE ở tiến trình cha lúc khởi động restore.sh (cha chạy `trap '' <tín hiệu>` rồi gọi
   * script) — giả lập `script … &` / `cmd &` trong một bash không tương tác (lệnh nền thừa hưởng SIGINT bị
   * ignore). Bash không trap được tín hiệu đã bị ignore lúc vào.
   */
  tinHieuBiIgnore?: Array<"INT" | "TERM">;
  /** Thay `df` bằng bản giả (đo dung lượng thư mục tạm) — xem `DfGia`. */
  dfGia?: DfGia;
  /**
   * `ulimit -f` (khối 1 KiB) cho tiến trình restore.sh và mọi lệnh con — giả lập LỖI GHI thật giữa lượt
   * (đĩa đầy sau lúc đo) mà `df` không báo trước. Áp cho TỪNG file, nên các file nhỏ của stub không chạm.
   */
  gioiHanCoTepKb?: number;
  /**
   * Cha bỏ qua SIGXFSZ: chạm `gioiHanCoTepKb` thì write() trả lỗi (lệnh tự báo "error writing" rồi thoát
   * ≠ 0) thay vì bị giết — cùng hình dạng với ENOSPC thật.
   */
  boQuaXfsz?: boolean;
  /** Cắt bỏ N byte CUỐI của `.sql.gz` (mất CRC/độ dài): gunzip in trọn dữ liệu rồi báo lỗi — file hỏng thật. */
  gzipCatDuoiByte?: number;
  /** Thay `awk` bằng bản giả bọc awk thật — xem `AwkGia`. */
  awkGia?: AwkGia;
  /** Đặt `BO_QUA_KIEM_NOI_DUNG_DUMP=1` cho lượt chạy (mặc định KHÔNG đặt). */
  boQuaKiemNoiDung?: boolean;
};

export type KetQuaChay = {
  status: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  /** Nhãn sự kiện theo đúng thứ tự stub nhận. */
  suKien: string[];
  /** Toàn văn tham số từng lời gọi docker. */
  loiGoi: string[];
  aclCuoi: string;
  loginCuoi: string;
  tepDangDo: string;
  tepDangDoConKhong: boolean;
  /** File tạm `hogikids-*` restore.sh để lại trong TMPDIR (phải rỗng ở mọi lối thoát). */
  tepTamSot: string[];
  /** TMPDIR harness đặt cho restore.sh. */
  thuMucTam: string;
  /** Tham số từng lời gọi `df` GIẢ (rỗng khi không dùng `dfGia`). */
  dfGoi: string[][];
};

const thuMucDaTao: string[] = [];

/** Gọi trong `afterEach` của file test. */
export function donThuMucHarness(): void {
  for (const d of thuMucDaTao.splice(0)) rmSync(d, { recursive: true, force: true });
}

const SQL_GZIP_MAC_DINH = 'CREATE SCHEMA app;\nCREATE TABLE app."X" (id integer);\n';

function taoDump(thuMuc: string, dinhDang: "custom" | "gzip", sqlGzip: string, catDuoiByte = 0): string {
  if (dinhDang === "custom") {
    // Chỉ cần đúng magic byte PGDMP — nội dung archive do stub "đọc" (pg_restore giả).
    const f = path.join(thuMuc, "x.dump");
    writeFileSync(f, "PGDMP-gia-cho-harness");
    return f;
  }
  const f = path.join(thuMuc, "x.sql.gz");
  const nen = gzipSync(sqlGzip);
  writeFileSync(f, nen.subarray(0, nen.length - catDuoiByte));
  return f;
}

export async function chayRestoreVoiDockerGia(o: TuyChonChay): Promise<KetQuaChay> {
  const kb = o.kichBan ?? {};
  const d = mkdtempSync(path.join(tmpdir(), "restore-sh-loai-tru-"));
  thuMucDaTao.push(d);

  const bin = path.join(d, "bin");
  const trangThai = path.join(d, "trang-thai");
  const home = path.join(d, "home");
  const tmp = path.join(d, "tmp");
  for (const p of [bin, trangThai, home, tmp]) mkdirSync(p);
  copyFileSync(DOCKER_GIA, path.join(bin, "docker"));
  chmodSync(path.join(bin, "docker"), 0o755);
  if (o.dfGia) {
    writeFileSync(path.join(bin, "df"), DF_GIA_SH);
    chmodSync(path.join(bin, "df"), 0o755);
  }
  // Tìm awk thật TRƯỚC khi ghi awk giả (bin chưa nằm trong PATH của tiến trình test nên không tự tìm thấy mình).
  const awkThat = o.awkGia ? timAwkThat() : "";
  if (o.awkGia) {
    writeFileSync(path.join(bin, "awk"), AWK_GIA_SH);
    chmodSync(path.join(bin, "awk"), 0o755);
  }
  writeFileSync(path.join(trangThai, "acl"), kb.aclBanDau ?? "NULL");
  writeFileSync(path.join(trangThai, "login"), kb.loginBanDau ?? "t");
  writeFileSync(path.join(trangThai, "phien"), String(kb.phienConLai ?? 0));
  writeFileSync(path.join(trangThai, "su-kien"), "");
  writeFileSync(path.join(trangThai, "loi-goi"), "");
  writeFileSync(path.join(trangThai, "df-goi"), "");

  const tepDangDo = path.join(d, "backups", ".restore-dang-do");
  if (o.tepDangDoCoSan !== undefined) {
    mkdirSync(path.dirname(tepDangDo), { recursive: true });
    writeFileSync(tepDangDo, o.tepDangDoCoSan);
  }

  const dump = taoDump(d, o.dinhDang, o.sqlGzip ?? SQL_GZIP_MAC_DINH, o.gzipCatDuoiByte);
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: "test",
    PATH: `${bin}:${process.env.PATH ?? ""}`,
    HOME: home,
    TMPDIR: tmp,
    LANG: process.env.LANG ?? "C.UTF-8",
    DOCKER_HOST: `unix://${path.join(d, "khong-co-docker-that.sock")}`,
    GIA_TRANG_THAI: trangThai,
    GIA_CONTAINER_DANG_CHAY: (kb.containerDangChay ?? []).join(" "),
    GIA_LOI_KHI: (kb.loiKhi ?? []).join(" "),
    GIA_MA_LOI: String(kb.maLoi ?? 1),
    GIA_COT_SESSION_EPOCH: kb.cotSessionEpoch ?? "1",
    GIA_CON_QUYEN_SAU_REVOKE: kb.conQuyenSauRevoke ? "1" : "0",
    GIA_NGU_O: kb.nguO ?? "",
    GIA_NGU_GIAY: "2",
    GIA_THIEU_DAU_CHOT_O: kb.thieuDauChotO ?? "",
    GIA_NHIEU_STDOUT_O: kb.nhieuStdoutO ?? "",
    GIA_DAU_CHOT_RC_O: kb.dauChotRcO?.nhan ?? "",
    GIA_DAU_CHOT_RC: String(kb.dauChotRcO?.rc ?? 1),
    GIA_LOGIN_KHONG_HIEU_LUC: kb.loginKhongHieuLuc ? "1" : "0",
    GIA_NOLOGIN_KHONG_HIEU_LUC: kb.nologinKhongHieuLuc ? "1" : "0",
    // Chỉ ĐẶT khi test yêu cầu — stub phân biệt "không đặt" với "đặt rỗng".
    ...(kb.raDocLoginSauKhoa !== undefined ? { GIA_RA_DOC_LOGIN_SAU_KHOA: kb.raDocLoginSauKhoa } : {}),
    ...(kb.raDocLoginSauMo !== undefined ? { GIA_RA_DOC_LOGIN_SAU_MO: kb.raDocLoginSauMo } : {}),
    GIA_BUNG_THEM_DONG: String(kb.bungThemDong ?? 0),
    GIA_BUNG_DONG_CUOI: kb.bungDongCuoi ?? "",
    ...(o.awkGia
      ? {
          GIA_AWK_THAT: awkThat,
          ...("nguLuotDau" in o.awkGia
            ? { GIA_AWK_NGU_LUOT_DAU: "1" }
            : { GIA_AWK_LUOT: String(o.awkGia.luot), GIA_AWK_HONG: String(o.awkGia.hong) }),
        }
      : {}),
    ...(o.boQuaKiemNoiDung ? { BO_QUA_KIEM_NOI_DUNG_DUMP: "1" } : {}),
    ...(o.dfGia
      ? { GIA_DF: "loi" in o.dfGia ? "loi" : "rac" in o.dfGia ? "rac" : String(o.dfGia.conTrongKb) }
      : {}),
    RESTORE_TEP_DANG_DO: tepDangDo,
    RESTORE_HAN_CHO_HET_PHIEN_LAN: String(o.hanChoLan ?? 3),
    RESTORE_NGU_GIUA_LAN_KIEM: "0",
  };
  if (o.containerDb !== undefined) env.CONTAINER_DB_DICH = o.containerDb;

  const { status, signal, stdout, stderr } = await new Promise<{
    status: number | null;
    signal: NodeJS.Signals | null;
    stdout: string;
    stderr: string;
  }>((resolve, reject) => {
    // Cha ignore tín hiệu rồi gọi script bằng tiến trình con (không `exec`): đúng hình dạng lệnh nền trong
    // một bash không tương tác. Tên tín hiệu chỉ lấy từ union type, không nội suy chuỗi tự do.
    const ignore = [...(o.tinHieuBiIgnore ?? []), ...(o.boQuaXfsz ? ["XFSZ"] : [])].map((t) => `trap '' ${t};`).join(" ");
    if (o.gioiHanCoTepKb !== undefined && !(Number.isInteger(o.gioiHanCoTepKb) && o.gioiHanCoTepKb > 0)) {
      throw new Error(`gioiHanCoTepKb phải là số nguyên dương: ${o.gioiHanCoTepKb}`);
    }
    const gioiHan = o.gioiHanCoTepKb ? `ulimit -f ${o.gioiHanCoTepKb};` : "";
    const truoc = `${ignore} ${gioiHan}`.trim();
    const lenh = truoc
      ? ["-c", `${truoc} bash "$@"`, "bash", RESTORE_SH, dump, o.db, o.schema ?? "app"]
      : [RESTORE_SH, dump, o.db, o.schema ?? "app"];
    const c = spawn("bash", lenh, { env, stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    c.stdout.setEncoding("utf8").on("data", (s: string) => (out += s));
    c.stderr.setEncoding("utf8").on("data", (s: string) => (err += s));
    c.on("error", reject);
    const tinHieu = path.join(trangThai, "dang-ngu");
    let hen: ReturnType<typeof setInterval> | undefined;
    if (o.guiTermKhiStubNgu) {
      hen = setInterval(() => {
        if (existsSync(tinHieu)) {
          clearInterval(hen);
          c.kill("SIGTERM");
        }
      }, 20);
    }
    // Lưới chống treo: restore.sh treo thì giết hẳn, test đỏ rõ ràng thay vì chờ hết hạn Vitest.
    const tran = setTimeout(() => c.kill("SIGKILL"), 12_000);
    c.on("close", (code, sig) => {
      if (hen) clearInterval(hen);
      clearTimeout(tran);
      resolve({ status: code, signal: sig, stdout: out, stderr: err });
    });
    c.stdin.end("y\n");
  });

  const doc = (f: string) => readFileSync(path.join(trangThai, f), "utf8");
  return {
    status,
    signal,
    stdout,
    stderr,
    suKien: doc("su-kien").split("\n").filter((s) => s.length > 0),
    loiGoi: doc("loi-goi").split("\0").filter((s) => s.length > 0),
    aclCuoi: doc("acl"),
    loginCuoi: doc("login"),
    tepDangDo,
    tepDangDoConKhong: existsSync(tepDangDo),
    tepTamSot: readdirSync(tmp).filter((f) => f.startsWith("hogikids-")),
    thuMucTam: tmp,
    dfGoi: doc("df-goi")
      .split("\n")
      .filter((s) => s.length > 0)
      .map((dong) => dong.split("\0").slice(0, -1)),
  };
}
