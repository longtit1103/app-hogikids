/**
 * Chênh điểm, huy hiệu điểm, ô chi phí A4 và màu chữ trên đoạn màu của trang Kênh — chép luật bản mẫu
 * (`ban-mau-kenh.html`: `hhDiem`, `veHangCP`, `chuTren`; `ban-mau-kenh-chi-tiet.html`: `khacDiem`, `diemHH`).
 * Thuần: không Prisma/Next.
 */
import { lam1, type Moi100 } from "@/lib/kenh/chi-so-kenh";
import { NGUONG_DIEM_KHONG_DOI, NGUONG_O_TANG_MANH } from "@/lib/kenh/nguong-kenh";
import type { KhoaTuDienKenh } from "@/lib/tai-chinh/tu-dien-thuat-ngu";

/**
 * Chênh theo ĐIỂM giữa hai tỉ lệ. `lamTron = false`: trên số thô (A3, A4). `lamTron = true`: trên số đã làm tròn
 * 1 lẻ rồi làm tròn kết quả — đúng `khacDiem` B3/B4 (khớp số đang hiển thị). Thiếu một bên ⇒ `null`.
 */
export function chenhDiem(nay: number | null, truoc: number | null, lamTron: boolean): number | null {
  if (nay == null || truoc == null) return null;
  return lamTron ? Math.round((lam1(nay) - lam1(truoc)) * 10) / 10 : nay - truoc;
}

export type Tone = "tot" | "xau" | "trung";

/**
 * "▲ 1,0 điểm" / "▼ 0,6 điểm". |d| < NGUONG_DIEM_KHONG_DOI hoặc thiếu ⇒ `null` (UI in "không đổi"/"—" tuỳ khối).
 * `tangLaXau`: true = chi phí (tăng đỏ), false = lợi nhuận (tăng xanh), null = trung tính (voucher sàn).
 * Ngưỡng HIỆN riêng từng khối (A4/B3 chỉ hiện khi ≥ NGUONG_DIEM_HIEN_HUY_HIEU) do giao diện xét.
 */
export function huyHieuDiem(d: number | null, tangLaXau: boolean | null): { chu: string; tone: Tone } | null {
  if (d == null || Math.abs(d) < NGUONG_DIEM_KHONG_DOI) return null;
  const tone: Tone = tangLaXau === null ? "trung" : d > 0 === tangLaXau ? "xau" : "tot";
  return { chu: `${d > 0 ? "▲" : "▼"} ${Math.abs(d).toFixed(1).replace(".", ",")} điểm`, tone };
}

// ─── Chi phí từng kênh (A4) ──────────────────────────────────────────────────────────────────────────────

export type KhoaCotChiPhi = "giaVon" | "phiSan" | "quangCao" | "khac" | "voucher" | "voucherSan";

/** Cột A4 chủ shop theo thứ tự (cột "Tổng chi phí" vẽ riêng ngay sau `khac`). */
export const COT_CHI_PHI: readonly KhoaCotChiPhi[] = ["giaVon", "phiSan", "quangCao", "khac", "voucher", "voucherSan"];
/** Cột A4 bản che (spec §2): Phí sàn · Quảng cáo · Voucher shop chịu · Voucher sàn hỗ trợ. */
export const COT_CHI_PHI_CHE: readonly KhoaCotChiPhi[] = ["phiSan", "quangCao", "voucher", "voucherSan"];

/** Tỉ lệ một ô A4: hai cột voucher chia GIÁ BÁN trước voucher, còn lại chia doanh thu. Mẫu số ≤ 0 ⇒ `null`. */
export function tiLeCotChiPhi(
  khoa: KhoaCotChiPhi | "tong",
  soTien: number,
  x: { doanhThu: number; voucher: number }
): number | null {
  const mau = khoa === "voucher" || khoa === "voucherSan" ? x.doanhThu + x.voucher : x.doanhThu;
  return mau > 0 ? (soTien / mau) * 100 : null;
}

/**
 * Ô có tỉ lệ TĂNG mạnh nhất so cùng kỳ (≥ NGUONG_O_TANG_MANH điểm) trong MỘT hàng kênh ⇒ tô nền đỏ nhạt.
 * Không xét "Tổng chi phí", không xét voucher sàn (không phải chi phí). Hàng "Tổng các kênh" không gọi hàm này.
 * Bằng nhau ⇒ ô đứng trước thắng (thứ tự cột).
 */
export function oTangManhNhat(
  cacO: readonly { khoa: KhoaCotChiPhi | "tong"; tiLeNay: number | null; tiLeTruoc: number | null }[]
): KhoaCotChiPhi | null {
  let manh: KhoaCotChiPhi | null = null;
  let max = NGUONG_O_TANG_MANH - 1e-9;
  for (const o of cacO) {
    if (o.khoa === "tong" || o.khoa === "voucherSan") continue;
    const d = (o.tiLeNay ?? 0) - (o.tiLeTruoc ?? 0);
    if (d > max) {
      max = d;
      manh = o.khoa;
    }
  }
  return manh;
}

// ─── Năm phần "mỗi 100 đ" ────────────────────────────────────────────────────────────────────────────────

/**
 * Màu + nhãn + khoá "?" của 5 phần thanh "mỗi 100 đ" (A3), chú giải, cột A4 và thác B3 — chép `DL.PHAN_100` bản
 * mẫu (khoá từ điển đã đổi theo `TU_DIEN_KENH`). Thứ tự là thứ tự vẽ.
 */
export const PHAN_100 = [
  { khoa: "giaVon", nhan: "Giá vốn", mau: "#8c8c8c", tuDien: "kenh-gia-von" },
  { khoa: "phiSan", nhan: "Phí sàn", mau: "#cc785c", tuDien: "kenh-phi-san" },
  { khoa: "quangCao", nhan: "Quảng cáo", mau: "#2c6ecb", tuDien: "kenh-quang-cao" },
  { khoa: "khac", nhan: "Chi phí khác", mau: "#b98900", tuDien: "chi-phi-khac" },
  { khoa: "conLai", nhan: "Còn lại (lợi nhuận)", mau: "#29845a", tuDien: "loi-nhuan-kenh" },
] as const satisfies readonly { khoa: keyof Moi100; nhan: string; mau: string; tuDien: KhoaTuDienKenh }[];

// ─── Màu chữ trên đoạn màu ───────────────────────────────────────────────────────────────────────────────

const CHU_DAM = "#141413";

function doSang(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/** Chữ trắng hay đen đậm trên nền `#rrggbb` — bên nào tương phản cao hơn (bản mẫu `chuTren`, đạt AA với bảng màu kênh). */
export function chuTren(mauNen: string): "#fff" | "#141413" {
  const l = doSang(mauNen);
  return 1.05 / (l + 0.05) >= (l + 0.05) / (doSang(CHU_DAM) + 0.05) ? "#fff" : CHU_DAM;
}
