import { describe, expect, it } from "vitest";

import { demTheoNhom, dongSoQuyTuGhiTay, idGhiTay, locDongSoQuy, tachDaGhiTruoc } from "@/lib/tai-chinh/loc-so-quy";
import type { DongSoQuy, NguonDongQuy } from "@/lib/so-quy/dong-chay-so-quy-types";

let n = 0;
function d(nguon: NguonDongQuy, dienGiai: string, ngay = "2026-12-10T10:00:00+07:00"): DongSoQuy {
  n += 1;
  return { key: `${nguon}:${n}`, ngay: new Date(ngay), nguon, dienGiai, thu: 0, chi: 1000, soDu: 0 };
}

/** 19 dòng: ghi tay 5 (4 + thu nhập) · chi phí 8 (6 + 2 ads gộp) · tiền sàn 4 · bán tại shop 2. */
const DONG: DongSoQuy[] = [
  ...["Góp vốn", "Trả nợ gốc", "Rút vốn", "Thu khác"].map((t) => d("GHI_TAY", t)),
  d("THU_NHAP", "Lãi tiết kiệm"),
  ...["Mặt bằng", "Internet", "Đóng gói", "Ship", "Khác", "Phần mềm"].map((t) => d("CHI_PHI", t)),
  d("CHI_PHI_ADS_GOP", "Meta — 5 chiến dịch"),
  d("CHI_PHI_ADS_GOP", "TikTok — 2 chiến dịch"),
  d("TIKTOK_VE_BANK", "TikTok về 1"),
  d("TIKTOK_VE_BANK", "TikTok về 2"),
  d("SHOPEE_RUT_VI", "Rút ví"),
  d("ADS_TIKTOK_TRU_VI", "Ads sàn trừ ví"),
  d("BAN_TRUC_TIEP", "Bán trực tiếp A"),
  d("BAN_TRUC_TIEP", "Bán trực tiếp B", "2026-12-25T10:00:00+07:00"),
];

describe("loc sổ quỹ", () => {
  it("đếm theo nhóm", () => {
    expect(demTheoNhom(DONG)).toEqual({ "tat-ca": 19, "ghi-tay": 5, "chi-phi": 8, "tien-san": 4, "ban-tai-shop": 2 });
  });

  it("nhóm theo nguồn", () => {
    expect(locDongSoQuy(DONG, { nhom: "ghi-tay", q: "" }).map((x) => x.nguon)).toContain("THU_NHAP");
    expect(locDongSoQuy(DONG, { nhom: "chi-phi", q: "" }).map((x) => x.nguon)).toContain("CHI_PHI_ADS_GOP");
    expect(locDongSoQuy(DONG, { nhom: "tien-san", q: "" }).map((x) => x.nguon)).toContain("ADS_TIKTOK_TRU_VI");
  });

  it("tìm không dấu, không phân biệt hoa thường", () => {
    expect(locDongSoQuy(DONG, { nhom: "tat-ca", q: "mat bang" }).map((x) => x.dienGiai)).toEqual(["Mặt bằng"]);
    expect(locDongSoQuy(DONG, { nhom: "tat-ca", q: "DONG GOI" })).toHaveLength(1);
    expect(locDongSoQuy(DONG, { nhom: "chi-phi", q: "goc" })).toHaveLength(0);
  });

  it("tách khoản đã ghi trước (ngày sau hôm nay giờ VN)", () => {
    const { daGhiTruoc, daQua } = tachDaGhiTruoc(DONG, "2026-12-15");
    expect(daGhiTruoc.map((x) => x.dienGiai)).toEqual(["Bán trực tiếp B"]);
    expect(daQua).toHaveLength(18);
  });

  it("idGhiTay", () => {
    expect(idGhiTay("GHI_TAY:abc")).toBe("abc");
    expect(idGhiTay("CHI_PHI:x")).toBeNull();
    expect(idGhiTay("GHI_TAY:")).toBeNull();
  });

  it("dòng ghi tay → hàng hiển thị theo chiều tiền", () => {
    const vao = dongSoQuyTuGhiTay({ id: "1", date: new Date(), kind: "CAPITAL_IN", amount: 5, description: "tiền túi" });
    expect([vao.thu, vao.chi, vao.dienGiai]).toEqual([5, 0, "Góp vốn / nhập quỹ — tiền túi"]);
    const khongQuy = dongSoQuyTuGhiTay({
      id: "2", date: new Date(), kind: "ADS_TOPUP", amount: 9, description: "",
      loanId: null, loanName: null, savingsId: null, savingsName: null,
      cardId: "c", phieuNhapId: null, viAdsId: "v", tenHoSoNo: null,
    });
    expect([khongQuy.thu, khongQuy.chi]).toEqual([0, 0]);
  });
});
