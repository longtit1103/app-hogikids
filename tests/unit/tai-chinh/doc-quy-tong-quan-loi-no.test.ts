/**
 * Phần Quỹ của Tổng quan (tab mặc định): đọc khối nợ phải trả lỗi KHÔNG được làm sập cả tab, và cũng không được
 * trông như "chưa bật" (null) hay "không nợ" — loader trả "LOI" để thẻ báo lỗi rõ ràng.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  docKhoiNoPhaiTra: vi.fn(),
  tinhSoQuyThang: vi.fn(),
  listKhoanVay: vi.fn(),
}));
vi.mock("@/lib/expenses/ensure-recurring-expenses", () => ({ ensureRecurringExpensesForMonths: async () => undefined }));
vi.mock("@/lib/no-phai-tra/doc-khoi-no-phai-tra", () => ({ docKhoiNoPhaiTra: m.docKhoiNoPhaiTra }));
vi.mock("@/lib/so-quy/so-quy-queries", () => ({ tinhSoQuyThang: m.tinhSoQuyThang }));
vi.mock("@/lib/so-quy/khoan-vay-queries", () => ({ listKhoanVay: m.listKhoanVay }));
vi.mock("@/lib/tai-chinh/lich-tien-60-ngay", () => ({ docLichTien60Ngay: async () => ({ trangThai: "CHUA_MO_SO" }) }));

import { docQuyTongQuan } from "@/lib/tai-chinh/doc-quy-tong-quan";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

const Q = { xemSoQuy: true } as QuyenTaiChinh;
const NOW = new Date("2026-12-15T09:00:00+07:00");

beforeEach(() => {
  vi.clearAllMocks();
  m.tinhSoQuyThang.mockResolvedValue({ d0: new Date("2026-01-01T00:00:00+07:00"), quyHomNay: 10_000_000, dauKy: 9_000_000 });
  m.listKhoanVay.mockResolvedValue([]);
});

describe("docQuyTongQuan — lỗi đọc nợ phải trả", () => {
  it("docKhoiNoPhaiTra ném ⇒ vẫn trả quỹ, sauTraNo = 'LOI', có ghi log", async () => {
    m.docKhoiNoPhaiTra.mockRejectedValue(new Error("DB chập"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const ra = await docQuyTongQuan(Q, NOW);
    expect(ra?.soQuy.quyHomNay).toBe(10_000_000);
    expect(ra?.sauTraNo).toBe("LOI");
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });

  it("chưa bật (mốc null) ⇒ null, không nhầm thành lỗi", async () => {
    m.docKhoiNoPhaiTra.mockResolvedValue({ mocM: null, the: [], phieu: [] });
    expect((await docQuyTongQuan(Q, NOW))?.sauTraNo).toBeNull();
  });

  it("thiếu so-quy:xem ⇒ null và không truy vấn gì", async () => {
    expect(await docQuyTongQuan({ xemSoQuy: false } as QuyenTaiChinh, NOW)).toBeNull();
    expect(m.docKhoiNoPhaiTra).not.toHaveBeenCalled();
  });
});
