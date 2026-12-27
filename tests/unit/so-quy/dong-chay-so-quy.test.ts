import { describe, expect, it } from "vitest";

import { TONG_RONG, tinhQuyTuTong } from "@/lib/so-quy/cong-thuc-so-quy";
import {
  dongGopCuaSuKien,
  dungDongChay,
  gopChiPhiAdsTheoNgay,
  khoaNgayVn,
  type SuKienQuy,
} from "@/lib/so-quy/dong-chay-so-quy";

/**
 * Lõi thuần Sổ quỹ dòng chạy: dấu từng dòng (suy từ công thức thẻ Quỹ, không tự viết), thứ tự tất
 * định, số dư chạy, gộp ads tự động theo ngày VN. Dữ liệu DB thật ở
 * `tests/so-quy/dong-chay-so-quy.integration.test.ts`.
 */

const vn = (iso: string) => new Date(`${iso}+07:00`);

function sk(p: Partial<SuKienQuy> & Pick<SuKienQuy, "nguon" | "truong" | "giaTri">): SuKienQuy {
  return { key: `${p.nguon}:x`, ngay: vn("2026-10-05T10:00:00"), dienGiai: "", ...p } as SuKienQuy;
}

describe("dấu từng dòng — suy từ công thức thẻ Quỹ", () => {
  it.each<[string, SuKienQuy, number, number]>([
    ["ghi tay VÀO ⇒ thu", sk({ nguon: "GHI_TAY", truong: "ghiTayVao", giaTri: 100 }), 100, 0],
    ["ghi tay RA ⇒ chi", sk({ nguon: "GHI_TAY", truong: "ghiTayRa", giaTri: 40 }), 0, 40],
    ["TikTok về bank ⇒ thu", sk({ nguon: "TIKTOK_VE_BANK", truong: "tiktokVeBank", giaTri: 30 }), 30, 0],
    // Rút ví lưu ÂM: tiền rời ví VỀ tài khoản shop ⇒ quỹ tăng.
    ["Shopee rút (âm) ⇒ thu", sk({ nguon: "SHOPEE_RUT_VI", truong: "shopeeRutViCoDau", giaTri: -5 }), 5, 0],
    // Dòng đảo lệnh rút lưu DƯƠNG: tiền quay lại ví ⇒ quỹ giảm.
    ["Shopee đảo rút (dương) ⇒ chi", sk({ nguon: "SHOPEE_RUT_VI", truong: "shopeeRutViCoDau", giaTri: 2 }), 0, 2],
    ["chi phí ⇒ chi", sk({ nguon: "CHI_PHI", truong: "chiPhi", giaTri: 7 }), 0, 7],
    ["ads gộp ⇒ chi", sk({ nguon: "CHI_PHI_ADS_GOP", truong: "chiPhi", giaTri: 9 }), 0, 9],
    // Ads TikTok sàn trừ ví lưu ÂM ⇒ cộng lại quỹ phần Sổ chi phí đã trừ mà tiền chưa hề rời bank.
    ["ads TikTok trừ ví (âm) ⇒ thu", sk({ nguon: "ADS_TIKTOK_TRU_VI", truong: "adsTiktokViCoDau", giaTri: -3 }), 3, 0],
    ["thu nhập tài chính ⇒ thu", sk({ nguon: "THU_NHAP", truong: "thuNhap", giaTri: 11 }), 11, 0],
    ["bán trực tiếp ⇒ thu", sk({ nguon: "BAN_TRUC_TIEP", truong: "banTrucTiep", giaTri: 13 }), 13, 0],
    // Nạp ví ads trả trước TỪ NGÂN HÀNG (`ADS_TOPUP` không thẻ) — tiền rời quỹ ngày nạp.
    ["nạp ví ads từ ngân hàng ⇒ chi", sk({ nguon: "GHI_TAY", truong: "napViTuBank", giaTri: 10 }), 0, 10],
  ])("%s", (_ten, s, thu, chi) => {
    const { dong, tongThu, tongChi } = dungDongChay(0, [s]);
    expect(dong).toHaveLength(1);
    expect(dong[0]).toMatchObject({ thu, chi, soDu: thu - chi });
    expect([tongThu, tongChi]).toEqual([thu, chi]);
    expect(dongGopCuaSuKien(s)).toBe(thu - chi);
  });

  it("dòng giá trị 0 không sinh −0 ở vế chi", () => {
    const { dong } = dungDongChay(0, [sk({ nguon: "BAN_TRUC_TIEP", truong: "banTrucTiep", giaTri: 0 })]);
    expect(Object.is(dong[0].chi, 0)).toBe(true);
    expect(Object.is(dong[0].thu, 0)).toBe(true);
  });
});

describe("thứ tự + số dư chạy", () => {
  const a = sk({ key: "GHI_TAY:b", nguon: "GHI_TAY", truong: "ghiTayVao", giaTri: 100, ngay: vn("2026-10-01T00:00:00") });
  const b = sk({ key: "GHI_TAY:a", nguon: "GHI_TAY", truong: "ghiTayVao", giaTri: 50, ngay: vn("2026-10-01T00:00:00") });
  const c = sk({ key: "CHI_PHI:z", nguon: "CHI_PHI", truong: "chiPhi", giaTri: 30, ngay: vn("2026-10-01T00:00:00") });
  const d = sk({ key: "TIKTOK_VE_BANK:q", nguon: "TIKTOK_VE_BANK", truong: "tiktokVeBank", giaTri: 20, ngay: vn("2026-10-01T00:00:00") });
  const e = sk({ key: "CHI_PHI:a", nguon: "CHI_PHI", truong: "chiPhi", giaTri: 5, ngay: vn("2026-09-30T23:59:59") });

  it("xếp theo ngày, rồi thứ tự nguồn cố định, rồi key — không phụ thuộc thứ tự đầu vào", () => {
    const kyVong = ["CHI_PHI:a", "GHI_TAY:a", "GHI_TAY:b", "TIKTOK_VE_BANK:q", "CHI_PHI:z"];
    const xuoi = dungDongChay(1000, [a, b, c, d, e]).dong.map((x) => x.key);
    const nguoc = dungDongChay(1000, [e, d, c, b, a]).dong.map((x) => x.key);
    expect(xuoi).toEqual(kyVong);
    expect(nguoc).toEqual(kyVong);
  });

  it("số dư cộng dồn từ đầu kỳ; đầu kỳ + Σthu − Σchi = số dư dòng cuối", () => {
    const r = dungDongChay(1000, [a, b, c, d, e]);
    expect(r.dong.map((x) => x.soDu)).toEqual([995, 1045, 1145, 1165, 1135]);
    expect(r.tongThu).toBe(170);
    expect(r.tongChi).toBe(35);
    expect(1000 + r.tongThu - r.tongChi).toBe(r.dong.at(-1)!.soDu);
  });

  it("không đổi mảng đầu vào", () => {
    const vao = [a, b, c];
    dungDongChay(0, vao);
    expect(vao).toEqual([a, b, c]);
  });

  it("kỳ rỗng ⇒ không dòng, tổng 0", () => {
    expect(dungDongChay(12_345, [])).toEqual({ dong: [], tongThu: 0, tongChi: 0 });
  });
});

describe("trong cùng một ngày: tiền vào xếp trước tiền ra", () => {
  const chi = (key: string, iso: string, giaTri: number) => sk({ key, nguon: "CHI_PHI", truong: "chiPhi", giaTri, ngay: vn(iso) });
  const vao = (key: string, iso: string, giaTri: number) => sk({ key, nguon: "TIKTOK_VE_BANK", truong: "tiktokVeBank", giaTri, ngay: vn(iso) });

  it("khoản chi chỉ có ngày (neo 00:00) không đứng trước tiền về cuối ngày ⇒ số dư không âm giả", () => {
    const r = dungDongChay(10, [chi("CHI_PHI:a", "2026-10-05T00:00:00", 90), vao("TIKTOK_VE_BANK:a", "2026-10-05T23:59:59", 100)]);
    expect(r.dong.map((d) => [d.key, d.soDu])).toEqual([
      ["TIKTOK_VE_BANK:a", 110],
      ["CHI_PHI:a", 20],
    ]);
  });

  it("chỉ xếp lại TRONG ngày VN: tiền vào hôm sau không vượt lên trước khoản chi hôm trước; hết ngày âm vẫn hiện âm", () => {
    const r = dungDongChay(10, [chi("CHI_PHI:a", "2026-10-05T23:59:59", 90), vao("TIKTOK_VE_BANK:a", "2026-10-06T00:00:00", 100)]);
    expect(r.dong.map((d) => [d.key, d.soDu])).toEqual([
      ["CHI_PHI:a", -80],
      ["TIKTOK_VE_BANK:a", 20],
    ]);
  });

  it("cùng chiều thì theo giờ, rồi thứ tự nguồn, rồi key; khoản 0đ xếp cùng nhóm tiền vào", () => {
    const ds = [
      chi("CHI_PHI:som", "2026-10-05T00:00:00", 1),
      chi("CHI_PHI:muon", "2026-10-05T20:00:00", 1),
      sk({ key: "GHI_TAY:ra", nguon: "GHI_TAY", truong: "ghiTayRa", giaTri: 1, ngay: vn("2026-10-05T20:00:00") }),
      sk({ key: "BAN_TRUC_TIEP:0", nguon: "BAN_TRUC_TIEP", truong: "banTrucTiep", giaTri: 0, ngay: vn("2026-10-05T22:00:00") }),
      vao("TIKTOK_VE_BANK:b", "2026-10-05T09:00:00", 1),
      vao("TIKTOK_VE_BANK:a", "2026-10-05T09:00:00", 1),
      // Dấu theo ĐÓNG GÓP vào quỹ, không theo dấu cột: rút ví Shopee lưu âm mà là tiền vào.
      sk({ key: "SHOPEE_RUT_VI:a", nguon: "SHOPEE_RUT_VI", truong: "shopeeRutViCoDau", giaTri: -1, ngay: vn("2026-10-05T08:00:00") }),
    ];
    const kyVong = [
      "SHOPEE_RUT_VI:a", "TIKTOK_VE_BANK:a", "TIKTOK_VE_BANK:b", "BAN_TRUC_TIEP:0",
      "CHI_PHI:som", "GHI_TAY:ra", "CHI_PHI:muon",
    ];
    expect(dungDongChay(0, ds).dong.map((d) => d.key)).toEqual(kyVong);
    expect(dungDongChay(0, [...ds].reverse()).dong.map((d) => d.key)).toEqual(kyVong);
  });

  it("dữ liệu ngẫu nhiên (hạt giống cố định): số dư cuối MỖI ngày, tổng thu, tổng chi, số dòng = cộng tay theo ngày", () => {
    let hat = 20261227;
    const ngauNhien = (n: number) => {
      hat = (Math.imul(hat, 1103515245) + 12345) & 0x7fffffff;
      return (hat >>> 8) % n;
    };
    const NGUON = [
      ["GHI_TAY", "ghiTayVao"], ["GHI_TAY", "ghiTayRa"], ["GHI_TAY", "napViTuBank"], ["TIKTOK_VE_BANK", "tiktokVeBank"],
      ["SHOPEE_RUT_VI", "shopeeRutViCoDau"], ["CHI_PHI", "chiPhi"], ["CHI_PHI_ADS_GOP", "chiPhi"],
      ["ADS_TIKTOK_TRU_VI", "adsTiktokViCoDau"], ["THU_NHAP", "thuNhap"], ["BAN_TRUC_TIEP", "banTrucTiep"],
    ] as const;
    let coNgayAm = 0;
    for (let luot = 0; luot < 60; luot++) {
      const dauKy = ngauNhien(2_000_000) - 500_000;
      const ds = Array.from({ length: ngauNhien(120) }, (_, i): SuKienQuy => {
        const [nguon, truong] = NGUON[ngauNhien(NGUON.length)];
        const coDau = truong === "shopeeRutViCoDau" || truong === "adsTiktokViCoDau" || truong === "chiPhi";
        const giaTri = ngauNhien(10) === 0 ? 0 : ngauNhien(900_000) * (coDau && ngauNhien(3) === 0 ? -1 : 1);
        // Một nửa chỉ có ngày (00:00), còn lại giờ bất kỳ, gồm cả sát hai biên ngày VN.
        const ms = ngauNhien(2) === 0 ? 0 : [1, 86_399_999, ngauNhien(86_400_000)][ngauNhien(3)];
        const ngay = new Date(vn("2026-10-01T00:00:00").getTime() + ngauNhien(12) * 86_400_000 + ms);
        return { key: `${nguon}:${i}`, nguon, truong, giaTri, ngay, dienGiai: "" } as SuKienQuy;
      });
      const theoNgay = new Map<string, number>();
      for (const s of ds) theoNgay.set(khoaNgayVn(s.ngay), (theoNgay.get(khoaNgayVn(s.ngay)) ?? 0) + dongGopCuaSuKien(s));
      let don = dauKy;
      const cuoiNgayTay = [...theoNgay].sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, v]) => [k, (don += v)]);

      const r = dungDongChay(dauKy, ds);
      const cuoiNgay = new Map<string, number>();
      for (const d of r.dong) cuoiNgay.set(khoaNgayVn(d.ngay), d.soDu);
      expect([...cuoiNgay]).toEqual(cuoiNgayTay);
      expect(r.dong).toHaveLength(ds.length);
      expect(new Set(r.dong.map((d) => d.key)).size).toBe(ds.length);
      expect(r.tongThu).toBe(ds.reduce((t, s) => t + Math.max(0, dongGopCuaSuKien(s)), 0));
      expect(r.tongChi).toBe(ds.reduce((t, s) => t + Math.max(0, -dongGopCuaSuKien(s)), 0));
      // Trong ngày, số dư không bao giờ thấp hơn mức thấp hơn trong hai mốc đầu ngày / cuối ngày ⇒ không còn âm giả.
      let dauNgay = dauKy;
      for (const [k, cuoi] of cuoiNgay) {
        for (const d of r.dong.filter((x) => khoaNgayVn(x.ngay) === k)) expect(d.soDu).toBeGreaterThanOrEqual(Math.min(dauNgay, cuoi));
        if (cuoi < 0) coNgayAm += 1;
        dauNgay = cuoi;
      }
    }
    expect(coNgayAm, "dữ liệu phải có ngày âm thật").toBeGreaterThan(0);
  });
});

describe("gộp ads tự động theo ngày VN + nền tảng", () => {
  it("N dòng chiến dịch → 1 dòng/ngày/nền tảng, tổng giữ nguyên", () => {
    const ngay12 = vn("2026-10-12T00:00:00");
    const g = gopChiPhiAdsTheoNgay([
      { date: ngay12, adsSource: "META", amount: 100 },
      { date: ngay12, adsSource: "META", amount: 200 },
      { date: ngay12, adsSource: "META", amount: 300 },
      { date: ngay12, adsSource: "TIKTOK_ADS", amount: 50 },
      { date: vn("2026-10-13T00:00:00"), adsSource: "META", amount: 70 },
      { date: ngay12, adsSource: null, amount: 9 },
    ]);
    const theoKey = Object.fromEntries(g.map((x) => [x.key, x]));
    expect(Object.keys(theoKey).sort()).toEqual([
      "CHI_PHI_ADS_GOP:2026-10-12:KHAC",
      "CHI_PHI_ADS_GOP:2026-10-12:META",
      "CHI_PHI_ADS_GOP:2026-10-12:TIKTOK_ADS",
      "CHI_PHI_ADS_GOP:2026-10-13:META",
    ]);
    expect(theoKey["CHI_PHI_ADS_GOP:2026-10-12:META"]).toMatchObject({
      giaTri: 600,
      nguon: "CHI_PHI_ADS_GOP",
      truong: "chiPhi",
      dienGiai: "Quảng cáo Meta — 3 chiến dịch",
    });
    expect(theoKey["CHI_PHI_ADS_GOP:2026-10-12:KHAC"].dienGiai).toBe("Quảng cáo Khác — 1 chiến dịch");
    expect(g.reduce((s, x) => s + x.giaTri, 0)).toBe(729);
  });

  it("khoá ngày theo giờ VN: 00:00 VN và 23:59:59.999 VN cùng một ngày; 1ms sau là ngày kế", () => {
    expect(khoaNgayVn(vn("2026-10-01T00:00:00"))).toBe("2026-10-01");
    expect(khoaNgayVn(vn("2026-10-01T23:59:59.999"))).toBe("2026-10-01");
    expect(khoaNgayVn(vn("2026-10-02T00:00:00"))).toBe("2026-10-02");
    // 17:00 UTC hôm trước = 00:00 VN hôm sau — gom theo ngày UTC là lệch ngày.
    expect(khoaNgayVn(new Date("2026-09-30T17:00:00Z"))).toBe("2026-10-01");
  });
});

describe("khoản ÂM/DƯƠNG ngược chiều thường lệ — dấu từng dòng đổi, tổng giữ nguyên", () => {
  const ngay12 = vn("2026-10-12T00:00:00");
  const ngay13 = vn("2026-10-13T00:00:00");

  it("nhóm ads gộp có một dòng điều chỉnh âm: nhóm trừ ròng, nhóm chỉ có hoàn ⇒ vế THU", () => {
    const ads = [
      { date: ngay12, adsSource: "META", amount: 500_000 },
      { date: ngay12, adsSource: "META", amount: 300_000 },
      { date: ngay12, adsSource: "META", amount: -200_000 }, // nền tảng hoàn/điều chỉnh
      { date: ngay13, adsSource: "TIKTOK_ADS", amount: -150_000 }, // cả ngày chỉ có khoản hoàn
    ];
    const gop = gopChiPhiAdsTheoNgay(ads);
    const r = dungDongChay(1_000_000, gop);

    expect(r.dong.map((d) => [d.key, d.thu, d.chi, d.soDu])).toEqual([
      ["CHI_PHI_ADS_GOP:2026-10-12:META", 0, 600_000, 400_000],
      // Hoàn ads = tiền quay về ⇒ quỹ TĂNG; không được hiện thành "chi âm".
      ["CHI_PHI_ADS_GOP:2026-10-13:TIKTOK_ADS", 150_000, 0, 550_000],
    ]);
    expect(r.dong[0].dienGiai).toBe("Quảng cáo Meta — 3 chiến dịch");

    // Tổng giữ nguyên: đóng góp ròng của bảng = quỹ theo công thức thẻ trên Σ chi phí thô.
    const tongThe = tinhQuyTuTong({ ...TONG_RONG, chiPhi: ads.reduce((s, e) => s + e.amount, 0) });
    expect(r.tongThu - r.tongChi).toBe(tongThe);
    expect(tongThe).toBe(-450_000);
  });

  it("ads TikTok sàn trừ ví: dòng DƯƠNG (sàn hoàn ads về ví) ⇒ vế CHI, bù trừ với dòng trừ ví", () => {
    const truVi = sk({ key: "ADS_TIKTOK_TRU_VI:a", nguon: "ADS_TIKTOK_TRU_VI", truong: "adsTiktokViCoDau", giaTri: -1_500_000, ngay: ngay12 });
    const hoanVi = sk({ key: "ADS_TIKTOK_TRU_VI:b", nguon: "ADS_TIKTOK_TRU_VI", truong: "adsTiktokViCoDau", giaTri: 400_000, ngay: ngay13 });
    const r = dungDongChay(0, [hoanVi, truVi]);

    // Sàn hoàn phần ads đã trừ ví ⇒ phần "cộng lại quỹ" trước đó co lại ⇒ quỹ GIẢM.
    expect(r.dong.map((d) => [d.key, d.thu, d.chi, d.soDu])).toEqual([
      ["ADS_TIKTOK_TRU_VI:a", 1_500_000, 0, 1_500_000],
      ["ADS_TIKTOK_TRU_VI:b", 0, 400_000, 1_100_000],
    ]);
    const tongThe = tinhQuyTuTong({ ...TONG_RONG, adsTiktokViCoDau: -1_500_000 + 400_000 });
    expect(r.tongThu - r.tongChi).toBe(tongThe);
    expect(tongThe).toBe(1_100_000);
  });
});
