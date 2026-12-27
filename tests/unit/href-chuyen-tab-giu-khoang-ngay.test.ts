import { describe, expect, it } from "vitest";

import { hrefChuyenTabGiuKhoangNgay } from "@/lib/href-chuyen-tab-giu-khoang-ngay";

/**
 * Ghim chuỗi href chuyển tab của `/tai-chinh`, `/kenh/:id`. Các trang trước đây mỗi trang tự viết một
 * hàm `tabHref`; giờ cùng gọi `hrefChuyenTabGiuKhoangNgay`. Hai lớp:
 *  1. bảng chuỗi CỐ ĐỊNH, kiểm với CẢ bản sao hàm cũ lẫn helper (thứ tự khoá query là hợp đồng — đổi là đổi URL
 *     người dùng bookmark/so sánh);
 *  2. so khớp toàn ma trận đầu vào với BẢN SAO NGUYÊN VĂN hai hàm cũ (`tabHrefCu*` dưới) — chứng minh gộp không đổi
 *     một ký tự nào. Bản sao chỉ sống trong test; sửa luật thì sửa helper + bảng (1), và xoá bản sao tương ứng.
 */

type Sp = { tu?: string; den?: string; range?: string; so_sanh?: string };

// ── Bản sao nguyên văn hai hàm cũ (chỉ đổi: đóng gói biến ngoài thành tham số) ─────────────────────────

function tabHrefCuTaiChinh(sp: Sp, tabMacDinh: string, target: string): string {
  const params = new URLSearchParams();
  if (target !== tabMacDinh) params.set("tab", target);
  if (sp.tu && sp.den) {
    params.set("tu", sp.tu);
    params.set("den", sp.den);
  } else if (sp.range) {
    params.set("range", sp.range);
  }
  const qs = params.toString();
  return qs ? `/tai-chinh?${qs}` : "/tai-chinh";
}

function tabHrefCuKenh(sp: Sp, id: string, target: string): string {
  const qp = new URLSearchParams();
  if (target !== "don-hang") qp.set("tab", target);
  if (sp.tu && sp.den) {
    qp.set("tu", sp.tu);
    qp.set("den", sp.den);
  } else if (sp.range) {
    qp.set("range", sp.range);
  }
  if (sp.so_sanh) qp.set("so_sanh", sp.so_sanh);
  const qs = qp.toString();
  return qs ? `/kenh/${id}?${qs}` : `/kenh/${id}`;
}

// ── Cách các trang gọi helper (khớp đúng lời gọi trong page.tsx) ────────────────────────────────────────

const taiChinh = (sp: Sp, tabMacDinh: string, target: string) =>
  hrefChuyenTabGiuKhoangNgay({ duongDan: "/tai-chinh", tabDich: target, tabMacDinh, khoang: sp });
const kenh = (sp: Sp, id: string, target: string) =>
  hrefChuyenTabGiuKhoangNgay({ duongDan: `/kenh/${id}`, tabDich: target, tabMacDinh: "don-hang", khoang: sp, soSanh: sp.so_sanh });

describe("hrefChuyenTabGiuKhoangNgay — chuỗi cố định", () => {
  it.each([
    [{}, "loi-lo", "loi-lo", "/tai-chinh"],
    [{}, "loi-lo", "dong-tien", "/tai-chinh?tab=dong-tien"],
    [{ range: "last_month" }, "loi-lo", "dong-tien", "/tai-chinh?tab=dong-tien&range=last_month"],
    [{ tu: "2026-11-01", den: "2026-11-30", range: "this_month" }, "loi-lo", "so-chi-phi", "/tai-chinh?tab=so-chi-phi&tu=2026-11-01&den=2026-11-30"],
    [{ tu: "2026-11-01", range: "this_month" }, "loi-lo", "loi-lo", "/tai-chinh?range=this_month"],
    // Tab mặc định đổi theo quyền: người không xem Lãi/Lỗ có mặc định khác ⇒ chính tab đó mới được bỏ `tab`.
    [{}, "dong-tien", "dong-tien", "/tai-chinh"],
    [{}, "dong-tien", "loi-lo", "/tai-chinh?tab=loi-lo"],
    [{ so_sanh: "ky-truoc" }, "loi-lo", "dong-tien", "/tai-chinh?tab=dong-tien"],
  ] as const)("tài chính %j mặc định %s → %s", (sp, mac, dich, mong) => {
    expect(tabHrefCuTaiChinh(sp, mac, dich)).toBe(mong);
    expect(taiChinh(sp, mac, dich)).toBe(mong);
  });

  it.each([
    [{}, "don-hang", "/kenh/tiktok"],
    [{}, "quang-cao", "/kenh/tiktok?tab=quang-cao"],
    [{ so_sanh: "ky-truoc" }, "don-hang", "/kenh/tiktok?so_sanh=ky-truoc"],
    [{ range: "this_month", so_sanh: "ky-truoc" }, "quang-cao", "/kenh/tiktok?tab=quang-cao&range=this_month&so_sanh=ky-truoc"],
    [{ tu: "2026-11-01", den: "2026-11-30", range: "x", so_sanh: "ky-truoc" }, "don-hang", "/kenh/tiktok?tu=2026-11-01&den=2026-11-30&so_sanh=ky-truoc"],
    [{ tu: "a b&c", den: "d=e" }, "quang-cao", "/kenh/tiktok?tab=quang-cao&tu=a+b%26c&den=d%3De"],
  ] as const)("kênh %j → %s", (sp, dich, mong) => {
    expect(tabHrefCuKenh(sp, "tiktok", dich)).toBe(mong);
    expect(kenh(sp, "tiktok", dich)).toBe(mong);
  });
});

describe("hrefChuyenTabGiuKhoangNgay — khớp từng ký tự với hai hàm cũ trên toàn ma trận", () => {
  const GIA_TRI = [undefined, "", "2026-11-01", "a b&c"] as const;
  const RANGE = [undefined, "", "this_month"] as const;
  const SO_SANH = [undefined, "", "ky-truoc"] as const;
  const moiSp: Sp[] = [];
  for (const tu of GIA_TRI)
    for (const den of GIA_TRI)
      for (const range of RANGE)
        for (const so_sanh of SO_SANH) moiSp.push({ tu, den, range, so_sanh });

  it("tài chính (mọi mặc định × mọi tab đích)", () => {
    const TAB = ["loi-lo", "dong-tien", "so-chi-phi", "no-phai-tra"];
    for (const sp of moiSp)
      for (const mac of TAB)
        for (const dich of TAB) expect(taiChinh(sp, mac, dich), JSON.stringify({ sp, mac, dich })).toBe(tabHrefCuTaiChinh(sp, mac, dich));
  });

  it("kênh (kể cả id có ký tự đặc biệt — id KHÔNG mã hoá, giữ như cũ)", () => {
    for (const sp of moiSp)
      for (const id of ["tiktok", "a b", "x?y"])
        for (const dich of ["don-hang", "quang-cao"])
          expect(kenh(sp, id, dich), JSON.stringify({ sp, id, dich })).toBe(tabHrefCuKenh(sp, id, dich));
  });
});
