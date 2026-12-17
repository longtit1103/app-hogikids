/**
 * Bộ canh "pha kẹt" cho test nặng chạm DB: chia thân test thành từng pha có tên, in thời gian mỗi pha NGAY khi
 * xong (lượt hết hạn giữa chừng vẫn để lại dấu tới pha cuối cùng), và khi một pha chạy quá ngưỡng thì chụp
 * Postgres qua MỘT kết nối riêng (không đi qua pool Prisma — pool cạn/kẹt cũng không chặn được nó): mọi phiên
 * không rảnh của database test, đang chờ gì, bị phiên nào chặn, câu nào.
 *
 * Nhịp canh còn đo độ trễ vòng sự kiện Node: nhịp tới muộn nhiều giây nghĩa là JS đang bận/kẹt CPU chứ không phải
 * chờ DB — hai nguyên nhân cần cách sửa khác nhau.
 */
import { Client } from "pg";

import { cauHinhClientKhoa } from "@/lib/tao-prisma-client";

const NHIP_MS = 5_000;
const TRE_VONG_SU_KIEN_BAO_MS = 2_000;

export type CanhPhaKetDb = {
  /** Chạy `f` như một pha tên `ten`; in `[nhan] pha <ten>: <ms> ms` khi xong. */
  pha<T>(ten: string, f: () => Promise<T>): Promise<T>;
  dung(): Promise<void>;
};

type DongPhien = {
  pid: number;
  app: string | null;
  state: string | null;
  cho: string | null;
  chan_boi: number[];
  ms: number | null;
  cau: string | null;
};

export async function batDauCanhPhaKet(
  url: string,
  opts: { nhan: string; nguongPhaMs: number }
): Promise<CanhPhaKetDb> {
  const { nhan, nguongPhaMs } = opts;
  const db = new Client({ ...cauHinhClientKhoa(url, "hogikids-test-canh-pha-ket"), query_timeout: 4_000 });
  await db.connect();

  let dangChay: { ten: string; bd: number; lanChupCuoi: number } | null = null;
  let dangChup = false;
  let nhipTruoc = performance.now();

  async function chupPostgres(ten: string, daChay: number): Promise<void> {
    try {
      const { rows } = await db.query<DongPhien>(
        `SELECT pid, application_name AS app, state,
                NULLIF(concat_ws(':', wait_event_type, wait_event), '') AS cho,
                pg_blocking_pids(pid) AS chan_boi,
                round(extract(epoch FROM now() - query_start) * 1000)::int AS ms,
                left(regexp_replace(query, '\\s+', ' ', 'g'), 200) AS cau
           FROM pg_stat_activity
          WHERE datname = current_database() AND pid <> pg_backend_pid() AND state IS DISTINCT FROM 'idle'
          ORDER BY query_start`
      );
      console.warn(`[${nhan}][kẹt] pha ${ten} đã chạy ${daChay} ms — ${rows.length} phiên không rảnh:`);
      for (const r of rows) {
        console.warn(
          `  pid ${r.pid} ${r.app ?? "-"} ${r.state ?? "-"} chờ=${r.cho ?? "-"} chặn-bởi=[${r.chan_boi.join(",")}] ` +
            `${r.ms ?? "-"} ms · ${r.cau ?? ""}`
        );
      }
    } catch (e) {
      console.warn(`[${nhan}][kẹt] pha ${ten} đã chạy ${daChay} ms — KHÔNG chụp được Postgres: ${String(e)}`);
    }
  }

  const nhip = setInterval(() => {
    const bayGio = performance.now();
    const tre = Math.round(bayGio - nhipTruoc - NHIP_MS);
    nhipTruoc = bayGio;
    if (tre > TRE_VONG_SU_KIEN_BAO_MS) console.warn(`[${nhan}][kẹt] vòng sự kiện Node trễ ${tre} ms (JS bận, không phải chờ DB)`);
    const p = dangChay;
    if (!p || dangChup) return;
    const daChay = Math.round(bayGio - p.bd);
    if (daChay < nguongPhaMs || bayGio - p.lanChupCuoi < nguongPhaMs) return;
    p.lanChupCuoi = bayGio;
    dangChup = true;
    void chupPostgres(p.ten, daChay).finally(() => {
      dangChup = false;
    });
  }, NHIP_MS);

  return {
    async pha(ten, f) {
      const bd = performance.now();
      dangChay = { ten, bd, lanChupCuoi: 0 };
      try {
        return await f();
      } finally {
        dangChay = null;
        console.log(`[${nhan}] pha ${ten}: ${Math.round(performance.now() - bd)} ms`);
      }
    },
    async dung() {
      clearInterval(nhip);
      await db.end().catch(() => undefined);
    },
  };
}
