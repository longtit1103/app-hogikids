/**
 * Tham số URL trang Sản phẩm: mặc định, kênh lạ, alias link cũ, quyền giá vốn, `xep` lạ, trang, và hàm ngược.
 */
import { describe, expect, it } from "vitest";

import { TAT_CA_KENH, type TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { TRANG_THAI_MAC_DINH, dungQuery, giaiThamSoSanPham, hrefSanPham, type SearchParamsSanPham } from "@/lib/san-pham/tham-so-san-pham";

const KENH = new Set(["shopee", "tiktok", "direct"]);
const giai = (sp: SearchParamsSanPham, coQuyen = true) => giaiThamSoSanPham(sp, coQuyen, KENH);

describe("mặc định", () => {
  it("URL trống ⇒ trạng thái mặc định, không alias", () => {
    const r = giai({});
    expect(r.trangThai).toEqual(TRANG_THAI_MAC_DINH);
    expect(r.daDungAlias).toBe(false);
    expect(dungQuery(r.trangThai).toString()).toBe("");
    expect(hrefSanPham(r.trangThai)).toBe("/san-pham");
  });
});

describe("kênh", () => {
  it("kênh hợp lệ giữ nguyên", () => expect(giai({ kenh: "tiktok" }).trangThai.kenh).toBe("tiktok"));
  it("id lạ, kênh không có đơn, tat-ca ⇒ về tất cả", () => {
    for (const k of ["facebook", "", "xyz", "tat-ca", "TikTok"]) expect(giai({ kenh: k }).trangThai.kenh, k).toBe(TAT_CA_KENH);
  });
  it("tham số lặp lấy giá trị đầu", () => expect(giai({ kenh: ["shopee", "tiktok"] }).trangThai.kenh).toBe("shopee"));
});

describe("loc", () => {
  it("nhóm việc và nhãn hợp lệ", () => {
    expect(giai({ loc: "viec-tonDong" }).trangThai).toMatchObject({ viec: "tonDong", nhan: null });
    expect(giai({ loc: "ban-chay" }).trangThai).toMatchObject({ viec: null, nhan: "ban-chay" });
    expect(giai({ loc: "viec-khongCo" }).trangThai).toMatchObject({ viec: null, nhan: null });
    expect(giai({ loc: "linh-tinh" }).trangThai).toMatchObject({ viec: null, nhan: null });
  });
  it("thiếu quyền giá vốn: bỏ nhóm/nhãn giá vốn, giữ nhóm kho", () => {
    for (const loc of ["viec-daBanThieuGiaVon", "viec-lechPancake", "ban-lo", "chua-co-gia-von"]) {
      expect(giai({ loc }, false).trangThai, loc).toMatchObject({ viec: null, nhan: null });
    }
    expect(giai({ loc: "viec-sapHet" }, false).trangThai.viec).toBe("sapHet");
    expect(giai({ loc: "ton-dong" }, false).trangThai.nhan).toBe("ton-dong");
  });
});

describe("alias link cũ (đổi từ vựng, bỏ trang)", () => {
  it("da_ban_thieu_gia_von ⇒ viec-daBanThieuGiaVon", () => {
    const r = giai({ loc: "da_ban_thieu_gia_von", trang: "4" });
    expect(r.trangThai).toMatchObject({ viec: "daBanThieuGiaVon", nhan: null, trang: 1 });
    expect(r.daDungAlias).toBe(true);
    expect(hrefSanPham(r.trangThai)).toBe("/san-pham?loc=viec-daBanThieuGiaVon");
  });
  it("thieu_gia_von ⇒ nhãn chua-co-gia-von; sap_het ⇒ viec-sapHet", () => {
    expect(giai({ loc: "thieu_gia_von" }).trangThai.nhan).toBe("chua-co-gia-von");
    expect(giai({ loc: "sap_het" }).trangThai.viec).toBe("sapHet");
  });
  it("thiếu quyền: alias giá vốn bị bỏ nhưng vẫn báo đã dùng alias để page chuyển hướng", () => {
    const r = giai({ loc: "da_ban_thieu_gia_von" }, false);
    expect(r.trangThai).toMatchObject({ viec: null, nhan: null });
    expect(r.daDungAlias).toBe(true);
    expect(giai({ loc: "thieu_gia_von" }, false).trangThai.nhan).toBeNull();
  });
});

describe("xep, dm, q, trang, sp, dien", () => {
  it("xep hợp lệ + chiều", () => {
    expect(giai({ xep: "ton.tang" }).trangThai).toMatchObject({ xep: "ton", chieu: "tang" });
    expect(giai({ xep: "ten.giam" }).trangThai).toMatchObject({ xep: "ten", chieu: "giam" });
    expect(giai({ xep: "daBan.linhtinh" }).trangThai).toMatchObject({ xep: "daBan", chieu: "giam" });
  });
  it("xep lạ ⇒ mặc định; lai/bien khi thiếu quyền ⇒ mặc định", () => {
    expect(giai({ xep: "abc.tang" }).trangThai).toMatchObject({ xep: "doanhThu", chieu: "giam" });
    expect(giai({ xep: "lai.tang" }, false).trangThai).toMatchObject({ xep: "doanhThu", chieu: "giam" });
    expect(giai({ xep: "bien.giam" }, false).trangThai).toMatchObject({ xep: "doanhThu", chieu: "giam" });
    expect(giai({ xep: "lai.tang" }).trangThai).toMatchObject({ xep: "lai", chieu: "tang" });
  });
  it("trang: số nguyên ≥ 1, rác về 1, kẹp trần", () => {
    expect(giai({ trang: "7" }).trangThai.trang).toBe(7);
    for (const t of ["0", "-3", "abc", "", "1e999"]) expect(giai({ trang: t }).trangThai.trang, t).toBe(1);
    expect(giai({ trang: "99999999999999999999" }).trangThai.trang).toBe(1_000_000);
  });
  it("q cắt 80 ký tự; dm/sp trống ⇒ null; dien chỉ khi =1", () => {
    expect(giai({ q: "x".repeat(200) }).trangThai.q).toHaveLength(80);
    expect(giai({ dm: "  " }).trangThai.dm).toBeNull();
    expect(giai({ dm: "Váy" }).trangThai.dm).toBe("Váy");
    expect(giai({ sp: "" }).trangThai.sp).toBeNull();
    expect(giai({ sp: "sp07" }).trangThai.sp).toBe("sp07");
    expect(giai({ dien: "1" }).trangThai.dien).toBe(true);
    expect(giai({ dien: "true" }).trangThai.dien).toBe(false);
  });

  it("thiếu quyền giá vốn ⇒ dien=1 bị bỏ khỏi trạng thái và khỏi URL dựng lại", () => {
    const r = giai({ dien: "1" }, false);
    expect(r.trangThai.dien).toBe(false);
    expect(dungQuery(r.trangThai).toString()).toBe("");
  });
});

describe("dungQuery là hàm ngược", () => {
  const MAU: TrangThaiUrlSanPham[] = [
    { ...TRANG_THAI_MAC_DINH, kenh: "shopee" },
    { ...TRANG_THAI_MAC_DINH, viec: "sapHet", xep: "ten", chieu: "tang", dm: "Váy", q: "gấu nâu", trang: 3, sp: "sp02", dien: true },
    { ...TRANG_THAI_MAC_DINH, nhan: "ton-dong", xep: "lai", chieu: "giam" },
    { ...TRANG_THAI_MAC_DINH, xep: "doanhThu", chieu: "tang" },
  ];
  it.each(MAU.map((m, i) => [i, m] as const))("trạng thái %i đi một vòng không đổi", (_i, tt) => {
    const qs = Object.fromEntries(dungQuery(tt).entries());
    expect(giai(qs).trangThai).toEqual(tt);
  });
  it("mặc định bị bỏ khỏi URL", () => {
    expect(dungQuery({ ...TRANG_THAI_MAC_DINH, xep: "doanhThu", chieu: "giam", trang: 1 }).toString()).toBe("");
    expect(dungQuery({ ...TRANG_THAI_MAC_DINH, xep: "doanhThu", chieu: "tang" }).get("xep")).toBe("doanhThu.tang");
  });
  it("href giữ tham số kỳ", () => {
    expect(hrefSanPham({ ...TRANG_THAI_MAC_DINH, kenh: "tiktok" }, { tu: "2026-12-01", den: "2026-12-10" })).toBe("/san-pham?kenh=tiktok&tu=2026-12-01&den=2026-12-10");
    expect(hrefSanPham(TRANG_THAI_MAC_DINH, { range: "7d" })).toBe("/san-pham?range=7d");
  });
});
