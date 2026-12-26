/** Dữ liệu mẫu để dựng giao diện: đúng số bản mẫu đã duyệt, các bảng cộng khớp nhau, bản che không còn số tiền lãi nào. */
import { describe, expect, it } from "vitest";

import { chiTietKocMau, duLieuTabKocMau } from "@/lib/marketing/koc/du-lieu-mau-koc";
import { tongHopKoc } from "@/lib/marketing/koc/tong-hop-koc";

describe("duLieuTabKocMau", () => {
  const d = duLieuTabKocMau(true);

  it("bốn nhóm và tổng đúng số bản mẫu", () => {
    expect(d.nay.nhom.map((n) => [n.nhom, n.don, n.doanhThu, n.hoan, n.tien!.lai])).toEqual([
      ["koc-video", 268, 59_800_000, 42, 11_020_000],
      ["koc-live", 36, 6_910_000, 6, 310_000],
      ["koc-gian-hang", 18, 4_080_000, 0, 940_000],
      ["khong-koc", 298, 69_200_000, 46, 15_730_000],
    ]);
    expect(d.nay.tong).toMatchObject({ don: 620, doanhThu: 139_990_000, hoan: 94 });
    expect(d.nay.tong.tien!.lai).toBe(28_000_000);
    expect(d.tiLeHoanChung).toBe(94 / 620);
    expect(d.chiQuangCao).toBe(9_400_000);
  });

  it("tám KOC đúng số bản mẫu", () => {
    const dong = d.nay.koc.map((k) => [k.koc, k.don, k.doanhThu, k.hoaHong, k.hoan, k.huy, k.tien!.matViHoan, k.tien!.lai, k.kenhChinh, k.mauHayHoan]);
    expect(dong).toEqual([
      ["koc_minhhoa_01", 210, 48_300_000, 2_415_000, 32, 38, 640_000, 9_860_000, "koc-video", "Váy hoa bé gái (size 4)"],
      ["koc_minhhoa_02", 40, 8_400_000, 840_000, 8, 6, 172_000, 610_000, "koc-video", "Bộ thể thao bé trai (size 6)"],
      ["koc_minhhoa_03", 26, 4_700_000, 705_000, 4, 5, 83_000, -240_000, "koc-live", "Áo khoác nỉ (size 3)"],
      ["koc_minhhoa_04", 18, 4_100_000, 205_000, 1, 2, 21_000, 980_000, "koc-video", "Váy hoa bé gái (size 4)"],
      ["koc_minhhoa_05", 14, 2_900_000, 290_000, 0, 3, 0, 540_000, "koc-gian-hang", null],
      ["koc_minhhoa_06", 9, 1_700_000, 85_000, 1, 1, 20_000, 390_000, "koc-video", "Quần jogger (size 5)"],
      ["koc_minhhoa_07", 3, 230_000, 11_500, 2, 0, 42_000, 12_000, "koc-video", "Áo khoác nỉ (size 3)"],
      ["koc_minhhoa_08", 2, 460_000, 23_000, 0, 0, 0, 118_000, "koc-live", null],
    ]);
    const donTruoc = Object.fromEntries(d.truoc.koc.map((k) => [k.koc.slice(-2), k.don]));
    expect(donTruoc).toEqual({ "01": 140, "02": 22, "03": 31, "04": 9, "05": 12, "08": 1 });
  });

  it("lãi = doanh thu − phí sàn − giá vốn − mất vì hoàn ở mọi dòng của cả hai kỳ", () => {
    for (const th of [d.nay, d.truoc, d.truocCungSoNgay!]) {
      for (const x of [th.tong, ...th.nhom, ...th.koc]) {
        const t = x.tien!;
        expect(t.lai).toBe(x.doanhThu - t.phiSan - t.giaVon - t.matViHoan);
        for (const so of [t.phiSan, t.giaVon, t.matViHoan]) expect(Number.isInteger(so) && so >= 0).toBe(true);
      }
    }
  });

  it("cần xem lại và phụ thuộc như bản mẫu; có sẵn ca chưa chốt phí, thiếu giá vốn", () => {
    expect(d.canXemLai.map((k) => [k.koc, k.lyDo, k.mucHoan])).toEqual([
      ["koc_minhhoa_03", ["lo", "hoan-nhieu"], "ngang"],
      ["koc_minhhoa_01", ["hoan-nhieu"], "ngang"],
      ["koc_minhhoa_02", ["hoan-nhieu"], "cao"],
    ]);
    expect(d.phuThuoc).toEqual({ koc: "koc_minhhoa_01", don: 210, tongDon: 322 });
    expect(d.nay.tong.tien).toMatchObject({ donChuaChotPhi: 1, donThieuGiaVon: 1 });
  });

  it("một KOC có đơn hoàn TikTok vẫn trả tiền, đúng bằng số trong ngăn chi tiết của KOC đó; có tín dụng tặng", () => {
    const vanTra = chiTietKocMau(true).don.filter((x) => x.ketCuc === "hoan" && x.quyetToan && x.quyetToan.doanhThu > 0 && x.quyetToan.rong > 0);
    expect(d.canXemLai.filter((k) => k.tiktokVanTra).map((k) => [k.koc, k.tiktokVanTra])).toEqual([
      ["koc_minhhoa_02", { don: vanTra.length, tien: vanTra.reduce((s, x) => s + x.quyetToan!.rong, 0) }],
    ]);
    expect(d.tinDungTang).toBeGreaterThan(0);
    expect(duLieuTabKocMau(false).canXemLai.every((k) => k.tiktokVanTra === null)).toBe(true);
  });

  it("bản che: không còn khối tiền nào, số còn lại giữ nguyên", () => {
    const che = duLieuTabKocMau(false);
    expect(JSON.stringify(che)).not.toMatch(/"(lai|phiSan|giaVon|matViHoan)":/);
    expect(che.nay.nhom.map((n) => [n.don, n.doanhThu])).toEqual(d.nay.nhom.map((n) => [n.don, n.doanhThu]));
    expect(che.canXemLai.map((k) => k.koc)).toEqual(["koc_minhhoa_01", "koc_minhhoa_02", "koc_minhhoa_03"]);
  });
});

describe("chiTietKocMau", () => {
  const ct = chiTietKocMau(true);

  it("số của KOC trùng dòng trong bảng và bằng tổng danh sách đơn", () => {
    expect(ct.nay).toEqual(duLieuTabKocMau(true).nay.koc.find((k) => k.koc === ct.koc));
    expect(tongHopKoc(ct.don).koc).toEqual([ct.nay]);
    expect(ct.truoc!.don).toBe(22);
    expect(new Set(ct.don.map((x) => x.maDon)).size).toBe(40);
  });

  it("sản phẩm và đơn hoàn đúng số bản mẫu", () => {
    expect(ct.sanPham).toEqual([
      { ten: "Bộ thể thao bé trai (size 6)", daBan: 16, biHoan: 6 },
      { ten: "Mẫu khác", daBan: 20, biHoan: 2 },
    ]);
    const hoan = ct.don.filter((x) => x.ketCuc === "hoan");
    expect(hoan.map((x) => x.maDon)).toEqual(["01", "02", "03", "04", "05", "06", "07", "08"].map((s) => `MA-DON-0${s}`));
    expect(hoan.every((x) => x.tien!.matViHoan === 21_500)).toBe(true);
    expect(hoan[0].ngay).toBe("2026-12-23");
    for (const x of ct.don) {
      expect(x.giaTriDon).toBeGreaterThan(0);
      expect(x.doanhThu).toBe(x.ketCuc === "hop-le" ? x.giaTriDon : 0);
    }
  });

  it("có đủ hai ca quyết toán đáng chú ý, và mọi dòng quyết toán cộng đúng số ròng", () => {
    const qt = ct.don.flatMap((x) => (x.ketCuc === "hoan" && x.quyetToan ? [x.quyetToan] : []));
    expect(qt.some((q) => q.doanhThu === 0 && q.hoaHong !== 0)).toBe(true);
    expect(qt.some((q) => q.doanhThu > 0)).toBe(true);
    for (const x of ct.don) if (x.quyetToan) expect(x.quyetToan.rong).toBe(x.quyetToan.doanhThu + x.quyetToan.phi + x.quyetToan.ship);
  });

  it("bản che: không số tiền lãi, không quyết toán", () => {
    const che = chiTietKocMau(false);
    expect(che.don.every((x) => x.tien === null && x.quyetToan === null)).toBe(true);
    expect([che.nay.tien, che.truoc!.tien]).toEqual([null, null]);
  });
});
