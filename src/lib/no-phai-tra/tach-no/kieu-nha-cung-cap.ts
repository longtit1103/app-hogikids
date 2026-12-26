import type { PhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";

import type { NhaCungCapGon } from "./ten-nha-cung-cap";

/**
 * Kiểu dữ liệu giữa server và khối "Nhà cung cấp" (tab Vay & nợ) — nguồn duy nhất, hai phía cùng import kiểu.
 */

/** Phiếu nhập Pancake đã nhập hàng (từ ngày mở sổ) mà chưa ghi vào sổ nợ. */
export type PhieuMoiChoGhiNo = {
  uuid: string;
  maPhieu: string;
  ngay: Date;
  /** Σ số lượng dòng hàng; `null` khi người xem không được thấy giá vốn (tổng ÷ số lượng = giá nhập). */
  soLuong: number | null;
  tongTien: number;
  /** Số phải chia hết = `tongTien` − phần đã trả theo Sổ chi phí (nếu phiếu có dòng cũ). */
  canChia: number;
  /** `null` khi phiếu không ghi chú, hoặc người xem không được thấy giá vốn (ghi chú hay mang số chiếc, đơn giá). */
  ghiChu: string | null;
};

/** Một lần trả / nhà cung cấp hoàn, mới nhất trước. */
export type LanTraNhaCungCap = { id: string; nhaCungCapId: string; ngay: Date; soTien: number; hoan: boolean };

export type DuLieuNhaCungCap = {
  noi: NhaCungCapGon[];
  phieuMoi: PhieuMoiChoGhiNo[];
  lanTra: LanTraNhaCungCap[];
};

/** Đủ dữ liệu cho hộp thoại "Trả tiền" — dùng ở khối Nhà cung cấp lẫn nút "+ Ghi". */
export type DuLieuTraTien = {
  noi: NhaCungCapGon[];
  /** Mọi phiếu, cũ → mới. */
  phieu: PhieuConNo[];
  vanTay: string;
  /** Mốc bật theo dõi nợ `yyyy-MM-dd` — ngày trả không được trước. */
  mocM: string;
};

/** Chọn nơi có sẵn, hoặc gõ tên nơi mới (server tạo; trùng tên bỏ dấu ⇒ dùng nơi đã có). */
export type ChonNoi = { nhaCungCapId: string } | { tenMoi: string; moTa?: string };

export type DongChiaGui = ChonNoi & { soTien: number };

export type GhiNoPhieuInput = {
  uuid: string;
  /** Số `canChia` người dùng vừa thấy — khác bản Pancake mới nhất ⇒ `DANH_SACH_DA_DOI`. */
  canChia: number;
  /** Σ lệch ≤ `NGUONG_LAM_TRON` ⇒ server dồn vào dòng lớn nhất; lệch hơn ⇒ từ chối. */
  dong: DongChiaGui[];
};

export type TraTienInput = {
  /** uuid sinh mỗi lần mở hộp thoại — gửi lại cùng mã + cùng nội dung ⇒ `DA_GHI_ROI`, không ghi trùng. */
  yeuCauId: string;
  vanTay: string;
  noi: ChonNoi;
  tong: number;
  ngay: Date;
};

export type NhapNoCuInput = {
  vanTay: string;
  /** `conNo` = TỔNG nơi đó nói mình còn nợ hôm nay. Nơi chưa hỏi thì không gửi. */
  muc: (ChonNoi & { conNo: number })[];
};

export type SuaPhanChiaInput = {
  phieuNhapId: string;
  vanTay: string;
  /** Σ ≤ `soCanChia(phiếu)`; phần thiếu nằm lại "chưa rõ nợ ai". Lệch ≤ ngưỡng làm tròn cũng để nguyên, không dồn.
   * `soTien` = 0 chỉ cho nơi đã có dòng tiền trong phiếu. */
  dong: DongChiaGui[];
};

export type SuaNhaCungCapInput = { id: string; ten: string; moTa: string };
