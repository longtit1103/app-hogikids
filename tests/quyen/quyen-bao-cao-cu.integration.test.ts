import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/quyen/nguoi-dung-phien", async (importActual) => {
  const that = await importActual<typeof import("@/lib/quyen/nguoi-dung-phien")>();
  return { ...that, docNguoiDungPhien: vi.fn() };
});

import { suaQuyenTaiKhoan } from "@/lib/actions/tai-khoan";
import { hrefDuocPhep } from "@/components/shell/nav-config";
import { prisma } from "@/lib/prisma";
import { listTaiKhoan } from "@/lib/quan-tri/tai-khoan-queries";
import { chuanHoaQuyen, DANH_MUC_QUYEN, laQuyen } from "@/lib/quyen/danh-muc-quyen";
import { docNguoiDungPhien, kiemPhien } from "@/lib/quyen/nguoi-dung-phien";

import { donKhoaPhucHoi } from "../helpers/khoa-bao-tri-reset";
import { chuShopTrongDb, donDuLieuTaiKhoan, taoStaffTrongDb } from "../tai-khoan/du-lieu-tai-khoan-test";

/**
 * Module "Báo cáo" đã bỏ nhưng DB còn tài khoản mang mã `bao-cao:xem` (không có migration dọn): người đó vẫn đăng nhập
 * bình thường, mã cũ bị bỏ qua và KHÔNG tự đổi thành quyền xem Sản phẩm; chủ shop mở form rồi lưu lại vẫn được.
 */
const MA_CU = "bao-cao:xem";
const EPOCH = "c".repeat(32);

beforeEach(async () => {
  donKhoaPhucHoi();
  await donDuLieuTaiKhoan();
  vi.mocked(docNguoiDungPhien).mockResolvedValue(await chuShopTrongDb());
});

afterAll(async () => {
  await donDuLieuTaiKhoan();
  await prisma.$disconnect();
});

const taoTaiKhoanCu = (quyen: string[]) => taoStaffTrongDb("bao-cao-cu", { sessionEpoch: EPOCH, quyen });

describe("mã quyền Báo cáo đời cũ", () => {
  it("không còn trong danh mục; chuẩn hoá bỏ qua, không lỗi", () => {
    expect(laQuyen(MA_CU)).toBe(false);
    expect(DANH_MUC_QUYEN.some((q) => q.startsWith("bao-cao:"))).toBe(false);
    expect(chuanHoaQuyen([MA_CU])).toEqual({ ok: true, quyen: [] });
    expect(chuanHoaQuyen([MA_CU, "don-hang:xem"])).toEqual({ ok: true, quyen: ["don-hang:xem"] });
  });

  it("phiên dựng được, quyền chỉ gồm mã còn tồn tại — không tự có Sản phẩm", async () => {
    const u = await taoTaiKhoanCu(["don-hang:xem", MA_CU]);
    const nd = await kiemPhien({ userId: u.id, mocPhien: EPOCH });
    expect(nd).not.toBeNull();
    expect([...nd!.quyen]).toEqual(["don-hang:xem"]);
    expect(hrefDuocPhep(nd!)).toEqual(["/don-hang"]);
  });

  it("chỉ có mã cũ ⇒ vẫn đăng nhập được, không quyền nào", async () => {
    const u = await taoTaiKhoanCu([MA_CU]);
    const nd = await kiemPhien({ userId: u.id, mocPhien: EPOCH });
    expect(nd).not.toBeNull();
    expect(nd!.quyen.size).toBe(0);
  });

  it("form Quản trị không nhận mã cũ; lưu lại (kể cả gửi kèm mã cũ) thành công và dọn mã cũ khỏi DB", async () => {
    const u = await taoTaiKhoanCu(["don-hang:xem", MA_CU]);
    expect((await listTaiKhoan()).find((t) => t.id === u.id)?.quyen).toEqual(["don-hang:xem"]);

    expect(await suaQuyenTaiKhoan(u.id, ["don-hang:xem", MA_CU, "san-pham:xem"])).toEqual({ ok: true, data: undefined });
    const sau = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect([...sau.quyen].sort()).toEqual(["don-hang:xem", "san-pham:xem"]);
    // Cùng cookie: quyền mới có hiệu lực ngay, không bị đăng xuất.
    expect([...(await kiemPhien({ userId: u.id, mocPhien: EPOCH }))!.quyen].sort()).toEqual(["don-hang:xem", "san-pham:xem"]);
  });
});
