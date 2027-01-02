/**
 * BẢN CHE trang Kênh cho người thiếu `gia-von-loi-nhuan:xem` (spec §2): dựng ĐỐI TƯỢNG MỚI chỉ gồm trường được
 * phép — pick từng trường, KHÔNG spread rồi xoá — nên thêm trường mới vào kiểu chủ shop thì mặc định không lọt.
 * Nhãn `DaChe` chỉ gắn ở đây (cùng khuôn `src/lib/reports/pnl-che.ts`).
 *
 * Hàm nhận kiểu "nguồn" tối thiểu (`*CheTruong`): truyền được dữ liệu chủ shop (thừa trường — bị bỏ) lẫn dữ liệu
 * loader dựng riêng cho vai che (không có cầu nối, lãi đơn, giá vốn sản phẩm — những thứ KHÔNG được tính cho vai
 * này). Không lộ thêm số nào so với bản che `/kenh` trước 16/12.
 * Thuần: không Prisma/Next.
 */
import { dongKenhRong } from "@/lib/kenh/chi-so-kenh";
import type {
  BangSanPhamKenhChe,
  ChuoiNgayKenhChe,
  DemTrangThaiDon,
  DiemNgayKenhChe,
  DiemNgayKenhCheTruong,
  DongKenh,
  DongKenhChe,
  DongKenhCheTruong,
  DongPhiSanChiTiet,
  DongSanPhamKenhChe,
  DongSanPhamKenhCheTruong,
  DuLieuMotKenhChe,
  DuLieuSoKenhChe,
  HoanHuyKenh,
  KetQuaKhoi,
  QuyenThaoTacKenh,
  TabChiPhiQuangCao,
  ThamSoMotKenh,
  ThamSoSoKenh,
  ThongTinKenh,
  ThongTinKy,
} from "@/lib/kenh/kieu-du-lieu-kenh";
import { sanPhamTheoChip } from "@/lib/kenh/san-pham-kenh";
import type { OrderListRow } from "@/lib/queries/orders";
import type { DaChe } from "@/lib/reports/pnl-che";

// ─── Dòng ────────────────────────────────────────────────────────────────────────────────────────────────

export function cheDongKenh(d: DongKenhCheTruong): DongKenhChe {
  const che: DongKenhCheTruong = {
    id: d.id,
    ten: d.ten,
    mau: d.mau,
    daTat: d.daTat,
    thuTu: d.thuTu,
    doanhThu: d.doanhThu,
    voucher: d.voucher,
    voucherSan: d.voucherSan,
    phiSan: d.phiSan,
    quangCao: d.quangCao,
    quangCaoSanBao: d.quangCaoSanBao,
    tinDungTang: d.tinDungTang,
    soDon: d.soDon,
    soDonHoanHuy: d.soDonHoanHuy,
  };
  return che as DongKenhChe;
}

/** Dòng kỳ so sánh của `dongNay` (thiếu ⇒ dòng 0) — giữ đúng loại bản che / chủ shop của danh sách. */
export function timDongTruoc(dsTruoc: readonly DongKenh[], dongNay: DongKenh): DongKenh;
export function timDongTruoc(dsTruoc: readonly DongKenhChe[], dongNay: DongKenhChe): DongKenhChe;
export function timDongTruoc(dsTruoc: readonly DongKenhCheTruong[], dongNay: DongKenhCheTruong): DongKenhCheTruong {
  const co = dsTruoc.find((x) => x.id === dongNay.id);
  if (co) return co;
  const rong = dongKenhRong(dongNay);
  return "loiNhuan" in dongNay ? rong : cheDongKenh(rong);
}

export function cheDiemNgay(p: DiemNgayKenhCheTruong): DiemNgayKenhChe {
  const che: DiemNgayKenhCheTruong = { ngay: p.ngay, doanhThu: p.doanhThu, quangCao: p.quangCao, tinDungTang: p.tinDungTang, soDon: p.soDon };
  return che as DiemNgayKenhChe;
}

type ChuoiNgayNguon = { kenhId: string; ten: string; mau: string; diem: readonly DiemNgayKenhCheTruong[] };

export function cheChuoiNgayKenh(c: ChuoiNgayNguon): ChuoiNgayKenhChe {
  return { kenhId: c.kenhId, ten: c.ten, mau: c.mau, diem: c.diem.map(cheDiemNgay) };
}

export function cheSanPham(r: DongSanPhamKenhCheTruong): DongSanPhamKenhChe {
  const che: DongSanPhamKenhCheTruong = { productId: r.productId, ten: r.ten, sku: r.sku, soLuong: r.soLuong, doanhThu: r.doanhThu };
  return che as DongSanPhamKenhChe;
}

/** Hàng tab Đơn hàng bản che: đúng các trường `OrderListRow` (bỏ "Lãi trước quảng cáo" nếu nguồn có). */
export function cheDongDon(r: OrderListRow): OrderListRow {
  return {
    id: r.id,
    code: r.code,
    maSan: r.maSan,
    orderedAt: r.orderedAt,
    statusChangedAt: r.statusChangedAt,
    channelId: r.channelId,
    channelName: r.channelName,
    channelColor: r.channelColor,
    customerName: r.customerName,
    itemCount: r.itemCount,
    itemsTotal: r.itemsTotal,
    platformFeeEst: r.platformFeeEst,
    returnedFee: r.returnedFee,
    discount: r.discount,
    status: r.status,
    hoanMotPhan: r.hoanMotPhan,
  };
}

// ─── Mảnh không nhạy cảm — vẫn dựng mới để trường lạ thêm sau này không tự lọt ───────────────────────────

const chepKy = (k: ThongTinKy): ThongTinKy => ({
  kyTinh: { tu: k.kyTinh.tu, den: k.kyTinh.den },
  kySoSanh: { tu: k.kySoSanh.tu, den: k.kySoSanh.den },
  nhanKySoSanh: k.nhanKySoSanh,
  motNgay: k.motNgay,
  khoangServer: k.khoangServer,
  thamSo: { ...pickKy(k.thamSo) },
  nhanKy: k.nhanKy ?? null,
});
const pickKy = (t: ThamSoMotKenh["ky"]): ThamSoMotKenh["ky"] => {
  if (t.tu && t.den) return { tu: t.tu, den: t.den };
  return t.range ? { range: t.range } : {};
};
const chepKenh = (k: ThongTinKenh): ThongTinKenh => ({
  id: k.id, ten: k.ten, mau: k.mau, dangBat: k.dangBat, thuTu: k.thuTu, phiUocTinhPct: k.phiUocTinhPct,
});
const chepQuyen = (q: QuyenThaoTacKenh): QuyenThaoTacKenh => ({ suaChiPhi: q.suaChiPhi, xemCaiDat: q.xemCaiDat, xemSanPham: q.xemSanPham });
const chepHoanHuy = (h: HoanHuyKenh): HoanHuyKenh => ({
  hoan: { soDon: h.hoan.soDon, tien: h.hoan.tien },
  huy: { soDon: h.huy.soDon, tien: h.huy.tien },
  khongRo: { soDon: h.khongRo.soDon, tien: h.khongRo.tien },
});
const chepPhiSan = (d: DongPhiSanChiTiet): DongPhiSanChiTiet => ({
  khoa: d.khoa, nhan: d.nhan, nay: d.nay, truoc: d.truoc, chuThich: d.chuThich, canhBao: d.canhBao,
});
const chepDem = (d: DemTrangThaiDon): DemTrangThaiDon => ({ tatCa: d.tatCa, theoTrangThai: { ...d.theoTrangThai } });

/** Đổi dữ liệu của một khối stream, giữ nguyên trạng thái lỗi. */
function doiKhoi<A, B>(p: Promise<KetQuaKhoi<A>>, doi: (a: A) => B): Promise<KetQuaKhoi<B>> {
  return p.then((k) => (k.ok ? { ok: true as const, duLieu: doi(k.duLieu) } : { ok: false as const, loi: k.loi }));
}

// ─── Trang so các kênh ───────────────────────────────────────────────────────────────────────────────────

/** Nguồn tối thiểu cho bản che `/kenh` — KHÔNG có cầu nối (vai che không được tính khối đó). */
export type NguonCheSoKenh = {
  ky: ThongTinKy;
  thamSo: ThamSoSoKenh;
  quyenThaoTac: QuyenThaoTacKenh;
  coKenhDangBat: boolean;
  kenhNay: readonly DongKenhCheTruong[];
  kenhTruoc: readonly DongKenhCheTruong[];
  kenhChuaPhatSinh: readonly ThongTinKenh[];
  chuoiNgay: Promise<KetQuaKhoi<readonly ChuoiNgayNguon[]>>;
};

export function cheDuLieuSoKenh(n: NguonCheSoKenh): DuLieuSoKenhChe {
  const che: Omit<DuLieuSoKenhChe, keyof DaChe> = {
    coQuyenGiaVon: false,
    ky: chepKy(n.ky),
    // Người không xem lợi nhuận: "xếp theo lợi nhuận" (mặc định / link cũ) ⇒ doanh thu (spec §1).
    thamSo: { xep: n.thamSo.xep === "loi-nhuan" ? "doanh-thu" : n.thamSo.xep, ky: pickKy(n.thamSo.ky) },
    quyenThaoTac: chepQuyen(n.quyenThaoTac),
    coKenhDangBat: n.coKenhDangBat,
    kenhNay: n.kenhNay.map(cheDongKenh),
    kenhTruoc: n.kenhTruoc.map(cheDongKenh),
    kenhChuaPhatSinh: n.kenhChuaPhatSinh.map(chepKenh),
    chuoiNgay: doiKhoi(n.chuoiNgay, (ds) => ds.map(cheChuoiNgayKenh)),
  };
  return che as DuLieuSoKenhChe;
}

// ─── Trang một kênh ──────────────────────────────────────────────────────────────────────────────────────

/** Nguồn tối thiểu cho bản che `/kenh/:id` — không lãi đơn, không giá vốn sản phẩm. */
export type NguonCheMotKenh = {
  ky: ThongTinKy;
  thamSo: ThamSoMotKenh;
  quyenThaoTac: QuyenThaoTacKenh;
  kenh: ThongTinKenh;
  boChuyenKenh: readonly ThongTinKenh[];
  hoanHuy: HoanHuyKenh;
  phiSanTungKhoan: Promise<KetQuaKhoi<readonly DongPhiSanChiTiet[]>>;
  chiPhiQuangCao: TabChiPhiQuangCao;
  nay: DongKenhCheTruong;
  truoc: DongKenhCheTruong;
  chuoiNgay: Promise<KetQuaKhoi<readonly DiemNgayKenhCheTruong[]>>;
  sanPham: Promise<KetQuaKhoi<{ dong: readonly DongSanPhamKenhCheTruong[]; demChip: { chay: number }; hrefXemTatCa: string | null }>>;
  donHang: { dong: readonly OrderListRow[]; tong: number; trang: number; demTrangThai: DemTrangThaiDon };
};

export function cheDuLieuMotKenh(n: NguonCheMotKenh): DuLieuMotKenhChe {
  const che: Omit<DuLieuMotKenhChe, keyof DaChe> = {
    coQuyenGiaVon: false,
    ky: chepKy(n.ky),
    thamSo: { tab: n.thamSo.tab, q: n.thamSo.q, trang: n.thamSo.trang, trangThai: [...n.thamSo.trangThai], ky: pickKy(n.thamSo.ky) },
    quyenThaoTac: chepQuyen(n.quyenThaoTac),
    kenh: chepKenh(n.kenh),
    boChuyenKenh: n.boChuyenKenh.map(chepKenh),
    hoanHuy: chepHoanHuy(n.hoanHuy),
    phiSanTungKhoan: doiKhoi(n.phiSanTungKhoan, (ds) => ds.map(chepPhiSan)),
    // Chi phí quảng cáo: cùng dòng Sổ chi phí như bản che hôm nay (quảng cáo là số được xem).
    chiPhiQuangCao: { dong: [...n.chiPhiQuangCao.dong], danhMuc: [...n.chiPhiQuangCao.danhMuc], kenhDangBat: [...n.chiPhiQuangCao.kenhDangBat], mocKhoaSo: n.chiPhiQuangCao.mocKhoaSo, coHoSoViShopeeAds: n.chiPhiQuangCao.coHoSoViShopeeAds },
    nay: cheDongKenh(n.nay),
    truoc: cheDongKenh(n.truoc),
    chuoiNgay: doiKhoi(n.chuoiNgay, (ds) => ds.map(cheDiemNgay)),
    sanPham: doiKhoi(
      n.sanPham,
      (b): BangSanPhamKenhChe => ({
        dong: sanPhamTheoChip(b.dong, "chay").map(cheSanPham),
        demChip: { chay: b.demChip.chay },
        hrefXemTatCa: b.hrefXemTatCa,
      })
    ),
    donHang: { dong: n.donHang.dong.map(cheDongDon), tong: n.donHang.tong, trang: n.donHang.trang, demTrangThai: chepDem(n.donHang.demTrangThai) },
  };
  return che as DuLieuMotKenhChe;
}
