/**
 * Rà (mặc định, CHỈ ĐỌC) và gỡ sao kê TikTok bị ghi hai lần khỏi Silver `TiktokSettlement`.
 *
 * TikTok có lúc gửi lại sao kê cũ dưới mã mới; app cũ ghi cả hai bản nên "Tiền đã về" và "Còn ở ví" đếm đôi. Từ bản có
 * `ban-lap-tiktok.ts`, lượt dựng mới tự bỏ bản lặp — script này gỡ các dòng ĐÃ ghi trước đó. Không chạm kho thô, đơn
 * hàng, Lãi/Lỗ, Sổ quỹ, nợ thẻ. Không in mã sao kê hay mã đơn.
 *
 *   Rà:  npx tsx scripts/ra-sao-ke-tiktok-lap.ts
 *   Gỡ:  npx tsx scripts/ra-sao-ke-tiktok-lap.ts --apply --ky-vong-so=<số sao kê> --ky-vong-tien=<tổng tiền> \
 *          --xac-nhan-db=<tên DB đích>
 *
 * `DATABASE_URL` PHẢI có sẵn trong môi trường: script cố ý KHÔNG nạp `.env` (`.env` máy dev trỏ thẳng DB prod).
 * `--apply` từ chối (mã thoát 1, không ghi gì) khi số đo lệch kỳ vọng. Chạy lại sau khi đã gỡ: gỡ 0 dòng.
 */

type ThamSo = { apply: false } | { apply: true; so: number; tien: number; xacNhanDb: string };

function docThamSo(argv: readonly string[]): ThamSo {
  const co = new Map<string, string>();
  for (const a of argv) {
    const m = /^--(apply|ky-vong-so|ky-vong-tien|xac-nhan-db)(?:=(.+))?$/.exec(a);
    if (!m || (m[1] === "apply") !== (m[2] === undefined)) {
      throw new Error(`Cờ không nhận ra: ${a}. Chỉ có --apply · --ky-vong-so=N · --ky-vong-tien=N · --xac-nhan-db=<tên DB>`);
    }
    co.set(m[1], m[2] ?? "");
  }
  if (!co.has("apply")) {
    if (co.size > 0) throw new Error("--ky-vong-* và --xac-nhan-db chỉ dùng cùng --apply.");
    return { apply: false };
  }
  const so = (ten: string) => {
    const v = co.get(ten) ?? "";
    if (!/^-?\d+$/.test(v)) throw new Error(`--apply cần --${ten}=<số nguyên>.`);
    return Number(v);
  };
  const xacNhanDb = co.get("xac-nhan-db");
  if (!xacNhanDb) throw new Error("--apply cần --xac-nhan-db=<tên DB đích>.");
  return { apply: true, so: so("ky-vong-so"), tien: so("ky-vong-tien"), xacNhanDb };
}

// import ĐỘNG: `src/lib/prisma.ts` đọc `DATABASE_URL` ngay lúc nạp module, phải kiểm biến trước.
async function main(): Promise<void> {
  const thamSo = docThamSo(process.argv.slice(2));
  if (!process.env.DATABASE_URL) throw new Error("Thiếu DATABASE_URL — truyền tường minh, script không nạp .env.");
  const u = new URL(process.env.DATABASE_URL);
  const tenDb = decodeURIComponent(u.pathname.replace(/^\//, ""));
  console.log(`DB đích: ${u.host}/${tenDb} schema=${u.searchParams.get("schema") ?? "public"}`);
  if (thamSo.apply && thamSo.xacNhanDb !== tenDb) throw new Error("Tên DB xác nhận không khớp DB đích — KHÔNG ghi gì.");

  const { prisma } = await import("@/lib/prisma");
  const { goSaoKeLap, khaoSatBanLap } = await import("@/lib/bronze/go-ban-lap-tiktok-khoi-silver");
  const { giuKhoaViecNang, traKhoaViecNang } = await import("@/lib/backup/khoa-viec-nang");
  try {
    const { khoTho, saoKe, quangCao } = await khaoSatBanLap();
    console.log(`Kho thô : ${khoTho.soSaoKe} sao kê lặp ${khoTho.tienSaoKe}đ · ${khoTho.soGiaoDich} giao dịch lặp ${khoTho.tienGiaoDich}đ · ${khoTho.khop ? "KHỚP" : "LỆCH"}`);
    console.log(`Silver  : ${saoKe.so} dòng sao kê thừa ${saoKe.tien}đ · ${quangCao.so} dòng quảng cáo thừa ${quangCao.tien}đ`);
    if (!thamSo.apply) {
      console.log("LƯỢT RÀ — không ghi gì.");
      return;
    }
    const khoa = await giuKhoaViecNang("gỡ sao kê TikTok lặp (script)");
    if (!khoa.the) throw new Error(`Đang có "${khoa.dangGiu}" chạy — chờ xong rồi chạy lại.`);
    try {
      console.log(`Đã gỡ: ${await goSaoKeLap(thamSo)} dòng.`);
    } finally {
      await traKhoaViecNang(khoa.the);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
