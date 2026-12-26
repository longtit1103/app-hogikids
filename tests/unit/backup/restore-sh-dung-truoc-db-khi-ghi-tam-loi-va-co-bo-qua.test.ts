import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { release } from "node:os";

import { afterEach, describe, expect, it } from "vitest";

import {
  chayRestoreVoiDockerGia,
  donThuMucHarness,
  RESTORE_SH,
  type KetQuaChay,
  type TuyChonChay,
} from "../../deploy/harness/restore/chay-restore-voi-docker-gia";

/**
 * `deploy/restore.sh` ghi ra thư mục tạm: SQL bung từ `.dump`, SQL giải nén từ `.sql.gz`, và hai bản CHUẨN HOÁ
 * (`$norm`/`$normf`) mà guard nội dung soi. Thư mục tạm nằm chung đĩa với Postgres trên máy chủ.
 *
 * BẤT BIẾN được test ở đây (chạy TRỌN script với `docker`/`df`/`awk` giả của harness — không Docker/Postgres
 * thật nào bị chạm):
 *  1. Bất kỳ lượt ghi tạm nào thiếu chỗ / lỗi ghi / bị cắt ⇒ DỪNG TRƯỚC mọi thao tác lên DB: không khoá
 *     đăng nhập (NOLOGIN khi đích là DB chung `postgres`, REVOKE CONNECT khi đích là DB khác), không cắt
 *     phiên, không DROP, không nạp. Câu báo nói "DB KHÔNG bị đụng" + nguyên nhân + cách xử lý.
 *  2. Script KHÔNG tự gợi ý `BO_QUA_KIEM_NOI_DUNG_DUMP` trong bất kỳ câu báo nào (chủ shop chốt 08/12/2026)
 *     — kể cả khi từ chối vì nội dung. Lối thoát chỉ nằm ở runbook DR mục (f), cho dump đã xác minh.
 *  3. Cờ `BO_QUA_KIEM_NOI_DUNG_DUMP=1` CHỈ bỏ bước soi nội dung: đo chỗ, kiểm lỗi ghi, kiểm "bung được"
 *     vẫn chạy và vẫn dừng trước DB.
 * Mỗi nhóm có đối chứng đường: cùng cấu hình nhưng đủ chỗ ⇒ THẤY đủ các bước chạm DB (test không xanh vì
 * harness không bao giờ đi tới DB).
 */
const DB_NHAP = "db_dien_tap_dr";
const DB_CHUNG = "postgres";

function duPhongKb(): number {
  const m = readFileSync(RESTORE_SH, "utf8").match(/^DU_PHONG_DIA_TAM_KB=(\d+)\b/m);
  if (!m) throw new Error("Không thấy `DU_PHONG_DIA_TAM_KB=<số>` ở đầu dòng trong restore.sh.");
  return Number(m[1]);
}
const DU_CHO = () => ({ conTrongKb: duPhongKb() + 10 * 1024 * 1024 });

afterEach(() => donThuMucHarness());

// Bằng chứng NỀN CHẠY cho log CI: reporter mặc định không in tên ca đạt, nên ca CUỐI tệp in một khối gồm
// OS, bản `bash` và `awk` thật trên PATH (harness gọi `spawn("bash", …)` theo PATH) cùng tên + kết cục mọi
// ca đã chạy trước nó. (Log trong `afterAll` cấp tệp bị reporter bỏ, nên phải in trong một ca.)
const caDaChay: string[] = [];
afterEach((ctx) => {
  caDaChay.push(`${ctx.task.result?.state ?? "?"} ${ctx.task.suite?.name ?? ""} › ${ctx.task.name}`);
});

type DinhDang = "custom" | "gzip";

/**
 * TRỌN chuỗi sự kiện được phép khi dừng trước DB: `PS` (soi container app, chỉ khi đích là DB chung) rồi các
 * bước CHỈ ĐỌC file dump (đọc TOC, bung). So nguyên chuỗi: bước chạm DB nào chen vào, dù nhãn gì, cũng đỏ.
 */
function suKienChiDoc(db: string, dinhDang: DinhDang, daBung = true): string[] {
  const docDump = dinhDang === "custom" ? ["DOC_TOC", ...(daBung ? ["BUNG_DUMP"] : [])] : [];
  return [...(db === DB_CHUNG ? ["PS"] : []), ...docDump];
}

/** Bước khoá đăng nhập theo chế độ: DB chung ⇒ NOLOGIN role app; DB khác ⇒ REVOKE CONNECT. */
const BUOC_KHOA = (db: string) => (db === DB_CHUNG ? "NOLOGIN" : "REVOKE");
const BUOC_NAP = (dinhDang: DinhDang) => (dinhDang === "custom" ? "NAP_PG_RESTORE" : "NAP_PSQL");

function expectDungTruocDb(r: KetQuaChay, db: string, dinhDang: DinhDang, daBung = true): void {
  expect(r.status, r.stderr).toBe(1);
  expect(r.suKien, `chỉ được có bước chỉ đọc: ${r.suKien.join(" ")}`).toEqual(suKienChiDoc(db, dinhDang, daBung));
  expect(r.stderr).toContain("DB KHÔNG bị đụng");
  expect(r.stderr, "không câu báo nào được tự gợi ý cờ bỏ kiểm").not.toContain("BO_QUA_KIEM_NOI_DUNG_DUMP");
  expect(r.tepTamSot, "file tạm phải được dọn ở mọi lối thoát").toEqual([]);
  expect(r.tepDangDoConKhong, "chưa khoá gì thì không được có tệp đánh dấu dở dang").toBe(false);
  if (r.stderr.includes("TMPDIR=")) expectNhacKiemDiaPostgres(r.stderr);
}

/**
 * Câu báo chỉ lối `TMPDIR=` mà thiếu câu nhắc này là dắt người vận hành tới đúng ca chết giữa vùng phá huỷ:
 * đổi TMPDIR thì mọi phép kiểm thư mục tạm qua, nhưng đĩa dữ liệu PostgreSQL (script không đo) vẫn đầy.
 */
function expectNhacKiemDiaPostgres(stderr: string): void {
  expect(stderr, "lối TMPDIR phải kèm nhắc kiểm đĩa PostgreSQL").toContain("Đổi TMPDIR CHỈ giải quyết chỗ cho tệp tạm");
  expect(stderr).toContain("df -Pk /var/lib/postgresql/data");
}

/** Đối chứng đường: lượt đủ chỗ đi qua ĐỦ khoá → cắt phiên → DROP → nạp, đúng thứ tự. */
function expectDiQuaDb(r: KetQuaChay, db: string, dinhDang: DinhDang): void {
  expect(r.status, r.stderr).toBe(0);
  const thuTu = [BUOC_KHOA(db), "CAT_PHIEN", "DROP", BUOC_NAP(dinhDang)].map((n) => r.suKien.indexOf(n));
  expect(thuTu.every((i) => i > -1), r.suKien.join(" ")).toBe(true);
  expect([...thuTu].sort((a, b) => a - b)).toEqual(thuTu);
}

/** SQL plain hợp lệ cỡ ~`kib` KiB cho đường gzip. */
function sqlGzipLon(kib: number): string {
  const dem = Array.from({ length: kib * 16 }, (_, i) => `-- dong dem ${String(i).padStart(40, "0")}\n`).join("");
  return `CREATE SCHEMA app;\nCREATE TABLE app."X" (id integer);\n${dem}`;
}

const CAU_CHAY_LENH = `COPY app."X" (id) FROM PROGRAM 'id';`;
const SQL_GZIP_CHAY_LENH = `CREATE SCHEMA app;\nCREATE TABLE app."X" (id integer);\n${CAU_CHAY_LENH}\n`;

const DB_VA_DINH_DANG = [
  [DB_NHAP, "custom"],
  [DB_NHAP, "gzip"],
  [DB_CHUNG, "custom"],
  [DB_CHUNG, "gzip"],
] as const;

describe("restore.sh — đối chứng đường: đủ chỗ ⇒ đi qua khoá, cắt phiên, DROP, nạp", () => {
  it.each(DB_VA_DINH_DANG)("%s / %s", async (db, dinhDang) => {
    expectDiQuaDb(await chayRestoreVoiDockerGia({ dinhDang, db, dfGia: DU_CHO() }), db, dinhDang);
  });
});

describe("restore.sh — ghi bản CHUẨN HOÁ hỏng ⇒ dừng trước DB, báo lỗi ghi, không gợi ý bỏ kiểm", () => {
  const kieuHong: Array<[string, NonNullable<TuyChonChay["awkGia"]>]> = [
    ["$norm: awk báo lỗi ghi (mã 2)", { luot: 1, hong: 2 }],
    ["$norm: awk bị giết vì SIGXFSZ (mã 153)", { luot: 1, hong: 153 }],
    ["$norm: mất dòng cuối mà thoát 0", { luot: 1, hong: "mat-dong-cuoi" }],
    ["$normf: awk báo lỗi ghi (mã 2)", { luot: 2, hong: 2 }],
    ["$normf: mất dòng cuối mà thoát 0", { luot: 2, hong: "mat-dong-cuoi" }],
  ];
  const ca = DB_VA_DINH_DANG.flatMap(([db, dinhDang]) => kieuHong.map(([ten, awkGia]) => [db, dinhDang, ten, awkGia] as const));

  it.each(ca)("%s / %s — %s", async (db, dinhDang, _ten, awkGia) => {
    const r = await chayRestoreVoiDockerGia({ dinhDang, db, dfGia: DU_CHO(), awkGia });
    expectDungTruocDb(r, db, dinhDang);
    expect(r.stderr).toContain("không ghi được bản chuẩn hoá");
    expect(r.stderr).toContain("TMPDIR=");
    expect(r.stderr).not.toContain("XUỐNG DÒNG");
  });
});

describe("restore.sh — ghi SQL bung / giải nén thiếu chỗ hoặc lỗi ghi ⇒ dừng trước DB (cả DB chung lẫn DB khác)", () => {
  it.each(DB_VA_DINH_DANG)("%s / %s: chỗ trống không vượt dự phòng ⇒ dừng trước khi ghi", async (db, dinhDang) => {
    const r = await chayRestoreVoiDockerGia({ dinhDang, db, dfGia: { conTrongKb: duPhongKb() } });
    expectDungTruocDb(r, db, dinhDang, false);
    expect(r.stderr).toContain("không đủ chỗ");
  });

  it.each(DB_VA_DINH_DANG.flatMap(([db, d]) => [[db, d, false], [db, d, true]] as const))(
    "%s / %s: lỗi ghi giữa lượt (bỏ qua SIGXFSZ: %s) ⇒ báo lỗi GHI",
    async (db, dinhDang, boQuaXfsz) => {
      const r = await chayRestoreVoiDockerGia({
        dinhDang,
        db,
        dfGia: DU_CHO(),
        gioiHanCoTepKb: 8,
        boQuaXfsz,
        kichBan: { bungThemDong: 3000 },
        sqlGzip: sqlGzipLon(256),
      });
      expectDungTruocDb(r, db, dinhDang);
      expect(r.stderr).toContain("lỗi GHI thư mục tạm");
    },
  );
});

describe("restore.sh — từ chối vì NỘI DUNG cũng không tự gợi ý cờ bỏ kiểm", () => {
  it.each([DB_NHAP, DB_CHUNG])("%s / custom: bản bung có COPY … FROM PROGRAM ⇒ từ chối, dừng trước DB", async (db) => {
    const r = await chayRestoreVoiDockerGia({ dinhDang: "custom", db, dfGia: DU_CHO(), kichBan: { bungDongCuoi: CAU_CHAY_LENH } });
    expectDungTruocDb(r, db, "custom");
    expect(r.stderr).toContain("FROM/TO PROGRAM");
  });

  it.each([DB_NHAP, DB_CHUNG])("%s / gzip: SQL có COPY … FROM PROGRAM ⇒ từ chối, không nhắc cờ", async (db) => {
    const r = await chayRestoreVoiDockerGia({ dinhDang: "gzip", db, dfGia: DU_CHO(), sqlGzip: SQL_GZIP_CHAY_LENH });
    expect(r.status, r.stderr).toBe(1);
    expect(r.suKien).toEqual(suKienChiDoc(db, "gzip"));
    expect(r.stderr).toContain("FROM/TO PROGRAM");
    expect(r.stderr).not.toContain("BO_QUA_KIEM_NOI_DUNG_DUMP");
  });
});

describe("restore.sh — cờ BO_QUA_KIEM_NOI_DUNG_DUMP=1 CHỈ bỏ soi nội dung", () => {
  it.each(DB_VA_DINH_DANG)("%s / %s: bật cờ + chỗ trống không vượt dự phòng ⇒ vẫn dừng trước DB, báo thiếu chỗ", async (db, dinhDang) => {
    const r = await chayRestoreVoiDockerGia({ dinhDang, db, dfGia: { conTrongKb: duPhongKb() }, boQuaKiemNoiDung: true });
    expectDungTruocDb(r, db, dinhDang, false);
    expect(r.stderr).toContain("không đủ chỗ");
  });

  it.each(DB_VA_DINH_DANG)("%s / %s: bật cờ + bản ghi chạm trần ⇒ vẫn dừng trước DB, báo thiếu chỗ", async (db, dinhDang) => {
    const r = await chayRestoreVoiDockerGia({
      dinhDang,
      db,
      dfGia: { conTrongKb: duPhongKb() + 1 },
      kichBan: { bungThemDong: 3000 },
      sqlGzip: sqlGzipLon(256),
      boQuaKiemNoiDung: true,
    });
    expectDungTruocDb(r, db, dinhDang);
    expect(r.stderr).toContain("không đủ chỗ");
    expect(r.stderr).not.toContain("file có thể hỏng");
  });

  it.each(DB_VA_DINH_DANG.flatMap(([db, d]) => [[db, d, false], [db, d, true]] as const))(
    "%s / %s: bật cờ + lỗi ghi khi bung/giải nén (bỏ qua SIGXFSZ: %s) ⇒ vẫn dừng trước DB",
    async (db, dinhDang, boQuaXfsz) => {
      const r = await chayRestoreVoiDockerGia({
        dinhDang,
        db,
        dfGia: DU_CHO(),
        gioiHanCoTepKb: 8,
        boQuaXfsz,
        kichBan: { bungThemDong: 3000 },
        sqlGzip: sqlGzipLon(256),
        boQuaKiemNoiDung: true,
      });
      expectDungTruocDb(r, db, dinhDang);
      expect(r.stderr).toContain("lỗi GHI thư mục tạm");
    },
  );

  it.each([DB_NHAP, DB_CHUNG])("%s / custom: bật cờ + file không bung được ⇒ vẫn dừng trước DB, báo file hỏng", async (db) => {
    const r = await chayRestoreVoiDockerGia({
      dinhDang: "custom",
      db,
      dfGia: DU_CHO(),
      kichBan: { loiKhi: ["BUNG_DUMP"] },
      boQuaKiemNoiDung: true,
    });
    expectDungTruocDb(r, db, "custom");
    expect(r.stderr).toContain("file có thể hỏng");
  });

  it.each([DB_NHAP, DB_CHUNG])("%s / custom: bật cờ + đủ chỗ + nội dung bị guard chặn ⇒ đi tiếp tới nạp (cờ đúng nghĩa bỏ soi nội dung)", async (db) => {
    const r = await chayRestoreVoiDockerGia({
      dinhDang: "custom",
      db,
      dfGia: DU_CHO(),
      kichBan: { bungDongCuoi: CAU_CHAY_LENH },
      boQuaKiemNoiDung: true,
    });
    expectDiQuaDb(r, db, "custom");
    expect(r.stderr).toContain("!!! BỎ QUA kiểm nội dung dump");
    expect(r.tepTamSot).toEqual([]);
  });
});

describe("restore.sh — ngắt (SIGTERM) lúc guard nội dung đang chạy", () => {
  it.each(["custom", "gzip"] as const)("%s: dừng trước DB, dọn sạch cả hai bản chuẩn hoá", async (dinhDang) => {
    const r = await chayRestoreVoiDockerGia({
      dinhDang,
      db: DB_NHAP,
      dfGia: DU_CHO(),
      awkGia: { nguLuotDau: true },
      guiTermKhiStubNgu: true,
    });
    expect(r.status, r.stderr).not.toBe(0);
    expect(r.suKien).toEqual(suKienChiDoc(DB_NHAP, dinhDang));
    expect(r.tepTamSot, "bản chuẩn hoá phải được dọn cả khi script thoát giữa hàm").toEqual([]);
  });
});

describe("restore.sh — mọi câu báo chỉ lối TMPDIR đều nhắc kiểm đĩa PostgreSQL", () => {
  it("mỗi hàm có dòng echo `TMPDIR=` đều gọi nhac_kiem_dia_postgres trước khi kết thúc hàm", () => {
    const dong = readFileSync(RESTORE_SH, "utf8").split("\n");
    const thieu: string[] = [];
    let soLoi = 0;
    for (let i = 0; i < dong.length; i++) {
      if (!/^\s*echo .*TMPDIR=</.test(dong[i])) continue;
      soLoi++;
      // Từ dòng echo tới hết hàm/khối (dòng `}` đóng ở đầu dòng hoặc `return`) phải có lời gọi nhắc.
      let coNhac = false;
      for (let j = i + 1; j < dong.length && !/^\}/.test(dong[j]); j++) {
        if (/^\s*nhac_kiem_dia_postgres\s*$/.test(dong[j])) { coNhac = true; break; }
        if (/^\s*return\b/.test(dong[j])) break;
      }
      if (!coNhac) thieu.push(`restore.sh:${i + 1}`);
    }
    expect(soLoi, "phải tìm thấy các câu báo TMPDIR (đổi chữ thì sửa test)").toBeGreaterThanOrEqual(4);
    expect(thieu).toEqual([]);
  });
});

// PHẢI là describe CUỐI tệp: Vitest chạy các ca trong một tệp tuần tự theo thứ tự khai báo.
describe("restore.sh — nền chạy (bằng chứng cho log CI)", () => {
  it("in OS, bash, awk thật và danh sách ca đã chạy", () => {
    const doc = (lenh: string) =>
      spawnSync("bash", ["-c", lenh], { encoding: "utf8" }).stdout.split("\n")[0]?.trim() ?? "";
    const bash = doc('echo "$BASH_VERSION"');
    const awk = doc("awk -W version 2>/dev/null || awk --version 2>/dev/null || awk -version 2>&1");
    process.stderr.write(
      [`[nen-chay] os=${process.platform} ${release()} bash=${bash} awk=${awk} so_ca=${caDaChay.length}`, ...caDaChay].join("\n") + "\n",
    );
    expect(bash, "không đọc được BASH_VERSION của bash trên PATH").not.toBe("");
  });
});
