import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";

import {
  laChiPhiNapAdsViShopee,
  refIdNapAdsViShopee,
  TIEN_TO_REF_NAP_ADS_VI_SHOPEE,
} from "@/lib/expenses/chi-phi-nap-ads-tu-vi-shopee";
import { khoaViShopee } from "@/lib/import/shopee-wallet-khoa-phan-biet";
import { parseShopeeWalletFile } from "@/lib/import/shopee-wallet-xlsx";

/**
 * Nhận diện dòng nạp quảng cáo trong file ví Shopee. Nhận nhầm một khoản khác là ghi chi phí bịa vào Lãi/Lỗ; đổi `type`
 * hay thêm field vào dòng thường là khoá/hash kho thô đổi, nhập chồng file cũ bị đếm hai lần.
 */

const HEADER = ["Ngày", "Loại giao dịch", "Chi tiết", "Mã đơn hàng", "Dòng tiền", "Số tiền", "Trạng thái", "Số dư Ví sau giao dịch"];
const CAN_TRU = "Cấn trừ Số dư TK Shopee";
const NAP_CU = "Nạp tiền quảng cáo Shopee/Xu của Shop";
const NAP_MOI = "Thanh toán bằng Số dư TK Shopee Seller Value-added Services ";

function parse(dong: (string | number)[][], header: string[] = HEADER) {
  const ws = XLSX.utils.aoa_to_sheet([["Báo cáo"], [], header, ...dong]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Transaction Report");
  return parseShopeeWalletFile(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
}
const dong = (loai: string, chiTiet: string, chieu: "Tiền ra" | "Tiền vào" = "Tiền ra", tien = "-460000") => [
  "2026-12-15 07:15:20", loai, chiTiet, "-", chieu, tien, "Giao dịch thành công", "1000000",
];

describe("parseShopeeWalletFile — dòng nạp quảng cáo", () => {
  it.each([["câu cũ", NAP_CU], ["câu mới (thừa khoảng trắng cuối)", NAP_MOI]])(
    "%s ⇒ phanLoai NAP_ADS, type vẫn OTHER, không cảnh báo loại lạ",
    (_ten, chiTiet) => {
      const r = parse([dong(CAN_TRU, chiTiet)]);
      expect(r.rows).toEqual([
        {
          txnTime: "2026-12-15T07:15:20+07:00",
          type: "OTHER",
          orderCode: null,
          amount: -460_000,
          status: "Giao dịch thành công",
          runningBalance: 1_000_000,
          phanLoai: "NAP_ADS",
        },
      ]);
      expect(r.warnings).toEqual([]);
      // Khoá không mang dấu phân loại: dòng OTHER nhập từ trước khi có bản này giữ nguyên khoá.
      expect(khoaViShopee(r.rows[0])).toBe("2026-12-15T07:15:20+07:00|OTHER|-|-460000");
    },
  );

  it.each([
    ["loại khác, chi tiết đúng", dong("Khoản trừ khác", NAP_CU)],
    ["loại đúng, chi tiết lạ", dong(CAN_TRU, "Phí dịch vụ khác")],
    ["chi tiết dài thêm tên dịch vụ", dong(CAN_TRU, `${NAP_MOI}- Gói hiển thị`)],
    ["tiền VÀO (hoàn tiền nạp)", dong(CAN_TRU, NAP_CU, "Tiền vào", "460000")],
    ["chi tiết rỗng", dong(CAN_TRU, "")],
  ])("%s ⇒ KHÔNG đoán: OTHER + cảnh báo, không có field phanLoai", (_ten, d) => {
    const r = parse([d]);
    expect(r.rows[0].type).toBe("OTHER");
    expect("phanLoai" in r.rows[0]).toBe(false);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain("loại giao dịch lạ");
  });

  it("dòng thường không có field phanLoai (vắng hẳn ⇒ payload/hash kho thô y cũ)", () => {
    const r = parse([
      dong("Rút Tiền", "Rút Tiền"),
      dong("Điều chỉnh", NAP_CU, "Tiền ra", "-1000"),
      dong("Doanh Thu Đơn Hàng", "Đơn", "Tiền vào", "1000"),
    ]);
    expect(r.rows.map((x) => x.type)).toEqual(["WITHDRAWAL", "ADJUSTMENT", "REVENUE"]);
    for (const x of r.rows) expect("phanLoai" in x).toBe(false);
  });

  it("file thiếu cột Chi tiết ⇒ không nhận diện được, vẫn cảnh báo", () => {
    const bo = (d: (string | number)[]) => d.filter((_, i) => i !== 2);
    const r = parse([bo(dong(CAN_TRU, NAP_CU))], HEADER.filter((h) => h !== "Chi tiết"));
    expect("phanLoai" in r.rows[0]).toBe(false);
    expect(r.warnings).toHaveLength(1);
  });
});

describe("laChiPhiNapAdsViShopee", () => {
  it("chỉ nhận tiền tố refId; refId rỗng và khoá ads khác không dính", () => {
    expect(TIEN_TO_REF_NAP_ADS_VI_SHOPEE).toBe("SHOPEE_VI:"); // đổi là mất dấu mọi dòng đã ghi
    expect(laChiPhiNapAdsViShopee({ refId: refIdNapAdsViShopee("x|OTHER|-|-1") })).toBe(true);
    expect(laChiPhiNapAdsViShopee({ refId: null })).toBe(false);
    expect(laChiPhiNapAdsViShopee({ refId: "TIKTOK_ADS:2026-12-15:SHOPEE_VI:" })).toBe(false);
  });
});
