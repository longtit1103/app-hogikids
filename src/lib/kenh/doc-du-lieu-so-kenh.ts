/**
 * Loader `/kenh` (so các kênh, A1–A5). Page giải kỳ gốc (#254) + quyền rồi gọi hàm này; hàm chạy độc lập được để
 * test tích hợp gọi thẳng.
 *
 * Đọc: kỳ tính + kỳ so sánh, mỗi kỳ MỘT lần (`docSoLieuKenh`) + voucher sàn hỗ trợ từng kênh. Kỳ gốc 1 ngày ⇒ chuỗi
 * ngày đọc thêm kỳ biểu đồ 7 ngày (khối stream riêng). GHI DB: sinh chi phí định kỳ trước khi đọc.
 * Thiếu quyền giá vốn ⇒ bản che qua `cheDuLieuSoKenh`, KHÔNG tính cầu nối.
 */
import { cauNoiLoiNhuanRong } from "@/lib/kenh/cau-noi-loi-nhuan-rong";
import { dongKenhRong } from "@/lib/kenh/chi-so-kenh";
import { cheDuLieuSoKenh } from "@/lib/kenh/che-du-lieu-kenh";
import { docSoLieuKenh, type SoLieuKenh } from "@/lib/kenh/doc-so-lieu-kenh";
import { dongKenhTuPnl } from "@/lib/kenh/dong-kenh-tu-pnl";
import type { ChuoiNgayKenh, DocDuLieuSoKenh, DongKenh, DuLieuSoKenh, ThongTinKenh } from "@/lib/kenh/kieu-du-lieu-kenh";
import { boKhoi, giaiKyTrangKenh, sinhChiPhiDinhKyChoKy } from "@/lib/kenh/ky-va-khoi-trang-kenh";
import type { DateRange } from "@/lib/date-range";
import type { PnlBreakdown } from "@/lib/reports/pnl";
import { computeVoucherBreakdown } from "@/lib/reports/voucher-breakdown";

/**
 * Dòng của một kênh trong một kỳ: số từ lần đọc `soLieu` + voucher sàn hỗ trợ (đọc riêng — không thuộc Lãi/Lỗ).
 * Kênh không phát sinh ⇒ dòng 0 (không đọc thêm).
 */
export async function dongKenhTrongKy(soLieu: SoLieuKenh, kenh: ThongTinKenh, range: DateRange): Promise<DongKenh> {
  const b = soLieu.theoKenh.get(kenh.id);
  if (!b) return dongKenhRong({ id: kenh.id, ten: kenh.ten, mau: kenh.mau, daTat: !kenh.dangBat, thuTu: kenh.thuTu });
  const voucher = await computeVoucherBreakdown(range, { channelId: kenh.id });
  return dongKenhTuPnl(b, kenh, {
    voucherSan: voucher.marketplaceFunded,
    chiPhiKhacChiTiet: soLieu.chiPhiKhacTheoKenh.get(kenh.id) ?? [],
  });
}

/** Dòng mọi kênh có phát sinh của một kỳ (thứ tự `sortOrder`), song song. */
export function dongCacKenh(soLieu: SoLieuKenh, range: DateRange): Promise<DongKenh[]> {
  return Promise.all(soLieu.kenhPhatSinh.map((k) => dongKenhTrongKy(soLieu, k, range)));
}

export function chuoiNgayCacKenh(soLieu: SoLieuKenh): ChuoiNgayKenh[] {
  return soLieu.kenhPhatSinh.map((k) => ({
    kenhId: k.id,
    ten: k.ten,
    mau: k.mau,
    diem: soLieu.chuoiNgay.theoKenh.get(k.id) ?? [],
  }));
}

export const docDuLieuSoKenh: DocDuLieuSoKenh = async ({ rangeGoc, now, quyen, quyenThaoTac, thamSo, nhanKy }) => {
  const ky = giaiKyTrangKenh(rangeGoc, now, thamSo.ky, nhanKy);
  await sinhChiPhiDinhKyChoKy(ky);

  const [nay, truoc] = await Promise.all([docSoLieuKenh(ky.kyTinh), docSoLieuKenh(ky.kySoSanh)]);
  const [kenhNay, kenhTruoc] = await Promise.all([dongCacKenh(nay, ky.kyTinh), dongCacKenh(truoc, ky.kySoSanh)]);

  const daPhatSinh = new Set(kenhNay.map((k) => k.id));
  const kenhChuaPhatSinh = nay.moiKenh.filter((k) => k.dangBat && !daPhatSinh.has(k.id));
  const coKenhDangBat = nay.moiKenh.some((k) => k.dangBat);

  const chuoiNgay = boKhoi(
    ky.motNgay ? docSoLieuKenh(ky.kyBieuDo).then(chuoiNgayCacKenh) : Promise.resolve(chuoiNgayCacKenh(nay)),
    "chuỗi ngày các kênh"
  );

  if (!quyen.coQuyenGiaVon) {
    return cheDuLieuSoKenh({
      ky: ky.thongTin,
      thamSo,
      quyenThaoTac,
      coKenhDangBat,
      kenhNay,
      kenhTruoc,
      kenhChuaPhatSinh,
      chuoiNgay,
    });
  }

  const cauNoi = boKhoi(
    Promise.resolve().then(() =>
      cauNoiLoiNhuanRong({
        t: nay.t,
        loiNhuanRongTruoc: truoc.t.netProfit,
        kenh: nay.kenhPhatSinh.map((k) => ({ thongTin: k, b: nay.theoKenh.get(k.id) as PnlBreakdown })),
        chiPhiKhongGanKenh: nay.chiPhiKhongGanKenh,
      })
    ),
    "cầu nối lợi nhuận ròng"
  );

  const duLieu: DuLieuSoKenh = {
    coQuyenGiaVon: true,
    ky: ky.thongTin,
    thamSo,
    quyenThaoTac,
    coKenhDangBat,
    kenhNay,
    kenhTruoc,
    kenhChuaPhatSinh,
    chuoiNgay,
    cauNoi,
  };
  return duLieu;
};
