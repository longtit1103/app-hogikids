/**
 * Nhãn "Nguồn" của một dòng Sổ chi phí. Thuần — dùng chung bảng rộng, thẻ hẹp và lời giải thích.
 *
 * `refId` dạng `LOAN:` (dòng lãi do duyệt kỳ trả nợ sinh ra) THẮNG cột `source`: dòng đó lưu `source=MANUAL`
 * nhưng người xem cần thấy nó là "Kỳ vay" chứ không phải khoản tự gõ.
 */
import type { ExpenseRow } from "@/lib/expenses/expense-queries";

export type NguonHienThi = "ads-api" | "dinh-ky" | "nhap-tay" | "import" | "ky-vay";

export const NHAN_NGUON: Readonly<Record<NguonHienThi, string>> = Object.freeze({
  "ads-api": "Ads API",
  "dinh-ky": "Định kỳ",
  "nhap-tay": "Nhập tay",
  import: "Import",
  "ky-vay": "Kỳ vay",
});

export function nguonHienThi(r: Pick<ExpenseRow, "source" | "refId">): NguonHienThi {
  if (r.refId?.startsWith("LOAN:")) return "ky-vay";
  switch (r.source) {
    case "ADS_API":
      return "ads-api";
    case "RECURRING":
      return "dinh-ky";
    case "IMPORT":
      return "import";
    default:
      return "nhap-tay";
  }
}
