/**
 * Nhãn hiển thị + khoá "?" + chiều tốt/xấu của từng dòng bảng Lãi/Lỗ trên `/tai-chinh` (spec §6).
 *
 * Cây dòng là cây THẬT của `buildPnlLineItems` (Báo cáo/Excel dùng chung nên nhãn gốc ở đó giữ "LN"/"COGS"):
 * file này chỉ đổi nhãn lúc HIỂN THỊ và gắn câu giải thích. Thuần — không Prisma/Next, dùng được ở client.
 *
 * Bảng "vị trí → khoá" của các dấu "?" (đối chiếu `hoiTD(` trong bản mẫu; số tối thiểu 32 khi bung, 16 khi
 * gập trên iPhone):
 *  - Tổng quan (9): nhãn nhóm "Lãi/Lỗ · theo đơn bán" ×2 (trên lưới + trong thẻ) · "Tiền thật · theo sổ quỹ" ×2 ·
 *    thẻ Lợi nhuận ròng (`ln-rong`) · Quỹ hôm nay (`quy`) · Nợ cần trả (câu động `cauNoCanTra`) · Sau khi trả hết nợ
 *    (`sau-tra-no`) · "Tiền 60 ngày tới" (`CAU_DU_BAO_THAN_TRONG`).
 *  - Lãi/Lỗ (≥32): 4 thẻ (`doanh-thu`, `ln-gop`, `cp-van-hanh`, `ln-rong`) · 3 chip biểu đồ (cùng ba khoá đó) ·
 *    tiêu đề bảng (`lai-lo`) · cột "% doanh thu" (`pct-dt`) · cột so sánh (`so-cung-ky` | `so-thang-truoc`) ·
 *    nhãn "tạm tính" (`tam-tinh`) · MỌI dòng bảng theo `NHAN_DONG_LAI_LO` bên dưới (kể cả dòng con của Phí sàn).
 *    Gập hết trên iPhone: 8 dòng mạch chính + 4 thẻ + 3 chip + 4 đầu bảng ≥ 16.
 */
import { formatPercent } from "@/lib/format";
import type { PnlLineItem } from "@/lib/reports/pnl-line-items";
import { thayChuCam, TU_DIEN, type KhoaTuDien } from "@/lib/tai-chinh/tu-dien-thuat-ngu";

export type NhanDongLaiLo = {
  /** Nhãn thay cho `item.label`; vắng ⇒ dùng nhãn gốc qua `thayChuCam`. */
  nhan?: string;
  khoa: KhoaTuDien;
  /** `true` số càng lớn càng tốt · `false` khoản chi (phình ra là xấu) · `null` trung tính (nhóm giảm giá). */
  tangLaTot: boolean | null;
};

export const NHAN_DONG_LAI_LO: Readonly<Record<string, NhanDongLaiLo>> = {
  netOfDiscount: { nhan: "Doanh thu", khoa: "doanh-thu", tangLaTot: true },
  // Hai dòng của nhánh dựng bảng KHÔNG có chi tiết voucher (fixture cũ) — giữ để không dòng nào thiếu "?".
  revenue: { nhan: "Doanh thu gộp", khoa: "doanh-thu", tangLaTot: true },
  voucher: { nhan: "Voucher", khoa: "voucher-shop", tangLaTot: null },
  listPrice: { nhan: "Giá niêm yết", khoa: "gia-niem-yet", tangLaTot: true },
  sellerDiscount: { nhan: "Giảm giá do người bán", khoa: "giam-gia-nguoi-ban", tangLaTot: null },
  "sellerDiscount:san-pham": { nhan: "Giảm giá sản phẩm", khoa: "giam-gia-sp", tangLaTot: null },
  "sellerDiscount:voucher-shop": { nhan: "Voucher shop tạo", khoa: "voucher-shop", tangLaTot: null },
  platformFunded: { nhan: "Voucher sàn hỗ trợ", khoa: "san-tro-gia", tangLaTot: null },
  platformFee: { nhan: "Phí sàn", khoa: "phi-san", tangLaTot: false },
  netRevenue: { nhan: "Thực nhận từ sàn", khoa: "thuc-nhan", tangLaTot: true },
  cogs: { nhan: "Giá vốn hàng bán", khoa: "gia-von", tangLaTot: false },
  grossProfit: { nhan: "Lợi nhuận gộp", khoa: "ln-gop", tangLaTot: true },
  financialIncome: { nhan: "Thu nhập tài chính", khoa: "thu-nhap-tc", tangLaTot: true },
  opex: { nhan: "Chi phí vận hành", khoa: "cp-van-hanh", tangLaTot: false },
  ads: { nhan: "Quảng cáo", khoa: "quang-cao", tangLaTot: false },
  "ads:META": { nhan: "Meta Ads", khoa: "meta-ads", tangLaTot: false },
  "ads:TIKTOK_ADS": { nhan: "TikTok Ads", khoa: "tiktok-ads", tangLaTot: false },
  // Tín dụng tặng hiển thị DƯƠNG (cộng lại): tăng là tốt.
  "ads:TIKTOK_ADS:tin-dung": { nhan: "Tín dụng TikTok tặng (trả thay)", khoa: "tin-dung-tiktok", tangLaTot: true },
  shipping: { nhan: "Vận chuyển", khoa: "van-chuyen", tangLaTot: false },
  packaging: { nhan: "Đóng gói", khoa: "dong-goi", tangLaTot: false },
  returnBom: { nhan: "Hoàn/Bom hàng", khoa: "hoan-bom", tangLaTot: false },
  returnedOrderFee: { nhan: "Phí sàn đơn hoàn/hủy", khoa: "phi-san-hoan-huy", tangLaTot: false },
  fixed: { nhan: "Mặt bằng - cố định", khoa: "mat-bang", tangLaTot: false },
  interest: { nhan: "Lãi vay", khoa: "lai-vay", tangLaTot: false },
  other: { nhan: "Khác", khoa: "khac", tangLaTot: false },
  netProfit: { nhan: "Lợi nhuận ròng", khoa: "ln-rong", tangLaTot: true },
};

/**
 * Nhãn + khoá của MỘT dòng. Tra bảng theo id; id động đi theo tiền tố: `platformFee:*` → `phi-san`, `ads:*` →
 * `quang-cao` (nguồn lạ vẫn có "?"), con của `opex` chưa khai → `cp-van-hanh`, còn lại → `cp-van-hanh`. Nhãn rơi
 * về `item.label` đã qua `thayChuCam` — không bao giờ lộ "LN/COGS/GMV/biên".
 */
export function nhanHienThi(item: Pick<PnlLineItem, "id" | "label" | "parentId">): {
  nhan: string;
  khoa: KhoaTuDien;
  tangLaTot: boolean | null;
} {
  const khai = NHAN_DONG_LAI_LO[item.id];
  if (khai) return { nhan: khai.nhan ?? thayChuCam(item.label), khoa: khai.khoa, tangLaTot: khai.tangLaTot };
  const nhan = thayChuCam(item.label);
  if (item.id.startsWith("platformFee:")) return { nhan, khoa: "phi-san", tangLaTot: false };
  if (item.id.startsWith("ads:")) return { nhan, khoa: "quang-cao", tangLaTot: false };
  return { nhan, khoa: "cp-van-hanh", tangLaTot: false };
}

/**
 * Nội dung popover "?" của một dòng: câu từ điển + `hint` (động, vd chú thích lợi nhuận ròng có thu nhập tài
 * chính) + `note`, mỗi phần một đoạn (`\n`), bỏ phần rỗng. Chữ cấm trong hint/note đổi qua `thayChuCam`.
 */
export function noiDungHoiDong(item: PnlLineItem): string {
  const { khoa } = nhanHienThi(item);
  return [TU_DIEN[khoa], item.hint ? thayChuCam(item.hint) : "", item.note ? thayChuCam(item.note) : ""]
    .filter((doan) => doan !== "")
    .join("\n");
}

/** Đích bấm của dòng cảnh báo giá vốn thiếu (giữ hành vi bảng cũ). */
export const HREF_SKU_THIEU_GIA_VON = "/san-pham?loc=da_ban_thieu_gia_von";

/**
 * Câu chú thích dưới dòng "Tín dụng TikTok tặng" khi ảnh chụp tín dụng ngừng về. Cùng chữ với
 * `cauCanhBaoTinDungTiktokTre` của lib nợ phải trả (test `nhan-dong-lai-lo.test.ts` giữ hai bản khớp) — viết lại
 * ở đây vì module đó kéo truy vấn DB và nằm ngoài vùng P&L của bảng này.
 */
export function cauCanhBaoTinDung(c: { tuNgay: string | null; bcIds?: string[] }): string {
  const tu = c.tuNgay === null ? "chưa về lần nào" : `chưa về từ ${c.tuNgay.slice(8, 10)}/${c.tuNgay.slice(5, 7)}`;
  const bc = c.bcIds !== undefined && c.bcIds.length > 0 ? ` (BC ${c.bcIds.join(", ")})` : "";
  return `Ảnh chụp tín dụng TikTok ${tu}${bc} — Lãi/Lỗ có thể đang tính thừa chi phí ads (kiểm workflow n8n / quyền finance BC)`;
}

/** Dòng phụ thẻ Chi phí vận hành: "quảng cáo 18,9% doanh thu"; doanh thu ≤ 0 (không có gốc để chia) ⇒ null. */
export function cauTiLeQuangCao(ads: number, doanhThu: number): string | null {
  if (!(doanhThu > 0)) return null;
  return `quảng cáo ${formatPercent((ads / doanhThu) * 100)} doanh thu`;
}
