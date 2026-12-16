// @vitest-environment jsdom
/**
 * Huy hiệu so cùng kỳ của trang Kênh (thẻ số, bảng xếp hạng, cầu nối, trang một kênh) theo % TƯƠNG ĐỐI. Kỳ trước
 * ÂM (lỗ) mà chia thẳng cho số âm sẽ đảo dấu: từ lỗ 1tr lên lãi 0,5tr phải hiện ▲ 150% màu tốt, không phải ▼.
 * Hai kỳ cùng dấu thì mũi tên theo ĐỘ LỚN, màu theo tốt/xấu (quy ước chung với trang Tài chính — `huyHieuSoSanh`):
 * lỗ sâu thêm = ▲ màu xấu. Kỳ trước 0 ⇒ "mới phát sinh".
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { HuyHieuPhanTram as HuyHieuMotKenh } from "@/components/kenh/mot-kenh/huy-hieu-kenh";
import { HuyHieuPhanTram as HuyHieuSoKenh } from "@/components/kenh/so-kenh/dinh-dang-kenh";

afterEach(cleanup);

type HuyHieu = typeof HuyHieuSoKenh;

function ve(C: HuyHieu, nay: number, truoc: number, tangLaTot: boolean | null = true) {
  const { container } = render(<C nay={nay} truoc={truoc} tangLaTot={tangLaTot} />);
  const el = container.querySelector("[data-tone]");
  return { chu: container.textContent, tone: el?.getAttribute("data-tone") ?? null };
}

describe.each([
  ["trang so các kênh", HuyHieuSoKenh],
  ["trang một kênh", HuyHieuMotKenh as HuyHieu],
])("huy hiệu %s", (_ten, C) => {
  it("kỳ trước lỗ −1tr, kỳ này lãi +0,5tr ⇒ ▲ 150% màu tốt (không đảo dấu)", () => {
    expect(ve(C, 500_000, -1_000_000)).toEqual({ chu: "▲ 150%", tone: "tot" });
  });

  it("kỳ trước lỗ −1tr, kỳ này lỗ sâu hơn −2tr ⇒ ▲ 100% theo độ lớn, màu xấu", () => {
    expect(ve(C, -2_000_000, -1_000_000)).toEqual({ chu: "▲ 100%", tone: "xau" });
  });

  it("kỳ trước dương: tăng/giảm đúng chiều", () => {
    expect(ve(C, 1_500_000, 1_000_000)).toEqual({ chu: "▲ 50%", tone: "tot" });
    expect(ve(C, 500_000, 1_000_000)).toEqual({ chu: "▼ 50%", tone: "xau" });
  });

  it("kỳ trước 0 ⇒ mới phát sinh", () => {
    expect(ve(C, 1, 0).chu).toBe("mới phát sinh");
  });

  it("chi phí (tăng là xấu) tăng ⇒ ▲ màu xấu", () => {
    expect(ve(C, 200, 100, false)).toEqual({ chu: "▲ 100%", tone: "xau" });
  });
});

it("trang so các kênh: hai kỳ cùng 0 ⇒ không vẽ huy hiệu", () => {
  expect(ve(HuyHieuSoKenh, 0, 0)).toEqual({ chu: "", tone: null });
});
