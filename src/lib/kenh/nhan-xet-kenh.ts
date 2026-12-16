/**
 * "Đáng chú ý" (A2) — câu viết theo LUẬT cố định, chữ NGUYÊN VĂN `nhanXet()` của `du-lieu-ban-mau-kenh.js`
 * (test golden chạy chính tệp bản mẫu). Tối đa SO_CAU_NHAN_XET_TOI_DA câu, sắp theo ưu tiên luật.
 *
 * Bản che (`nhanXetKenhChe`) chỉ chạy hai luật không cần lợi nhuận (hoàn/huỷ, phí sàn) TRÊN DỮ LIỆU CHE —
 * không tính đủ rồi lọc, nên không câu nào mang số lợi nhuận ra khỏi server.
 * Thuần: không Prisma/Next.
 */
import { chiSoChung, chiSoKenh, dongKenhRong, type ChiSoKenh, type ChiSoKenhChung } from "@/lib/kenh/chi-so-kenh";
import type { DongKenh, DongKenhCheTruong } from "@/lib/kenh/kieu-du-lieu-kenh";
import {
  NGUONG_NX_DOANH_THU_TANG,
  NGUONG_NX_HOAN_HUY,
  NGUONG_NX_LOI_NHUAN_GIAM,
  NGUONG_NX_PHI_SAN_TANG,
  SO_CAU_NHAN_XET_TOI_DA,
} from "@/lib/kenh/nguong-kenh";
import { phanTramThayDoi } from "@/lib/trang-chu/so-sanh-ky";

const TRU = "−";

/** "15,5" — một chữ số lẻ, dấu phẩy, số âm dùng "−" (U+2212); `null` ⇒ "—". Đúng `fmt.le1` bản mẫu. */
export function soMotLe(x: number | null): string {
  return x == null ? "—" : (x < 0 ? TRU : "") + Math.abs(x).toFixed(1).replace(".", ",");
}

/** "11,5%" — đúng `fmt.pt` bản mẫu (mặc định 1 lẻ). */
export function phanTramMotLe(x: number | null, soLe = 1): string {
  return x == null ? "—" : (x < 0 ? TRU : "") + Math.abs(x).toFixed(soLe).replace(".", ",") + "%";
}

export type MucNhanXet = "xau" | "luu-y" | "tot";

export type NhanXetKenh = {
  /** Chấm màu + chữ cho trình đọc màn hình: "Cần xử lý" / "Lưu ý" / "Điểm tốt". */
  muc: MucNhanXet;
  /** Câu nói về kênh nào ⇒ cả dòng link `/kenh/:id`. */
  kenhId: string;
  /** Luật dùng số lợi nhuận (1, 4) — bản che không bao giờ có. */
  canLoiNhuan: boolean;
  uuTien: 1 | 2 | 3 | 4;
  cau: string;
};

/** Thứ tự xét các kênh = thứ tự cấu hình (`sortOrder`), như `KENH` bản mẫu. */
const theoThuTu = <T extends { thuTu: number }>(ds: readonly T[]): T[] => [...ds].sort((a, b) => a.thuTu - b.thuTu);

function dongTruocCua<T extends DongKenhCheTruong>(dsTruoc: readonly T[], a: T, rong: (a: T) => T): T {
  return dsTruoc.find((x) => x.id === a.id) ?? rong(a);
}

/** Luật 2 (hoàn/huỷ cao) + luật 3 (tỉ lệ phí sàn tăng) — chỉ cần số không nhạy cảm. */
function luatKhongCanLoiNhuan(a: ChiSoKenhChung, b: ChiSoKenhChung): NhanXetKenh[] {
  const ra: NhanXetKenh[] = [];
  if (a.tiLeHoanHuy != null && a.tiLeHoanHuy >= NGUONG_NX_HOAN_HUY) {
    ra.push({
      muc: "xau", kenhId: a.id, canLoiNhuan: false, uuTien: 2,
      cau: `${a.ten}: cứ 100 đơn đặt thì ${soMotLe(a.tiLeHoanHuy)} đơn bị hoàn hoặc huỷ (cùng kỳ ${soMotLe(b.tiLeHoanHuy)}).`,
    });
  }
  if (a.tiLePhiSan != null && b.tiLePhiSan != null && a.tiLePhiSan - b.tiLePhiSan >= NGUONG_NX_PHI_SAN_TANG) {
    ra.push({
      muc: "luu-y", kenhId: a.id, canLoiNhuan: false, uuTien: 3,
      cau: `${a.ten}: phí sàn đang lấy ${soMotLe(a.tiLePhiSan)} đ trên mỗi 100 đ doanh thu, cùng kỳ là ${soMotLe(b.tiLePhiSan)} đ.`,
    });
  }
  return ra;
}

const KHOAN_LUAT_1 = [
  ["quảng cáo", "quangCao"],
  ["phí sàn", "phiSan"],
  ["giá vốn", "giaVon"],
  ["chi phí khác", "khac"],
] as const;

/** Luật 1: doanh thu tăng mà lợi nhuận giảm — nêu khoản có phần "trên mỗi 100 đ" tăng nhiều nhất. */
function luatDoanhThuTangLoiNhuanGiam(a: ChiSoKenh, b: ChiSoKenh): NhanXetKenh | null {
  const dDt = phanTramThayDoi(a.doanhThu, b.doanhThu);
  const dLn = phanTramThayDoi(a.loiNhuan, b.loiNhuan);
  if (dDt == null || dLn == null || dDt < NGUONG_NX_DOANH_THU_TANG || dLn > NGUONG_NX_LOI_NHUAN_GIAM) return null;
  const m = a.moi100;
  const m0 = b.moi100;
  if (!m || !m0) return null;
  const ung = KHOAN_LUAT_1.map(([ten, f]) => ({ ten, nay: m[f], truoc: m0[f] })).sort(
    (x, y) => y.nay - y.truoc - (x.nay - x.truoc)
  )[0];
  return {
    muc: "xau", kenhId: a.id, canLoiNhuan: true, uuTien: 1,
    cau: `${a.ten}: doanh thu tăng ${Math.round(dDt)}% nhưng lợi nhuận giảm ${Math.round(-dLn)}% — ${ung.ten} đang lấy ${soMotLe(ung.nay)} đ trên mỗi 100 đ doanh thu, cùng kỳ là ${soMotLe(ung.truoc)} đ.`,
  };
}

const sapVaCat = (ds: NhanXetKenh[]): NhanXetKenh[] =>
  ds.sort((x, y) => x.uuTien - y.uuTien).slice(0, SO_CAU_NHAN_XET_TOI_DA);

/** "Đáng chú ý" bản chủ shop: đủ 4 luật. `dsNay`/`dsTruoc` = kênh có phát sinh từng kỳ. */
export function nhanXetKenh(dsNay: readonly DongKenh[], dsTruoc: readonly DongKenh[]): NhanXetKenh[] {
  const ra: NhanXetKenh[] = [];
  const nay = theoThuTu(dsNay).map((d) => ({ a: chiSoKenh(d), b: chiSoKenh(dongTruocCua(dsTruoc, d, dongKenhRong)) }));
  for (const { a, b } of nay) {
    const l1 = luatDoanhThuTangLoiNhuanGiam(a, b);
    if (l1) ra.push(l1);
    ra.push(...luatKhongCanLoiNhuan(a, b));
  }
  // Luật 4: kênh giữ lại nhiều nhất trên mỗi 100 đ — chỉ khi kênh đó thật sự có lãi (bản mẫu không chặn số âm;
  // "giữ lại −3,0 đ … cao nhất" gắn mức "Điểm tốt" là sai nghĩa).
  const nhat = nay
    .map(({ a }) => a)
    .filter((a) => a.tiLeLoiNhuan != null && a.tiLeLoiNhuan > 0)
    .sort((x, y) => (y.tiLeLoiNhuan ?? 0) - (x.tiLeLoiNhuan ?? 0))[0];
  if (nhat) {
    ra.push({
      muc: "tot", kenhId: nhat.id, canLoiNhuan: true, uuTien: 4,
      cau: `${nhat.ten} giữ lại ${soMotLe(nhat.tiLeLoiNhuan)} đ lợi nhuận trên mỗi 100 đ doanh thu — cao nhất trong các kênh.`,
    });
  }
  return sapVaCat(ra);
}

/** Dòng 0 cho bản che — chỉ trường được phép. */
function dongCheRong(a: DongKenhCheTruong): DongKenhCheTruong {
  const { id, ten, mau, daTat, thuTu } = a;
  return { id, ten, mau, daTat, thuTu, doanhThu: 0, voucher: 0, voucherSan: 0, phiSan: 0, quangCao: 0, quangCaoSanBao: 0, tinDungTang: 0, soDon: 0, soDonHoanHuy: 0 };
}

/** "Đáng chú ý" bản che: chỉ luật 2 + 3, tính trên dữ liệu che. */
export function nhanXetKenhChe(dsNay: readonly DongKenhCheTruong[], dsTruoc: readonly DongKenhCheTruong[]): NhanXetKenh[] {
  const ra: NhanXetKenh[] = [];
  for (const d of theoThuTu(dsNay)) {
    ra.push(...luatKhongCanLoiNhuan(chiSoChung(d), chiSoChung(dongTruocCua(dsTruoc, d, dongCheRong))));
  }
  return sapVaCat(ra);
}
