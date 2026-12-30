/**
 * Con số của trang Sản phẩm — hàm THUẦN trên dòng gộp (biến thể × kênh). Không Prisma/React/Next, không đọc
 * `pnl.ts`: "lãi trước phí sàn và voucher" ở đây là doanh thu dòng hàng − giá vốn HIỆN HÀNH, một phép tính riêng
 * của trang, không phải lợi nhuận ở Lãi/Lỗ.
 *
 * Bất biến:
 *  - Tốc độ bán / còn bán được / không-bán luôn tính trên 30–60 ngày gần nhất của MỌI kênh (kho dùng chung), không
 *    đổi theo kỳ hay kênh đang lọc; số bán (đã bán, doanh thu, lãi) mới theo kênh + kỳ.
 *  - Hàm không bao giờ ghi đè dữ liệu đầu vào; `ghiDe` chỉ để xem trước.
 *  - Nhánh không có giá vốn (`tinhChiSoBan…`) không đụng tới giá vốn nên dùng được cho bản che.
 */
import {
  TAT_CA_KENH,
  type CuaSoBan,
  type DongMaGop,
  type GhiDeGiaVon,
  type MaSanPham,
  type MaSanPhamDayDu,
  type SanPhamDauVao,
  type SanPhamDayDu,
  type SoBan,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";

/** Dòng gộp gom theo biến thể để tra nhanh. */
export type ChiMucBan = ReadonlyMap<string, readonly DongMaGop[]>;

export function lapChiMucBan(dong: readonly DongMaGop[]): ChiMucBan {
  const ra = new Map<string, DongMaGop[]>();
  for (const d of dong) {
    const ds = ra.get(d.variantId);
    if (ds) ds.push(d);
    else ra.set(d.variantId, [d]);
  }
  return ra;
}

const CUA_SO_BA_MUOI: CuaSoBan = "ngay30";

/** Tổng số bán của MỘT biến thể trong một cửa sổ, theo kênh (`TAT_CA_KENH` hoặc một `Channel.id`). */
export function congMa(chiMuc: ChiMucBan, variantId: string, kenh: string, cuaSo: CuaSoBan): SoBan {
  let soLuong = 0;
  let doanhThu = 0;
  for (const d of chiMuc.get(variantId) ?? []) {
    if (kenh !== TAT_CA_KENH && d.kenhId !== kenh) continue;
    soLuong += d[cuaSo].soLuong;
    doanhThu += d[cuaSo].doanhThu;
  }
  return { soLuong, doanhThu };
}

/** Giá vốn hiệu lực của một mã: số ghi đè xem trước nếu có, không thì giá vốn hiện hành. */
export const giaVonMa = (m: MaSanPhamDayDu, ghiDe?: GhiDeGiaVon): number =>
  ghiDe && Object.hasOwn(ghiDe, m.variantId) ? (ghiDe[m.variantId] as number) : m.giaVon;

// ─── Tồn, tốc độ, còn bán được ───────────────────────────────────────────────────────────────────────────

export const tonSanPham = (sp: SanPhamDauVao): number => sp.ma.reduce((a, m) => a + m.ton, 0);

/** Số cái bán 30 ngày gần nhất của một mã (mọi kênh). */
const soLuong30Ma = (chiMuc: ChiMucBan, variantId: string): number => congMa(chiMuc, variantId, TAT_CA_KENH, CUA_SO_BA_MUOI).soLuong;

export const tocDoBanMa = (chiMuc: ChiMucBan, variantId: string): number => soLuong30Ma(chiMuc, variantId) / 30;

/** Tốc độ bán = số cái bán 30 ngày gần nhất (mọi kênh) ÷ 30. */
export const tocDoBan = (sp: SanPhamDauVao, chiMuc: ChiMucBan): number =>
  sp.ma.reduce((a, m) => a + soLuong30Ma(chiMuc, m.variantId), 0) / 30;

/** ⌊tồn ÷ tốc độ⌋ ngày; tốc độ 0 ⇒ `null`. Tồn âm kẹp về 0 ngày (số thật vẫn nằm ở ô tồn). */
export function conBanDuoc(sp: SanPhamDauVao, chiMuc: ChiMucBan): number | null {
  const t = tocDoBan(sp, chiMuc);
  return t > 0 ? Math.max(0, Math.floor(tonSanPham(sp) / t)) : null;
}

export function conBanDuocMa(m: MaSanPham, chiMuc: ChiMucBan): number | null {
  const t = tocDoBanMa(chiMuc, m.variantId);
  return t > 0 ? Math.max(0, Math.floor(m.ton / t)) : null;
}

/** Số cái bán trong 60 ngày gần nhất (mọi kênh). */
export const ban60Ngay = (sp: SanPhamDauVao, chiMuc: ChiMucBan): number =>
  sp.ma.reduce((a, m) => a + congMa(chiMuc, m.variantId, TAT_CA_KENH, "ngay60").soLuong, 0);

/** Số ngày "không bán" hiện cho một mã: 60 nếu cả 60 ngày không có đơn, ngược lại 30. */
export const khongBanMa = (chiMuc: ChiMucBan, variantId: string): 30 | 60 =>
  congMa(chiMuc, variantId, TAT_CA_KENH, "ngay60").soLuong === 0 ? 60 : 30;

/** Còn hàng mà không bán được cái nào trong 30 ngày: 60 hoặc 30; ca khác `null`. */
export function khongBanSanPham(sp: SanPhamDauVao, chiMuc: ChiMucBan): 30 | 60 | null {
  if (tonSanPham(sp) <= 0 || conBanDuoc(sp, chiMuc) !== null) return null;
  return ban60Ngay(sp, chiMuc) === 0 ? 60 : 30;
}

/** Ngày bán đầu tiên của sản phẩm trong 60 ngày (`yyyy-MM-dd`); `null` = chưa bán. */
export function ngayBanDauSanPham(sp: SanPhamDauVao, chiMuc: ChiMucBan): string | null {
  let dau: string | null = null;
  for (const m of sp.ma) {
    for (const d of chiMuc.get(m.variantId) ?? []) {
      if (d.ngayBanDau !== null && d.ngay60.soLuong > 0 && (dau === null || d.ngayBanDau < dau)) dau = d.ngayBanDau;
    }
  }
  return dau;
}

// ─── Số bán + lãi ────────────────────────────────────────────────────────────────────────────────────────

/** Đã bán + doanh thu của một sản phẩm — không cần giá vốn nên dùng được cho bản che. */
export function tinhChiSoBan(sp: SanPhamDauVao, chiMuc: ChiMucBan, kenh: string, cuaSo: CuaSoBan): SoBan {
  let soLuong = 0;
  let doanhThu = 0;
  for (const m of sp.ma) {
    const c = congMa(chiMuc, m.variantId, kenh, cuaSo);
    soLuong += c.soLuong;
    doanhThu += c.doanhThu;
  }
  return { soLuong, doanhThu };
}

export type ChiSoSanPham = {
  daBan: number;
  doanhThu: number;
  giaVonKy: number;
  lai: number;
  bien: number | null;
  laiChuaDu: boolean;
};

/**
 * Đã bán · doanh thu · giá vốn kỳ · lãi · biên của MỘT sản phẩm. `lai = doanhThu − Σ(số lượng × giá vốn hiện hành)`,
 * `bien = lai ÷ doanhThu` (doanh thu 0 ⇒ `null`), `laiChuaDu` = có mã ĐÃ bán trong kỳ mà giá vốn 0.
 */
export function tinhChiSoSanPham(sp: SanPhamDayDu, chiMuc: ChiMucBan, kenh: string, cuaSo: CuaSoBan, ghiDe?: GhiDeGiaVon): ChiSoSanPham {
  let daBan = 0;
  let doanhThu = 0;
  let giaVonKy = 0;
  let laiChuaDu = false;
  for (const m of sp.ma) {
    const c = congMa(chiMuc, m.variantId, kenh, cuaSo);
    const gv = giaVonMa(m, ghiDe);
    daBan += c.soLuong;
    doanhThu += c.doanhThu;
    giaVonKy += c.soLuong * gv;
    if (c.soLuong > 0 && gv === 0) laiChuaDu = true;
  }
  const lai = doanhThu - giaVonKy;
  return { daBan, doanhThu, giaVonKy, lai, bien: doanhThu > 0 ? lai / doanhThu : null, laiChuaDu };
}

/** Một mã: đã bán, doanh thu, giá vốn kỳ, lãi, cờ chưa đủ giá vốn. */
export function tinhChiSoMa(m: MaSanPhamDayDu, chiMuc: ChiMucBan, kenh: string, cuaSo: CuaSoBan, ghiDe?: GhiDeGiaVon) {
  const c = congMa(chiMuc, m.variantId, kenh, cuaSo);
  const gv = giaVonMa(m, ghiDe);
  return { daBan: c.soLuong, doanhThu: c.doanhThu, giaVonKy: c.soLuong * gv, lai: c.doanhThu - c.soLuong * gv, laiChuaDu: c.soLuong > 0 && gv === 0 };
}

/** Giá trị tồn theo vốn = Σ tồn × giá vốn (mã chưa có giá vốn cộng 0). */
export const giaTriTonSanPham = (sp: SanPhamDayDu, ghiDe?: GhiDeGiaVon): number => sp.ma.reduce((a, m) => a + m.ton * giaVonMa(m, ghiDe), 0);

// ─── Xem trước khi lưu giá vốn ───────────────────────────────────────────────────────────────────────────

export type LaiDoiKhiLuu = { laiHienHanh: number; laiSauKhiLuu: number; chenh: number; chuaDuHienHanh: boolean; chuaDuSauKhiLuu: boolean };

/**
 * "Lãi kỳ này sẽ đổi từ A thành B" của thanh chưa lưu ở ngăn kéo — chỉ tính, KHÔNG ghi gì, không đổi đầu vào. `ghiDe`
 * chỉ gồm mã có đổi thật; ô để trống không vào `ghiDe` (giữ số cũ).
 */
export function layLaiDoiKhiLuuGiaVon(sp: SanPhamDayDu, chiMuc: ChiMucBan, kenh: string, ghiDe: GhiDeGiaVon): LaiDoiKhiLuu {
  const truoc = tinhChiSoSanPham(sp, chiMuc, kenh, "nay");
  const sau = tinhChiSoSanPham(sp, chiMuc, kenh, "nay", ghiDe);
  return { laiHienHanh: truoc.lai, laiSauKhiLuu: sau.lai, chenh: sau.lai - truoc.lai, chuaDuHienHanh: truoc.laiChuaDu, chuaDuSauKhiLuu: sau.laiChuaDu };
}

/** Số mã đang CÓ giá vốn mà ô đã gõ 0 ("N mã sẽ thành chưa có giá vốn"); mã vốn đang 0 mà gõ 0 không tính. */
export const demMaSeThanhChuaCoGiaVon = (ghiDe: GhiDeGiaVon, ma: readonly MaSanPhamDayDu[]): number =>
  ma.filter((m) => Object.hasOwn(ghiDe, m.variantId) && ghiDe[m.variantId] === 0 && m.giaVon > 0).length;

// ─── Gợi ý lượng hàng ────────────────────────────────────────────────────────────────────────────────────

export type GoiYNhap = { tong: number; dong: { variantId: string; sku: string; nhan: string; ton: number; canThem: number }[] };

/** Số cái cần thêm để đủ bán 30 ngày theo tốc độ hiện tại. Chỉ là gợi ý — việc nhập hàng nằm ở Pancake. */
export function goiYNhap(sp: SanPhamDauVao, chiMuc: ChiMucBan): GoiYNhap {
  const dong = sp.ma.map((m) => ({
    variantId: m.variantId,
    sku: m.sku,
    nhan: m.nhan,
    ton: m.ton,
    // Lấy thẳng số bán 30 ngày: đi vòng "÷ 30 × 30" lệch dấu phẩy động (31 thành 31,000…04) rồi làm tròn lên là dư 1 cái.
    canThem: Math.max(0, soLuong30Ma(chiMuc, m.variantId) - m.ton),
  }));
  return { tong: dong.reduce((a, d) => a + d.canThem, 0), dong };
}
