/** Ghi lại MỌI câu SQL thật đi xuống driver `pg` khi chạy `f` — để đếm số truy vấn và soi cột nào được đọc. */
import pg from "pg";
import { vi } from "vitest";

export async function ghiSql<T>(f: () => Promise<T>): Promise<{ kq: T; sql: string[] }> {
  const spy = vi.spyOn(pg.Client.prototype, "query");
  try {
    const kq = await f();
    const sql = spy.mock.calls.map((c) => {
      const q = c[0] as unknown as string | { text: string };
      return typeof q === "string" ? q : q.text;
    });
    return { kq, sql };
  } finally {
    spy.mockRestore();
  }
}
