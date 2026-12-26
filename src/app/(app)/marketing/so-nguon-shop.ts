/**
 * Hai ô số riêng của tab Video shop và Live shop, mỗi ô kèm cặp số để so. SERVER-ONLY.
 */
import { differenceInCalendarDays } from "date-fns";

import { docKyTruoc, kyKhongCoSo, type VaoBang } from "@/app/(app)/marketing/dung-bang-noi-dung";
import { kySoPheu } from "@/app/(app)/marketing/ky-so-pheu";
import type { ChiSoNguon } from "@/components/marketing/nguon-shop/so-sanh-nguon";
import type { DateRange } from "@/lib/date-range";
import { cong, ngayTrongKy } from "@/lib/reports/marketing/cong-so-san";
import { type LiveTiktok, liveTiktok, type PhienLive } from "@/lib/reports/marketing/live-tiktok";
import { type VideoTiktok, videoTiktok } from "@/lib/reports/marketing/video-tiktok";
import { boLoiChoSuspense } from "@/lib/tai-chinh/bo-loi-cho-suspense";

const KHONG_CO_VIDEO = { luotXem: null, soVideo: null };

const tongVideo = (v: VideoTiktok) =>
  v.soNgayThieu > 0
    ? KHONG_CO_VIDEO
    : { luotXem: v.video.reduce<number | null>((s, x) => cong(s, x.luotXem), 0), soVideo: v.video.length };

/** `video = null` = đọc hỏng: hai ô để trống, không kéo theo doanh số và đơn. */
export async function docSoVideoShop(video: VideoTiktok | null, rangeGoc: DateRange, vao: VaoBang): Promise<ChiSoNguon[]> {
  const nay = !video || video.mocSanSang === null || kyKhongCoSo(video, vao.range) ? KHONG_CO_VIDEO : tongVideo(video);
  const kyTruoc = video
    ? await docKyTruoc((ky) => videoTiktok(ky, { cua: "shop" }), rangeGoc, vao, video.soNgayChuaSanSang, "video kỳ so sánh")
    : null;
  const truoc = kyTruoc ? tongVideo(kyTruoc.truoc) : KHONG_CO_VIDEO;
  const o = (khoa: ChiSoNguon["khoa"], nhan: string, truong: keyof typeof KHONG_CO_VIDEO): ChiSoNguon => ({
    khoa,
    nhan,
    nay: nay[truong],
    soSanh: kyTruoc ? { nay: nay[truong], truoc: truoc[truong], nhan: kyTruoc.nhan } : null,
  });
  return [o("luot-xem", "Lượt xem video", "luotXem"), o("so-video", "Số video có số", "soVideo")];
}

/** Không phiên nào mà khối live vẫn có (hoặc chưa rõ) doanh số ⇒ chưa nhận ra phiên, không phải 0 buổi. */
function tongLive(phien: readonly PhienLive[], doanhSo: number | null) {
  if (phien.length === 0 && doanhSo !== 0) return { soBuoi: null, khach: null };
  return { soBuoi: phien.length, khach: phien.reduce<number | null>((s, p) => cong(s, p.khach), 0) };
}

/**
 * Thẻ hiện MỌI phiên của kỳ, nhưng phép so chỉ lấy `soNgayChung` ngày đầu của cả hai kỳ: hai luồng về lệch nhau, so số
 * phiên tới ngày nào với một kỳ trước cắt ở ngày khác là tăng hoặc giảm giả.
 */
export async function docSoLiveShop({ live, doanhSo, soNgaySanPham, soNgayChung, kyTruoc, rangeGoc, vao }: {
  live: LiveTiktok | null;
  doanhSo: number | null;
  /** Số ngày đầu kỳ luồng sản phẩm đã có số; hai ô doanh số, đơn so trên đoạn này. */
  soNgaySanPham: number;
  soNgayChung: number;
  /** Kỳ trước của luồng sản phẩm, chỉ có khi đủ ngày — bảng phiên không tự biết mình hụt ngày. */
  kyTruoc: { truoc: { nguon: { "shop-live": { doanhSo: number | null } } }; nhan: string } | null;
  rangeGoc: DateRange;
  vao: VaoBang;
}): Promise<ChiSoNguon[]> {
  const phien = live?.phien ?? [];
  const nay = phien.length > 0 ? tongLive(phien, doanhSo) : { soBuoi: null, khach: null };
  const ngays = ngayTrongKy(vao.range);
  const ky = kyTruoc && phien.length > 0 && soNgayChung > 0 ? kySoPheu(rangeGoc, vao.range, vao.now, ngays.length - soNgayChung) : null;
  const doc = ky
    ? await boLoiChoSuspense<LiveTiktok | null>(liveTiktok(ky.ky, { cua: "shop" }), null, "live kỳ so sánh", "marketing")
    : null;

  let soSanh: { nay: ReturnType<typeof tongLive>; truoc: ReturnType<typeof tongLive>; nhan: string } | null = null;
  if (kyTruoc && doc && ky) {
    // Kỳ trước có thể ngắn hơn đoạn chung (tháng 2): kỳ này cũng chỉ lấy chừng ấy ngày. Đã trọn cả hai kỳ thì để nguyên.
    const soNgayTruoc = differenceInCalendarDays(ky.ky.to, ky.ky.from) + 1;
    const soNgaySo = soNgayChung === ngays.length ? soNgayChung : Math.min(soNgayChung, soNgayTruoc);
    const trongDoan = phien.filter((p) => p.batDau.slice(0, 10) <= ngays[soNgaySo - 1]);
    // Cùng đoạn với hai ô doanh số, đơn và không phiên nào của kỳ này bị bỏ ngoài: một câu dùng chung cho cả bốn ô.
    const cungDoan = soNgaySo === soNgaySanPham && trongDoan.length === phien.length;
    soSanh = {
      nay: tongLive(trongDoan, doanhSo),
      truoc: tongLive(doc.phien, kyTruoc.truoc.nguon["shop-live"].doanhSo),
      nhan: cungDoan
        ? kyTruoc.nhan
        : `So ${soNgaySo} ngày đầu của kỳ này với ${soNgaySo} ngày đầu của kỳ trước, bằng số ngày TikTok đã có số.`,
    };
  }
  const o = (khoa: ChiSoNguon["khoa"], nhan: string, truong: "soBuoi" | "khach"): ChiSoNguon => ({
    khoa,
    nhan,
    nay: nay[truong],
    soSanh: soSanh ? { nay: soSanh.nay[truong], truoc: soSanh.truoc[truong], nhan: soSanh.nhan } : null,
  });
  return [o("so-buoi", "Số buổi live", "soBuoi"), o("khach-mua", "Khách mua", "khach")];
}
