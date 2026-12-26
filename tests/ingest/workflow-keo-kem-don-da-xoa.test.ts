import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { mapStatus } from "@/lib/ingest/pancake-mapping";

/**
 * Mọi lượt kéo `orders` PHẢI gửi `include_removed=1`. Pancake mặc định GIẤU đơn đã xoá (`status = 7`) khỏi danh
 * sách, nên thiếu tham số này thì đơn đã vào Sổ rồi mới bị xoá trên POS không bao giờ quay lại qua đường API: việc
 * loại nó khỏi doanh thu chỉ còn trông vào một tin webhook, hụt tin đó là doanh thu thừa mà không cảnh báo nào bật.
 * Pancake xoá hẳn sau 30 ngày, lúc đó gửi tham số cũng không thấy nữa.
 *
 * Soi bằng CHẠY NGUYÊN jsCode với mạng giả: khoá được cả ca bỏ tham số, lẫn ca gửi cho một lượt mà quên lượt kia.
 */

const EPOCH_CHU_NHAT = Date.parse("2026-12-26T20:00:00.000Z"); // 03:00 Chủ nhật 27/12/2026 giờ VN

type LoiGoi = { method: string; url: string; qs?: Record<string, unknown> };
type NodeN8n = { type: string; parameters?: { jsCode?: string } };

function jsCodeCua(file: string): string {
  const raw = readFileSync(path.join(process.cwd(), "n8n", file), "utf8");
  const codes = (JSON.parse(raw) as { nodes: NodeN8n[] }).nodes.filter((n) => n.type === "n8n-nodes-base.code");
  expect(codes, `${file}: phải có đúng 1 node Code`).toHaveLength(1);
  return codes[0].parameters?.jsCode ?? "";
}

/** Chạy trọn node, trả mọi lời GET sang Pancake. Hàng chờ (`setTimeout`) chạy ngay. */
async function chayNode(file: string): Promise<LoiGoi[]> {
  const goi: LoiGoi[] = [];
  const httpRequest = async (o: LoiGoi) => {
    goi.push({ method: o.method, url: o.url, qs: o.qs ? { ...o.qs } : undefined });
    return o.method === "GET" ? '{"success":true,"data":[],"total_pages":1}' : { stats: { landed: 0 } };
  };
  class DateGia extends Date {
    constructor(...a: (number | string)[]) {
      super(a.length ? a[0] : EPOCH_CHU_NHAT);
    }
    static now() {
      return EPOCH_CHU_NHAT;
    }
  }
  const khoa: Record<string, string> = {
    pancakeShopIdKho: "1", pancakeApiKeyKho: "k1",
    pancakeShopIdShopee: "2", pancakeApiKeyShopee: "k2",
    pancakeShopIdTiktok: "3", pancakeApiKeyTiktok: "k3",
    n8nIngestSecret: "s", n8nAppUrl: "http://app:3000",
  };
  const dong = Object.entries(khoa).map(([key, value]) => ({ json: { key, value } }));
  const nguon = { all: () => dong };
  const nutBam = { first: () => ({ json: { body: {} } }) };
  const chay = new Function(
    "$input", "$", "$execution", "Date", "setTimeout",
    `return (async function () {\n${jsCodeCua(file)}\n}).call(this);`,
  );
  await chay.call(
    { helpers: { httpRequest } },
    nguon, () => nutBam, { id: "1" }, DateGia, (f: () => void) => queueMicrotask(f),
  );
  return goi.filter((g) => g.method === "GET");
}

describe.each(["pancake-nightly.json", "pancake-sync-now.json", "history-import.json"])("%s", (file) => {
  it("mọi lượt kéo orders của cả 3 shop đều xin kèm đơn đã xoá", async () => {
    const orders = (await chayNode(file)).filter((g) => g.url.endsWith("/orders"));
    expect(new Set(orders.map((g) => /shops\/(\d+)\//.exec(g.url)?.[1]))).toEqual(new Set(["1", "2", "3"]));
    expect(orders.filter((g) => g.qs?.include_removed !== 1)).toEqual([]);
  });

  it("stream khác không mang tham số này", async () => {
    const khac = (await chayNode(file)).filter((g) => !g.url.endsWith("/orders"));
    expect(khac.length).toBeGreaterThan(0);
    expect(khac.filter((g) => g.qs && "include_removed" in g.qs)).toEqual([]);
  });
});

it("nightly Chủ nhật: cả lượt updated_at lẫn lưới 45 ngày đều xin kèm đơn đã xoá", async () => {
  const orders = (await chayNode("pancake-nightly.json")).filter((g) => g.url.endsWith("/orders"));
  expect(new Set(orders.map((g) => g.qs?.updateStatus ?? "inserted_at"))).toEqual(new Set(["updated_at", "inserted_at"]));
  expect(orders.every((g) => g.qs?.include_removed === 1)).toBe(true);
});

it("đơn đã xoá (mã 7) bị loại khỏi doanh thu mà không báo mã lạ", () => {
  const canhBao: string[] = [];
  expect(mapStatus(7, canhBao, "removed")).toBe("CANCELLED");
  expect(canhBao).toEqual([]);
});
