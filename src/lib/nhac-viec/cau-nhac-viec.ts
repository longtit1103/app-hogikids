import type { TrangThaiLechGiaVon } from "@/lib/gia-von/trang-thai-lech-gia-von";
import { cauNhacPhieuNhap, type TrangThaiPhieuNhap } from "@/lib/nhap-hang/trang-thai-phieu-nhap";
import type { CanhBaoSapCan } from "@/lib/so-quy/du-bao-quy-types";

/**
 * Bốn tín hiệu nhắc việc tài chính mà khung app (dải vàng) và "Việc cần làm" (Tổng quan trang Tài chính) cùng
 * đọc — đọc ở server qua MỘT `docTinHieuNhacViec(nd)` (cùng cổng quyền), câu chữ sinh ở đây (THUẦN, an toàn cho
 * client) để hai nơi không bao giờ nói khác nhau.
 */
export type TinHieuNhacViec = {
  /** Không có quyền giá vốn (hoặc đọc lỗi) ⇒ mức `khop` — không suy banner từ dữ liệu rỗng. */
  lechGiaVon: TrangThaiLechGiaVon;
  /** Số KHOẢN VAY có kỳ tới hạn chưa ghi (mỗi khoản tối đa 1) — 0 khi không có quyền Sổ quỹ. */
  soKhoanVayCoKyCho: number;
  /** Không có quyền chi phí (hoặc đọc lỗi) ⇒ mức `khop`. */
  phieuNhapChuaGhi: TrangThaiPhieuNhap;
  /** Dự báo 30 ngày chạm ngưỡng — null khi không chạm / chưa mở sổ / không có quyền Sổ quỹ. */
  canhBaoSapCanQuy: CanhBaoSapCan;
};

export type LoaiNhacViec = "gia-von" | "ky-vay" | "phieu-nhap" | "quy";

/** `yyyy-MM-dd` ⇒ `dd/MM` (khoá ngày VN, không qua `Date` — không phụ thuộc múi giờ máy chạy). */
function ddMM(khoa: string): string {
  return `${khoa.slice(8, 10)}/${khoa.slice(5, 7)}`;
}

/**
 * Câu của MỘT dòng dải vàng; `null` = tín hiệu đó không có việc (dòng không hiện). Nguyên văn câu cũ của
 * `shell-chrome.tsx` — đổi chữ ở đây là đổi cả dải vàng lẫn Việc cần làm.
 */
export function cauDaiVang(loai: LoaiNhacViec, t: TinHieuNhacViec): string | null {
  switch (loai) {
    case "gia-von": {
      const g = t.lechGiaVon;
      if (g.muc === "khop") return null;
      if (g.muc === "co-lech") return `${g.soLech} mã có giá vốn lệch với Pancake — lãi đang tính theo giá cũ.`;
      if (g.muc === "tre") {
        return "Đã hơn một ngày chưa đối chiếu được giá vốn với Pancake — con số đang hiển thị có thể đã cũ.";
      }
      // `chua-kiem` = lượt đêm CHƯA LẦN NÀO ghi được mốc — im ở đây là im VĨNH VIỄN.
      return "Chưa đối chiếu giá vốn với Pancake lần nào — kiểm lượt đồng bộ đêm ở Cài đặt.";
    }
    case "ky-vay":
      if (t.soKhoanVayCoKyCho <= 0) return null;
      return `${t.soKhoanVayCoKyCho} khoản vay có kỳ trả nợ tới hạn chưa ghi — lợi nhuận và quỹ đang lạc quan hơn thực tế.`;
    case "phieu-nhap": {
      const p = t.phieuNhapChuaGhi;
      if (p.muc === "khop") return null;
      if (p.muc === "co-lech") return cauNhacPhieuNhap(p);
      if (p.muc === "tre") {
        return "Đã hơn một ngày chưa đối chiếu phiếu nhập hàng với Pancake — con số đang hiển thị có thể đã cũ.";
      }
      return "Chưa đối chiếu phiếu nhập hàng với Pancake lần nào — kiểm lượt đồng bộ đêm ở Cài đặt.";
    }
    case "quy": {
      const q = t.canhBaoSapCanQuy;
      if (q === null) return null;
      // Chưa đặt ngưỡng (= 0) thì "chạm" nghĩa là quỹ dự báo ÂM — nói thẳng như vậy.
      const dau = q.nguongDaDat ? "Dự báo quỹ chạm mức tối thiểu ngày " : "Dự báo quỹ ÂM ngày ";
      return `${dau}${ddMM(q.ngay)} — xem Lịch tiền`;
    }
  }
}
