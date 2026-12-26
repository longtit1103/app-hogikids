// @vitest-environment jsdom
/**
 * Ô chọn phải hiện NHÃN của mục đang chọn, không hiện giá trị thô (id bản ghi, sentinel `__none__`…). `Select` chỉ
 * biết nhãn khi được truyền `items`; thiếu nó thì ô in thẳng giá trị. Phần đầu soi MỌI `<Select>` trong `src` để ô
 * thêm sau này không quên; phần sau render ô thật.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { cleanup, render, screen } from "@testing-library/react";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";

import { KhoanVaySelect } from "@/components/finance/khoan-vay-select";
import { SoTietKiemSelect } from "@/components/finance/so-tiet-kiem-select";
import { ColumnPicker } from "@/components/products/cost-import-modal";
import { formatVnd } from "@/lib/format";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("@/lib/actions/cost-price", () => ({ importCostPrices: vi.fn(), previewCostImport: vi.fn() }));

afterEach(cleanup);

const GOC = path.resolve(process.cwd(), "src");

/** Mọi thẻ `<Select>` lấy từ `components/ui/select`: vị trí + có truyền `items` hay không. */
function moiTheSelect(): { viTri: string; coItems: boolean }[] {
  const ra: { viTri: string; coItems: boolean }[] = [];
  for (const tep of readdirSync(GOC, { recursive: true, encoding: "utf8" })) {
    if (!tep.endsWith(".tsx")) continue;
    const ma = readFileSync(path.join(GOC, tep), "utf8");
    if (!ma.includes("components/ui/select")) continue;
    const cay = ts.createSourceFile(tep, ma, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const di = (nut: ts.Node): void => {
      if ((ts.isJsxOpeningElement(nut) || ts.isJsxSelfClosingElement(nut)) && nut.tagName.getText(cay) === "Select") {
        ra.push({
          viTri: `${tep}:${cay.getLineAndCharacterOfPosition(nut.getStart(cay)).line + 1}`,
          coItems: nut.attributes.properties.some((p) => ts.isJsxAttribute(p) && p.name.getText(cay) === "items"),
        });
      }
      ts.forEachChild(nut, di);
    };
    di(cay);
  }
  return ra;
}

const chuTrongO = () => screen.getByRole("combobox").querySelector('[data-slot="select-value"]')?.textContent;
const khong = () => {};

describe("Ô chọn hiện nhãn, không hiện giá trị thô", () => {
  it("mọi <Select> trong src đều truyền items", () => {
    const the = moiTheSelect();
    expect(the.length).toBeGreaterThanOrEqual(10); // lưới không được rỗng vì đổi đường import
    expect(the.filter((t) => !t.coItems).map((t) => t.viTri)).toEqual([]);
  });

  it("khoản vay: hiện tên + dư nợ; chưa chọn ⇒ câu gợi ý", () => {
    const loans = [{ id: "cmvay0001", name: "Vay VIB", duNo: 1_000_000 }];
    render(<KhoanVaySelect loans={loans} coKhoanVay value="cmvay0001" onChange={khong} onTaoMoi={khong} />);
    expect(chuTrongO()).toBe(`Vay VIB — dư nợ ${formatVnd(1_000_000)}`);
    cleanup();
    render(<KhoanVaySelect loans={loans} coKhoanVay value="" onChange={khong} onTaoMoi={khong} />);
    expect(chuTrongO()).toBe("Chọn khoản vay");
  });

  it("sổ tiết kiệm: hiện tên + số đang gửi; chưa chọn ⇒ câu gợi ý", () => {
    const sos = [{ id: "cmso0001", name: "Sổ 6 tháng", dangGui: 2_000_000 }];
    render(<SoTietKiemSelect sos={sos} value="cmso0001" onChange={khong} emptyMessage="" onTaoMoi={khong} />);
    expect(chuTrongO()).toBe(`Sổ 6 tháng — đang gửi ${formatVnd(2_000_000)}`);
    cleanup();
    render(<SoTietKiemSelect sos={sos} value="" onChange={khong} emptyMessage="" onTaoMoi={khong} />);
    expect(chuTrongO()).toBe("Chọn sổ tiết kiệm");
  });

  it("cột file giá vốn chưa chọn: cột bắt buộc ⇒ 'Chọn cột…', cột tuỳ chọn ⇒ '(không dùng)'", () => {
    render(<ColumnPicker label="SKU" headers={["Mã"]} value={undefined} onChange={khong} />);
    expect(chuTrongO()).toBe("Chọn cột…");
    cleanup();
    render(<ColumnPicker label="Tên" headers={["Mã"]} value={undefined} onChange={khong} allowNone />);
    expect(chuTrongO()).toBe("(không dùng)");
  });
});
