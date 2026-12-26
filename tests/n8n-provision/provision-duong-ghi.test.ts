import { readFileSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DANH_SACH_WORKFLOW } from "@/lib/n8n/provision/doc-goi-workflow-tu-repo";
import { KHOA_SETTING_DUONG_DAN_WEBHOOK, VAI_WEBHOOK_PANCAKE } from "@/lib/n8n/provision/duong-dan-webhook-pancake";
import { provisionN8n } from "@/lib/n8n/provision/provision-n8n";
import { prisma } from "@/lib/prisma";

/**
 * ĐƯỜNG GHI của lượt "Cài / cập nhật workflows" — các cổng sống còn theo plan:
 * happy-path tạo mới end-to-end (kèm probe), đọc-lại-timezone-lệch ⇒ loi, trùng tên ⇒ dừng dòng,
 * id map trỏ tên khác ⇒ dừng dòng, backup-fail ⇒ KHÔNG PUT, và secret không lọt vào message lỗi.
 * n8n giả bằng mock fetch có "kho" workflow trong bộ nhớ; DB là DB test thật.
 */

const KEYS = [
  "n8nBaseUrl", "n8nApiKey", "n8nAppUrl", "n8nIngestSecret", "n8nCredentialId",
  "n8nHeaderCredentialId", "n8nWorkflowIds", "n8nCredPgHash", "n8nSyncNowSecret",
  "n8nDbHost", "n8nDbPort", "n8nDbName", "n8nDbUser", "n8nDbSsl", "n8nDbRoPassword",
  ...Object.values(KHOA_SETTING_DUONG_DAN_WEBHOOK),
];

/** Path GIẢ đúng dạng 32 hex — đứng thay path thật của instance trong `Setting`. */
const DUONG_DAN_GIA = {
  kho: "0123456789abcdef0123456789abcdef",
  shopee: "fedcba9876543210fedcba9876543210",
  tiktok: "00112233445566778899aabbccddeeff",
} as const;

async function ghi(key: string, value: string) {
  await prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

async function seedCauHinhDu() {
  await ghi("n8nBaseUrl", "http://n8n-test:5678");
  await ghi("n8nApiKey", "key-test");
  await ghi("n8nDbHost", "db-test");
  await ghi("n8nDbName", "postgres");
  await ghi("n8nDbRoPassword", "mat-khau-ro");
  for (const vai of VAI_WEBHOOK_PANCAKE) await ghi(KHOA_SETTING_DUONG_DAN_WEBHOOK[vai], DUONG_DAN_GIA[vai]);
}

type WorkflowLuu = { id: string; name: string; active: boolean; nodes: unknown[]; connections: unknown; settings: Record<string, unknown> };

/**
 * n8n giả: đủ hành vi mà orchestrator dựa vào (create trả bản ghi, đọc lại trả settings đã lưu,
 * activate lật cờ). `bienDang` cho từng test bẻ một hành vi (vd nuốt timezone).
 */
function dungN8nGia(opts: { coSan?: WorkflowLuu[]; bienDang?: (w: WorkflowLuu) => void; onWebhook?: (luotId: string) => Promise<void> } = {}) {
  const kho = new Map<string, WorkflowLuu>((opts.coSan ?? []).map((w) => [w.id, w]));
  let dem = 0;
  const daGoi: string[] = [];
  const fetchGia = vi.fn(async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    const method = init?.method ?? "GET";
    daGoi.push(`${method} ${u.replace("http://n8n-test:5678", "")}`);
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

    if (u.includes("/webhook/")) {
      await opts.onWebhook?.((JSON.parse(String(init?.body)) as { luotId: string }).luotId);
      return json({ ok: true });
    }
    if (u.includes("/api/v1/credentials")) return json({ id: `cred-${++dem}` });
    if (u.includes("/api/v1/workflows")) {
      const mId = u.match(/\/api\/v1\/workflows\/([^/?]+)(\/(de)?activate)?$/);
      if (!mId && method === "GET") return json({ data: [...kho.values()].map(({ id, name, active }) => ({ id, name, active })), nextCursor: null });
      if (!mId && method === "POST") {
        const body = JSON.parse(String(init?.body)) as Omit<WorkflowLuu, "id" | "active">;
        const w: WorkflowLuu = { id: `wf-${++dem}`, active: false, ...body };
        opts.bienDang?.(w);
        kho.set(w.id, w);
        return json(w);
      }
      if (mId) {
        const id = decodeURIComponent(mId[1]);
        const w = kho.get(id);
        if (!w) return json({}, 404);
        if (mId[2] === "/activate") { w.active = true; return json(w); }
        if (mId[2] === "/deactivate") { w.active = false; return json(w); }
        if (method === "PUT") {
          const body = JSON.parse(String(init?.body)) as Omit<WorkflowLuu, "id" | "active">;
          Object.assign(w, body);
          opts.bienDang?.(w);
          return json(w);
        }
        return json(w);
      }
    }
    return json({}, 500);
  });
  vi.stubGlobal("fetch", fetchGia);
  return { kho, daGoi };
}

async function ghiDongPancake(stats: Record<string, string>, status: "OK" | "ERROR" | "RUNNING" = "OK") {
  await prisma.syncLog.create({ data: { kind: "PANCAKE", status, startedAt: new Date(), stats } });
}

/** Rút nhịp chờ 1s của probe xuống 5ms — đủ 20 lượt hỏi mà test không đứng 20 giây. */
function rutNhipProbe() {
  const that = globalThis.setTimeout;
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((fn: () => void, ms?: number) =>
    that(fn, ms === 1_000 ? 5 : ms)) as typeof setTimeout);
}

beforeEach(async () => {
  await prisma.setting.deleteMany({ where: { key: { in: KEYS } } });
  await prisma.n8nWorkflowBackup.deleteMany();
  await prisma.syncLog.deleteMany({ where: { kind: "PANCAKE" } });
  process.env.APP_INTERNAL_URL = "http://app-test:3000";
  process.env.INGEST_SECRET = "ingest-secret-test";
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete process.env.APP_INTERNAL_URL;
});

describe("provisionN8n — đường ghi", () => {
  it("n8n sạch: tạo đủ 10 workflow + 2 credential, 9 active, map id ghi vào Setting, probe xanh", { timeout: 30_000 }, async () => {
    await seedCauHinhDu();
    const { kho } = dungN8nGia({
      onWebhook: async () => {
        // Webhook sync-now "chạy": app nhận trang đầu ⇒ có SyncLog PANCAKE mới — probe phải thấy.
        await ghiDongPancake({ stream: "purchases", shopId: "1", mode: "land-only" });
      },
    });

    const kq = await provisionN8n();

    expect(kq.rows).toHaveLength(DANH_SACH_WORKFLOW.length);
    expect(kq.rows.filter((r) => r.hanhDong === "tao")).toHaveLength(DANH_SACH_WORKFLOW.length);
    expect(kq.rows.filter((r) => r.active)).toHaveLength(DANH_SACH_WORKFLOW.length - 1); // trừ history-import
    expect(kq.probe.ok).toBe(true);
    expect(kho.size).toBe(DANH_SACH_WORKFLOW.length);

    const map = JSON.parse((await prisma.setting.findUniqueOrThrow({ where: { key: "n8nWorkflowIds" } })).value) as Record<string, string>;
    expect(Object.keys(map).sort()).toEqual(DANH_SACH_WORKFLOW.map((w) => w.slug).sort());
    // Khoá webhook là khoá RIÊNG app sinh — không phải INGEST_SECRET.
    const syncSecret = await prisma.setting.findUniqueOrThrow({ where: { key: "n8nSyncNowSecret" } });
    expect(syncSecret.value).not.toBe("ingest-secret-test");

    // Workflow gửi lên n8n mang path THẬT của instance (từ Setting), không bao giờ mang placeholder —
    // placeholder lên n8n là webhook đăng ký sai path, Pancake bắn vào 404.
    for (const w of kho.values()) expect(JSON.stringify(w), w.name).not.toContain("__DUONG_DAN_");
    for (const vai of VAI_WEBHOOK_PANCAKE) {
      const ten = DANH_SACH_WORKFLOW.find((d) => d.slug === `pancake-webhook-${vai}`)?.ten;
      const wf = [...kho.values()].find((x) => x.name === ten);
      const node = (wf?.nodes as Array<{ type?: string; parameters?: { path?: string } }> | undefined)?.find(
        (n) => n.type === "n8n-nodes-base.webhook"
      );
      expect(node?.parameters?.path, vai).toBe(DUONG_DAN_GIA[vai]);
    }
  });

  it("Setting THIẾU path webhook Pancake → dừng trước MỌI request n8n, không ghi khoá hạ tầng nào", async () => {
    await seedCauHinhDu();
    await prisma.setting.deleteMany({ where: { key: KHOA_SETTING_DUONG_DAN_WEBHOOK.tiktok } });
    const fetchGia = vi.fn();
    vi.stubGlobal("fetch", fetchGia);

    await expect(provisionN8n()).rejects.toThrow(/n8nWebhookPath\.tiktok/);

    expect(fetchGia).not.toHaveBeenCalled();
    expect(await prisma.setting.findUnique({ where: { key: "n8nAppUrl" } })).toBeNull();
    expect(await prisma.setting.findUnique({ where: { key: "n8nWorkflowIds" } })).toBeNull();
  });

  it("n8n nuốt settings.timezone sau khi ghi → dòng đó LOI, không báo ✓ (lớp lỗi cron-sai-giờ 01/08)", { timeout: 30_000 }, async () => {
    await seedCauHinhDu();
    dungN8nGia({ bienDang: (w) => { delete w.settings.timezone; } });

    const kq = await provisionN8n();

    // Mọi workflow có timezone trong body (cả 10) đều phải bị đánh LOI.
    expect(kq.rows.every((r) => r.hanhDong === "loi" && /timezone/.test(r.loi ?? ""))).toBe(true);
    expect(kq.probe.ok).toBe(false);
  });

  it("n8n có 2 workflow TRÙNG TÊN với bản của app → dòng đó dừng, không đoán, không PUT", { timeout: 30_000 }, async () => {
    await seedCauHinhDu();
    const ten = DANH_SACH_WORKFLOW[0].ten;
    const { daGoi } = dungN8nGia({
      coSan: [
        { id: "cu-1", name: ten, active: true, nodes: [], connections: {}, settings: {} },
        { id: "cu-2", name: ten, active: false, nodes: [], connections: {}, settings: {} },
      ],
    });

    const kq = await provisionN8n();

    const dong = kq.rows.find((r) => r.ten === ten);
    expect(dong?.hanhDong).toBe("loi");
    expect(dong?.loi).toContain("cùng tên");
    expect(daGoi.some((c) => c.startsWith("PUT") && (c.includes("cu-1") || c.includes("cu-2")))).toBe(false);
  });

  it("id map trỏ workflow TÊN KHÁC → dừng dòng đó, TUYỆT ĐỐI không PUT đè (bản clone/DR mang map lạ)", { timeout: 30_000 }, async () => {
    await seedCauHinhDu();
    const slug0 = DANH_SACH_WORKFLOW[0].slug;
    await ghi("n8nWorkflowIds", JSON.stringify({ [slug0]: "wf-cua-nguoi-khac" }));
    const { daGoi } = dungN8nGia({
      coSan: [{ id: "wf-cua-nguoi-khac", name: "Workflow riêng của chủ n8n", active: true, nodes: [], connections: {}, settings: {} }],
    });

    const kq = await provisionN8n();

    const dong = kq.rows.find((r) => r.slug === slug0);
    expect(dong?.hanhDong).toBe("loi");
    expect(dong?.loi).toContain("đang trỏ workflow tên");
    expect(daGoi.some((c) => c.startsWith("PUT") && c.includes("wf-cua-nguoi-khac"))).toBe(false);
  });

  it("backup ghi THẤT BẠI → bỏ workflow đó, KHÔNG PUT (backup là cổng chặn, không phải best-effort)", { timeout: 30_000 }, async () => {
    await seedCauHinhDu();
    const wf0 = DANH_SACH_WORKFLOW[0];
    await ghi("n8nWorkflowIds", JSON.stringify({ [wf0.slug]: "wf-dang-chay" }));
    const { daGoi } = dungN8nGia({
      coSan: [{ id: "wf-dang-chay", name: wf0.ten, active: true, nodes: [], connections: {}, settings: {} }],
    });
    vi.spyOn(prisma.n8nWorkflowBackup, "create").mockRejectedValue(new Error("DB chập"));

    const kq = await provisionN8n();

    const dong = kq.rows.find((r) => r.slug === wf0.slug);
    expect(dong?.hanhDong).toBe("loi");
    expect(dong?.loi).toContain("backup");
    expect(daGoi.some((c) => c.startsWith("PUT") && c.includes("wf-dang-chay"))).toBe(false);
  });

  it("lỗi Prisma khi ghi kho khoá KHÔNG nhại secret vào message (message Prisma chứa giá trị đang ghi)", { timeout: 30_000 }, async () => {
    await seedCauHinhDu();
    dungN8nGia();
    vi.spyOn(prisma.setting, "upsert").mockRejectedValueOnce(new Error("Invalid value: SECRET-LO-123"));

    const loi = await provisionN8n().then(
      () => null,
      (e: unknown) => (e instanceof Error ? e.message : String(e))
    );
    expect(loi).toMatch(/Lỗi khi ghi kho khoá/);
    expect(loi).not.toContain("SECRET-LO-123");
  });
});

/** Tên các stream mà file workflow "Đồng bộ ngay" thật sự kéo — khối `const STREAMS = [ … ];` trong jsCode. */
function streamTrongWorkflow(): string[] {
  const wf = JSON.parse(readFileSync("n8n/pancake-sync-now.json", "utf8")) as {
    nodes: Array<{ parameters: { jsCode?: string } }>;
  };
  const code = wf.nodes.map((n) => n.parameters.jsCode ?? "").join("\n");
  const khoi = code.match(/const STREAMS = \[([\s\S]*?)\n\];/)?.[1] ?? "";
  return [...khoi.matchAll(/name:\s*"([^"]+)"/g)].map((m) => m[1]);
}

describe("provisionN8n — probe không nhận nhầm dòng PANCAKE của đường khác", () => {
  it("danh sách stream probe chấp nhận KHỚP `STREAMS` của pancake-sync-now", { timeout: 30_000 }, async () => {
    await seedCauHinhDu();
    rutNhipProbe();
    dungN8nGia({ onWebhook: () => ghiDongPancake({ stream: "purchases" }) });
    const hoi = vi.spyOn(prisma.syncLog, "findFirst");

    await provisionN8n();

    type Dk = { stats: { path: string[]; equals: string } };
    const dieuKien = hoi.mock.calls.flatMap((c) => (c[0]?.where?.OR ?? []) as unknown as Dk[]);
    const probeNhan = new Set(dieuKien.filter((d) => d.stats.path[0] === "stream").map((d) => d.stats.equals));
    expect(streamTrongWorkflow().length).toBeGreaterThan(0);
    expect([...probeNhan].sort()).toEqual(streamTrongWorkflow().sort());
  });

  it.each([
    ["nút Dựng lại từ kho thô (app tự ghi, không qua n8n)", { nguon: "dung-lai-tay" }, "RUNNING"],
    ["lời báo lượt đêm hỏng", { mode: "loi-luot-n8n", workflow: "pancake-nightly" }, "ERROR"],
    ["bước cuối của lượt Đồng bộ ngay khác", { mode: "dem-nhac-viec", luotId: "11111111-1111-4111-8111-111111111111" }, "OK"],
    ["bước dựng tồn / đối soát đơn của lượt đêm", { mode: "resynced" }, "OK"],
  ] as const)("chỉ có %s ⇒ probe KHÔNG xanh", { timeout: 30_000 }, async (_ten, stats, status) => {
    await seedCauHinhDu();
    rutNhipProbe();
    dungN8nGia({ onWebhook: () => ghiDongPancake({ ...stats }, status) });

    const kq = await provisionN8n();

    expect(kq.probe.ok).toBe(false);
  });

  it("bước cuối mang ĐÚNG mã lượt của probe ⇒ xanh", { timeout: 30_000 }, async () => {
    await seedCauHinhDu();
    rutNhipProbe();
    dungN8nGia({ onWebhook: (luotId) => ghiDongPancake({ mode: "dem-nhac-viec", luotId }) });

    const kq = await provisionN8n();

    expect(kq.probe.ok).toBe(true);
  });
});
