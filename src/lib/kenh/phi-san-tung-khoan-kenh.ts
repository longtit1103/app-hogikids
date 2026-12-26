/**
 * Phí sàn từng khoản của một kênh (B4 trái), kỳ tính ghép kỳ so sánh. Dòng = `buildPlatformFeeChildren` của bảng
 * Lãi/Lỗ (nhãn thật của app, GỒM dòng dư "Đơn bù — phí ước tính" / "Pancake chưa trả chi tiết") trên
 * `computePlatformFeeComponents` + `computeBackfilledPlatformFee` của kênh ⇒ Σ dòng = `b.platformFee` TỪNG ĐỒNG.
 *
 * Ca hàm Lãi/Lỗ trả rỗng (không khoản chi tiết, không đơn bù) mà phí > 0 — kênh ước phí % (Facebook, website…) hoặc
 * kênh sàn mà mọi đơn chưa có chi tiết: bảng Lãi/Lỗ để dòng "Phí sàn" không bung, ở đây thêm MỘT dòng dư để Σ vẫn
 * khớp (`dongDuPhiSan`).
 */
import type { DateRange } from "@/lib/date-range";
import { formatPercent } from "@/lib/format";
import type { DongPhiSanChiTiet, ThongTinKenh } from "@/lib/kenh/kieu-du-lieu-kenh";
import { buildPlatformFeeChildren, type PnlLineItem } from "@/lib/reports/pnl-line-items";
import { computeBackfilledPlatformFee, computePlatformFeeComponents, type PlatformFeeComponent } from "@/lib/reports/platform-fee-breakdown";

type KhoanMotKy = { khoa: string; nhan: string; soTien: number; chuThich: string | null; canhBao: boolean };

const TIEN_TO = "platformFee:";

function dongDuPhiSan(kenh: ThongTinKenh, conLai: number): KhoanMotKy {
  if (kenh.phiUocTinhPct !== null) {
    return {
      khoa: "uoc-tinh-theo-kenh",
      nhan: "Phí ước tính theo % của kênh",
      soTien: conLai,
      chuThich: `Kênh này không có số phí thật từ sàn — app ước ${formatPercent(kenh.phiUocTinhPct)} giá trị đơn theo cài đặt kênh.`,
      canhBao: conLai < 0,
    };
  }
  return {
    khoa: "chua-co-chi-tiet",
    nhan: conLai > 0 ? "Pancake chưa trả chi tiết" : "Chênh lệch chi tiết",
    soTien: conLai,
    chuThich: "Pancake mới báo tổng phí, chưa báo từng loại.",
    canhBao: conLai < 0,
  };
}

/** Các khoản của MỘT kỳ — thuần; Σ soTien = `platformFee`. */
export function khoanPhiSanMotKy(
  kenh: ThongTinKenh,
  platformFee: number,
  components: PlatformFeeComponent[],
  backfilledFee: number
): KhoanMotKy[] {
  const ds: KhoanMotKy[] = buildPlatformFeeChildren(platformFee, components, backfilledFee).map((d: PnlLineItem) => ({
    khoa: d.id.startsWith(TIEN_TO) ? d.id.slice(TIEN_TO.length) : d.id,
    nhan: d.label,
    soTien: d.value,
    chuThich: d.note ?? d.hint ?? null,
    canhBao: d.warn ?? false,
  }));
  const conLai = platformFee - ds.reduce((s, d) => s + d.soTien, 0);
  if (conLai !== 0) ds.push(dongDuPhiSan(kenh, conLai));
  return ds;
}

/** Ghép kỳ tính với kỳ so sánh theo `khoa` (thứ tự kỳ tính, khoản chỉ có ở kỳ trước nối sau). Thuần. */
export function ghepPhiSanHaiKy(nay: readonly KhoanMotKy[], truoc: readonly KhoanMotKy[]): DongPhiSanChiTiet[] {
  const ra = new Map<string, DongPhiSanChiTiet>();
  for (const d of nay) ra.set(d.khoa, { khoa: d.khoa, nhan: d.nhan, nay: d.soTien, truoc: 0, chuThich: d.chuThich, canhBao: d.canhBao });
  for (const d of truoc) {
    const co = ra.get(d.khoa);
    if (co) ra.set(d.khoa, { ...co, truoc: d.soTien, canhBao: co.canhBao || d.canhBao });
    else ra.set(d.khoa, { khoa: d.khoa, nhan: d.nhan, nay: 0, truoc: d.soTien, chuThich: d.chuThich, canhBao: d.canhBao });
  }
  return [...ra.values()];
}

export async function docPhiSanTungKhoan(
  kenh: ThongTinKenh,
  nay: { range: DateRange; platformFee: number },
  truoc: { range: DateRange; platformFee: number }
): Promise<DongPhiSanChiTiet[]> {
  const opts = { channelId: kenh.id };
  const [cNay, bNay, cTruoc, bTruoc] = await Promise.all([
    computePlatformFeeComponents(nay.range, opts),
    computeBackfilledPlatformFee(nay.range, opts),
    computePlatformFeeComponents(truoc.range, opts),
    computeBackfilledPlatformFee(truoc.range, opts),
  ]);
  return ghepPhiSanHaiKy(
    khoanPhiSanMotKy(kenh, nay.platformFee, cNay, bNay),
    khoanPhiSanMotKy(kenh, truoc.platformFee, cTruoc, bTruoc)
  );
}
