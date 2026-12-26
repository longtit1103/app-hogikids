// @vitest-environment jsdom
/**
 * Ô chọn hồ sơ nợ (thẻ / phiếu / ví) mở với giá trị ĐIỀN SẴN — vd nút "Trả thẻ" trên thẻ tín dụng mở form ghi tiền
 * với `cardId` của thẻ đó. Ô phải hiện TÊN hồ sơ ngay, không phải id thô của bản ghi (người dùng không đọc được
 * id, dễ tưởng chọn nhầm thẻ).
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { HoSoNoSelect } from "@/components/finance/ho-so-no-select";

afterEach(cleanup);

const THE = [
  { id: "cmthe000000000000000000a1", nhan: "Thẻ Techcombank 4826" },
  { id: "cmthe000000000000000000b2", nhan: "Thẻ VIB 1234" },
];

describe("HoSoNoSelect — giá trị điền sẵn", () => {
  it("hiện tên thẻ đã chọn, không hiện id", () => {
    render(
      <HoSoNoSelect
        label="Thẻ"
        placeholder="Chọn thẻ"
        options={THE}
        value={THE[1].id}
        onChange={() => {}}
        emptyMessage="Chưa có thẻ"
      />,
    );
    const o = screen.getByRole("combobox");
    expect(o.textContent).toContain("Thẻ VIB 1234");
    expect(o.textContent).not.toContain(THE[1].id);
  });

  it("ô tuỳ chọn để trống ⇒ hiện nhãn mục 'không chọn', không hiện giá trị gác", () => {
    render(
      <HoSoNoSelect
        label="Nguồn nạp"
        placeholder="Chọn thẻ"
        mucKhongChon="Nạp từ tài khoản ngân hàng"
        options={THE}
        value=""
        onChange={() => {}}
        emptyMessage="Chưa có thẻ"
      />,
    );
    const o = screen.getByRole("combobox");
    expect(o.textContent).toContain("Nạp từ tài khoản ngân hàng");
    expect(o.textContent).not.toContain("__khong_chon__");
  });
});
