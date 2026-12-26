import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it } from "vitest";

import {
  chayRestoreVoiDockerGia,
  donThuMucHarness,
  RESTORE_SH,
  type KetQuaChay,
  type TuyChonChay,
} from "../../deploy/harness/restore/chay-restore-voi-docker-gia";

/**
 * `deploy/restore.sh` ghi ra THƯ MỤC TẠM của host một file cỡ cả bản dump: SQL bung từ `.dump` (đường
 * custom, để soi nội dung) hoặc SQL giải nén từ `.sql.gz`. Đo 23/09/2026 trên dump prod: 56,6 MiB `.dump`
 * bung ra 621,4 MiB SQL phẳng — và thư mục tạm nằm chung đĩa với Postgres/Docker của máy chủ.
 *
 * BẤT BIẾN được test ở đây:
 *  1. Không bao giờ ghi file tạm làm thư mục tạm còn ít hơn phần DỰ PHÒNG (`DU_PHONG_DIA_TAM_KB`) —
 *     đĩa đầy giữa lượt DR là kéo theo cả Postgres.
 *  2. Thiếu chỗ (trước khi ghi, hoặc bản ghi chạm trần giữa chừng) ⇒ DỪNG TRƯỚC khi đụng DB (không khoá
 *     đăng nhập, không DROP, không nạp), báo đúng là THIẾU CHỖ — không đổ cho "file có thể hỏng".
 *  3. Không đo được dung lượng ⇒ cũng dừng trước khi ghi (fail-closed), báo rõ là không đo được.
 *  4. Đủ chỗ ⇒ lượt chạy như cũ (không từ chối oan).
 *
 * Chạy TRỌN script với `docker` giả + `df` giả của harness: không Docker/Postgres thật nào bị chạm.
 */
const DB_NHAP = "db_dien_tap_dr";

/** Đọc thẳng hằng dự phòng từ restore.sh — test đi theo con số thật của script, không chép tay. */
function duPhongKb(): number {
  const m = readFileSync(RESTORE_SH, "utf8").match(/^DU_PHONG_DIA_TAM_KB=(\d+)\b/m);
  if (!m) throw new Error("Không thấy `DU_PHONG_DIA_TAM_KB=<số>` ở đầu dòng trong restore.sh.");
  return Number(m[1]);
}

afterEach(() => donThuMucHarness());

/**
 * TRỌN chuỗi sự kiện docker (đích ≠ `postgres` nên không có `PS`) của một lượt dừng trước DB: chỉ các
 * bước CHỈ ĐỌC file dump — đọc TOC, rồi bung (nếu đã tới lượt ghi). So nguyên chuỗi chứ không so một danh
 * sách nhãn cấm: bước chạm DB nào chen vào sau này, dù mang nhãn gì (`XEM_KHOA_VIEC_NANG`, `KHAC`…), cũng đỏ.
 */
const SU_KIEN_TRUOC_GHI = { custom: ["DOC_TOC"], gzip: [] } as const;
const SU_KIEN_SAU_GHI = { custom: ["DOC_TOC", "BUNG_DUMP"], gzip: [] } as const;

/** `df` (giả) được gọi, và MỌI lời gọi đo đúng thư mục tạm bằng đúng cờ POSIX/KiB. */
function expectDoDungThuMucTam(r: KetQuaChay): void {
  expect(r.dfGoi.length, "restore.sh phải đo dung lượng trước khi ghi").toBeGreaterThan(0);
  for (const thamSo of r.dfGoi) expect(thamSo).toEqual(["-Pk", r.thuMucTam]);
}

/** Dừng sạch TRƯỚC mọi thao tác chạm DB (đúng chuỗi `suKien`); không sót file tạm. */
function expectDungTruocKhiDungDb(r: KetQuaChay, suKien: readonly string[]): void {
  expect(r.status, r.stderr).toBe(1);
  expect(r.suKien, `chỉ được có các bước chỉ đọc dump: ${r.suKien.join(" ")}`).toEqual(suKien);
  expect(r.stderr).toContain("DB KHÔNG bị đụng");
  expect(r.tepTamSot, "file tạm phải được dọn ở mọi lối thoát").toEqual([]);
  expectDoDungThuMucTam(r);
}

/** SQL plain hợp lệ cỡ ~`kib` KiB (một bảng + chú thích đệm). */
function sqlGzipLon(kib: number): string {
  const dem = Array.from({ length: kib * 16 }, (_, i) => `-- dong dem ${String(i).padStart(40, "0")}\n`).join("");
  return `CREATE SCHEMA app;\nCREATE TABLE app."X" (id integer);\n${dem}`;
}

describe("restore.sh — kiểm dung lượng thư mục tạm trước khi ghi file cỡ dump", () => {
  it.each(["custom", "gzip"] as const)(
    "%s: chỗ trống không vượt phần dự phòng ⇒ dừng TRƯỚC khi ghi, báo thiếu chỗ",
    async (dinhDang) => {
      const r = await chayRestoreVoiDockerGia({ dinhDang, db: DB_NHAP, dfGia: { conTrongKb: duPhongKb() } });

      // Dừng TRƯỚC lượt ghi: chưa bung dump (đường custom) — không ghi byte nào ra thư mục tạm.
      expectDungTruocKhiDungDb(r, SU_KIEN_TRUOC_GHI[dinhDang]);
      expect(r.stderr).toContain("không đủ chỗ");
      expect(r.stderr).not.toContain("file có thể hỏng");
    },
  );

  it("custom: bản bung vượt chỗ còn ghi được ⇒ dừng TRƯỚC khi đụng DB, báo thiếu chỗ chứ không 'file hỏng'", async () => {
    const r = await chayRestoreVoiDockerGia({
      dinhDang: "custom",
      db: DB_NHAP,
      // Chỉ 1 KiB được ghi sau khi chừa dự phòng; bản bung giả ~110 KiB — VƯỢT bộ đệm ống (64 KiB) nên
      // pg_restore giả CHẮC CHẮN chết vì ống bị đóng khi `head` dừng ở trần (mã ≠ 0). Bản bung nhỏ hơn bộ
      // đệm thì pg_restore giả có thể ghi xong và thoát 0 trước khi `head` đóng ống ⇒ đảo thứ tự "kiểm trần
      // trước mã thoát" chỉ bị bắt nhờ đua thời gian (đo 08/12: 32 dòng lọt 8/8 lượt).
      dfGia: { conTrongKb: duPhongKb() + 1 },
      kichBan: { bungThemDong: 3000 },
    });

    expectDungTruocKhiDungDb(r, SU_KIEN_SAU_GHI.custom);
    expect(r.stderr).toContain("không đủ chỗ");
    expect(r.stderr).not.toContain("file có thể hỏng");
  });

  it("gzip: SQL giải nén vượt chỗ còn ghi được ⇒ dừng TRƯỚC khi đụng DB, báo thiếu chỗ", async () => {
    const r = await chayRestoreVoiDockerGia({
      dinhDang: "gzip",
      db: DB_NHAP,
      dfGia: { conTrongKb: duPhongKb() + 1 },
      sqlGzip: sqlGzipLon(8),
    });

    expectDungTruocKhiDungDb(r, SU_KIEN_SAU_GHI.gzip);
    expect(r.stderr).toContain("không đủ chỗ");
  });

  // Lỗi GHI thật giữa lượt (chỗ trống bị tiến trình khác ăn sau lúc đo, hoặc `df` báo dư): bản ghi còn
  // DƯỚI trần nên phép kiểm trần không bắt được. Phải báo lỗi ghi thư mục tạm, KHÔNG đổ cho "file có thể
  // hỏng" — đĩa đầy thật lúc đó mà người vận hành lại đi tìm lỗi file dump.
  it.each([
    ["custom", false],
    ["custom", true],
    ["gzip", false],
    ["gzip", true],
  ] as const)("%s: lỗi ghi thư mục tạm giữa lượt (bỏ qua SIGXFSZ: %s) ⇒ dừng trước DB, báo lỗi GHI chứ không 'file hỏng'", async (dinhDang, boQuaXfsz) => {
    const r = await chayRestoreVoiDockerGia({
      dinhDang,
      db: DB_NHAP,
      // `df` báo dư thừa: trần ghi rất lớn, chỉ `ulimit -f` làm lượt ghi hỏng ở 8 KiB.
      dfGia: { conTrongKb: duPhongKb() + 10 * 1024 * 1024 },
      gioiHanCoTepKb: 8,
      boQuaXfsz,
      kichBan: { bungThemDong: 3000 },
      // ~217 KB giải nén — VƯỢT bộ đệm ống (64 KiB) nên gunzip CHẮC CHẮN chết vì ống bị đóng khi `head` hỏng
      // (vế nguồn ≠ 0 cùng lúc vế ghi ≠ 0). Nhỏ hơn bộ đệm thì gunzip ghi xong, thoát 0 trước khi `head` chết
      // ⇒ đảo thứ tự kiểm (vế nguồn trước vế ghi) không bị bắt — cùng bài học với `bungThemDong: 3000`.
      sqlGzip: sqlGzipLon(256),
    });

    expectDungTruocKhiDungDb(r, SU_KIEN_SAU_GHI[dinhDang]);
    expect(r.stderr).toContain("lỗi GHI thư mục tạm");
    expect(r.stderr).not.toContain("file có thể hỏng");
  });

  // Đối chứng ngược của ca trên: file hỏng THẬT (lệnh bung/giải nén lỗi, lượt ghi lành) vẫn báo "file có
  // thể hỏng" — phép phân loại lỗi ghi không được nuốt luôn ca này.
  it.each<["custom" | "gzip", Pick<TuyChonChay, "kichBan" | "gzipCatDuoiByte">]>([
    ["custom", { kichBan: { loiKhi: ["BUNG_DUMP"] } }],
    ["gzip", { gzipCatDuoiByte: 8 }],
  ])("%s: file hỏng thật ⇒ vẫn báo 'file có thể hỏng', dừng trước DB", async (dinhDang, them) => {
    const r = await chayRestoreVoiDockerGia({
      dinhDang,
      db: DB_NHAP,
      dfGia: { conTrongKb: duPhongKb() + 10 * 1024 * 1024 },
      sqlGzip: sqlGzipLon(8),
      ...them,
    });

    expectDungTruocKhiDungDb(r, SU_KIEN_SAU_GHI[dinhDang]);
    expect(r.stderr).toContain("file có thể hỏng");
    expect(r.stderr).not.toContain("lỗi GHI thư mục tạm");
  });

  it.each([
    ["custom", { loi: true }],
    ["gzip", { loi: true }],
    ["custom", { rac: true }],
    ["gzip", { rac: true }],
  ] as const)("%s: không đo được dung lượng (%o) ⇒ fail-closed, dừng trước khi ghi", async (dinhDang, dfGia) => {
    const r = await chayRestoreVoiDockerGia({ dinhDang, db: DB_NHAP, dfGia });

    expectDungTruocKhiDungDb(r, SU_KIEN_TRUOC_GHI[dinhDang]);
    expect(r.stderr).toContain("không đo được dung lượng");
  });

  it.each(["custom", "gzip"] as const)("%s: đủ chỗ ⇒ chạy trọn như cũ, không từ chối oan", async (dinhDang) => {
    const r = await chayRestoreVoiDockerGia({
      dinhDang,
      db: DB_NHAP,
      dfGia: { conTrongKb: duPhongKb() + 10 * 1024 * 1024 },
      kichBan: { bungThemDong: 128 },
      sqlGzip: sqlGzipLon(8),
    });

    expect(r.status, r.stderr).toBe(0);
    expect(r.suKien).toContain(dinhDang === "custom" ? "NAP_PG_RESTORE" : "NAP_PSQL");
    expect(r.tepTamSot).toEqual([]);
    expectDoDungThuMucTam(r);
  });
});
