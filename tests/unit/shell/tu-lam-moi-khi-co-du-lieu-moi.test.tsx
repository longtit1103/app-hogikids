// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
const router = { refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import {
  CHO_YEN_TOI_DA_MS,
  GIAN_CACH_LAM_MOI_MS,
  HAN_MOT_LAN_HOI_MS,
  NGHI_SAU_KHI_GO_MS,
  NHIP_HOI_MS,
  TuLamMoiKhiCoDuLieuMoi,
} from "@/components/shell/tu-lam-moi-khi-co-du-lieu-moi";

let moc = "1";
let an = false;
const goi = vi.fn();
const troi = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const doiHien = (giaTri: boolean) => {
  an = giaTri;
  document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => {
  vi.useFakeTimers();
  moc = "1";
  an = false;
  refresh.mockReset();
  goi.mockReset();
  goi.mockImplementation(async () => Response.json({ moc }));
  vi.stubGlobal("fetch", goi);
  vi.spyOn(document, "hidden", "get").mockImplementation(() => an);
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("tự làm mới khi có dữ liệu mới", () => {
  it("lần hỏi đầu chỉ lấy mốc nền; mốc không đổi thì không làm mới", async () => {
    render(<TuLamMoiKhiCoDuLieuMoi />);
    await troi(NHIP_HOI_MS * 4);
    expect(goi.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("mốc đổi rồi đứng yên qua hai lần hỏi thì làm mới đúng một lần", async () => {
    render(<TuLamMoiKhiCoDuLieuMoi />);
    await troi(1);
    moc = "2";
    await troi(NHIP_HOI_MS);
    expect(refresh).not.toHaveBeenCalled();
    await troi(NHIP_HOI_MS);
    expect(refresh).toHaveBeenCalledTimes(1);
    await troi(NHIP_HOI_MS * 5);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("đang ghi dở (mốc đổi liên tục) thì chờ, nhưng không chờ quá 30 giây", async () => {
    render(<TuLamMoiKhiCoDuLieuMoi />);
    await troi(1);
    let n = 1;
    goi.mockImplementation(async () => Response.json({ moc: String(++n) }));
    await troi(CHO_YEN_TOI_DA_MS);
    expect(refresh).not.toHaveBeenCalled();
    await troi(NHIP_HOI_MS);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("hai lần làm mới cách nhau ít nhất 15 giây, và mốc cuối không bị bỏ rơi", async () => {
    render(<TuLamMoiKhiCoDuLieuMoi />);
    await troi(1);
    moc = "2";
    await troi(NHIP_HOI_MS * 2);
    expect(refresh).toHaveBeenCalledTimes(1);
    moc = "3";
    await troi(GIAN_CACH_LAM_MOI_MS - 1_000);
    expect(refresh).toHaveBeenCalledTimes(1);
    await troi(NHIP_HOI_MS);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("con trỏ nằm trong ô nhập mà không gõ thì vẫn làm mới", async () => {
    const o = document.createElement("input");
    document.body.append(o);
    render(<TuLamMoiKhiCoDuLieuMoi />);
    await troi(1);
    o.focus();
    moc = "2";
    await troi(NHIP_HOI_MS * 2);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("trang dựng từ trước, giờ mới xem: khác mốc lúc dựng thì làm mới dù chưa hỏi lần nào", async () => {
    moc = "2";
    render(<TuLamMoiKhiCoDuLieuMoi mocLucDung="1" />);
    await troi(NHIP_HOI_MS + 1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("một lần hỏi bị treo thì bỏ sau hạn giờ, vòng hỏi chạy tiếp", async () => {
    render(<TuLamMoiKhiCoDuLieuMoi mocLucDung="1" />);
    await troi(1);
    goi.mockImplementationOnce(
      (_u: string, o: RequestInit) =>
        new Promise((_, tuChoi) => o.signal!.addEventListener("abort", () => tuChoi(new DOMException("huỷ", "AbortError")))),
    );
    await troi(NHIP_HOI_MS);
    moc = "2";
    await troi(HAN_MOT_LAN_HOI_MS + NHIP_HOI_MS * 4);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("vừa gõ xong thì chờ đủ khoảng nghỉ", async () => {
    const o = document.createElement("input");
    document.body.append(o);
    render(<TuLamMoiKhiCoDuLieuMoi />);
    await troi(1);
    moc = "2";
    o.dispatchEvent(new Event("input", { bubbles: true }));
    await troi(NGHI_SAU_KHI_GO_MS - NHIP_HOI_MS);
    expect(refresh).not.toHaveBeenCalled();
    await troi(NHIP_HOI_MS * 2);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it.each(["dialog", "alertdialog", "menu", "listbox"])("đang mở %s thì hoãn, đóng rồi mới làm mới", async (vai) => {
    const hop = document.createElement("div");
    hop.setAttribute("role", vai);
    document.body.append(hop);
    render(<TuLamMoiKhiCoDuLieuMoi />);
    await troi(1);
    moc = "2";
    await troi(NHIP_HOI_MS * 6);
    expect(refresh).not.toHaveBeenCalled();
    hop.remove();
    await troi(NHIP_HOI_MS);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("tab ẩn thì ngừng hỏi; hiện lại thì hỏi ngay và làm mới nếu mốc đã đổi", async () => {
    render(<TuLamMoiKhiCoDuLieuMoi />);
    await troi(1);
    doiHien(true);
    const soLan = goi.mock.calls.length;
    moc = "2";
    await troi(3_600_000);
    expect(goi).toHaveBeenCalledTimes(soLan);
    doiHien(false);
    await troi(1);
    expect(goi).toHaveBeenCalledTimes(soLan + 1);
    await troi(NHIP_HOI_MS);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("mất phiên thì ngừng hỏi, không làm mới; hiện lại tab thì thử lại", async () => {
    render(<TuLamMoiKhiCoDuLieuMoi />);
    await troi(1);
    goi.mockImplementation(async () => Response.json({}, { status: 401 }));
    await troi(NHIP_HOI_MS);
    const soLan = goi.mock.calls.length;
    await troi(600_000);
    expect(goi).toHaveBeenCalledTimes(soLan);
    expect(refresh).not.toHaveBeenCalled();
    doiHien(false);
    await troi(1);
    expect(goi).toHaveBeenCalledTimes(soLan + 1);
  });

  it("lỗi mạng thì giãn nhịp, mạng về thì vẫn nhận ra mốc mới", async () => {
    render(<TuLamMoiKhiCoDuLieuMoi />);
    await troi(1);
    goi.mockImplementation(async () => {
      throw new TypeError("mất mạng");
    });
    const truoc = goi.mock.calls.length;
    await troi(300_000);
    expect(goi.mock.calls.length - truoc).toBeLessThan(12);
    moc = "2";
    goi.mockImplementation(async () => Response.json({ moc }));
    await troi(65_000);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("gỡ khỏi màn thì ngừng hẳn", async () => {
    const { unmount } = render(<TuLamMoiKhiCoDuLieuMoi />);
    await troi(1);
    unmount();
    const soLan = goi.mock.calls.length;
    await troi(60_000);
    expect(goi).toHaveBeenCalledTimes(soLan);
  });
});
