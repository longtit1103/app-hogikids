/**
 * Ánh xạ kết quả lõi Lãi/Lỗ lăng kính KÊNH (`PnlBreakdown`) ⇒ một dòng `DongKenh` của trang Kênh — đúng bảng
 * spec §3, không tính lại gì ngoài phép cộng/trừ chọn trường. Thuần: không Prisma/Next.
 *
 * Doanh thu = `revenue − voucher` KHÔNG kẹp: voucher vượt doanh thu (dữ liệu dị) hiện số âm thật để thác doanh
 * thu → lợi nhuận vẫn cộng khớp `netProfit`.
 */
import type { DongKenh, DongTienTheoNhan, ThongTinKenh } from "@/lib/kenh/kieu-du-lieu-kenh";
import type { PnlBreakdown } from "@/lib/reports/pnl";

export type PhuDongKenh = {
  /** Voucher sàn hỗ trợ (`computeVoucherBreakdown(...).marketplaceFunded`) — không thuộc `PnlBreakdown`. */
  voucherSan: number;
  /** Chi phí khác theo danh mục (cùng lần đọc với `b`) — Σ = shipping + packaging + returnBom + other. */
  chiPhiKhacChiTiet: readonly DongTienTheoNhan[];
};

export function dongKenhTuPnl(b: PnlBreakdown, kenh: ThongTinKenh, phu: PhuDongKenh): DongKenh {
  return {
    id: kenh.id,
    ten: kenh.ten,
    mau: kenh.mau,
    daTat: !kenh.dangBat,
    thuTu: kenh.thuTu,
    doanhThu: b.revenue - b.voucher,
    voucher: b.voucher,
    voucherSan: phu.voucherSan,
    phiSan: b.platformFee,
    quangCao: b.ads,
    quangCaoSanBao: b.ads + b.adsTinDungTang,
    tinDungTang: b.adsTinDungTang,
    soDon: b.orderCount,
    soDonHoanHuy: b.returnBomOrderCount,
    giaVon: b.cogs,
    chiPhiKhac: b.shipping + b.packaging + b.returnBom + b.other,
    phiDonHoan: b.returnedOrderFee,
    loiNhuan: b.netProfit,
    chiPhiKhacChiTiet: phu.chiPhiKhacChiTiet.map((d) => ({ nhan: d.nhan, soTien: d.soTien })),
  };
}
