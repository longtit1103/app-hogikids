/**
 * `DuLieuMotKenh` mẫu (trang `/kenh/:id`) dựng từ bộ số bản mẫu — đủ B1–B7 cho test giao diện + trang xem thử,
 * kèm ca biên. Bản che = `cheDuLieuMotKenh(chủ shop)` (đúng đường loader thật). Dữ liệu HƯ CẤU.
 * Dùng qua `tests/fixtures/kenh/du-lieu-trang-kenh-mau.ts`.
 */
import { dongKenhRong } from "@/lib/kenh/chi-so-kenh";
import { cheDuLieuMotKenh } from "@/lib/kenh/che-du-lieu-kenh";
import type {
  BangSanPhamKenh,
  DongKenh,
  DongPhiSanChiTiet,
  DongSanPhamKenh,
  DuLieuMotKenh,
  DuLieuMotKenhChe,
  HoanHuyKenh,
  KetQuaKhoi,
  ThongTinKenh,
  ThongTinKy,
} from "@/lib/kenh/kieu-du-lieu-kenh";
import { demChipSanPham, hopTopCacChip } from "@/lib/kenh/san-pham-kenh";

import { dongKenhBanMau, KENH_BAN_MAU, kenhBanMau, SAN_PHAM_BAN_MAU } from "./bo-so-ban-mau-kenh";
import { chiPhiQuangCaoMau, chuoiNgayMau, demTrangThaiMau, donMau } from "./mau-ngay-don-quang-cao-kenh";

export const ok = <T>(duLieu: T): Promise<KetQuaKhoi<T>> => Promise.resolve({ ok: true, duLieu });
export const loi = <T>(): Promise<KetQuaKhoi<T>> => Promise.resolve({ ok: false, loi: "Không đọc được khối này" });

/** Kỳ "Tháng này" của bản mẫu: 01–16/12/2026, so cùng kỳ 01–16/11. */
export function kyMau(): ThongTinKy {
  return {
    kyTinh: { tu: "2026-12-01", den: "2026-12-16" },
    kySoSanh: { tu: "2026-11-01", den: "2026-11-16" },
    nhanKySoSanh: "cùng kỳ tháng trước",
    motNgay: false,
    khoangServer: "2026-12-01..2026-12-16",
    thamSo: { range: "this_month" },
  };
}

/** Bốn kênh cấu hình của bản mẫu; Website là kênh ước phí %. */
export function thongTinKenhMau(): ThongTinKenh[] {
  return KENH_BAN_MAU.map((k, i) => ({
    id: k.id,
    ten: k.ten,
    mau: k.mau,
    dangBat: k.dangBat,
    thuTu: i + 1,
    phiUocTinhPct: k.coPhiSan ? null : k.id === "website" ? 5 : 0,
  }));
}

const KENH_CO_SAN_PHAM = ["shopee", "tiktok", "direct"] as const;

function bangSanPhamMau(kenhId: string, ky: ThongTinKy): BangSanPhamKenh {
  const kenhKhac = thongTinKenhMau()
    .filter((k) => k.id !== kenhId && (KENH_CO_SAN_PHAM as readonly string[]).includes(k.id))
    .map(({ id, ten, mau }) => ({ id, ten, mau }));
  const tatCa: DongSanPhamKenh[] = SAN_PHAM_BAN_MAU.filter((s) => (s.theoKenh[kenhId]?.sl ?? 0) > 0).map((s) => {
    const t = s.theoKenh[kenhId];
    return {
      productId: `sp-${s.sku.toLowerCase()}`,
      ten: s.ten,
      sku: s.sku,
      soLuong: t.sl,
      doanhThu: t.doanhThu,
      lai: t.lai,
      chuaCoGiaVon: false,
      oKenhKhac: kenhKhac.map((k) => {
        const o = s.theoKenh[k.id];
        return { kenhId: k.id, soLuong: o?.sl ?? 0, tiLeLai: o && o.sl > 0 && o.doanhThu > 0 ? (o.lai / o.doanhThu) * 100 : null };
      }),
    };
  });
  return {
    dong: hopTopCacChip(tatCa),
    demChip: demChipSanPham(tatCa),
    kenhKhac,
    hrefXemTatCa: `/san-pham?kenh=${kenhId}&tu=${ky.kyTinh.tu}&den=${ky.kyTinh.den}`,
  };
}

function phiSanTungKhoanMau(kenhId: string): DongPhiSanChiTiet[] {
  return kenhBanMau(kenhId).phiSanChiTiet.map((p, i) => ({
    khoa: `khoan-${i + 1}`,
    nhan: p.ten,
    nay: p.nay,
    truoc: p.truoc,
    chuThich: null,
    canhBao: false,
  }));
}

export type KenhMau = "shopee" | "tiktok" | "direct" | "website";

/** Trang một kênh bản chủ shop. `website` = kênh đang bật mà doanh thu 0 (ca biên B3/B4/B5 trống). */
export function duLieuMotKenhMau(kenhId: KenhMau): DuLieuMotKenh {
  const k = kenhBanMau(kenhId);
  const thongTin = thongTinKenhMau();
  const kenh = thongTin.find((x) => x.id === kenhId) as ThongTinKenh;
  const coPhatSinh = k.nay.doanhThu > 0 || k.nay.soDon > 0 || k.nay.quangCao > 0;
  const nay: DongKenh = coPhatSinh ? dongKenhBanMau(k, "nay") : dongKenhRong({ ...kenh, daTat: !kenh.dangBat });
  const truoc: DongKenh = coPhatSinh ? dongKenhBanMau(k, "truoc") : dongKenhRong({ ...kenh, daTat: !kenh.dangBat });
  const ky = kyMau();
  const chuoi = chuoiNgayMau(nay);
  const hoanHuy: HoanHuyKenh = {
    hoan: { soDon: k.nay.donHoan, tien: k.nay.tienHoan },
    huy: { soDon: k.nay.donHuy, tien: k.nay.tienHuy },
    khongRo: { soDon: 0, tien: 0 },
  };
  return {
    coQuyenGiaVon: true,
    ky,
    thamSo: { tab: "don-hang", q: "", trang: 1, trangThai: [], ky: ky.thamSo },
    quyenThaoTac: { suaChiPhi: true, xemCaiDat: true, xemSanPham: true },
    kenh,
    boChuyenKenh: thongTin.filter((x) => x.dangBat || x.id === kenhId),
    hoanHuy,
    phiSanTungKhoan: ok(phiSanTungKhoanMau(kenhId)),
    chiPhiQuangCao: {
      dong: chiPhiQuangCaoMau(nay, chuoi),
      danhMuc: [{ id: "ads", name: "Quảng cáo" }, { id: "shipping", name: "Vận chuyển" }],
      kenhDangBat: thongTin.filter((x) => x.dangBat).map((x) => ({ id: x.id, name: x.ten, color: x.mau })),
      mocKhoaSo: null,
      coHoSoViShopeeAds: false,
    },
    nay,
    truoc,
    chuoiNgay: ok(chuoi),
    sanPham: ok(bangSanPhamMau(kenhId, ky)),
    donHang: {
      dong: donMau(nay),
      tong: nay.soDon + nay.soDonHoanHuy,
      trang: 1,
      demTrangThai: demTrangThaiMau(nay, k.nay.donHoan, k.nay.donHuy),
    },
  };
}

export const duLieuMotKenhCheMau = (kenhId: KenhMau): DuLieuMotKenhChe => cheDuLieuMotKenh(duLieuMotKenhMau(kenhId));

/** Ca biên trang một kênh (ngoài `website` doanh thu 0 của `duLieuMotKenhMau`). */
export const CA_BIEN_MOT_KENH = {
  /** Kênh đã tắt mà vẫn có đơn trong kỳ: h1 nhãn "Đã tắt", bộ chuyển vẫn có kênh này. */
  daTat: (): DuLieuMotKenh => {
    const d = duLieuMotKenhMau("tiktok");
    return { ...d, kenh: { ...d.kenh, dangBat: false }, nay: { ...d.nay, daTat: true }, boChuyenKenh: d.boChuyenKenh };
  },
  /** Có đơn hoàn/huỷ "chưa rõ" ⇒ ô thứ tư "Chưa rõ hoàn hay huỷ". */
  coChuaRo: (): DuLieuMotKenh => {
    const d = duLieuMotKenhMau("shopee");
    const khongRo = { soDon: 3, tien: 640000 };
    return {
      ...d,
      hoanHuy: { ...d.hoanHuy, khongRo },
      nay: { ...d.nay, soDonHoanHuy: d.nay.soDonHoanHuy + khongRo.soDon },
      donHang: { ...d.donHang, demTrangThai: demTrangThaiMau(d.nay, d.hoanHuy.hoan.soDon, d.hoanHuy.huy.soDon, khongRo.soDon) },
    };
  },
  /** Kỳ so sánh không có gì ⇒ huy hiệu "mới phát sinh". */
  kyTruocBang0: (): DuLieuMotKenh => {
    const d = duLieuMotKenhMau("shopee");
    return { ...d, truoc: dongKenhRong(d.nay) };
  },
  /** Một sản phẩm chưa có giá vốn ⇒ nhãn "chưa có giá vốn", không vào chip lãi/mỏng. */
  chuaCoGiaVon: (): DuLieuMotKenh => {
    const d = duLieuMotKenhMau("shopee");
    const them: DongSanPhamKenh = {
      productId: "sp-moi-ve", ten: "Mũ len mới về", sku: "MLV-10", soLuong: 7, doanhThu: 840000, lai: 760000, chuaCoGiaVon: true,
      oKenhKhac: [{ kenhId: "tiktok", soLuong: 0, tiLeLai: null }, { kenhId: "direct", soLuong: 0, tiLeLai: null }],
    };
    return {
      ...d,
      sanPham: d.sanPham.then((k) =>
        k.ok ? { ok: true as const, duLieu: { ...k.duLieu, dong: [...k.duLieu.dong, them], demChip: { ...k.duLieu.demChip, chay: k.duLieu.demChip.chay + 1 } } } : k
      ),
    };
  },
  /** Khối stream lỗi ⇒ hộp lỗi của khối, trang vẫn hiện. */
  khoiLoi: (): DuLieuMotKenh => ({ ...duLieuMotKenhMau("shopee"), phiSanTungKhoan: loi(), chuoiNgay: loi(), sanPham: loi() }),
} as const;
