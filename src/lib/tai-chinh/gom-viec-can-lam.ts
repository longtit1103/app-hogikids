import { tienKyChoDuyet } from "@/lib/so-quy/tien-ky-cho-duyet";
import { formatVnd } from "@/lib/format";
import { cauDaiVang, type LoaiNhacViec, type TinHieuNhacViec } from "@/lib/nhac-viec/cau-nhac-viec";
import type { TheKemTrangThai } from "@/lib/no-phai-tra/the-tin-dung-queries";
import { congNgay } from "@/lib/so-quy/du-bao-quy";
import { khoaNgayVn } from "@/lib/so-quy/dong-chay-so-quy";
import type { KhoaNgay } from "@/lib/so-quy/du-bao-quy-types";
import type { KhoanVayRow } from "@/lib/so-quy/khoan-vay-queries";
import type { ViecCanLam } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

/**
 * "Việc cần làm" của tab Tổng quan — hàm THUẦN gom các nhắc việc tài chính (spec §4): kỳ vay tới hạn chưa ghi,
 * quỹ dự báo chạm ngưỡng (30 ngày — CÙNG cửa sổ banner; phần 31–60 ngày chỉ hiện ở Lịch tiền), hạn trả thẻ,
 * tháng trước chưa chốt số dư, phiếu nhập chưa ghi, giá vốn lệch. Mức: đỏ = tới hạn/quá hạn, cam = sắp tới.
 *
 * Câu của giá vốn + phiếu nhập = ĐÚNG câu dải vàng (`cauDaiVang`) — dải vàng ẩn dòng nào thì dòng đó phải có mặt ở
 * đây với cùng nội dung. Quyền: chỉ người thấy Tổng quan (`xemLaiLo` hoặc `xemSoQuy`) có danh sách; mục dựa trên
 * số quỹ/vay/thẻ/chốt đòi `xemSoQuy` (chốt thêm `xemDongTien`). Hai tín hiệu giá vốn/phiếu nhập tự mang cổng quyền
 * của chúng (`docTinHieuNhacViec` trả mức "khớp" khi người xem không có quyền nguồn).
 */
export type DauVaoViecCanLam = {
  tinHieu: TinHieuNhacViec;
  /** Người xem vào được trang duyệt giá vốn (`san-pham:sua` ∧ giá vốn) — như nút "Duyệt" của dải vàng. */
  duyetGiaVon: boolean;
  quyen: QuyenTaiChinh;
  loans: readonly Pick<
    KhoanVayRow,
    "id" | "name" | "kyCho" | "closedAt" | "kind" | "laiNhapGoc" | "termMonths" | "duNo" | "tienGuiDangGiu"
  >[];
  /** Thẻ tín dụng (chỉ khi đã bật theo dõi nợ; chưa bật ⇒ mảng rỗng). */
  the: readonly Pick<TheKemTrangThai, "id" | "ten" | "phaiTra">[];
  /** Tháng liền trước đã tới lúc chốt mà chưa có bản chốt ("MM/yyyy"); null = đã chốt / chưa tới lúc. */
  thangTruocChuaChot: { thangNhan: string } | null;
};

/** Hạn thẻ / ngày quỹ chạm ngưỡng trong vòng chừng này ngày tới ⇒ mức đỏ (thẻ: mới vào danh sách). */
const SO_NGAY_SAP_TOI = 7;
const CAU_KY_VAY_LAC_QUAN = "chưa duyệt nên lãi/lỗ và quỹ đang lạc quan hơn thực tế";
const CAU_KY_VAY_CHI_LAI_LO_LAC_QUAN = "chưa duyệt nên lãi/lỗ đang lạc quan hơn thực tế";
const HREF_KHOAN_VAY = "/tai-chinh?tab=vay-no#khoan-vay";
const HREF_THE = "/tai-chinh?tab=vay-no#the-tin-dung";
const HREF_LICH_TIEN = "/tai-chinh?tab=tien#lich-tien";

function ddMM(k: KhoaNgay): string {
  return `${k.slice(8, 10)}/${k.slice(5, 7)}`;
}

function thayTongQuan(q: QuyenTaiChinh): boolean {
  return q.xemLaiLo || q.xemSoQuy;
}

/**
 * Loại dòng dải vàng có mặt trong "Việc cần làm" của người xem này — CÙNG điều kiện quyền `gomViecCanLam` dùng.
 * Khung app dùng tập này để ẩn TỪNG dòng dải vàng trên `/tai-chinh`; người không thấy Tổng quan ⇒ tập rỗng (dải y cũ).
 */
export function loaiNhacCoTrongViecCanLam(q: QuyenTaiChinh): ReadonlySet<LoaiNhacViec> {
  if (!thayTongQuan(q)) return new Set();
  const ra = new Set<LoaiNhacViec>(["gia-von", "phieu-nhap"]);
  if (q.xemSoQuy) {
    ra.add("ky-vay");
    ra.add("quy");
  }
  return ra;
}

function viecKyVay(l: DauVaoViecCanLam["loans"][number]): ViecCanLam | null {
  if (l.closedAt !== null || l.kyCho === null) return null;
  // Cùng phép của thẻ duyệt kỳ (gốc kẹp dư nợ, tiền gửi ngân hàng cấn ở kỳ cuối, lãi nhập gốc không trừ tài khoản)
  // — tự cộng `lãi + gốc + tiền gửi` ở đây là in một con số thứ hai lệch "Tiền thật chuyển" của thẻ.
  const t = tienKyChoDuyet({ ...l, kyCho: l.kyCho });
  const phan = [t.laiNhapGoc ? `Lãi ${formatVnd(t.lai)} cộng vào dư nợ` : `Lãi ${formatVnd(t.lai)}`, `gốc ${formatVnd(t.goc)}`];
  if (t.tienGui !== 0) phan.push(`tiền gửi ${formatVnd(t.tienGui)}`);
  if (t.hoanTienGui > 0) phan.push(`ngân hàng cấn tiền gửi ${formatVnd(t.hoanTienGui)}`);
  phan.push(t.tongChuyen < 0 ? `ngân hàng trả về ${formatVnd(-t.tongChuyen)}` : `phải chuyển ${formatVnd(t.tongChuyen)}`);
  // Kỳ không có đồng nào chuyển (lãi nhập gốc, không gốc/tiền gửi): duyệt ghi cặp lãi + lãi nhập gốc, quỹ net 0
  // ⇒ chỉ lãi/lỗ lạc quan, KHÔNG được nói quỹ lạc quan.
  // Ngân hàng trả ròng về (tongChuyen < 0): quỹ đang THẤP hơn thực tế, không lạc quan ⇒ cũng chỉ nói phần lãi/lỗ.
  const cau = t.tongChuyen <= 0 ? CAU_KY_VAY_CHI_LAI_LO_LAC_QUAN : CAU_KY_VAY_LAC_QUAN;
  return {
    khoa: `ky-vay:${l.id}`,
    muc: "do",
    cauChinh: `Kỳ trả nợ ${l.name} — ${ddMM(khoaNgayVn(l.kyCho.denNgay))} chưa ghi`,
    dongPhu: `${phan.join(" · ")} — ${cau}`,
    hanhDong: { kieu: "link", nhan: "Duyệt", href: HREF_KHOAN_VAY },
  };
}

function viecThe(
  t: DauVaoViecCanLam["the"][number],
  homNay: KhoaNgay,
  q: QuyenTaiChinh,
): ViecCanLam | null {
  const moc = congNgay(homNay, SO_NGAY_SAP_TOI);
  // Phần sao kê còn phải trả có hạn tới trong cửa sổ (kể cả quá hạn) — cộng lại thành MỘT việc trả thẻ.
  const phan = [t.phaiTra?.phanTruoc ?? null, t.phaiTra?.phanMoi ?? null].filter(
    (p): p is NonNullable<typeof p> => p !== null && p.soTien > 0 && khoaNgayVn(p.hanTra) <= moc,
  );
  if (phan.length === 0) return null;
  const soTien = phan.reduce((s, p) => s + p.soTien, 0);
  const hanSomNhat = phan.map((p) => khoaNgayVn(p.hanTra)).sort()[0];
  const cauHan =
    hanSomNhat < homNay ? `quá hạn từ ${ddMM(hanSomNhat)}` : hanSomNhat === homNay ? "đến hạn hôm nay" : `đến hạn ${ddMM(hanSomNhat)}`;
  return {
    khoa: `the:${t.id}`,
    muc: hanSomNhat <= homNay ? "do" : "cam",
    cauChinh: `Thẻ ${t.ten} ${cauHan}`,
    dongPhu: `Phải trả ${formatVnd(soTien)} theo sao kê`,
    // Trả thẻ là kind nợ: form ghi được khi có cả quyền sửa dòng tiền lẫn Sổ quỹ (y mục "+ Ghi").
    hanhDong:
      q.suaDongTien && q.suaSoQuy
        ? { kieu: "form", nhan: "Trả thẻ", yeuCau: { loai: "tien", chieu: "RA", kind: "CARD_PAY", cardId: t.id, soTien } }
        : { kieu: "link", nhan: "Xem", href: HREF_THE },
  };
}

function viecQuy(t: TinHieuNhacViec, homNay: KhoaNgay): ViecCanLam | null {
  const c = t.canhBaoSapCanQuy;
  if (c === null) return null;
  const cauChinh = c.nguongDaDat
    ? `Quỹ dự kiến xuống dưới mức tối thiểu ngày ${ddMM(c.ngay)}`
    : `Quỹ dự kiến âm ngày ${ddMM(c.ngay)}`;
  return {
    khoa: "quy",
    muc: c.ngay <= congNgay(homNay, SO_NGAY_SAP_TOI) ? "do" : "cam",
    cauChinh,
    dongPhu: c.nguongDaDat
      ? `Dự kiến còn ${formatVnd(c.soDu)} — mức tối thiểu ${formatVnd(c.nguong)}`
      : `Dự kiến còn ${formatVnd(c.soDu)}`,
    hanhDong: { kieu: "link", nhan: "Xem lịch tiền", href: HREF_LICH_TIEN },
  };
}

export function gomViecCanLam(dau: DauVaoViecCanLam, homNay: KhoaNgay): ViecCanLam[] {
  const q = dau.quyen;
  if (!thayTongQuan(q)) return [];
  const ra: ViecCanLam[] = [];

  if (q.xemSoQuy) {
    for (const l of dau.loans) {
      const v = viecKyVay(l);
      if (v) ra.push(v);
    }
    const quy = viecQuy(dau.tinHieu, homNay);
    if (quy) ra.push(quy);
    for (const t of dau.the) {
      const v = viecThe(t, homNay, q);
      if (v) ra.push(v);
    }
    if (q.xemDongTien && dau.thangTruocChuaChot !== null) {
      ra.push({
        khoa: "chot-so-du",
        muc: "cam",
        cauChinh: `Chốt số dư cuối tháng ${dau.thangTruocChuaChot.thangNhan}`,
        dongPhu: "Gõ số dư ngân hàng + tiền mặt để so với sổ",
        hanhDong: q.suaDongTien ? { kieu: "form", nhan: "Chốt", yeuCau: { loai: "chot-so-du" } } : null,
      });
    }
  }

  const phieu = cauDaiVang("phieu-nhap", dau.tinHieu);
  if (phieu !== null) {
    ra.push({
      khoa: "phieu-nhap",
      muc: "cam",
      cauChinh: phieu,
      dongPhu: null,
      hanhDong: { kieu: "link", nhan: "Duyệt", href: "/tai-chinh/chi-phi-nhap-hang" },
    });
  }
  const giaVon = cauDaiVang("gia-von", dau.tinHieu);
  if (giaVon !== null) {
    ra.push({
      khoa: "gia-von",
      muc: "cam",
      cauChinh: giaVon,
      dongPhu: null,
      hanhDong: dau.duyetGiaVon ? { kieu: "link", nhan: "Duyệt", href: "/san-pham/dong-bo-gia-von" } : null,
    });
  }

  // Đỏ trước cam; trong cùng mức giữ thứ tự gom (sort ổn định).
  return ra.sort((a, b) => (a.muc === b.muc ? 0 : a.muc === "do" ? -1 : 1));
}
