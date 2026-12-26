/**
 * Tham số URL + kỳ của trang `/tai-chinh` mới (spec §1). Hàm THUẦN, mọi biên ngày theo giờ VN qua `date-fns`
 * (process chạy `TZ=Asia/Ho_Chi_Minh`, như `date-range.ts`).
 *
 * Kỳ KHÔNG đọc ở đây: trang giải `range` bằng `resolveRangeFromParams` + cookie (#254, chủ shop chốt 29/09 và
 * 15/12 — một bộ chọn kỳ duy nhất trên topbar). File này chỉ quy `range` đó về tháng chứa `range.to` và dựng
 * nhãn so sánh.
 */
import { differenceInCalendarDays, endOfMonth, format, startOfMonth } from "date-fns";

import { chuoiDauTien } from "@/lib/chuan-hoa-search-params";
import type { DateRange } from "@/lib/date-range";
import { kySoSanh } from "@/lib/trang-chu/so-sanh-ky";

export type TabTaiChinh = "tong-quan" | "loi-lo" | "tien" | "vay-no" | "chi-phi";

/** Thứ tự trái → phải trên thanh tab; tab mặc định = tab ĐẦU người xem được xem. */
export const THU_TU_TAB: readonly TabTaiChinh[] = Object.freeze(["tong-quan", "loi-lo", "tien", "vay-no", "chi-phi"]);

export type ThamSoTaiChinh = {
  tab: TabTaiChinh;
  /** Neo cần cuộn tới khi vào bằng bí danh cũ (`?tab=so-quy` ⇒ `#so-quy`). */
  neoMacDinh: "so-quy" | null;
  /** URL xin RÕ một tab người xem không được xem ⇒ trang phải `redirect /khong-co-quyen` (y trang cũ). */
  tabKhongDuQuyen: boolean;
};

/** `searchParams` thô của Next (giá trị có thể là mảng khi tham số lặp). */
export type SearchParamsTho = Record<string, string | string[] | undefined>;

function laTab(x: string | undefined): x is TabTaiChinh {
  return x !== undefined && (THU_TU_TAB as readonly string[]).includes(x);
}

/** Bí danh link cũ (4 tab trước 15/12) → tab mới + neo. Tên tab mới đi thẳng; lạ ⇒ `null`. */
function giaiTab(tho: string | undefined): { tab: TabTaiChinh; neo: "so-quy" | null } | null {
  if (tho === "dong-tien") return { tab: "tien", neo: null };
  if (tho === "so-quy") return { tab: "tien", neo: "so-quy" };
  if (tho === "so-chi-phi") return { tab: "chi-phi", neo: null };
  return laTab(tho) ? { tab: tho, neo: null } : null;
}

/**
 * Tab đang mở. Bí danh giải TRƯỚC rồi mới kiểm quyền. Thiếu/lạ ⇒ tab đầu được xem. Xin rõ tab không được xem
 * ⇒ `tabKhongDuQuyen` + `tab` rơi về tab đầu được xem (fail-closed: caller quên kiểm cờ vẫn không render
 * nhầm khối người này không được thấy). Danh sách rỗng (lỗi cổng trang) ⇒ cũng bật cờ.
 */
export function docThamSoTaiChinh(sp: SearchParamsTho, tabDuocXem: readonly TabTaiChinh[]): ThamSoTaiChinh {
  const dau = tabDuocXem[0];
  const xin = giaiTab(chuoiDauTien(sp.tab));
  if (dau === undefined) return { tab: xin?.tab ?? THU_TU_TAB[0], neoMacDinh: null, tabKhongDuQuyen: true };
  if (xin === null) return { tab: dau, neoMacDinh: null, tabKhongDuQuyen: false };
  if (!tabDuocXem.includes(xin.tab)) return { tab: dau, neoMacDinh: null, tabKhongDuQuyen: true };
  return { tab: xin.tab, neoMacDinh: xin.neo, tabKhongDuQuyen: false };
}

/**
 * Href trong trang Tài chính.
 * - Đổi sang tab KHÁC tab đang mở: chỉ giữ kỳ (`tu`+`den` đủ cặp, không thì `range`) — bỏ bộ lọc Sổ chi phí,
 *   như `hrefChuyenTabGiuKhoangNgay`. `tab` LUÔN ghi ra URL (tab mặc định khác nhau theo quyền người xem).
 * - Không đổi tab (chỉ neo / cùng tab): giữ nguyên mọi tham số.
 * `neo` ⇒ thêm `#neo`.
 */
export function hrefTaiChinh(sp: SearchParamsTho, doi: { tab?: TabTaiChinh; neo?: string }): string {
  const params = new URLSearchParams();
  const hienTai = giaiTab(chuoiDauTien(sp.tab))?.tab;
  if (doi.tab !== undefined && doi.tab !== hienTai) {
    params.set("tab", doi.tab);
    const tu = chuoiDauTien(sp.tu);
    const den = chuoiDauTien(sp.den);
    const range = chuoiDauTien(sp.range);
    if (tu && den) {
      params.set("tu", tu);
      params.set("den", den);
    } else if (range) {
      params.set("range", range);
    }
  } else {
    for (const [khoa, giaTri] of Object.entries(sp)) {
      const v = chuoiDauTien(giaTri);
      if (v !== undefined) params.set(khoa, v);
    }
    if (doi.tab !== undefined) params.set("tab", doi.tab);
  }
  const qs = params.toString();
  return `/tai-chinh${qs ? `?${qs}` : ""}${doi.neo ? `#${doi.neo}` : ""}`;
}

/** Trọn tháng dương lịch VN chứa `range.to` — kỳ của các tab theo tháng (y `page.tsx` cũ). */
export function khoangThangChua(range: DateRange): DateRange {
  return { from: startOfMonth(range.to), to: endOfMonth(range.to) };
}

function laTronThang(r: DateRange): boolean {
  return r.from.getTime() === startOfMonth(r.from).getTime() && r.to.getTime() === endOfMonth(r.from).getTime();
}

/** Kỳ chung không trọn một tháng (Hôm nay, 7 ngày, Tùy chọn…) ⇒ câu chú thích cho tab theo tháng; trọn tháng ⇒ null. */
export function chuThichKyKhongTronThang(range: DateRange): string | null {
  if (laTronThang(range)) return null;
  return `Đang xem tháng chứa ngày ${format(range.to, "dd/MM")} (kỳ đã chọn không trọn tháng)`;
}

export type KyLaiLo = {
  /** Trọn tháng đang xem — GỒM khoản đã ghi trước cho ngày chưa tới (y số Lãi/Lỗ, Excel, Báo cáo › Xu hướng). */
  tinh: DateRange;
  /** `kySoSanh(tinh, now)`: tháng đang chạy ⇒ cùng kỳ tháng trước; tháng đã qua ⇒ trọn tháng trước. */
  soSanh: DateRange;
  /** `now` nằm trong `tinh`. */
  dangChay: boolean;
  /** "Tháng 12/2026 · tạm tính, gồm khoản đã ghi trước" / "Tháng 11/2026 · đủ tháng". */
  nhanKy: string;
  /** "so cùng kỳ 1–15/11" / "so tháng 10" — dựng từ CHÍNH `soSanh`, không đoán. */
  nhanSoSanh: string;
  /** Khoảng cùng kỳ "1–15/11" khi `dangChay`; không thì null. Điền vào `TU_DIEN["so-cung-ky"]`. */
  cungKy: string | null;
};

const thangNam = (d: Date) => `${d.getMonth() + 1}/${d.getFullYear()}`;

/** "1–15/11"; cùng ngày ⇒ "1/11"; khác tháng ⇒ "28/10–05/11". */
function nhanKhoang(r: DateRange): string {
  const cungThang = format(r.from, "yyyy-MM") === format(r.to, "yyyy-MM");
  if (!cungThang) return `${format(r.from, "dd/MM")}–${format(r.to, "dd/MM")}`;
  if (differenceInCalendarDays(r.to, r.from) === 0) return `${r.from.getDate()}/${format(r.from, "MM")}`;
  return `${r.from.getDate()}–${r.to.getDate()}/${format(r.to, "MM")}`;
}

/**
 * Kỳ Lãi/Lỗ (spec §3, chủ shop chốt 15/12). `khoangThang` = trọn tháng chứa `range.to` (`khoangThangChua`) —
 * KHÔNG kẹp về hôm nay: số tháng đang chạy gồm khoản đã ghi trước. Phép so = `kySoSanh` của trang chủ.
 */
export function kyLaiLo(khoangThang: DateRange, now: Date): KyLaiLo {
  const tinh = khoangThang;
  const soSanh = kySoSanh(tinh, now);
  const dangChay = now.getTime() >= tinh.from.getTime() && now.getTime() <= tinh.to.getTime();
  const chuaToi = now.getTime() < tinh.from.getTime();
  const cungKy = dangChay ? nhanKhoang(soSanh) : null;

  const nhanKy = dangChay
    ? `Tháng ${thangNam(tinh.from)} · tạm tính, gồm khoản đã ghi trước`
    : chuaToi
      ? `Tháng ${thangNam(tinh.from)} · chưa tới`
      : `Tháng ${thangNam(tinh.from)} · đủ tháng`;
  const nhanSoSanh =
    cungKy !== null
      ? `so cùng kỳ ${cungKy}`
      : laTronThang(soSanh)
        ? `so tháng ${soSanh.from.getMonth() + 1}`
        : `so ${nhanKhoang(soSanh)}`;
  return { tinh, soSanh, dangChay, nhanKy, nhanSoSanh, cungKy };
}

/** Nhãn hai cột số của bảng Lãi/Lỗ: "Tháng 12 (tạm tính)" | "Cùng kỳ T11"; tháng đã qua: "Tháng 11" | "Tháng 10". */
export function nhanCot(ky: KyLaiLo): { hienTai: string; soSanh: string } {
  const thang = ky.tinh.from.getMonth() + 1;
  const thangSo = ky.soSanh.from.getMonth() + 1;
  return {
    hienTai: ky.dangChay ? `Tháng ${thang} (tạm tính)` : `Tháng ${thang}`,
    soSanh: !ky.dangChay && laTronThang(ky.soSanh) ? `Tháng ${thangSo}` : `Cùng kỳ T${thangSo}`,
  };
}

/**
 * Dòng phụ dưới tiêu đề trang — bản DÀI (≥768) và NGẮN (điện thoại, ≤ 40 ký tự) theo bản mẫu `phuDau()`.
 * Sổ chi phí theo NGUYÊN kỳ chung (không quy về tháng) ⇒ truyền `range`; vắng thì dùng tháng của `ky`.
 */
export function dongPhuTheoTab(
  tab: TabTaiChinh,
  ky: KyLaiLo,
  now: Date,
  range?: DateRange,
): { dai: string; ngan: string } {
  const homNay = format(now, "dd/MM/yyyy");
  const thang = ky.tinh.from.getMonth() + 1;
  const nam = ky.tinh.from.getFullYear();
  switch (tab) {
    case "tong-quan":
      return { dai: `Tình hình tiền của shop hôm nay, ${homNay}`, ngan: `Hôm nay, ${homNay}` };
    case "loi-lo": {
      const trangThai = ky.dangChay ? "tạm tính" : ky.nhanKy.split(" · ")[1];
      const so = ky.cungKy !== null ? `so ${ky.cungKy}` : ky.nhanSoSanh;
      return { dai: `${ky.nhanKy} · ${ky.nhanSoSanh}`, ngan: `T${thang}/${nam} · ${trangThai} · ${so}` };
    }
    case "tien":
      return { dai: `Tiền thật theo sổ quỹ · tháng ${thang}/${nam}`, ngan: `Theo sổ quỹ · tháng ${thang}/${nam}` };
    case "vay-no": {
      const cau = `Số tại hôm nay, ${homNay}`;
      return { dai: cau, ngan: cau };
    }
    case "chi-phi": {
      const r = range ?? ky.tinh;
      const cau = laTronThang(r)
        ? `Tháng ${thangNam(r.from)} · ${format(r.from, "dd/MM")} – ${format(r.to, "dd/MM")}`
        : `${format(r.from, "dd/MM/yyyy")} – ${format(r.to, "dd/MM/yyyy")}`;
      return { dai: cau, ngan: cau };
    }
  }
}
