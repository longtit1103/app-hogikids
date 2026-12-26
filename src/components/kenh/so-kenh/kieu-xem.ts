/**
 * Kiểu + hàm nhỏ giúp một bộ component phục vụ CẢ bản chủ shop lẫn bản che (người thiếu quyền giá vốn/lợi nhuận).
 * Bản che nhận đối tượng không có trường giá vốn/lợi nhuận (do server dựng) nên `"loiNhuan" in x` là phép phân
 * biệt đủ — không cần cờ phụ chảy xuống từng ô.
 */
import {
  chiSoChung,
  chiSoKenh,
  tongCacKenh,
  sapXepKenh,
  tongCacKenhChe,
  type ChiSoKenh,
  type ChiSoKenhChung,
} from "@/lib/kenh/chi-so-kenh";
import type { DongKenh, DongKenhCheTruong, ThuTuXep } from "@/lib/kenh/kieu-du-lieu-kenh";

export type DongHienThi = DongKenhCheTruong | DongKenh;
export type ChiSoHienThi = ChiSoKenhChung | ChiSoKenh;

export const laChiSoDay = (c: ChiSoHienThi): c is ChiSoKenh => "loiNhuan" in c;
export const laDongDay = (d: DongHienThi): d is DongKenh => "loiNhuan" in d;

export function chiSoHienThi(d: DongHienThi): ChiSoHienThi {
  return laDongDay(d) ? chiSoKenh(d) : chiSoChung(d);
}

/** Tổng các kênh theo đúng loại dữ liệu (bản che không có giá vốn/lợi nhuận để cộng). */
export function tongHienThi(ds: readonly DongHienThi[], che: boolean): ChiSoHienThi {
  return che ? tongCacKenhChe(ds) : tongCacKenh(ds as readonly DongKenh[]);
}

/** Dòng kỳ so sánh của một kênh; kênh không phát sinh ở kỳ so sánh ⇒ chỉ số 0 (không NaN: tỉ lệ → null). */
export function chiSoTruocCua(dsTruoc: readonly DongHienThi[], d: DongHienThi): ChiSoHienThi {
  const co = dsTruoc.find((x) => x.id === d.id);
  if (co) return chiSoHienThi(co);
  const khong: DongKenhCheTruong = {
    id: d.id, ten: d.ten, mau: d.mau, daTat: d.daTat, thuTu: d.thuTu,
    doanhThu: 0, voucher: 0, voucherSan: 0, phiSan: 0, quangCao: 0, quangCaoSanBao: 0, tinDungTang: 0, soDon: 0, soDonHoanHuy: 0,
  };
  return laDongDay(d)
    ? chiSoKenh({ ...khong, giaVon: 0, chiPhiKhac: 0, phiDonHoan: 0, loiNhuan: 0, chiPhiKhacChiTiet: [] })
    : chiSoChung(khong);
}

/** Sắp xếp giảm dần theo `xep`, hoà theo `sortOrder` — bản che không có "loi-nhuan" (loader đã đổi sang doanh thu). */
export function sapXepHienThi(ds: readonly DongHienThi[], xep: ThuTuXep, che: boolean): DongHienThi[] {
  if (che) return sapXepKenh(ds as readonly DongKenhCheTruong[], xep === "loi-nhuan" ? "doanh-thu" : xep);
  return sapXepKenh(ds as readonly DongKenh[], xep);
}
