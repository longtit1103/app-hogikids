/**
 * jsdom không có bố cục nên `getClientRects()` luôn rỗng — mọi phần tử như "không hiện". Bộ giả lập này trả một ô chữ nhật
 * cho phần tử đang hiện và mảng rỗng cho phần tử bị ẩn, theo ba cách ẩn thật của trang: thuộc tính `hidden`, lớp
 * `md:hidden` (ẩn từ 768px trở lên) và `max-md:hidden` (ẩn dưới 768px). Bề rộng màn hình đọc từ hàm truyền vào nên một
 * ca test đổi được giữa màn rộng và màn hẹp mà không dựng lại gì.
 */
import { vi } from "vitest";

export const MOC_MAN_RONG = 768;

function biAn(e: Element | null, rong: number): boolean {
  for (let x = e; x; x = x.parentElement) {
    if (x.hasAttribute("hidden")) return true;
    if (x.classList.contains("md:hidden") && rong >= MOC_MAN_RONG) return true;
    if (x.classList.contains("max-md:hidden") && rong < MOC_MAN_RONG) return true;
  }
  return false;
}

/** Gọi trong `beforeEach`; trả hàm gỡ. `rong` đọc lại ở mỗi lần hỏi. */
export function giaLapHienThiCss(rong: () => number = () => 1280): () => void {
  const spy = vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (this: Element) {
    return (biAn(this, rong()) ? [] : [{ x: 0, y: 0, width: 10, height: 10, top: 0, left: 0, right: 10, bottom: 10 }]) as unknown as DOMRectList;
  });
  return () => spy.mockRestore();
}
