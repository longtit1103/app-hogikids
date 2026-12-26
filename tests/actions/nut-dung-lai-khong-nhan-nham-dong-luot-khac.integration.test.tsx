// @vitest-environment jsdom
/**
 * Nút "Dựng lại từ kho thô" kết luận theo `SyncLog` PANCAKE — kind này dùng CHUNG với lượt đêm và "Đồng bộ ngay".
 * Đi đường THẬT (component → action → DB test); chỉ treo phần dựng lại để chen dòng của lượt khác vào giữa.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const gia = vi.hoisted(() => ({
  /** Cho phần dựng lại chạy xong. */
  tha: () => {},
  /** Bật = lời gọi action không bao giờ trả về trình duyệt (Cloudflare cắt ~100s). */
  matPhanHoi: false,
  /** Bật = phần dựng lại của chính lượt này hỏng sau khi được thả. */
  hong: false,
  /** Lượt action THẬT đang chạy — dọn test phải đợi nó xong hẳn (nhật ký, nhả khoá). */
  luot: Promise.resolve() as Promise<unknown>,
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

vi.mock("@/lib/quyen/nguoi-dung-phien", async (goc) => {
  const { nguoiDungGia } = await import("../helpers/nguoi-dung-gia");
  return {
    ...(await goc<typeof import("@/lib/quyen/nguoi-dung-phien")>()),
    docNguoiDungPhien: vi.fn(async () => nguoiDungGia()),
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", async (goc) => ({
  ...(await goc<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("sonner", () => ({ toast: gia.toast }));
vi.mock("@/lib/bronze/rebuild", () => ({
  dungLaiGiaoDichTuKhoTho: vi.fn(async () => {
    await new Promise<void>((xong) => (gia.tha = xong));
    if (gia.hong) throw new Error("lượt dựng lại hỏng");
    return { ordersUpserted: 7, adsExpensesUpserted: 0, soCanhBao: 0 };
  }),
}));
vi.mock("@/lib/actions/data-admin", async (goc) => {
  const that = await goc<typeof import("@/lib/actions/data-admin")>();
  return {
    ...that,
    dungLaiTuKhoTho: async () => {
      const luot = that.dungLaiTuKhoTho();
      gia.luot = luot;
      const res = await luot;
      return gia.matPhanHoi ? new Promise<never>(() => {}) : res;
    },
  };
});

import { RebuildFromRawButton } from "@/components/settings/rebuild-from-raw-button";
import { prisma } from "@/lib/prisma";

import { seedReference } from "../helpers/test-db";

const NHIP_POLL_THU = 30;
const cho = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

async function choToi(dieuKien: () => Promise<boolean> | boolean) {
  for (let i = 0; i < 200; i++) {
    if (await dieuKien()) return;
    await cho(20);
  }
  throw new Error("chờ quá lâu");
}

async function bamDungLai() {
  render(<RebuildFromRawButton />);
  fireEvent.click(screen.getByRole("button", { name: "Dựng lại từ kho thô" }));
  fireEvent.click(await screen.findByRole("button", { name: "Dựng lại" }));
  // Lượt của mình đã mở dòng nhật ký RUNNING.
  await choToi(async () => (await prisma.syncLog.count({ where: { status: "RUNNING" } })) === 1);
  await cho(5); // dòng chen vào phải có `startedAt` SAU mốc bấm
}

async function ghiDongLuotDem(status: "OK" | "ERROR") {
  await prisma.syncLog.create({
    data: {
      kind: "PANCAKE",
      status,
      startedAt: new Date(),
      finishedAt: new Date(),
      ...(status === "OK"
        ? { stats: { stream: "orders", mode: "transformed" } }
        : { error: "lượt đêm hỏng", stats: { mode: "loi-luot-n8n", workflow: "pancake-nightly" } }),
    },
  });
}

beforeAll(async () => {
  await seedReference();
}, 60_000);

beforeAll(() => {
  const that = globalThis.setInterval;
  vi.spyOn(globalThis, "setInterval").mockImplementation(((fn: () => void, ms?: number) =>
    that(fn, ms === 5000 ? NHIP_POLL_THU : ms)) as typeof setInterval);
});

afterEach(async () => {
  gia.tha();
  await act(async () => void (await gia.luot));
  cleanup();
  gia.matPhanHoi = false;
  gia.hong = false;
  vi.mocked(gia.toast.success).mockClear();
  vi.mocked(gia.toast.error).mockClear();
  await prisma.setting.deleteMany({ where: { key: "khoaViecNang" } });
  await prisma.syncLog.deleteMany();
});

afterAll(async () => {
  vi.restoreAllMocks();
  await prisma.$disconnect();
});

describe("nút Dựng lại từ kho thô — lượt khác ghi SyncLog PANCAKE cùng lúc", () => {
  it.each(["OK", "ERROR"] as const)("dòng %s của lượt đêm về giữa chừng ⇒ CHƯA kết luận gì", async (status) => {
    await bamDungLai();

    await ghiDongLuotDem(status);
    await cho(NHIP_POLL_THU * 10);

    expect(gia.toast.success).not.toHaveBeenCalled();
    expect(gia.toast.error).not.toHaveBeenCalled();
    // Thả ra: vòng poll (câu "xong") hay lời gọi action (câu kèm số đơn) về trước đều đúng — chỉ báo MỘT lần.
    gia.tha();
    await choToi(() => gia.toast.success.mock.calls.length > 0);
    await act(async () => void (await gia.luot));
    await cho(NHIP_POLL_THU * 3);
    expect(gia.toast.success).toHaveBeenCalledTimes(1);
    expect(gia.toast.success.mock.calls[0][0]).toContain("Đã dựng lại");
    expect(gia.toast.error).not.toHaveBeenCalled();
  });

  it("mất phản hồi ⇒ vòng poll vẫn kết luận theo dòng CỦA LƯỢT MÌNH, dù có dòng lượt đêm mới hơn", async () => {
    gia.matPhanHoi = true;
    await bamDungLai();
    await ghiDongLuotDem("ERROR");

    gia.tha();
    await choToi(() => gia.toast.success.mock.calls.length + gia.toast.error.mock.calls.length > 0);

    expect(gia.toast.error).not.toHaveBeenCalled();
    expect(gia.toast.success.mock.calls[0][0]).toContain("Đã dựng lại xong");
  });

  it("lượt CỦA MÌNH hỏng và mất phản hồi ⇒ vòng poll báo đúng lỗi đó, dù có dòng OK của lượt đêm mới hơn", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    gia.matPhanHoi = true;
    gia.hong = true;
    await bamDungLai();
    await ghiDongLuotDem("OK");

    gia.tha();
    await choToi(() => gia.toast.success.mock.calls.length + gia.toast.error.mock.calls.length > 0);

    expect(gia.toast.success).not.toHaveBeenCalled();
    expect(gia.toast.error.mock.calls[0][0]).toBe("lượt dựng lại hỏng");
    log.mockRestore();
  });
});
