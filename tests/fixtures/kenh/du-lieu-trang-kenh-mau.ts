/**
 * Dữ liệu mẫu ĐẦY ĐỦ của trang Kênh — đầu vào cho test giao diện + trang xem thử tạm (render bằng fixture, không DB).
 * - Trang so các kênh: `duLieuSoKenhMau()` (chủ shop) / `duLieuSoKenhCheMau()` (vai thiếu giá vốn) + `CA_BIEN_SO_KENH`.
 * - Trang một kênh: `duLieuMotKenhMau(id)` / `duLieuMotKenhCheMau(id)` + `CA_BIEN_MOT_KENH` (tệp bên cạnh, tái xuất ở đây).
 * Số lấy từ bộ số bản mẫu (`bo-so-ban-mau-kenh.ts`) nên trang xem thử đặt cạnh bản mẫu so được từng số.
 * Bản che dựng bằng đúng hàm che của app. Promise khối stream dựng MỚI mỗi lần gọi. Dữ liệu HƯ CẤU.
 */
import { dongKenhRong, tongCacKenh } from "@/lib/kenh/chi-so-kenh";
import { cheDuLieuSoKenh } from "@/lib/kenh/che-du-lieu-kenh";
import type { CauNoiLoiNhuanRong, DongKenh, DuLieuSoKenh, DuLieuSoKenhChe } from "@/lib/kenh/kieu-du-lieu-kenh";

import { dsKenhBanMau, SHOP_BAN_MAU } from "./bo-so-ban-mau-kenh";
import { kyMau, loi, ok, thongTinKenhMau } from "./du-lieu-trang-mot-kenh-mau";
import { chuoiNgayMau } from "./mau-ngay-don-quang-cao-kenh";

export {
  CA_BIEN_MOT_KENH,
  duLieuMotKenhCheMau,
  duLieuMotKenhMau,
  kyMau,
  thongTinKenhMau,
  type KenhMau,
} from "./du-lieu-trang-mot-kenh-mau";

/** Cầu nối khớp từng đồng: chi phí chung = 3 dòng `SHOP`, thu nhập tài chính, phần dư 0. */
export function cauNoiMau(kenhNay: readonly DongKenh[], kenhTruoc: readonly DongKenh[]): CauNoiLoiNhuanRong {
  const [coDinh, laiVay, khongGan] = SHOP_BAN_MAU.chiPhiChung;
  const tong = tongCacKenh(kenhNay).loiNhuanCacKenh;
  const chiPhiChung = coDinh.nay + laiVay.nay + khongGan.nay;
  const truoc = tongCacKenh(kenhTruoc).loiNhuanCacKenh - SHOP_BAN_MAU.chiPhiChung.reduce((s, x) => s + x.truoc, 0) + SHOP_BAN_MAU.thuNhapTaiChinh.truoc;
  return {
    kenh: kenhNay.map((d) => ({ id: d.id, ten: d.ten, mau: d.mau, daTat: d.daTat, loiNhuan: d.loiNhuan })),
    tongLoiNhuanCacKenh: tong,
    chiPhiChung,
    dongChiPhiChung: [
      { khoa: "co-dinh", nhan: coDinh.ten, soTien: coDinh.nay, con: [] },
      { khoa: "lai-vay", nhan: laiVay.ten, soTien: laiVay.nay, con: [] },
      {
        khoa: "khong-gan-kenh",
        nhan: khongGan.ten,
        soTien: khongGan.nay,
        con: [{ nhan: "Phần mềm", soTien: 2_400_000 }, { nhan: "Khác", soTien: khongGan.nay - 2_400_000 }],
      },
    ],
    chenhLechChuaGiaiThich: 0,
    thuNhapTaiChinh: SHOP_BAN_MAU.thuNhapTaiChinh.nay,
    loiNhuanRong: tong - chiPhiChung + SHOP_BAN_MAU.thuNhapTaiChinh.nay,
    loiNhuanRongTruoc: truoc,
  };
}

/** Trang so các kênh bản chủ shop (Tháng này 01–16/12): Shopee, TikTok Shop, Bán trực tiếp; Website chưa phát sinh. */
export function duLieuSoKenhMau(): DuLieuSoKenh {
  const kenhNay = dsKenhBanMau("nay");
  const kenhTruoc = dsKenhBanMau("truoc");
  const coPhatSinh = new Set(kenhNay.map((d) => d.id));
  return {
    coQuyenGiaVon: true,
    ky: kyMau(),
    thamSo: { xep: "loi-nhuan", ky: kyMau().thamSo },
    quyenThaoTac: { suaChiPhi: true, xemCaiDat: true, xemSanPham: true },
    coKenhDangBat: true,
    kenhNay,
    kenhTruoc,
    kenhChuaPhatSinh: thongTinKenhMau().filter((k) => k.dangBat && !coPhatSinh.has(k.id)),
    chuoiNgay: ok(kenhNay.map((d) => ({ kenhId: d.id, ten: d.ten, mau: d.mau, diem: chuoiNgayMau(d) }))),
    cauNoi: ok(cauNoiMau(kenhNay, kenhTruoc)),
  };
}

export const duLieuSoKenhCheMau = (): DuLieuSoKenhChe => cheDuLieuSoKenh(duLieuSoKenhMau());

/** Kênh Facebook đã tắt mà vẫn có đơn trong kỳ — quảng cáo vượt lãi gộp ⇒ LỖ. */
export function dongFacebookDaTatLo(): DongKenh {
  return {
    ...dongKenhRong({ id: "facebook", ten: "Facebook", mau: "#4267b2", daTat: true, thuTu: 5 }),
    doanhThu: 2_400_000, voucher: 100_000, phiSan: 120_000, soDon: 9, soDonHoanHuy: 1,
    giaVon: 1_200_000, quangCao: 3_800_000, quangCaoSanBao: 3_800_000, loiNhuan: -2_720_000,
  };
}

/** Website chỉ có chi phí gắn kênh (không đơn) ⇒ doanh thu 0, lỗ đúng số chi phí. */
export function dongWebsiteChiCoChiPhi(): DongKenh {
  return {
    ...dongKenhRong({ id: "website", ten: "Website/Khác", mau: "#e8a55a", daTat: false, thuTu: 4 }),
    chiPhiKhac: 500_000, loiNhuan: -500_000, chiPhiKhacChiTiet: [{ nhan: "Tên miền", soTien: 500_000 }],
  };
}

function voiKenh(kenhNay: DongKenh[], kenhTruoc: DongKenh[], goc = duLieuSoKenhMau()): DuLieuSoKenh {
  const coPhatSinh = new Set(kenhNay.map((d) => d.id));
  return {
    ...goc,
    kenhNay,
    kenhTruoc,
    kenhChuaPhatSinh: thongTinKenhMau().filter((k) => k.dangBat && !coPhatSinh.has(k.id)),
    chuoiNgay: ok(kenhNay.map((d) => ({ kenhId: d.id, ten: d.ten, mau: d.mau, diem: chuoiNgayMau(d) }))),
    cauNoi: ok(cauNoiMau(kenhNay, kenhTruoc)),
  };
}

/** Ca biên trang so các kênh (spec §4). Mỗi hàm dựng bản chủ shop; bản che = `cheDuLieuSoKenh(...)`. */
export const CA_BIEN_SO_KENH = {
  /** Kỳ không kênh nào phát sinh: thẻ 0 ₫ không huy hiệu, A3 chỉ dòng mờ, A4/A5 trống. */
  kyTrong: (): DuLieuSoKenh => voiKenh([], []),
  /** Không kênh nào đang bật ⇒ "Chưa có kênh nào đang bật" + link Cài đặt. */
  khongKenhDangBat: (): DuLieuSoKenh => ({ ...voiKenh([], []), coKenhDangBat: false, kenhChuaPhatSinh: [] }),
  /** Có kênh đã tắt + lỗ, kênh chỉ có chi phí ⇒ nhãn "đã tắt", thanh lợi nhuận chỉ kênh lãi, "lỗ <số>". */
  coKenhLo: (): DuLieuSoKenh =>
    voiKenh([...dsKenhBanMau("nay"), dongWebsiteChiCoChiPhi(), dongFacebookDaTatLo()], dsKenhBanMau("truoc")),
  /** Kỳ so sánh trống ⇒ huy hiệu "mới phát sinh". */
  kyTruocBang0: (): DuLieuSoKenh => voiKenh(dsKenhBanMau("nay"), []),
  /** Không kênh nào có voucher sàn (kể cả kỳ trước) ⇒ ẩn dòng voucher sàn, A4 "—". */
  voucherSan0: (): DuLieuSoKenh =>
    voiKenh(
      dsKenhBanMau("nay").map((d) => ({ ...d, voucherSan: 0 })),
      dsKenhBanMau("truoc").map((d) => ({ ...d, voucherSan: 0 }))
    ),
  /** Khối stream lỗi ⇒ hộp lỗi đúng khối đó. */
  khoiLoi: (): DuLieuSoKenh => ({ ...duLieuSoKenhMau(), chuoiNgay: loi(), cauNoi: loi() }),
} as const;
