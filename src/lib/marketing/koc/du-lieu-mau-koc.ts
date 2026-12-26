/**
 * DỮ LIỆU MẪU để dựng và kiểm thử giao diện tab KOC — KHÔNG phải số thật, trang chạy thật không được gọi.
 *
 * Số và tên KOC minh hoạ lấy từ bản mẫu đã duyệt. Mỗi "mảnh" (một KOC ở một nhóm) được rải thành từng đơn giả rồi cộng
 * bằng chính `tongHopKoc`, nên các bảng luôn khớp nhau như dữ liệu thật. Bản mẫu không ghi phí sàn, giá vốn và số của
 * từng dòng kỳ trước ⇒ tự đặt, giữ đúng lãi. Thêm một đơn chưa chốt phí, một đơn thiếu giá vốn, một đơn nhiều KOC để
 * giao diện có đủ ca cần vẽ.
 */
import { canXemLaiKoc, phuThuocMotKoc } from "@/lib/marketing/koc/can-xem-lai-koc";
import type { ChiTietKoc, DonNguon, DuLieuTabKoc, KetCucDon, NhomNguon, QuyetToanDonHoan } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { tongHopKoc } from "@/lib/marketing/koc/tong-hop-koc";

type Manh = {
  koc: string | null;
  nhom: NhomNguon;
  don: number;
  doanhThu: number;
  hoaHong: number;
  hoan: number;
  huy: number;
  mat: number;
  lai: number;
  mau: string;
  caBien?: "chua-chot-va-nhieu-koc" | "thieu-gia-von";
};

const VAY = "Váy hoa bé gái (size 4)";
const THE_THAO = "Bộ thể thao bé trai (size 6)";
const AO_NI = "Áo khoác nỉ (size 3)";
const JOGGER = "Quần jogger (size 5)";
const MAU_KHAC = "Mẫu khác";
const KOC_CHI_TIET = "koc_minhhoa_02";
/** Tiền ròng của đơn hoàn mà TikTok vẫn trả — bảng cần xem lại và ngăn chi tiết phải nói cùng một số. */
const RONG_VAN_TRA = 190_000;

// prettier-ignore
const KY_NAY: readonly Manh[] = [
  { koc: "koc_minhhoa_01", nhom: "koc-video", don: 198, doanhThu: 45_370_000, hoaHong: 2_268_500, hoan: 30, huy: 36, mat: 600_000, lai: 9_028_000, mau: VAY, caBien: "chua-chot-va-nhieu-koc" },
  { koc: "koc_minhhoa_01", nhom: "koc-live", don: 8, doanhThu: 1_750_000, hoaHong: 87_500, hoan: 2, huy: 1, mat: 40_000, lai: 432_000, mau: VAY },
  { koc: "koc_minhhoa_01", nhom: "koc-gian-hang", don: 4, doanhThu: 1_180_000, hoaHong: 59_000, hoan: 0, huy: 1, mat: 0, lai: 400_000, mau: VAY },
  { koc: KOC_CHI_TIET, nhom: "koc-video", don: 40, doanhThu: 8_400_000, hoaHong: 840_000, hoan: 8, huy: 6, mat: 172_000, lai: 610_000, mau: THE_THAO },
  { koc: "koc_minhhoa_03", nhom: "koc-live", don: 26, doanhThu: 4_700_000, hoaHong: 705_000, hoan: 4, huy: 5, mat: 83_000, lai: -240_000, mau: AO_NI },
  { koc: "koc_minhhoa_04", nhom: "koc-video", don: 18, doanhThu: 4_100_000, hoaHong: 205_000, hoan: 1, huy: 2, mat: 21_000, lai: 980_000, mau: VAY, caBien: "thieu-gia-von" },
  { koc: "koc_minhhoa_05", nhom: "koc-gian-hang", don: 14, doanhThu: 2_900_000, hoaHong: 290_000, hoan: 0, huy: 3, mat: 0, lai: 540_000, mau: JOGGER },
  { koc: "koc_minhhoa_06", nhom: "koc-video", don: 9, doanhThu: 1_700_000, hoaHong: 85_000, hoan: 1, huy: 1, mat: 20_000, lai: 390_000, mau: JOGGER },
  { koc: "koc_minhhoa_07", nhom: "koc-video", don: 3, doanhThu: 230_000, hoaHong: 11_500, hoan: 2, huy: 0, mat: 42_000, lai: 12_000, mau: AO_NI },
  { koc: "koc_minhhoa_08", nhom: "koc-live", don: 2, doanhThu: 460_000, hoaHong: 23_000, hoan: 0, huy: 0, mat: 0, lai: 118_000, mau: AO_NI },
  { koc: null, nhom: "khong-koc", don: 298, doanhThu: 69_200_000, hoaHong: 0, hoan: 46, huy: 41, mat: 966_000, lai: 15_730_000, mau: VAY },
];

/** Tổng kỳ trước chọn để mức so sánh sát bản mẫu nhất có thể với số đơn nguyên (đơn tăng 38,1%, tỉ lệ hoàn tăng 0,7 điểm). */
// prettier-ignore
const KY_TRUOC: readonly Manh[] = [
  { koc: "koc_minhhoa_01", nhom: "koc-video", don: 140, doanhThu: 32_200_000, hoaHong: 1_610_000, hoan: 20, huy: 24, mat: 400_000, lai: 6_600_000, mau: VAY },
  { koc: KOC_CHI_TIET, nhom: "koc-video", don: 22, doanhThu: 4_600_000, hoaHong: 460_000, hoan: 3, huy: 3, mat: 64_500, lai: 420_000, mau: THE_THAO },
  { koc: "koc_minhhoa_03", nhom: "koc-live", don: 31, doanhThu: 5_600_000, hoaHong: 840_000, hoan: 4, huy: 5, mat: 84_000, lai: 150_000, mau: AO_NI },
  { koc: "koc_minhhoa_04", nhom: "koc-video", don: 9, doanhThu: 2_050_000, hoaHong: 102_500, hoan: 1, huy: 1, mat: 21_000, lai: 480_000, mau: VAY },
  { koc: "koc_minhhoa_05", nhom: "koc-gian-hang", don: 12, doanhThu: 2_500_000, hoaHong: 250_000, hoan: 1, huy: 2, mat: 21_000, lai: 450_000, mau: JOGGER },
  { koc: "koc_minhhoa_08", nhom: "koc-live", don: 1, doanhThu: 230_000, hoaHong: 11_500, hoan: 0, huy: 0, mat: 0, lai: 58_000, mau: AO_NI },
  { koc: null, nhom: "khong-koc", don: 234, doanhThu: 56_058_000, hoaHong: 0, hoan: 36, huy: 31, mat: 756_000, lai: 13_480_000, mau: VAY },
];

/** Chia số nguyên thành `n` phần nguyên chênh nhau tối đa 1, cộng lại đúng `tong`. */
function chiaDeu(tong: number, n: number): number[] {
  const nen = Math.floor(tong / n);
  return Array.from({ length: n }, (_, i) => nen + (i < tong - nen * n ? 1 : 0));
}

const ngayMau = (thang: string, i: number, n: number) => `2026-${thang}-${String(23 - Math.floor((i * 22) / n)).padStart(2, "0")}`;

/** Rải một mảnh thành từng đơn: đơn hoàn trước (mã 001…), rồi đơn hợp lệ, rồi đơn hủy. */
function raiDon(m: Manh, thang: string, coTien: boolean): DonNguon[] {
  const hopLe = m.don - m.hoan - m.huy;
  const phiSan = Math.round(m.doanhThu * 0.25);
  const doanhThu = chiaDeu(m.doanhThu / 1000, hopLe).map((x) => x * 1000);
  const [hoaHong, phi, von] = [m.hoaHong, phiSan, m.doanhThu - phiSan - m.mat - m.lai].map((x) => chiaDeu(x, hopLe));
  const chuaChot = m.caBien === "chua-chot-va-nhieu-koc" ? 1 : 0;
  const mat = [...Array<number>(chuaChot).fill(0), ...chiaDeu(m.mat, m.hoan - chuaChot)];
  const donMau = Math.round(hopLe * 0.45);
  const soCai = [
    ...chiaDeu(Math.max(donMau, Math.round(m.don * 0.4)), donMau),
    ...chiaDeu(Math.max(hopLe - donMau, Math.round(m.don * 0.5)), hopLe - donMau),
  ];

  const tao = (ketCuc: KetCucDon, i: number, n: number, stt: number): DonNguon => {
    const ban = ketCuc === "hop-le";
    const matViHoan = ketCuc === "hoan" ? mat[i] : 0;
    const dungMau = i < (ketCuc === "hoan" ? Math.ceil(m.hoan * 0.7) : donMau);
    return {
      id: `mau-${thang}-${m.koc ?? "khong-koc"}-${m.nhom}-${stt}`,
      maDon: `MA-DON-${String(stt).padStart(3, "0")}`,
      ngay: ngayMau(thang, i, n),
      ketCuc,
      nhom: m.nhom,
      koc: m.koc,
      nhieuKoc: chuaChot === 1 && stt === 1,
      doanhThu: ban ? doanhThu[i] : 0,
      giaTriDon: doanhThu[i % hopLe],
      hoaHong: ban ? hoaHong[i] : 0,
      sanPham: [{ ten: dungMau ? m.mau : MAU_KHAC, soLuong: ban ? soCai[i] : 1 }],
      tien: coTien
        ? {
            lai: ban ? doanhThu[i] - phi[i] - von[i] : -matViHoan,
            phiSan: ban ? phi[i] : 0,
            giaVon: ban ? von[i] : 0,
            matViHoan,
            chuaChotPhi: ketCuc === "hoan" && i < chuaChot,
            thieuGiaVon: ban && i === 0 && m.caBien === "thieu-gia-von",
          }
        : null,
    };
  };
  const loat = (ketCuc: KetCucDon, n: number, truoc: number) => Array.from({ length: n }, (_, i) => tao(ketCuc, i, n, truoc + i + 1));
  return [...loat("hoan", m.hoan, 0), ...loat("hop-le", hopLe, m.hoan), ...loat("huy", m.huy, m.hoan + hopLe)];
}

const donKyNay = (coTien: boolean) => KY_NAY.flatMap((m) => raiDon(m, "12", coTien));
const donKyTruoc = (coTien: boolean) => KY_TRUOC.flatMap((m) => raiDon(m, "11", coTien));

export function duLieuTabKocMau(coQuyenGiaVon: boolean): DuLieuTabKoc {
  const nay = tongHopKoc(donKyNay(coQuyenGiaVon));
  const truoc = tongHopKoc(donKyTruoc(coQuyenGiaVon));
  const tiLeHoanChung = nay.tong.hoan / nay.tong.don;
  return {
    nay,
    truoc,
    truocCungSoNgay: truoc,
    rutKySoSanh: null,
    nhanKySoSanh: "30 ngày trước đó",
    soSanhNhomDuoc: true,
    khoangPhu: { tu: "2026-04-01", den: "2026-12-23", dongBoLuc: "2026-12-24T02:30:00+07:00", dongBoHong: false },
    chiQuangCao: 9_400_000,
    tinDungTang: 1_200_000,
    tiLeHoanChung,
    canXemLai: canXemLaiKoc(nay.koc, tiLeHoanChung).map((k) =>
      coQuyenGiaVon && k.koc === KOC_CHI_TIET ? { ...k, tiktokVanTra: { don: 1, tien: RONG_VAN_TRA } } : k,
    ),
    phuThuoc: phuThuocMotKoc(nay.koc),
  };
}

/** Đơn hoàn đầu tiên vẫn mất hoa hồng, đơn thứ hai TikTok vẫn trả tiền, đơn cuối chưa quyết toán. */
function quyetToanMau(d: DonNguon, i: number, soHoan: number): QuyetToanDonHoan | null {
  if (!d.tien || d.ketCuc === "huy" || i === soHoan - 1) return null;
  if (d.ketCuc === "hop-le") {
    return { doanhThu: d.doanhThu, phi: -d.tien.phiSan, hoaHong: -d.hoaHong, ship: 0, rong: d.doanhThu - d.tien.phiSan };
  }
  if (i === 0) return { doanhThu: 0, phi: -21_500, hoaHong: -12_000, ship: 0, rong: -21_500 };
  if (i === 1) return { doanhThu: 250_000, phi: -60_000, hoaHong: -25_000, ship: 0, rong: RONG_VAN_TRA };
  return { doanhThu: 0, phi: -16_500, hoaHong: 0, ship: -5_000, rong: -21_500 };
}

export function chiTietKocMau(coQuyenGiaVon: boolean): ChiTietKoc {
  const cua = (d: DonNguon) => d.koc === KOC_CHI_TIET;
  const don = donKyNay(coQuyenGiaVon).filter(cua);
  const nay = tongHopKoc(don).koc[0];
  const sanPham = [THE_THAO, MAU_KHAC].map((ten) => {
    const co = don.filter((d) => d.sanPham[0].ten === ten);
    return {
      ten,
      daBan: co.reduce((s, d) => s + (d.ketCuc === "hop-le" ? d.sanPham[0].soLuong : 0), 0),
      biHoan: co.filter((d) => d.ketCuc === "hoan").length,
    };
  });
  return {
    koc: KOC_CHI_TIET,
    nay,
    truoc: tongHopKoc(donKyTruoc(coQuyenGiaVon).filter(cua)).tong,
    sanPham,
    don: don.map((d, i) => ({ ...d, quyetToan: quyetToanMau(d, i, nay.hoan) })),
  };
}
