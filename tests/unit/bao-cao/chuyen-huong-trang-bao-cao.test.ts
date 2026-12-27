import { beforeEach, describe, expect, it, vi } from "vitest";

import { nguoiDungGia } from "../../helpers/nguoi-dung-gia";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import type { NguoiDung } from "@/lib/quyen/nguoi-dung-phien";

/** Người dùng phiên mà mock trả về — mỗi test đặt lại. */
let nguoiHienTai: NguoiDung | null = null;

vi.mock("@/lib/quyen/nguoi-dung-phien", async (goc) => ({
  ...(await goc<typeof import("@/lib/quyen/nguoi-dung-phien")>()),
  docNguoiDungPhien: async () => nguoiHienTai,
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  permanentRedirect: (url: string) => {
    throw new Error(`PERMANENT:${url}`);
  },
}));

import { dichTuTrangBaoCao } from "@/app/(app)/bao-cao/dich-chuyen-huong";
import BaoCaoPage from "@/app/(app)/bao-cao/page";
import KhongCoQuyenPage from "@/app/(app)/khong-co-quyen/page";
import SanPhamPage from "@/app/(app)/san-pham/page";
import TaiChinhPage from "@/app/(app)/tai-chinh/page";
import { giaiThamSoSanPham } from "@/lib/san-pham/tham-so-san-pham";

const moTrang = (sp: Record<string, string | string[] | undefined>) => BaoCaoPage({ searchParams: Promise.resolve(sp) });
const KY = { tu: "2026-06-01", den: "2026-06-30" };

beforeEach(() => {
  nguoiHienTai = nguoiDungGia({ role: "STAFF", quyen: new Set<Quyen>(["san-pham:xem"]) });
});

describe("dichTuTrangBaoCao", () => {
  it.each([
    [{}, "/san-pham"],
    [{ tab: "san-pham", ...KY }, "/san-pham?tu=2026-06-01&den=2026-06-30"],
    [{ tab: "san-pham", range: "last_month" }, "/san-pham?range=last_month"],
    [{ tab: "la" }, "/san-pham"],
    [{ kenh: "tiktok", sp: "p1", ...KY }, "/san-pham?kenh=tiktok&sp=p1&tu=2026-06-01&den=2026-06-30"],
    [{ tab: "xu-huong" }, "/tai-chinh?tab=loi-lo"],
    [{ tab: "xu-huong", ...KY }, "/tai-chinh?tab=loi-lo&tu=2026-06-01&den=2026-06-30"],
    [{ tab: "xu-huong", range: "7d", kenh: "tiktok" }, "/tai-chinh?tab=loi-lo&range=7d"],
    // `pnl` không mang kỳ — hành vi có từ trước.
    [{ tab: "pnl", ...KY }, "/tai-chinh?tab=loi-lo"],
  ])("%j ⇒ %s", (sp, mong) => {
    expect(dichTuTrangBaoCao(sp)).toBe(mong);
  });

  it("trang Sản phẩm đọc lại đúng kênh + sản phẩm, ký tự đặc biệt không vỡ", () => {
    const url = new URL(dichTuTrangBaoCao({ kenh: "shopee", sp: "a&b=c#1" }), "http://noi-bo");
    const { trangThai, daDungAlias } = giaiThamSoSanPham(Object.fromEntries(url.searchParams), false, ["shopee"]);
    expect(daDungAlias).toBe(false);
    expect(trangThai).toMatchObject({ kenh: "shopee", sp: "a&b=c#1" });
  });
});

describe("trang /bao-cao", () => {
  it("chuyển hướng TẠM; tham số lặp lấy giá trị đầu", async () => {
    await expect(moTrang({ sp: ["a", "b"], tab: ["san-pham", "pnl"] })).rejects.toThrow(/^REDIRECT:\/san-pham\?sp=a$/);
  });

  it("chưa đăng nhập ⇒ về đăng nhập", async () => {
    nguoiHienTai = null;
    await expect(moTrang({})).rejects.toThrow(/^REDIRECT:\/dang-nhap/);
  });

  it("thiếu quyền trang đích (kể cả còn mã bao-cao:xem cũ) ⇒ trang đích từ chối về /khong-co-quyen, dừng ở đó", async () => {
    nguoiHienTai = nguoiDungGia({ role: "STAFF", quyen: new Set(["bao-cao:xem" as Quyen, "don-hang:xem"]) });
    await expect(moTrang({})).rejects.toThrow(/^REDIRECT:\/san-pham$/);
    await expect(SanPhamPage({ searchParams: Promise.resolve({}) })).rejects.toThrow(/^REDIRECT:\/khong-co-quyen/);
    await expect(moTrang({ tab: "xu-huong" })).rejects.toThrow(/^REDIRECT:\/tai-chinh\?tab=loi-lo$/);
    await expect(TaiChinhPage({ searchParams: Promise.resolve({ tab: "loi-lo" }) })).rejects.toThrow(/^REDIRECT:\/khong-co-quyen/);
    // Trang từ chối dựng nội dung, không chuyển hướng tiếp ⇒ không có vòng lặp.
    await expect(KhongCoQuyenPage({ searchParams: Promise.resolve({ tu: "/san-pham" }) })).resolves.toBeTruthy();
  });

  it("vào được Tài chính nhưng không xem được Lãi/Lỗ ⇒ tab=loi-lo bị từ chối, không rơi sang tab khác", async () => {
    nguoiHienTai = nguoiDungGia({ role: "STAFF", quyen: new Set<Quyen>(["chi-phi:xem"]) });
    await expect(TaiChinhPage({ searchParams: Promise.resolve({ tab: "loi-lo" }) })).rejects.toThrow(/^REDIRECT:\/khong-co-quyen/);
  });
});
