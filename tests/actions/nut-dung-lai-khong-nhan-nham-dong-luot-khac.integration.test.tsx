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
  /** Lời gọi action NÉM ở trình duyệt: "da-toi" = server đã mở dòng nhật ký và vẫn chạy lượt đó, "chua-toi" = yêu cầu chưa từng tới server. */
  nem: null as "da-toi" | "chua-toi" | null,
  /** Lời gọi treo rồi mới ném, khi lời hứa này bị từ chối. */
  choNem: null as Promise<void> | null,
  /** Bật = mọi lượt hỏi nhật ký theo mã đều lỗi mạng. */
  mangHong: false,
  /** Số lượt hỏi nhật ký KẾ TIẾP sẽ lỗi mạng — đếm lượt chứ không bật/tắt theo giờ, máy chậm không lỗi thừa lượt nào. */
  soLuotSeLoi: 0,
  /** Bật = mọi lượt hỏi nhật ký theo mã treo, không bao giờ trả về. */
  hoiTreo: false,
  /** Số lượt hỏi nhật ký theo mã đã gửi. */
  soLuotHoi: 0,
  /** Số lượt hỏi theo mã đang thật sự đọc DB (chưa trả về). */
  soDangDocDb: 0,
  /** Bật = phần dựng lại của chính lượt này hỏng sau khi được thả. */
  hong: false,
  /** Lượt action THẬT đang chạy — dọn test phải đợi nó xong hẳn (nhật ký, nhả khoá). */
  luot: Promise.resolve() as Promise<unknown>,
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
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
    dungLaiTuKhoTho: async (...thamSo: Parameters<typeof that.dungLaiTuKhoTho>) => {
      if (gia.nem === "chua-toi") throw new TypeError("Failed to fetch");
      const luot = that.dungLaiTuKhoTho(...thamSo);
      gia.luot = luot;
      if (gia.nem === "da-toi") {
        // Ném trước khi dòng RUNNING kịp ghi thì máy chậm đủ ba nhịp hỏi rút ngắn là nút kết luận "chưa chạy".
        await choDongCuaLuot(thamSo[0], luot);
        throw new TypeError("Failed to fetch");
      }
      if (gia.choNem) await gia.choNem;
      const res = await luot;
      return gia.matPhanHoi ? new Promise<never>(() => {}) : res;
    },
  };
});
vi.mock("@/lib/actions/sync", async (goc) => {
  const that = await goc<typeof import("@/lib/actions/sync")>();
  return {
    ...that,
    getLatestSync: async (...thamSo: Parameters<typeof that.getLatestSync>) => {
      if (thamSo[1] !== undefined) {
        gia.soLuotHoi++;
        if (gia.hoiTreo) return new Promise<never>(() => {});
        if (gia.mangHong) throw new TypeError("Failed to fetch");
        if (gia.soLuotSeLoi > 0) {
          gia.soLuotSeLoi--;
          throw new TypeError("Failed to fetch");
        }
        gia.soDangDocDb++;
        try {
          return await that.getLatestSync(...thamSo);
        } finally {
          gia.soDangDocDb--;
        }
      }
      return that.getLatestSync(...thamSo);
    },
  };
});

import { RebuildFromRawButton } from "@/components/settings/rebuild-from-raw-button";
import { getLatestSync } from "@/lib/actions/sync";
import { prisma } from "@/lib/prisma";

import { seedReference } from "../helpers/test-db";

/** Chờ tới khi lượt mang mã `maLuot` có dòng nhật ký; lượt kết thúc mà không mở dòng nào thì thôi chờ. */
async function choDongCuaLuot(maLuot: string | undefined, luot: Promise<unknown>) {
  let daXong = false;
  const danhDau = () => void (daXong = true);
  luot.then(danhDau, danhDau);
  while (!daXong) {
    if ((await prisma.syncLog.count({ where: { stats: { path: ["maLuotDungLai"], equals: maLuot } } })) > 0) return;
    await new Promise<void>((xong) => setTimeout(xong, 5));
  }
}

const NHIP_POLL_THU = 30;
const cho = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));

async function choToi(dieuKien: () => Promise<boolean> | boolean) {
  for (let i = 0; i < 200; i++) {
    if (await dieuKien()) return;
    await cho(20);
  }
  throw new Error("chờ quá lâu");
}

/** `lechDongHoMs`: đồng hồ máy khách chạy nhanh (+) / chậm (−) so với server ĐÚNG lúc bấm. */
async function bamDungLai(lechDongHoMs = 0) {
  render(<RebuildFromRawButton />);
  fireEvent.click(screen.getByRole("button", { name: "Dựng lại từ kho thô" }));
  const nut = await screen.findByRole("button", { name: "Dựng lại" });
  const dongHo = vi.spyOn(Date, "now").mockReturnValue(Date.now() + lechDongHoMs);
  fireEvent.click(nut);
  dongHo.mockRestore();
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
  // Hạn chờ của một lượt hỏi (10 giây) cũng rút xuống, nhưng rộng hơn tỉ lệ của nhịp: lượt hỏi ở đây đọc DB thật, hạn vài
  // chục ms thì máy chậm biến lượt hỏi bình thường thành "lỗi mạng".
  const henGio = globalThis.setTimeout;
  vi.spyOn(globalThis, "setTimeout").mockImplementation(((fn: () => void, ms?: number) =>
    henGio(fn, ms === 10_000 ? NHIP_POLL_THU * 10 : ms)) as typeof setTimeout);
});

afterEach(async () => {
  gia.tha();
  await act(async () => void (await gia.luot));
  cleanup();
  gia.matPhanHoi = false;
  gia.hong = false;
  gia.nem = null;
  gia.choNem = null;
  gia.mangHong = false;
  gia.soLuotSeLoi = 0;
  gia.hoiTreo = false;
  gia.soLuotHoi = 0;
  gia.luot = Promise.resolve();
  vi.mocked(gia.toast.info).mockClear();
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
    // Câu an toàn cùng nghĩa với action: chỉ chỗ xem chi tiết, không in lỗi thô của nhật ký.
    expect(gia.toast.error.mock.calls[0][0]).toBe("Dựng lại thất bại — xem chi tiết ở nhật ký đồng bộ (/cai-dat).");
    log.mockRestore();
  });

  it.each([
    ["nhanh 1 giờ", 3_600_000],
    ["chậm 1 giờ", -3_600_000],
  ])("mất phản hồi, đồng hồ máy khách %s ⇒ vẫn nhận đúng lượt của mình", async (_ten, lech) => {
    gia.matPhanHoi = true;
    // Lượt dựng lại CŨ hỏng cách đây nửa giờ: đồng hồ chậm mà so giờ thì nhận nhầm dòng này.
    await prisma.syncLog.create({
      data: {
        kind: "PANCAKE",
        status: "ERROR",
        startedAt: new Date(Date.now() - 1_800_000),
        finishedAt: new Date(),
        error: "lượt cũ hỏng",
        stats: { nguon: "dung-lai-tay" },
      },
    });
    await bamDungLai(lech);
    await cho(NHIP_POLL_THU * 5);
    expect(gia.toast.error).not.toHaveBeenCalled();

    gia.tha();
    await choToi(() => gia.toast.success.mock.calls.length + gia.toast.error.mock.calls.length > 0);
    expect(gia.toast.error).not.toHaveBeenCalled();
    expect(gia.toast.success.mock.calls[0][0]).toContain("Đã dựng lại xong");
  });

  it("dòng dựng lại của NGƯỜI KHÁC mới hơn ⇒ CHƯA kết luận gì", async () => {
    gia.matPhanHoi = true;
    await bamDungLai();
    await prisma.syncLog.create({
      data: {
        kind: "PANCAKE",
        status: "OK",
        finishedAt: new Date(),
        stats: { nguon: "dung-lai-tay", maLuotDungLai: "00000000-0000-4000-8000-000000000000" },
      },
    });
    await cho(NHIP_POLL_THU * 10);
    expect(gia.toast.success).not.toHaveBeenCalled();
    expect(gia.toast.error).not.toHaveBeenCalled();
  });

  it("mã lượt không phải UUID ⇒ action từ chối, không mở lượt nào; đọc nhật ký theo mã đó ⇒ không có dòng", async () => {
    const { dungLaiTuKhoTho } = await vi.importActual<typeof import("@/lib/actions/data-admin")>("@/lib/actions/data-admin");
    expect(await dungLaiTuKhoTho("khong-phai-uuid")).toMatchObject({ ok: false });
    expect(await prisma.syncLog.count()).toBe(0);
    await prisma.syncLog.create({ data: { kind: "PANCAKE", status: "OK", stats: { nguon: "dung-lai-tay" } } });
    expect(await getLatestSync("PANCAKE", "khong-phai-uuid")).toEqual({ ok: true, data: null });
  });
});

describe("nút Dựng lại từ kho thô — lời gọi NÉM lỗi (đứt mạng, Cloudflare cắt kết nối)", () => {
  /** Chữ trên nút chính (hộp thoại mở thì nút nằm ngoài cây trợ năng ⇒ tìm theo chữ). */
  const chuNutChinh = () =>
    screen.queryAllByRole("button", { hidden: true }).map((n) => n.textContent).filter((t) => t === "Đang chạy…" || t === "Dựng lại từ kho thô");
  const nutHuy = () => screen.getByRole("button", { name: "Hủy" }) as HTMLButtonElement;
  const daKetLuan = () => gia.toast.success.mock.calls.length + gia.toast.error.mock.calls.length > 0;

  /** Nút đã nhận lỗi của lời gọi: từ đây các lượt hỏi mới được đếm. */
  const choNutBaoMatKetNoi = () => choToi(() => gia.toast.info.mock.calls.length > 0);

  /** `truocKhiBam`: việc phải xong trước lần bấm xác nhận (sau đó vài nhịp hỏi là nút đã kết luận). */
  async function bamKhiChuaToiServer(truocKhiBam?: () => Promise<void>) {
    gia.nem = "chua-toi";
    render(<RebuildFromRawButton />);
    fireEvent.click(screen.getByRole("button", { name: "Dựng lại từ kho thô" }));
    const nut = await screen.findByRole("button", { name: "Dựng lại" });
    await truocKhiBam?.();
    fireEvent.click(nut);
  }

  it("ném rồi lượt OK ⇒ báo nhẹ, theo dõi tiếp quá vài nhịp, rồi báo xong", async () => {
    gia.nem = "da-toi";
    await bamDungLai();
    await choNutBaoMatKetNoi();
    await cho(NHIP_POLL_THU * 10);
    expect(gia.toast.info).toHaveBeenCalledTimes(1);
    expect(gia.toast.info.mock.calls[0][0]).toContain("Mất kết nối");
    expect(daKetLuan()).toBe(false);
    expect(chuNutChinh()).toEqual(["Đang chạy…"]);

    gia.tha();
    await choToi(daKetLuan);
    expect(gia.toast.error).not.toHaveBeenCalled();
    expect(gia.toast.success.mock.calls[0][0]).toContain("Đã dựng lại xong");
    await choToi(() => chuNutChinh().includes("Dựng lại từ kho thô"));
  });

  it("ném rồi lượt ERROR ⇒ báo câu thất bại an toàn, nút trở lại bấm được", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    gia.nem = "da-toi";
    gia.hong = true;
    await bamDungLai();
    gia.tha();
    await choToi(daKetLuan);
    expect(gia.toast.success).not.toHaveBeenCalled();
    expect(gia.toast.error.mock.calls).toEqual([["Dựng lại thất bại — xem chi tiết ở nhật ký đồng bộ (/cai-dat)."]]);
    await choToi(() => chuNutChinh().includes("Dựng lại từ kho thô"));
    expect(nutHuy().disabled).toBe(false);
    log.mockRestore();
  });

  it("ném và server không có dòng nào của lượt ⇒ sau vài nhịp kết luận chưa chạy, đóng được hộp", async () => {
    await bamKhiChuaToiServer();
    await choToi(daKetLuan);
    expect(gia.toast.success).not.toHaveBeenCalled();
    expect(gia.toast.error).toHaveBeenCalledTimes(1);
    expect(gia.toast.error.mock.calls[0][0]).toContain("chưa chạy");
    expect(gia.soLuotHoi).toBeGreaterThanOrEqual(3);
    expect(chuNutChinh()).toEqual(["Dựng lại từ kho thô"]);
    fireEvent.click(nutHuy());
    await choToi(() => screen.queryByRole("dialog") === null);
  });

  it.each([
    ["mọi lượt hỏi đều lỗi", () => (gia.mangHong = true)],
    ["mọi lượt hỏi đều treo", () => (gia.hoiTreo = true)],
  ])("%s ⇒ kết luận trung tính là không theo dõi được, KHÔNG nói chưa chạy, đóng được hộp", async (_ten, lamHong) => {
    lamHong();
    await bamKhiChuaToiServer();
    await choToi(daKetLuan);
    expect(gia.toast.success).not.toHaveBeenCalled();
    expect(gia.toast.error).toHaveBeenCalledTimes(1);
    const cau = gia.toast.error.mock.calls[0][0] as string;
    expect(cau).toContain("Không theo dõi được");
    expect(cau).toContain("có thể vẫn đang chạy");
    expect(cau).not.toContain("chưa chạy");
    expect(gia.soLuotHoi).toBeGreaterThanOrEqual(6);
    fireEvent.click(nutHuy());
    await choToi(() => screen.queryByRole("dialog") === null);
  });

  it("lỗi 5 lượt rồi hỏi được, nhiều đợt ⇒ đếm lại từ đầu, vẫn nhận đúng kết cục", async () => {
    gia.nem = "da-toi";
    await bamDungLai();
    await choNutBaoMatKetNoi();
    for (let dot = 0; dot < 2; dot++) {
      const tu = gia.soLuotHoi;
      gia.soLuotSeLoi = 5;
      await choToi(() => gia.soLuotHoi >= tu + 7);
      expect(daKetLuan()).toBe(false);
    }
    gia.tha();
    await choToi(daKetLuan);
    expect(gia.toast.error).not.toHaveBeenCalled();
    expect(gia.toast.success.mock.calls[0][0]).toContain("Đã dựng lại xong");
  });

  it("lượt hỏi treo TỪ TRƯỚC lúc ném không chặn các nhịp sau", async () => {
    gia.hoiTreo = true;
    let nem = () => {};
    gia.choNem = new Promise<void>((_, reject) => (nem = () => reject(new TypeError("Failed to fetch"))));
    await bamDungLai();
    await choToi(() => gia.soLuotHoi === 1);
    await cho(NHIP_POLL_THU * 10);
    // Lời gọi dựng lại còn treo ⇒ đúng một lượt hỏi, không dồn thêm.
    expect(gia.soLuotHoi).toBe(1);
    gia.hoiTreo = false;
    nem();
    gia.tha();
    await choToi(daKetLuan);
    expect(gia.toast.error).not.toHaveBeenCalled();
    expect(gia.toast.success.mock.calls[0][0]).toContain("Đã dựng lại xong");
  });

  it("lần bấm CŨ ném muộn khi lần bấm mới đang chạy ⇒ không đụng tới lần mới", async () => {
    let nem = () => {};
    gia.choNem = new Promise<void>((_, reject) => (nem = () => reject(new TypeError("Failed to fetch"))));
    await bamDungLai();
    gia.tha();
    await choToi(daKetLuan); // vòng hỏi kết luận trước, lời gọi lần một còn treo
    await act(async () => void (await gia.luot));
    await choToi(() => screen.queryByRole("dialog") === null && chuNutChinh().includes("Dựng lại từ kho thô"));

    gia.choNem = null;
    fireEvent.click(screen.getByRole("button", { name: "Dựng lại từ kho thô" }));
    fireEvent.click(await screen.findByRole("button", { name: "Dựng lại" }));
    await choToi(async () => (await prisma.syncLog.count({ where: { status: "RUNNING" } })) === 1);
    nem();
    await cho(NHIP_POLL_THU * 5);
    expect(gia.toast.info).not.toHaveBeenCalled();
    expect(gia.toast.success).toHaveBeenCalledTimes(1);
    expect(gia.toast.error).not.toHaveBeenCalled();
  });

  it("mạng chập chờn ⇒ lượt hỏi hỏng không tính là 'không có dòng'; mạng về mới kết luận", async () => {
    gia.soLuotSeLoi = 4;
    await bamKhiChuaToiServer();
    await choToi(daKetLuan);
    // Bốn lượt hỏng không được tính: phải đủ thêm ba lượt hỏi ĐƯỢC mới kết luận.
    expect(gia.soLuotHoi).toBeGreaterThanOrEqual(7);
    expect(gia.toast.error.mock.calls[0][0]).toContain("chưa chạy");
  });

  it("mạng chập chờn khi lượt đang chạy thật ⇒ mạng về vẫn nhận đúng kết cục", async () => {
    gia.nem = "da-toi";
    await bamDungLai();
    await choNutBaoMatKetNoi();
    const tu = gia.soLuotHoi;
    gia.soLuotSeLoi = 5;
    // Lượt hỏi gửi TRƯỚC khi mạng hỏng phải về hết, không thì chính nó mang kết cục về.
    await choToi(() => gia.soLuotSeLoi < 5 && gia.soDangDocDb === 0);
    gia.tha(); // lượt xong trong lúc mạng đang hỏng
    await choToi(daKetLuan);
    // Năm lượt hỏng không kết luận gì: kết cục chỉ đến từ lượt hỏi được sau đó.
    expect(gia.soLuotSeLoi).toBe(0);
    expect(gia.soLuotHoi).toBeGreaterThanOrEqual(tu + 6);
    expect(gia.toast.error).not.toHaveBeenCalled();
    expect(gia.toast.success.mock.calls[0][0]).toContain("Đã dựng lại xong");
  });

  it("kết luận chưa chạy trong lúc lượt KHÁC đang chạy ⇒ nút còn 'Đang chạy…' và tự mở khi lượt đó xong", async () => {
    let idKhac = "";
    await bamKhiChuaToiServer(async () => {
      const khac = await prisma.syncLog.create({ data: { kind: "PANCAKE", status: "RUNNING", stats: { mode: "dang-xu-ly" } } });
      idKhac = khac.id;
    });
    await choToi(daKetLuan);
    await choToi(() => chuNutChinh().includes("Đang chạy…"));
    await prisma.syncLog.update({ where: { id: idKhac }, data: { status: "OK", finishedAt: new Date() } });
    await choToi(() => chuNutChinh().includes("Dựng lại từ kho thô"));
  });
});
