// @vitest-environment jsdom
/**
 * Mở link có neo (`?tab=tien#so-quy`, link cũ `#ghi-tay`…): khối đích phải nằm trong khung nhìn kể cả khi khối phía
 * trên (Lịch tiền 60 ngày) stream về SAU và đẩy nó xuống — nhưng không được giành quyền cuộn khi người dùng đã tự
 * thao tác.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cuonVaGiuNeo as cuonVaGiuNeoGoc } from "@/components/tai-chinh/cuon-va-giu-neo";

/** Gom hàm dừng của mọi lượt gọi để afterEach gỡ listener còn sót — kẻo ca sau đếm nhầm lượt ngắt của ca trước. */
const hamDung: Array<() => void> = [];
function cuonVaGiuNeo(...args: Parameters<typeof cuonVaGiuNeoGoc>) {
  const dung = cuonVaGiuNeoGoc(...args);
  hamDung.push(dung);
  return dung;
}

/** ResizeObserver giả: jsdom không có; `doiCo()` mô phỏng chiều cao trang đổi. */
const ro = vi.hoisted(() => ({ goi: [] as Array<() => void>, daNgat: 0 }));
class ResizeObserverGia {
  constructor(private readonly cb: () => void) {}
  observe() {
    ro.goi.push(this.cb);
  }
  disconnect() {
    ro.daNgat++;
    ro.goi = ro.goi.filter((f) => f !== this.cb);
  }
}
function doiCo() {
  for (const f of [...ro.goi]) f();
}

function themNeo(id: string) {
  const el = document.createElement("div");
  el.id = id;
  el.scrollIntoView = vi.fn();
  document.body.appendChild(el);
  return el.scrollIntoView as ReturnType<typeof vi.fn>;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("ResizeObserver", ResizeObserverGia);
  ro.goi = [];
  ro.daNgat = 0;
  document.body.innerHTML = "";
});
afterEach(() => {
  for (const dung of hamDung.splice(0)) dung();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("cuonVaGiuNeo", () => {
  it("cuộn ngay khi khối đích đã có", () => {
    const cuon = themNeo("so-quy");
    cuonVaGiuNeo("so-quy");
    expect(cuon).toHaveBeenCalledTimes(1);
    expect(cuon).toHaveBeenCalledWith({ block: "start" });
  });

  it("khối đích CHƯA có lúc gọi ⇒ cuộn khi nó xuất hiện (trang cao lên)", () => {
    cuonVaGiuNeo("so-quy");
    const cuon = themNeo("so-quy");
    doiCo();
    expect(cuon).toHaveBeenCalledTimes(1);
  });

  it("khối phía trên stream về đẩy khối đích xuống ⇒ cuộn lại", () => {
    const cuon = themNeo("so-quy");
    cuonVaGiuNeo("so-quy");
    doiCo();
    doiCo();
    expect(cuon).toHaveBeenCalledTimes(3);
  });

  it.each(["wheel", "touchstart", "pointerdown", "keydown"])("người dùng tự thao tác (%s) ⇒ thôi giữ", (ev) => {
    const cuon = themNeo("so-quy");
    cuonVaGiuNeo("so-quy");
    window.dispatchEvent(new Event(ev));
    doiCo();
    expect(cuon).toHaveBeenCalledTimes(1);
    expect(ro.daNgat).toBe(1);
  });

  it("quá thời hạn ⇒ thôi giữ", () => {
    const cuon = themNeo("so-quy");
    cuonVaGiuNeo("so-quy", 5_000);
    vi.advanceTimersByTime(5_000);
    doiCo();
    expect(cuon).toHaveBeenCalledTimes(1);
  });

  it("hàm trả về (cleanup của effect) ngắt giữ, gọi hai lần không lỗi", () => {
    const cuon = themNeo("so-quy");
    const dung = cuonVaGiuNeo("so-quy");
    dung();
    dung();
    doiCo();
    expect(cuon).toHaveBeenCalledTimes(1);
    expect(ro.daNgat).toBe(1);
  });
});
