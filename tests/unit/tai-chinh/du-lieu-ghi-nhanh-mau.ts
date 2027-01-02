/**
 * Dữ liệu mẫu cho test nút "+ Ghi" và menu: `DuLieuGhiNhanh` đủ 6 mục, hai thẻ còn nợ, hai phiếu còn nợ,
 * tháng 11 chưa chốt. `duLieuGhiNhanhMau({...})` ghi đè từng trường.
 */
import type { DuLieuGhiNhanh } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { PhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import type { TheKemTrangThai } from "@/lib/no-phai-tra/the-tin-dung-queries";
import { CAU_TRUC_RONG, NGU_CANH_CHOT_CU } from "@/lib/so-quy/doi-chieu-so-du-chot";

export function theMau(id: string, duNo: number | null, hanTra: Date | null, over: Partial<TheKemTrangThai> = {}): TheKemTrangThai {
  return {
    id,
    ten: `Thẻ ${id}`,
    nganHang: "NH",
    ngayChotSaoKe: 5,
    ngayHanTra: 20,
    closedAt: null,
    note: "",
    duNo,
    phaiTra: duNo === null ? null : { nghiaVuKy: Math.round(duNo / 2), phanTruoc: null, phanMoi: null },
    kyGanNhat: hanTra ? { ngayChot: new Date("2026-12-05T00:00:00+07:00"), soDu: duNo ?? 0, hanTra, laNeoMoSo: false, uocTinhLucChot: null } : null,
    gan: [],
    nenTangDangGan: [],
    chuaChotKyGanNhat: false,
    lyDoKhongXoa: null,
    lyDoKhongDong: null,
    ...over,
  };
}

export function phieuMau(id: string, conNo: number, daHuy = false): PhieuConNo {
  return {
    id,
    refId: `PANCAKE_PURCHASE:${id}`,
    shopId: "kho",
    maPhieu: `#${id}`,
    ngayPhieu: new Date("2026-11-01T00:00:00+07:00"),
    tongTien: conNo,
    daTraTruoc: 0,
    daHuy,
    lechDaGiaiThich: false,
    lechDaGiaiThichSo: null,
    note: "",
    daTra: 0,
    daHoan: 0,
    conNo,
    trangThai: "CON_NO",
    soDongTien: 0,
    dong: [],
    chuaTach: conNo,
  };
}

export function duLieuGhiNhanhMau(over: Partial<DuLieuGhiNhanh> = {}): DuLieuGhiNhanh {
  return {
    muc: ["chi-phi", "tien-vao", "tien-ra", "tra-the", "tra-tien-hang", "chot-so-du"],
    categories: [
      { id: "shipping", name: "Vận chuyển" },
      { id: "ads", name: "Quảng cáo" },
      { id: "packaging", name: "Đóng gói" },
    ],
    channels: [
      { id: "shopee", name: "Shopee", color: "#f60" },
      { id: "tiktok", name: "TikTok", color: "#000" },
    ],
    theTruThe: [
      theMau("mb", 14_600_000, new Date("2026-12-25T00:00:00+07:00")),
      theMau("tcb", 32_395_000, new Date("2026-12-20T00:00:00+07:00")),
    ],
    loans: [],
    soTietKiem: [],
    noiNo: [],
    d0: new Date("2026-09-01T00:00:00+07:00"),
    noPhaiTra: {
      mocM: new Date("2026-10-15T00:00:00+07:00"),
      the: [
        { id: "mb", ten: "Thẻ mb", dong: false },
        { id: "tcb", ten: "Thẻ tcb", dong: false },
      ],
      phieu: [],
      vi: [],
    },
    phieu: [phieuMau("p1", 10_000_000), phieuMau("p2", 14_800_000)],
    vanTay: "van-tay-1",
    mocM: "2026-10-15",
    mocKhoaSoChiPhi: "2026-10-15",
    coHoSoViShopeeAds: false,
    chotThangTruoc: {
      thangIso: "2026-11-01T00:00:00.000+07:00",
      thangNhan: "11/2026",
      chuaChot: true,
      chot: null,
      cauTruc: CAU_TRUC_RONG,
      nguCanhChot: NGU_CANH_CHOT_CU,
      cuoiKySo: 162_300_000,
    },
    ...over,
  };
}
