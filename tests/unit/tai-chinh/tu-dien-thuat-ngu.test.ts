/**
 * Từ điển "?": chữ cấm, câu động, phép đổi chữ cấm. Phần so NGUYÊN VĂN với bản mẫu chủ shop đã duyệt nằm ở
 * `tu-dien-thuat-ngu-khop-ban-mau.test.ts` (đọc `docs/` nên chỉ chạy ở repo private — bản public không có `docs/`).
 */
import { describe, expect, it } from "vitest";

import type { TheKemTrangThai } from "@/lib/no-phai-tra/the-tin-dung-queries";
import {
  CAU_DOANH_SO,
  CAU_DU_BAO_THAN_TRONG,
  CAU_TIEN_HANG_DON_HANG,
  cauChipQuy,
  cauDuNoThe,
  cauNoCanTra,
  cauQuangCaoChuaTruTinDung,
  dienTuDien,
  thayChuCam,
  TU_DIEN,
  TU_DIEN_KENH,
  type KhoaTuDien,
} from "@/lib/tai-chinh/tu-dien-thuat-ngu";

const CHU_CAM = /\bLN\b|COGS|GMV|biên/;

function theGia(p: Partial<TheKemTrangThai>): TheKemTrangThai {
  return {
    id: "the-1",
    ten: "Techcom Visa",
    nganHang: "TCB",
    ngayChotSaoKe: 20,
    ngayHanTra: 5,
    closedAt: null,
    note: "",
    duNo: 12_450_000,
    phaiTra: null,
    kyGanNhat: null,
    gan: [],
    nenTangDangGan: [],
    chuaChotKyGanNhat: false,
    lyDoKhongXoa: null,
    lyDoKhongDong: null,
    ...p,
  };
}

describe("TU_DIEN", () => {
  it("không câu nào chứa chữ cấm (LN, COGS, GMV, biên)", () => {
    for (const cau of Object.values(TU_DIEN)) expect(cau).not.toMatch(CHU_CAM);
  });

  it("so-cung-ky thiếu giá trị ⇒ bỏ cả cặp ngoặc, không lộ chỗ trống", () => {
    expect(dienTuDien("so-cung-ky")).not.toMatch(/[{}]|\(\)/);
    expect(dienTuDien("so-cung-ky")).toContain("So với cùng số ngày của tháng trước cho công bằng");
  });
});

describe("Doanh số và Doanh thu giải thích lẫn nhau", () => {
  it("Doanh số (Trang chủ) và Tiền hàng (Đơn hàng): chưa trừ voucher shop, chỉ đường sang Doanh thu", () => {
    for (const cau of [CAU_DOANH_SO, CAU_TIEN_HANG_DON_HANG]) {
      expect(cau).toContain("CHƯA trừ voucher shop");
      expect(cau).toMatch(/Doanh thu ở Tài chính và Kênh = (Doanh số|Tiền hàng) trừ voucher shop\./);
      expect(cau).not.toMatch(CHU_CAM);
    }
  });

  it("Doanh thu ở Tài chính và Kênh có vế ngược, cùng một câu", () => {
    const ve = "Doanh thu = Doanh số ở Trang chủ (Tiền hàng ở Đơn hàng) trừ voucher shop.";
    expect(TU_DIEN["doanh-thu"].split("\n").at(-1)).toBe(ve);
    expect(TU_DIEN_KENH["kenh-doanh-thu"].split("\n").at(-1)).toBe(ve);
  });
});

describe("câu động", () => {
  it("cauNoCanTra in số vay theo lịch bằng formatVnd", () => {
    expect(cauNoCanTra(200_000_000)).toContain("200.000.000 ₫");
  });

  it("CAU_DU_BAO_THAN_TRONG và câu quảng cáo chưa trừ tín dụng", () => {
    expect(CAU_DU_BAO_THAN_TRONG).toMatch(/^Dự báo thận trọng/);
    expect(cauQuangCaoChuaTruTinDung(1_250_000)).toBe(
      "Ads Meta/TikTok tự về mỗi đêm, Shopee lấy từ file ví đã nhập; chưa trừ tín dụng TikTok tặng 1.250.000 ₫ (đã trừ ở Lãi/Lỗ).",
    );
  });

  it("cauChipQuy: thấu chi 0 ⇒ 'hiện không dùng'; có dư nợ ⇒ không", () => {
    expect(cauChipQuy("thau-chi", 0)).toContain("hiện không dùng");
    expect(cauChipQuy("thau-chi", 5_000_000)).not.toContain("hiện không dùng");
    expect(cauChipQuy("tiet-kiem", 1)).toBe("đã trừ khỏi quỹ lúc gửi, không mất — về lại khi tất toán");
  });

  it("cauDuNoThe: sao kê 20/11 9.800.000 + phát sinh 2.650.000", () => {
    const the = theGia({
      kyGanNhat: {
        ngayChot: new Date("2026-11-20T00:00:00+07:00"),
        soDu: 9_800_000,
        hanTra: null,
        laNeoMoSo: false,
        uocTinhLucChot: null,
      },
    });
    const cau = cauDuNoThe(the, false);
    expect(cau).toContain("20/11");
    expect(cau).toContain("9.800.000 ₫");
    expect(cau).toContain("2.650.000 ₫");
    expect(cau).not.toContain("TikTok");
    expect(cauDuNoThe(the, true)).toContain("hoá đơn");
  });

  it("cauDuNoThe: chưa có mốc (hoặc chưa tính được dư nợ) ⇒ đúng câu du-no-the-uoc-tinh", () => {
    expect(cauDuNoThe(theGia({ kyGanNhat: null }), false)).toBe(TU_DIEN["du-no-the-uoc-tinh"]);
    expect(cauDuNoThe(theGia({ duNo: null }), true)).toBe(TU_DIEN["du-no-the-uoc-tinh"]);
  });
});

describe("thayChuCam", () => {
  it("đổi cụm dài trước rồi mới tới từ đơn", () => {
    expect(thayChuCam("LN gộp − COGS, biên ròng 9%")).toBe(
      "Lợi nhuận gộp − giá vốn hàng bán, tỉ lệ lợi nhuận ròng trên doanh thu 9%",
    );
    expect(thayChuCam("LN ròng; GMV; Biên 12%; LN")).toBe("Lợi nhuận ròng; doanh số đặt hàng; Tỉ lệ 12%; Lợi nhuận");
  });

  it("không đụng chữ chứa các mẫu đó bên trong từ khác", () => {
    expect(thayChuCam("biến động, LNX")).toBe("biến động, LNX");
  });

  it("hint dòng lợi nhuận ròng có thu nhập tài chính hết chữ cấm", () => {
    expect(thayChuCam("— biên ròng vì thế cao hơn phần lãi từ bán hàng.")).not.toMatch(CHU_CAM);
  });
});
