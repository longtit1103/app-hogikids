// @vitest-environment jsdom
/**
 * Dấu "?" thuật ngữ: chuột rê 120ms hiện / rời 100ms ẩn / rê vào ô giữ / bấm ghim; cảm ứng chạm mở-đóng;
 * bàn phím focus/blur; Esc + bấm ngoài đóng; mỗi lúc một ô; "\n" tách đoạn; aria + vùng chạm 44px.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { TU_DIEN } from "@/lib/tai-chinh/tu-dien-thuat-ngu";

function datThietBi(coChuot: boolean) {
  window.matchMedia = vi.fn((q: string) => ({
    matches: coChuot && q.includes("hover: hover"),
    media: q,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

const tooltip = () => screen.queryByRole("tooltip");
/** jsdom không dàn trang (rect toàn 0) — giả vị trí nút trong khung nhìn để mô phỏng cuộn làm nút dịch. */
function datViTriNut(nut: HTMLElement, top: number) {
  nut.getBoundingClientRect = () =>
    ({ top, left: 40, bottom: top + 16, right: 56, width: 16, height: 16, x: 40, y: top, toJSON: () => ({}) }) as DOMRect;
}
const doi = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("DauHoiThuatNgu — máy có chuột", () => {
  beforeEach(() => datThietBi(true));

  it("rê 119ms chưa hiện, 120ms hiện; rời 99ms còn, 100ms ẩn", () => {
    render(<DauHoiThuatNgu khoa="quy" nhan="Quỹ" />);
    const nut = screen.getByRole("button", { name: "Giải thích: Quỹ" });
    fireEvent.pointerEnter(nut, { pointerType: "mouse" });
    doi(119);
    expect(tooltip()).toBeNull();
    doi(1);
    expect(tooltip()?.textContent).toBe(TU_DIEN.quy);
    fireEvent.pointerLeave(nut, { pointerType: "mouse" });
    doi(99);
    expect(tooltip()).not.toBeNull();
    doi(1);
    expect(tooltip()).toBeNull();
  });

  it("rê từ nút sang ô giải thích thì giữ", () => {
    render(<DauHoiThuatNgu khoa="quy" nhan="Quỹ" />);
    const nut = screen.getByRole("button");
    fireEvent.pointerEnter(nut, { pointerType: "mouse" });
    doi(120);
    fireEvent.pointerLeave(nut, { pointerType: "mouse" });
    doi(50);
    fireEvent.pointerEnter(tooltip()!, { pointerType: "mouse" });
    doi(500);
    expect(tooltip()).not.toBeNull();
    fireEvent.pointerLeave(tooltip()!, { pointerType: "mouse" });
    doi(100);
    expect(tooltip()).toBeNull();
  });

  it("bấm = ghim: rời chuột không ẩn; bấm lần nữa đóng", () => {
    render(<DauHoiThuatNgu khoa="quy" nhan="Quỹ" />);
    const nut = screen.getByRole("button");
    fireEvent.click(nut);
    expect(tooltip()).not.toBeNull();
    fireEvent.pointerLeave(nut, { pointerType: "mouse" });
    doi(1000);
    expect(tooltip()).not.toBeNull();
    fireEvent.click(nut);
    expect(tooltip()).toBeNull();
  });
});

describe("DauHoiThuatNgu — cảm ứng + bàn phím", () => {
  beforeEach(() => datThietBi(false));

  it("chạm mở ngay, chạm lần hai đóng; rê chuột giả do chạm không mở", () => {
    render(<DauHoiThuatNgu khoa="quy" nhan="Quỹ" />);
    const nut = screen.getByRole("button");
    fireEvent.pointerEnter(nut, { pointerType: "touch" });
    doi(500);
    expect(tooltip()).toBeNull();
    fireEvent.pointerDown(nut, { pointerType: "touch" });
    fireEvent.focus(nut);
    fireEvent.click(nut);
    expect(tooltip()).not.toBeNull();
    fireEvent.click(nut);
    expect(tooltip()).toBeNull();
  });

  it("bấm ra ngoài đóng; Esc đóng", () => {
    render(<DauHoiThuatNgu khoa="quy" nhan="Quỹ" />);
    const nut = screen.getByRole("button");
    fireEvent.click(nut);
    expect(tooltip()).not.toBeNull();
    fireEvent.click(document.body);
    expect(tooltip()).toBeNull();
    fireEvent.click(nut);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(tooltip()).toBeNull();
  });

  it("focus bàn phím hiện, blur ẩn", () => {
    render(<DauHoiThuatNgu khoa="quy" nhan="Quỹ" />);
    const nut = screen.getByRole("button");
    fireEvent.focus(nut);
    expect(tooltip()).not.toBeNull();
    fireEvent.blur(nut);
    expect(tooltip()).toBeNull();
  });

  it("cuộn đóng, trừ 400ms đầu sau khi hiện do focus", () => {
    render(<DauHoiThuatNgu khoa="quy" nhan="Quỹ" />);
    const nut = screen.getByRole("button");
    fireEvent.focus(nut);
    datViTriNut(nut, 300);
    fireEvent.scroll(window);
    expect(tooltip()).not.toBeNull();
    doi(400);
    fireEvent.scroll(window);
    expect(tooltip()).toBeNull();
  });

  it("sự kiện cuộn tới SAU khi bấm mà nút không dịch (cú cuộn tới nút trước đó) không đóng ô", () => {
    render(<DauHoiThuatNgu khoa="quy" nhan="Quỹ" />);
    const nut = screen.getByRole("button");
    datViTriNut(nut, 120);
    fireEvent.click(nut);
    expect(tooltip()).not.toBeNull();
    fireEvent.scroll(window);
    expect(tooltip()).not.toBeNull();
    doi(1000);
    fireEvent.scroll(window);
    expect(tooltip()).not.toBeNull();
  });

  it("cuộn thật làm nút dịch thì đóng ô mở bằng bấm", () => {
    render(<DauHoiThuatNgu khoa="quy" nhan="Quỹ" />);
    const nut = screen.getByRole("button");
    datViTriNut(nut, 120);
    fireEvent.click(nut);
    expect(tooltip()).not.toBeNull();
    datViTriNut(nut, 60);
    fireEvent.scroll(window);
    expect(tooltip()).toBeNull();
  });

  it("mỗi lúc một ô: mở cái thứ hai thì cái đầu đóng", () => {
    render(
      <>
        <DauHoiThuatNgu khoa="quy" nhan="Quỹ" />
        <DauHoiThuatNgu khoa="doanh-thu" nhan="Doanh thu" />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Giải thích: Quỹ" }));
    fireEvent.click(screen.getByRole("button", { name: "Giải thích: Doanh thu" }));
    expect(screen.getAllByRole("tooltip")).toHaveLength(1);
    expect(tooltip()?.textContent).toBe(TU_DIEN["doanh-thu"]);
    expect(screen.getByRole("button", { name: "Giải thích: Quỹ" }).getAttribute("aria-expanded")).toBe("false");
  });

  it("'\\n' tách hai đoạn <p>; role tooltip + aria-describedby; vùng chạm 44px", () => {
    render(<DauHoiThuatNgu noiDung={"A\nB"} khoa="quy" nhan="Thử" />);
    const nut = screen.getByRole("button");
    expect(nut.className).toContain("before:-inset-[13px]");
    expect(nut.getAttribute("aria-describedby")).toBeNull();
    fireEvent.click(nut);
    const o = tooltip()!;
    expect(Array.from(o.querySelectorAll("p")).map((p) => p.textContent)).toEqual(["A", "B"]);
    expect(nut.getAttribute("aria-describedby")).toBe(o.id);
    expect(nut.getAttribute("aria-expanded")).toBe("true");
  });

  it("đoạn 'Lưu ý' của ln-rong thành đoạn riêng", () => {
    render(<DauHoiThuatNgu khoa="ln-rong" nhan="Lợi nhuận ròng" />);
    fireEvent.click(screen.getByRole("button"));
    const doan = tooltip()!.querySelectorAll("p");
    expect(doan).toHaveLength(2);
    expect(doan[1].textContent).toMatch(/^Lưu ý:/);
  });
});
