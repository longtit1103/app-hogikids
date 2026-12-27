// @vitest-environment jsdom
/** Nút Hủy của khung hộp thoại Nhà cung cấp (dùng chung năm hộp): đóng hộp, không ghi gì, khoá khi đang gửi. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { HopThoaiNcc } from "@/components/tai-chinh/vay-no/nha-cung-cap/hop-thoai-ncc";

afterEach(cleanup);

function mo(p: { khoaNut?: boolean; dangGui?: boolean } = {}) {
  const onOpenChange = vi.fn();
  const onGui = vi.fn();
  render(
    <HopThoaiNcc
      open
      onOpenChange={onOpenChange}
      tieuDe="Trả tiền"
      nhanNut="Ghi đã trả"
      khoaNut={p.khoaNut ?? false}
      dangGui={p.dangGui ?? false}
      onGui={onGui}
    >
      <p>thân</p>
    </HopThoaiNcc>,
  );
  return { onOpenChange, onGui, huy: screen.getByRole("button", { name: "Hủy" }) as HTMLButtonElement };
}

it("bấm Hủy đóng hộp, không ghi gì; vẫn bấm được khi nút ghi đang khoá", () => {
  const { huy, onOpenChange, onGui } = mo({ khoaNut: true });
  fireEvent.click(huy);
  expect(onOpenChange).toHaveBeenCalledWith(false);
  expect(onGui).not.toHaveBeenCalled();
});

it("đang gửi thì khoá Hủy", () => {
  const { huy, onOpenChange } = mo({ dangGui: true });
  expect(huy.disabled).toBe(true);
  fireEvent.click(huy);
  expect(onOpenChange).not.toHaveBeenCalled();
});

it("Hủy đứng trước nút ghi trong chân hộp, như các form ghi tiền", () => {
  const { huy } = mo();
  const chan = huy.closest('[data-slot="dialog-footer"]')!;
  expect([...chan.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Hủy", "Ghi đã trả"]);
});
