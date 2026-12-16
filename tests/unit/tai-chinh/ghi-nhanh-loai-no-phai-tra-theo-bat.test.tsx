// @vitest-environment jsdom
/**
 * "+ Ghi" → "Tiền vào"/"Tiền ra" → form ghi khoản tiền THẬT: 4 loại nợ phải trả chỉ có chip khi dữ liệu "+ Ghi"
 * mang `noPhaiTra` (đã bật + người xem có `tai-chinh-so-quy:sua` — loader chỉ nạp khi đủ hai điều kiện). Đi trọn
 * đường provider → nút → menu → form để bắt chỗ quên nối prop ở giữa (thay đường cũ qua bảng ghi tay tab Dòng tiền).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }),
  usePathname: () => "/tai-chinh",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/actions/cash-movements", () => ({
  createCashMovement: vi.fn(),
  updateCashMovement: vi.fn(),
  deleteCashMovement: vi.fn(),
  suaDieuChinhChuyenDoi: vi.fn(),
}));

import { GhiNhanhProvider } from "@/components/tai-chinh/ghi-nhanh/ghi-nhanh-provider";
import { NutGhiNhanh } from "@/components/tai-chinh/ghi-nhanh/nut-ghi-nhanh";
import { kindGanSoQuy, type CashMovementKind } from "@/lib/cash-movements/cash-movement-kinds";
import type { LuaChonDongTienNo } from "@/lib/no-phai-tra/lua-chon-dong-tien-no";
import type { DuLieuGhiNhanh } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";

import { duLieuGhiNhanhMau } from "./du-lieu-ghi-nhanh-mau";
import { docMoiChipLoai } from "./ho-tro-chip-loai-khoan-tien";

const NHAN_NO = ["Trả thẻ tín dụng", "Trả tiền hàng", "NCC hoàn tiền", "Nạp ví quảng cáo"];

const LUA_CHON: LuaChonDongTienNo = {
  mocM: new Date("2026-11-01T00:00:00+07:00"),
  the: [{ id: "the-1", ten: "Thẻ VCB", dong: false }],
  phieu: [],
  vi: [],
};

afterEach(cleanup);

/** Mở "+ Ghi" → "Tiền vào", trả nhãn mọi chip loại khoản của form vừa mở. */
async function moFormLayLoai(
  noPhaiTra: LuaChonDongTienNo | null,
  over: Partial<DuLieuGhiNhanh> = {},
): Promise<{ nhan: string[]; values: string[] }> {
  const du = duLieuGhiNhanhMau({
    muc: noPhaiTra ? ["tien-vao", "tien-ra", "tra-the"] : ["tien-vao", "tien-ra"],
    noPhaiTra,
    phieu: null,
    ...over,
  });
  render(
    <GhiNhanhProvider du={Promise.resolve(du)}>
      <NutGhiNhanh homNay={new Date("2026-12-15T08:00:00+07:00")} />
    </GhiNhanhProvider>,
  );
  await waitFor(() => expect(screen.queryByTestId("nut-ghi-nhanh-cho")).toBeNull());
  fireEvent.click(screen.getByTestId("nut-ghi-nhanh"));
  fireEvent.click(screen.getByRole("menuitem", { name: /Tiền vào/ }));
  return docMoiChipLoai();
}

describe("+ Ghi — loại nợ phải trả ở form ghi khoản tiền theo trạng thái bật", () => {
  it("đã bật (có noPhaiTra) ⇒ đủ Trả thẻ / Trả tiền hàng / NCC hoàn tiền / Nạp ví quảng cáo; không Điều chỉnh mở sổ", async () => {
    const { nhan } = await moFormLayLoai(LUA_CHON);
    for (const n of NHAN_NO) expect(nhan).toContain(n);
    // Điều chỉnh mở sổ chỉ do bước bật tạo — không bao giờ mời chọn.
    expect(nhan.some((n) => n.startsWith("Điều chỉnh mở sổ"))).toBe(false);
  });

  it("chưa bật (noPhaiTra null) ⇒ không loại nợ nào, loại cũ vẫn đủ", async () => {
    const { nhan } = await moFormLayLoai(null);
    expect(nhan).toContain("Góp vốn / nhập quỹ");
    for (const n of NHAN_NO) expect(nhan).not.toContain(n);
  });
});

describe("+ Ghi — loại gắn khoản vay / sổ tiết kiệm theo quyền sửa Sổ quỹ", () => {
  // Loader chỉ nạp danh sách khoản vay khi người xem có `tai-chinh-so-quy:sua` (null = thiếu quyền).
  const coLoaiSoQuy = (values: string[]) => values.some((k) => kindGanSoQuy(k as CashMovementKind));

  it("loans null (thiếu quyền) ⇒ không mời chọn loại gắn khoản vay / sổ tiết kiệm", async () => {
    const { values } = await moFormLayLoai(null, { loans: null, soTietKiem: null });
    expect(values).toContain("CAPITAL_IN");
    expect(coLoaiSoQuy(values)).toBe(false);
  });

  it("loans có (đủ quyền) ⇒ có loại gắn khoản vay / sổ tiết kiệm", async () => {
    const { values } = await moFormLayLoai(null, { loans: [], soTietKiem: [] });
    expect(coLoaiSoQuy(values)).toBe(true);
  });
});
