// @vitest-environment jsdom
/** Nhãn "Mới" tự tắt sau hết ngày 31/01/2027 giờ VN. */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { NhanMoi } from "@/components/tai-chinh/nhan-moi";

afterEach(() => cleanup());

describe("NhanMoi", () => {
  it("31/01/2027 23:59 VN còn hiện", () => {
    render(<NhanMoi homNay={new Date("2027-01-31T23:59:00+07:00")} />);
    expect(screen.getByText("Mới")).toBeTruthy();
  });

  it("01/02/2027 00:00 VN ẩn", () => {
    const { container } = render(<NhanMoi homNay={new Date("2027-02-01T00:00:00+07:00")} />);
    expect(container.textContent).toBe("");
  });
});
