/**
 * Cách xem "Từng cỡ/màu" của trang Sản phẩm: dựng dòng, lọc, xếp, cộng tổng. Hàm THUẦN, dùng chung cho màn hình (client)
 * và file Excel (server) nên file luôn đúng tập và đúng thứ tự đang xem.
 *
 * Luật:
 *  - "Dưới ngưỡng" = tồn ≤ ngưỡng hiệu lực, gồm cả mã đã hết — cùng điều kiện với khối "Sắp hết hàng" ở trang chủ
 *    (`getLowStockPreview`), hai nơi phải ra cùng một con số.
 *  - Mặc định xếp theo "còn bán được" tăng dần: hết mà vẫn đang bán (0 ngày) → ít ngày → nhiều ngày → còn hàng mà không
 *    bán → hết và không còn bán. Nhóm cuối luôn ở cuối dù đảo chiều; cùng giá trị thì mã bán nhanh hơn đứng trước.
 *  - Số liệu từng mã lấy từ `soLieuMa` (chung với ngăn kéo), không tính lại ở đây.
 */
import { cheDongMa } from "@/lib/san-pham/che-du-lieu-san-pham";
import { soLieuMa } from "@/lib/san-pham/dung-chi-tiet-san-pham";
import { DANH_MUC_CHUA_PHAN_LOAI } from "@/lib/san-pham/dung-dong-san-pham";
import type {
  ChieuXep,
  DongMa,
  DongMaChe,
  DongMaChung,
  KhoaXepMa,
  MaSanPham,
  NguCanhTinh,
  SanPhamDauVao,
  SanPhamDayDu,
  TinhTrangMa,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { soSanhCo } from "@/lib/san-pham/nhom-goi-y-nhap";
import type { ChiMucBan } from "@/lib/san-pham/tinh-chi-so-san-pham";
import { khongDau } from "@/lib/san-pham/xep-loc-san-pham";

export {
  CHIEU_XEP_MA_MAC_DINH,
  chieuMacDinhMa,
  KHOA_XEP_MA,
  KHOA_XEP_MA_MAC_DINH,
  khoaXepMaChoPhep,
  TEN_TINH_TRANG_MA,
  XEP_MA_NHAN,
} from "@/lib/san-pham/khoa-xep-ma-san-pham";

function dongChung(sp: SanPhamDauVao, m: MaSanPham, chiMuc: ChiMucBan, ctx: NguCanhTinh, kenh: string): DongMaChung {
  const s = soLieuMa(m, chiMuc, ctx, kenh);
  return {
    variantId: s.variantId,
    spId: sp.id,
    ten: sp.ten,
    danhMuc: sp.danhMuc?.trim() || DANH_MUC_CHUA_PHAN_LOAI,
    sku: s.sku,
    nhan: s.nhan,
    ton: s.ton,
    nguong: s.nguong,
    nguongHieuLuc: s.nguongHieuLuc,
    duoiNguong: s.duoiNguong,
    daBan: s.daBan,
    tocDo: s.tocDo,
    conBanDuoc: s.conBanDuoc,
    khongBan: s.khongBan,
  };
}

export const dungDongMa = (sanPham: readonly SanPhamDayDu[], chiMuc: ChiMucBan, ctx: NguCanhTinh, kenh: string): DongMa[] =>
  sanPham.flatMap((sp) => sp.ma.map((m) => ({ ...dongChung(sp, m, chiMuc, ctx, kenh), giaVon: m.giaVon, giaTriTon: m.ton * m.giaVon })));

/** Bản che: đầu vào không có giá vốn, và đầu ra vẫn đi qua `cheDongMa` (pick từng trường). */
export const dungDongMaChe = (sanPham: readonly SanPhamDauVao[], chiMuc: ChiMucBan, ctx: NguCanhTinh, kenh: string): DongMaChe[] =>
  sanPham.flatMap((sp) => sp.ma.map((m) => cheDongMa(dongChung(sp, m, chiMuc, ctx, kenh))));

export const khopTinhTrangMa = (d: Pick<DongMaChung, "ton" | "duoiNguong">, t: TinhTrangMa): boolean =>
  t === "het-hang" ? d.ton <= 0 : d.duoiNguong;

export type BoLocMa = { tinhTrang: TinhTrangMa | null; dm: string | null; q: string };

/** Lọc theo tình trạng / danh mục / ô tìm (tên sản phẩm, SKU, cỡ màu — không phân biệt dấu). */
export function locMa<T extends DongMaChung>(ds: readonly T[], bo: BoLocMa): T[] {
  const k = khongDau(bo.q.trim());
  return ds.filter((d) => {
    if (bo.tinhTrang && !khopTinhTrangMa(d, bo.tinhTrang)) return false;
    if (bo.dm !== null && d.danhMuc !== bo.dm) return false;
    return !k || khongDau(`${d.ten}\n${d.sku}\n${d.nhan}`).includes(k);
  });
}

type DongXepMa = DongMaChung & { giaVon?: number; giaTriTon?: number };

/** `cuoi` = không có số để xếp: luôn nằm sau, không theo chiều. */
function giaTriXepMa(d: DongXepMa, khoa: KhoaXepMa): { cuoi: boolean; v: number | string } {
  switch (khoa) {
    case "ten":
      return { cuoi: false, v: d.ten };
    case "ton":
      return { cuoi: false, v: d.ton };
    case "nguong":
      return { cuoi: false, v: d.nguongHieuLuc };
    case "daBan":
      return { cuoi: false, v: d.daBan };
    case "von":
      return { cuoi: !d.giaVon, v: d.giaVon ?? 0 };
    case "gt":
      return { cuoi: !d.giaVon, v: d.giaTriTon ?? 0 };
    case "con":
      if (d.ton <= 0) return { cuoi: d.conBanDuoc === null, v: 0 };
      return { cuoi: false, v: d.conBanDuoc ?? Infinity };
  }
}

const soSanh = (x: number | string, y: number | string): number =>
  typeof x === "string" ? x.localeCompare(y as string, "vi") : x < (y as number) ? -1 : x > (y as number) ? 1 : 0;

/** Xếp ổn định, không đổi mảng đầu vào. */
export function xepMa<T extends DongXepMa>(ds: readonly T[], khoa: KhoaXepMa, chieu: ChieuXep): T[] {
  return ds
    .map((d) => ({ d, g: giaTriXepMa(d, khoa) }))
    .sort((a, b) => {
      if (a.g.cuoi !== b.g.cuoi) return a.g.cuoi ? 1 : -1;
      const c = a.g.cuoi ? 0 : soSanh(a.g.v, b.g.v);
      return (
        (chieu === "tang" ? c : -c) ||
        // Xếp theo tên thì các cỡ của một sản phẩm đi theo cỡ, không theo tốc độ bán.
        (khoa === "ten" ? 0 : b.d.tocDo - a.d.tocDo) ||
        a.d.ten.localeCompare(b.d.ten, "vi") ||
        soSanhCo(a.d.nhan, b.d.nhan) ||
        (a.d.variantId < b.d.variantId ? -1 : 1)
      );
    })
    .map((x) => x.d);
}

export type TongMa = { soMa: number; ton: number; daBan: number; giaTriTon: number | null; soMaThieuGiaVonCoTon: number };

/** Tổng của tập đang lọc. Bản che (dòng không có giá vốn) ⇒ `giaTriTon = null`. */
export function tongMa(ds: readonly DongXepMa[], coQuyenGiaVon: boolean): TongMa {
  const t: TongMa = { soMa: ds.length, ton: 0, daBan: 0, giaTriTon: coQuyenGiaVon ? 0 : null, soMaThieuGiaVonCoTon: 0 };
  for (const d of ds) {
    t.ton += d.ton;
    t.daBan += d.daBan;
    if (t.giaTriTon !== null) {
      t.giaTriTon += d.giaTriTon ?? 0;
      if (d.ton > 0 && d.giaVon === 0) t.soMaThieuGiaVonCoTon += 1;
    }
  }
  return t;
}
