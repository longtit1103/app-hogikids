/**
 * Quyền của trang `/tai-chinh` mới (spec §2) — giữ NGUYÊN khoá quyền + cổng thật của trang cũ, chỉ gom lại
 * thành một bản đọc sẵn cho các tab/khối/form. Ẩn ở đây là tiện dụng; cổng thật vẫn là action ở server.
 *
 * `quyenTaiChinh` đọc phiên (gọi `coQuyen`/`laChuShop`) ⇒ CHỈ gọi ở server. Ba hàm còn lại thuần, nhận
 * `QuyenTaiChinh` đã tính.
 */
import { coQuyen, laChuShop, type NguoiDung } from "@/lib/quyen/nguoi-dung-phien";
import type { DuLieuGhiNhanh } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { THU_TU_TAB, type TabTaiChinh } from "@/lib/tai-chinh/tham-so-tai-chinh";

export type QuyenTaiChinh = {
  /** `tai-chinh-loi-lo:xem` KÈM `gia-von-loi-nhuan:xem` (Lãi/Lỗ bản chất là lợi nhuận — `danh-muc-quyen.ts`). */
  xemLaiLo: boolean;
  /** `gia-von-loi-nhuan:xem` riêng — số lượng phiếu nhập (tổng ÷ số lượng = giá nhập). */
  xemGiaVon: boolean;
  xemDongTien: boolean;
  suaDongTien: boolean;
  xemSoQuy: boolean;
  suaSoQuy: boolean;
  xemChiPhi: boolean;
  suaChiPhi: boolean;
  /** "Đồng bộ ngay" ở tháng rỗng của Lãi/Lỗ. */
  suaCaiDat: boolean;
  xuatDuLieu: boolean;
  laChuShop: boolean;
};

export function quyenTaiChinh(nd: NguoiDung): QuyenTaiChinh {
  return {
    xemLaiLo: coQuyen(nd, "tai-chinh-loi-lo:xem") && coQuyen(nd, "gia-von-loi-nhuan:xem"),
    xemGiaVon: coQuyen(nd, "gia-von-loi-nhuan:xem"),
    xemDongTien: coQuyen(nd, "tai-chinh-dong-tien:xem"),
    suaDongTien: coQuyen(nd, "tai-chinh-dong-tien:sua"),
    xemSoQuy: coQuyen(nd, "tai-chinh-so-quy:xem"),
    suaSoQuy: coQuyen(nd, "tai-chinh-so-quy:sua"),
    xemChiPhi: coQuyen(nd, "chi-phi:xem"),
    suaChiPhi: coQuyen(nd, "chi-phi:sua"),
    suaCaiDat: coQuyen(nd, "cai-dat:sua"),
    xuatDuLieu: coQuyen(nd, "xuat-du-lieu"),
    laChuShop: laChuShop(nd),
  };
}

/** Ma trận tab ↔ quyền (spec §2), theo `THU_TU_TAB`. */
const DIEU_KIEN_TAB: Record<TabTaiChinh, (q: QuyenTaiChinh) => boolean> = {
  "tong-quan": (q) => q.xemLaiLo || q.xemSoQuy,
  "loi-lo": (q) => q.xemLaiLo,
  // Y trang cũ: tab Dòng tiền mở cho người có MỘT trong hai quyền dòng tiền/sổ quỹ.
  tien: (q) => q.xemDongTien || q.xemSoQuy,
  // Khối vay/thẻ/phiếu/tiết kiệm hôm nay nằm trong nhóm Sổ quỹ, cùng quyền.
  "vay-no": (q) => q.xemSoQuy,
  "chi-phi": (q) => q.xemChiPhi,
};

export function tabDuocXem(q: QuyenTaiChinh): TabTaiChinh[] {
  return THU_TU_TAB.filter((t) => DIEU_KIEN_TAB[t](q));
}

/** Mục của nút "+ Ghi", theo thứ tự hiển thị (spec §2). */
export type MucGhiNhanh = "chi-phi" | "tien-vao" | "tien-ra" | "tra-the" | "tra-tien-hang" | "chot-so-du";

/**
 * Mục "+ Ghi" chỉ hiện khi form tương ứng GHI được — cùng cổng của action đang có:
 * - Chi phí ⇐ `chi-phi:sua` (`createExpense`);
 * - Tiền vào/ra ⇐ `dong-tien:sua` (`createCashMovement`);
 * - Trả thẻ ⇐ `dong-tien:sua` + `so-quy:sua` + đã bật nợ phải trả + có thẻ mở (`CARD_PAY` là kind nợ);
 * - Trả tiền hàng NCC ⇐ `so-quy:sua` + đã bật + có phiếu còn nợ (`traTienNhaCungCap`);
 * - Chốt số dư ⇐ `dong-tien:sua` + `so-quy:xem` (`luuSoDuChotThang`; không sổ quỹ thì không có gì để so).
 */
export function mucGhiNhanhDuocMo(
  q: QuyenTaiChinh,
  nc: { daBat: boolean; soTheMo: number; soPhieuConNo: number },
): MucGhiNhanh[] {
  const dieuKien: Record<MucGhiNhanh, boolean> = {
    "chi-phi": q.suaChiPhi,
    "tien-vao": q.suaDongTien,
    "tien-ra": q.suaDongTien,
    "tra-the": q.suaDongTien && q.suaSoQuy && nc.daBat && nc.soTheMo > 0,
    "tra-tien-hang": q.suaSoQuy && nc.daBat && nc.soPhieuConNo > 0,
    "chot-so-du": q.suaDongTien && q.xemSoQuy,
  };
  const thuTu: readonly MucGhiNhanh[] = ["chi-phi", "tien-vao", "tien-ra", "tra-the", "tra-tien-hang", "chot-so-du"];
  return thuTu.filter((m) => dieuKien[m]);
}

/**
 * Trường nào của `DuLieuGhiNhanh` được NẠP (spec §2): chỉ khi người xem có quyền GHI form dùng trường đó —
 * không quyền ⇒ loader để `null` và KHÔNG gọi truy vấn (không lộ dữ liệu ngoài quyền qua props client).
 */
export function quyenTruongGhiNhanh(
  q: QuyenTaiChinh,
  daBat: boolean,
): Record<keyof Omit<DuLieuGhiNhanh, "muc">, boolean> {
  const ghiTienCoSoQuy = q.suaDongTien && q.suaSoQuy;
  const traTienHang = q.suaSoQuy && daBat;
  return {
    categories: q.suaChiPhi,
    channels: q.suaChiPhi,
    // Ô "Trừ vào thẻ" của F1 — form chi phí chỉ mời chọn thẻ khi có quyền Sổ quỹ sửa (y `choPhepTruThe`).
    theTruThe: q.suaChiPhi && q.suaSoQuy,
    loans: ghiTienCoSoQuy,
    soTietKiem: ghiTienCoSoQuy,
    d0: ghiTienCoSoQuy,
    // Y `page.tsx` cũ: lựa chọn thẻ/phiếu/ví cho kind nợ chỉ đọc khi có `so-quy:sua` (form dòng tiền).
    noPhaiTra: ghiTienCoSoQuy,
    phieu: traTienHang,
    noiNo: traTienHang,
    vanTay: traTienHang,
    mocM: traTienHang,
    mocKhoaSoChiPhi: q.suaChiPhi && daBat,
    coHoSoViShopeeAds: q.suaChiPhi && daBat,
    chotThangTruoc: q.suaDongTien && q.xemSoQuy,
  };
}
