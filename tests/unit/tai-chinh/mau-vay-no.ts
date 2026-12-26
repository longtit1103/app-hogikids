/**
 * Dữ liệu mẫu tab Vay & nợ — khớp bộ số bản mẫu: hôm nay 15/12/2026; VPBank kỳ hạn 120tr (kỳ 9 chờ duyệt,
 * lãi 1.084.932 + gốc 5.000.000), BIDV trả gốc cuối kỳ 80tr (lãi cố định 650.000 + tiền gửi 1.000.000/kỳ),
 * thấu chi TCB dư nợ 0, hai thẻ (Techcom, MB), hai phiếu nợ NCC, một sổ tiết kiệm ACB 50tr.
 */
import type { PhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import { conNoPhieu, nhanTrangThaiPhieu } from "@/lib/no-phai-tra/con-no-phieu";
import type { TheKemTrangThai } from "@/lib/no-phai-tra/the-tin-dung-queries";
import type { KhoanVayRow } from "@/lib/so-quy/khoan-vay-queries";
import type { DuLieuVayNo } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { SoTietKiemRow } from "@/lib/tiet-kiem/so-tiet-kiem-queries";

export const HOM_NAY = new Date("2026-12-15T10:00:00+07:00");
export const vn = (ngay: string) => new Date(`${ngay}T00:00:00+07:00`);

/** Khoản vay nền: VPBank kỳ hạn 32 kỳ, đã duyệt tới 15/11, chưa có kỳ chờ. Ghi đè từng trường khi cần. */
export function khoanVay(over: Partial<KhoanVayRow> = {}): KhoanVayRow {
  return {
    id: "vp",
    kind: "TERM",
    name: "Vay VPBank mở rộng kho",
    lender: "VPBank",
    duNoMoSo: 120_000_000,
    startDate: vn("2026-03-15"),
    annualRateBp: 1100,
    termMonths: 32,
    firstDueDate: vn("2026-04-15"),
    lastDueHandled: vn("2026-11-15"),
    closedAt: null,
    note: "",
    laiCoDinhMoiKy: null,
    tienGuiBatBuocMoiKy: 0,
    laiNhapGoc: false,
    giaiNgan: 0,
    giaiNganNgay: null,
    traGoc: [],
    nhapGoc: [],
    duNo: 120_000_000,
    laiTamTinh: null,
    kyCho: null,
    coTraGoc: false,
    tienGuiDangGiu: 0,
    coDongTienGui: false,
    ngayTatToanSomNhat: vn("2026-03-15"),
    ...over,
  };
}

/** Kỳ 9 của VPBank đang chờ duyệt (15/11 → 15/12). */
export const KY_CHO_VPBANK = {
  ky: 9,
  tuNgay: vn("2026-11-15"),
  denNgay: vn("2026-12-15"),
  soNgay: 30,
  duNoDauKy: 120_000_000,
  lai: 1_084_932,
  goc: 5_000_000,
  tienGui: 0,
};

export const vpbank = (over: Partial<KhoanVayRow> = {}) => khoanVay({ kyCho: KY_CHO_VPBANK, ...over });

/** BIDV trả gốc cuối kỳ: 12 kỳ từ 05/07/2026, đã đóng dấu tới 05/12; kỳ tới 05/01/2027 = 650.000 + 1.000.000. */
export const bidv = (over: Partial<KhoanVayRow> = {}) =>
  khoanVay({
    id: "bidv",
    kind: "BULLET",
    name: "Vay BIDV trả gốc cuối kỳ",
    lender: "BIDV",
    duNoMoSo: 80_000_000,
    duNo: 80_000_000,
    startDate: vn("2026-06-05"),
    annualRateBp: 0,
    termMonths: 12,
    firstDueDate: vn("2026-07-05"),
    lastDueHandled: vn("2026-12-05"),
    laiCoDinhMoiKy: 650_000,
    tienGuiBatBuocMoiKy: 1_000_000,
    tienGuiDangGiu: 6_000_000,
    coDongTienGui: true,
    ...over,
  });

export const thauChi = (over: Partial<KhoanVayRow> = {}) =>
  khoanVay({
    id: "tc",
    kind: "OVERDRAFT",
    name: "Thấu chi Techcombank",
    lender: "TCB",
    duNoMoSo: 0,
    duNo: 0,
    annualRateBp: 1300,
    termMonths: null,
    firstDueDate: null,
    lastDueHandled: null,
    ...over,
  });

export function theTinDung(over: Partial<TheKemTrangThai> = {}): TheKemTrangThai {
  return {
    id: "mb",
    ten: "MB Visa",
    nganHang: "MB",
    ngayChotSaoKe: 5,
    ngayHanTra: 20,
    closedAt: null,
    note: "",
    duNo: 12_450_000,
    phaiTra: {
      nghiaVuKy: 24_000_000,
      phanTruoc: null,
      phanMoi: { soTien: 24_000_000, hanTra: vn("2026-12-20"), quaHan: false, denHanHomNay: false },
    },
    kyGanNhat: { ngayChot: vn("2026-11-20"), soDu: 9_800_000, hanTra: vn("2026-12-20"), laNeoMoSo: false, uocTinhLucChot: null },
    gan: [],
    nenTangDangGan: [],
    chuaChotKyGanNhat: false,
    lyDoKhongXoa: null,
    lyDoKhongDong: null,
    ...over,
  };
}

export function phieuNo(ma: string, tong: number, daTra = 0): PhieuConNo {
  const conNo = conNoPhieu({ tongTien: tong, daTraTruoc: 0, daTra, daHoan: 0, daHuy: false });
  return {
    id: `p-${ma}`,
    refId: `PANCAKE_PURCHASE:${ma}`,
    shopId: "kho",
    maPhieu: ma,
    ngayPhieu: vn("2026-11-28"),
    tongTien: tong,
    daTraTruoc: 0,
    daHuy: false,
    lechDaGiaiThich: false,
    lechDaGiaiThichSo: null,
    note: "",
    daTra,
    daHoan: 0,
    conNo,
    trangThai: nhanTrangThaiPhieu(conNo, false),
    soDongTien: daTra > 0 ? 1 : 0,
    dong: [],
    chuaTach: conNo,
  };
}

export function soTietKiem(over: Partial<SoTietKiemRow> = {}): SoTietKiemRow {
  return {
    id: "acb",
    name: "ACB 3 tháng",
    bank: "ACB",
    principal: 50_000_000,
    startDate: vn("2026-09-28"),
    termMonths: 3,
    maturityDate: vn("2026-12-28"),
    annualRateBp: 620,
    closedAt: null,
    note: "",
    dangGui: 50_000_000,
    laiDuKien: 773_000,
    laiDonToiNay: 662_000,
    laiThucNhan: null,
    rutTruocHan: false,
    loan: null,
    chenhLech: null,
    coDongGhiTay: false,
    soDongGui: 1,
    ...over,
  };
}

export function duLieuVayNo(over: Partial<DuLieuVayNo> = {}): DuLieuVayNo {
  const phieu = [phieuNo("#1187", 18_500_000, 5_000_000), phieuNo("#1203", 11_300_000)];
  return {
    loans: [vpbank(), bidv(), thauChi()],
    khoi: {
      mocM: "2026-10-15",
      the: [theTinDung()],
      phieu,
      goiYChot: { mb: { ngayChot: "2026-12-05", hanTra: "2026-12-20" } },
      vanTay: "van-tay",
      coHoSoViAds: false,
      canhBaoHoaDonTiktok: null,
    },
    sos: [soTietKiem()],
    tongDangGui: { tong: 50_000_000, soSoDangGui: 1, daoHanGanNhat: vn("2026-12-28"), gocDaoHanGanNhat: 50_000_000, laiDaoHanGanNhat: 773_000 },
    laiNhanTrongKy: 0,
    sauTraNo: { quyHomNay: 100_000_000, noThe: 46_995_000, noPhieu: 24_800_000, noThauChi: 0, vayKyHan: 200_000_000, conLai: 28_205_000 },
    viAds: [],
    nhaCungCap: { noi: [], phieuMoi: [], lanTra: [] },
    ...over,
  };
}
