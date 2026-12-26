import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { listTaiKhoan } from "@/lib/quan-tri/tai-khoan-queries";
import { chuanHoaQuyen, DANH_MUC_QUYEN, laQuyen } from "@/lib/quyen/danh-muc-quyen";
import { kiemPhien } from "@/lib/quyen/nguoi-dung-phien";

/**
 * Module "Tồn kho" đã bỏ nhưng DB còn tài khoản mang mã `ton-kho:xem` (không có migration dọn): người đó vẫn phải
 * đăng nhập bình thường, mã cũ bị bỏ qua và KHÔNG tự đổi thành quyền xem trang Sản phẩm.
 */
const EMAIL = "nv-kho-cu@quyen.test";
const MA_CU = "ton-kho:xem";

let id = "";

beforeAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  id = (
    await prisma.user.create({
      data: { email: EMAIL, passwordHash: "khong-dung-toi", role: "STAFF", quyen: ["don-hang:xem", MA_CU] },
    })
  ).id;
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await prisma.$disconnect();
});

describe("mã quyền Tồn kho đời cũ", () => {
  it("không còn trong danh mục; chuẩn hoá bỏ qua, không lỗi", () => {
    expect(laQuyen(MA_CU)).toBe(false);
    expect(DANH_MUC_QUYEN.some((q) => q.startsWith("ton-kho:"))).toBe(false);
    expect(chuanHoaQuyen([MA_CU])).toEqual({ ok: true, quyen: [] });
    expect(chuanHoaQuyen([MA_CU, "don-hang:xem"])).toEqual({ ok: true, quyen: ["don-hang:xem"] });
  });

  it("phiên của tài khoản còn mã cũ dựng được, quyền chỉ gồm mã còn tồn tại", async () => {
    const nd = await kiemPhien({ userId: id, mocPhien: "0" });
    expect(nd).not.toBeNull();
    expect([...nd!.quyen]).toEqual(["don-hang:xem"]);
  });

  it("danh sách tài khoản ở Quản trị cũng không đưa mã cũ lên form", async () => {
    const dong = (await listTaiKhoan()).find((t) => t.id === id);
    expect(dong?.quyen).toEqual(["don-hang:xem"]);
  });
});
