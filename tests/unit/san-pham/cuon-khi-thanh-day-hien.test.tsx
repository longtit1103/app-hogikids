// @vitest-environment jsdom
/**
 * Thanh dính đáy ("N thay đổi chưa lưu") hiện ra thì vùng cuộn của thân ngăn kéo bị thu lại đúng bằng chiều cao thanh, nên
 * phần tử người dùng vừa thao tác ở sát đáy (nút "Áp", ô vừa gõ) có thể bị thanh che. jsdom không có bố cục nên test khoá
 * HÀNH VI cuộn: cuộn tối thiểu, đúng phần tử, đúng lúc (sau khi áp thành công / lúc thanh hiện), và không cuộn thừa.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApMotGiaVon } from "@/components/san-pham/ngan-keo/ap-mot-gia-von-ngan-keo";
import { ThanhDayNganKeo } from "@/components/san-pham/ngan-keo/thanh-day-ngan-keo";

const cuon = vi.fn();
const goc = Element.prototype.scrollIntoView;
beforeEach(() => {
  cuon.mockClear();
  Element.prototype.scrollIntoView = cuon;
});
afterEach(() => {
  Element.prototype.scrollIntoView = goc;
  cleanup();
});

describe("nút Áp một giá vốn", () => {
  it("áp thành công ⇒ cuộn tối thiểu dòng chứa ô áp giá + nút Áp; số sai (bị từ chối) ⇒ không cuộn", () => {
    const khiAp = vi.fn();
    render(<ApMotGiaVon khiAp={khiAp} />);
    fireEvent.change(screen.getByLabelText("Áp một giá vốn cho mọi mã"), { target: { value: "abc" } });
    fireEvent.click(screen.getByRole("button", { name: "Áp" }));
    expect(khiAp).not.toHaveBeenCalled();
    expect(cuon).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Áp một giá vốn cho mọi mã"), { target: { value: "50000" } });
    fireEvent.click(screen.getByRole("button", { name: "Áp" }));
    expect(khiAp).toHaveBeenCalledWith(50_000);
    expect(cuon).toHaveBeenCalledTimes(1);
    expect(cuon).toHaveBeenCalledWith({ block: "nearest" });
    const dong = cuon.mock.contexts[0] as HTMLElement;
    expect(dong.contains(screen.getByRole("button", { name: "Áp" }))).toBe(true);
    expect(dong.contains(screen.getByLabelText("Áp một giá vốn cho mọi mã"))).toBe(true);
  });
});

describe("thanh đáy vừa hiện", () => {
  const thanh = (soDoi: number) => (
    <ThanhDayNganKeo
      tomTat={{ soDoi, coLoi: false, ghiDe: {}, soSeThanhChuaCo: 0 }}
      laiDoi={null}
      dangLuu={false}
      day
      khiLuu={() => {}}
      khiBo={() => {}}
      khiBamLienKet={() => {}}
    />
  );
  const Khung = ({ soDoi }: { soDoi: number }) => (
    <>
      <div data-than-ngan-keo>
        <button type="button">nút trong thân</button>
      </div>
      <button type="button">nút ngoài thân</button>
      {thanh(soDoi)}
    </>
  );

  it("từ ẩn sang hiện: cuộn tối thiểu phần tử đang giữ tiêu điểm TRONG thân; đang hiện rồi gõ tiếp thì không cuộn lại", () => {
    const { rerender } = render(<Khung soDoi={0} />);
    const nut = screen.getByRole("button", { name: "nút trong thân" });
    nut.focus();
    expect(cuon).not.toHaveBeenCalled();
    rerender(<Khung soDoi={1} />);
    expect(cuon).toHaveBeenCalledTimes(1);
    expect(cuon).toHaveBeenCalledWith({ block: "nearest" });
    expect(cuon.mock.contexts[0]).toBe(nut);
    rerender(<Khung soDoi={2} />);
    expect(cuon).toHaveBeenCalledTimes(1);
  });

  it("tiêu điểm nằm ngoài thân ngăn kéo (hoặc ở body) ⇒ không cuộn gì", () => {
    const { rerender } = render(<Khung soDoi={0} />);
    screen.getByRole("button", { name: "nút ngoài thân" }).focus();
    rerender(<Khung soDoi={1} />);
    expect(cuon).not.toHaveBeenCalled();
  });
});
