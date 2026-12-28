/**
 * Nối mã kho cho dòng hàng của các đơn cũ trong bảng ghép tay, bằng cách dựng lại ĐÚNG các đơn đó từ kho thô.
 *
 *   Lượt thử (MẶC ĐỊNH, chỉ đọc):  docker compose run --rm app npx --no-install tsx scripts/dung-lai-don-ghep-tay.ts
 *   Ghi:                           docker compose run --rm app npx --no-install tsx scripts/dung-lai-don-ghep-tay.ts --apply --yes
 *
 * Danh sách đơn lấy từ `GHEP_DON_CU`, KHÔNG nhận mã đơn qua tham số. Không chạm tồn kho, chi tiêu quảng cáo, đơn khác. Lõi
 * và luật từ chối: `src/lib/bronze/dung-lai-don-ghep-tay.ts`. Chạy lại không đổi gì.
 *
 * KHÔNG in mã đơn, tên khách. Cảnh báo chi tiết (có mã đơn) nằm trong nhật ký đồng bộ như mọi lượt dựng khác.
 *
 * `--apply` qua cùng cổng với `rebuild-from-raw.ts`: từ chối khi có lượt PANCAKE đang chạy, giành khoá việc nặng, cắm cờ
 * `RUNNING`. Như lệnh đó, KHÔNG biết lượt phục hồi DB đang chạy trong app: tự kiểm trước khi ghi.
 *
 * ⚠️ Máy dev: `DATABASE_URL` trong `.env` trỏ THẲNG DB PROD ⇒ luôn in DB đích.
 * EXIT CODE: 1 khi bị từ chối hoặc lỗi, kể cả lượt thử thấy dòng không nối được / trường khác sẽ đổi.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";

import type { KhaoSatDonGhepTay } from "@/lib/bronze/dung-lai-don-ghep-tay";

// Script standalone không đi qua Next auto-load .env. Biến môi trường ĐÃ set được ưu tiên.
const envPath = path.resolve(process.cwd(), ".env");
if (existsSync(envPath)) process.loadEnvFile(envPath);

/** Định danh DB đích KHÔNG kèm credential. */
function moTaDbDich(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Thiếu DATABASE_URL — không biết đọc/ghi vào đâu.");
  const u = new URL(url);
  return `${u.host}${u.pathname} schema=${u.searchParams.get("schema") || "public"}`;
}

/** Cờ gõ sai mà im lặng thành lượt thử = người chạy tưởng đã ghi ⇒ báo lỗi cờ lạ. */
function docThamSo(): { apply: boolean; yes: boolean } {
  const co = process.argv.slice(2);
  const la = co.filter((a) => !["--dry-run", "--apply", "--yes"].includes(a));
  if (la.length > 0) throw new Error("Có cờ không nhận ra. Chỉ có --dry-run · --apply · --yes");
  if (co.includes("--dry-run") && co.includes("--apply")) throw new Error("--dry-run và --apply loại trừ nhau.");
  return { apply: co.includes("--apply"), yes: co.includes("--yes") };
}

async function xacNhanGhi(): Promise<boolean> {
  if (!process.stdin.isTTY) {
    console.error("Không phải TTY (container/CI) — chạy lại kèm cờ --yes để xác nhận.");
    return false;
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question("Ghi vào DB trên? (y/N) ")).trim().toLowerCase() === "y";
  } finally {
    rl.close();
  }
}

/** Thông báo lỗi của lõi ghi đơn có kèm mã đơn; bản đầy đủ nằm trong nhật ký đồng bộ. */
const cheMaDon = (s: string) => s.replace(/\d{12,}/g, "<mã đơn>");

function inKhaoSat(ks: KhaoSatDonGhepTay, tenLyDo: Record<string, string>): void {
  console.log(`Bảng ghép tay đơn cũ: ${ks.soDongBang} dòng, ${ks.soDonBang} đơn. Đã nối sẵn: ${ks.soDongDaNoi} dòng.`);
  console.log(`Cần ghi ${ks.donCanGhi.length} đơn. Sẽ nối (đơn còn hiệu lực), theo tháng:`);
  console.table(ks.theoThang);
  console.log(`Sẽ nối nhưng đơn đã hoàn/hủy (không tính giá vốn): ${ks.soDongDonHetHieuLuc} dòng`);
  console.log(`Sẽ nối vào biến thể chưa có giá vốn: ${ks.soDongBienTheChuaCoGiaVon} dòng`);
  console.log(`KHÔNG nối được: ${ks.khongNoi.reduce((t, x) => t + x.soDong, 0)} dòng`);
  ks.khongNoi.forEach((x) => console.log(`  - ${x.soDong} dòng: ${tenLyDo[x.lyDo]}`));
  console.log(`Đơn sẽ đổi thứ khác: ${ks.doiThuKhac.soDon}`, ks.doiThuKhac.truong.join(", "));
}

// import ĐỘNG: `src/lib/prisma.ts` đọc DATABASE_URL ngay lúc nạp module, import static bị hoist TRƯỚC `loadEnvFile`.
async function main(): Promise<void> {
  const thamSo = docThamSo();
  console.log("DB đích:", moTaDbDich());

  const { biChanGhi, dungLaiDonGhepTay, khaoSatDonGhepTay, LY_DO_KHONG_NOI } = await import(
    "@/lib/bronze/dung-lai-don-ghep-tay"
  );
  const { coLuotDangChay, withSyncLog } = await import("@/lib/ingest/sync-log");
  const { giuKhoaViecNang, taoCheckpoint, traKhoaViecNang } = await import("@/lib/backup/khoa-viec-nang");
  const { prisma } = await import("@/lib/prisma");

  try {
    const ks = await khaoSatDonGhepTay();
    inKhaoSat(ks, LY_DO_KHONG_NOI);
    if (biChanGhi(ks)) {
      process.exitCode = 1;
      console.error("Có dòng không nối được hoặc trường khác sẽ đổi — KHÔNG ghi gì.");
      return;
    }
    if (!thamSo.apply) {
      console.log("LƯỢT THỬ — không ghi gì. Ghi thật: thêm --apply.");
      return;
    }
    if (ks.donCanGhi.length === 0) {
      console.log("Không còn dòng nào cần nối — không ghi gì.");
      return;
    }
    if (await coLuotDangChay("PANCAKE")) {
      process.exitCode = 1;
      console.error("Đang có lượt đồng bộ / dựng lại khác chạy (SyncLog PANCAKE còn RUNNING) — chờ xong rồi chạy lại.");
      return;
    }
    if (!thamSo.yes && !(await xacNhanGhi())) {
      process.exitCode = 1;
      console.log("Đã huỷ — không ghi gì.");
      return;
    }
    const khoa = await giuKhoaViecNang("nối mã đơn cũ (script)");
    if (!khoa.the) {
      process.exitCode = 1;
      console.error(`Đang có "${khoa.dangGiu}" chạy — chờ xong rồi chạy lại.`);
      return;
    }
    const the = khoa.the;
    try {
      // `withSyncLog` bắt lỗi và trả `Response` thay vì ném ⇒ phải đọc body rồi tự đặt exit code.
      const res = await withSyncLog("PANCAKE", async (warnings) => ({
        nguon: "script-dung-lai-don-ghep-tay",
        ...(await dungLaiDonGhepTay(warnings, taoCheckpoint(the))),
      }));
      const body = (await res.json()) as
        | { ok: true; stats: { soDonDaGhi: number; soDongDaNoi: number } }
        | { ok: false; error: string };
      if (!body.ok) {
        process.exitCode = 1;
        console.error("LỖI:", cheMaDon(body.error));
        return;
      }
      console.log(`Đã ghi ${body.stats.soDonDaGhi} đơn. Số dòng của bảng đang nối: ${body.stats.soDongDaNoi}.`);
    } finally {
      await traKhoaViecNang(the);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(cheMaDon(e instanceof Error ? e.message : String(e)));
  process.exitCode = 1;
});
