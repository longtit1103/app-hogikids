/**
 * Dựng các bảng số TikTok báo (video, phiên live, sản phẩm theo nguồn, lượt xem tới đơn) cho các tab của trang Marketing.
 * Không đọc lợi nhuận. SERVER-ONLY.
 *
 * Câu "số có tới ngày nào" chốt ở đây theo giờ server, và mỗi bảng xét đúng luồng đồng bộ của chính nó: lấy nhầm luồng là
 * đổ lỗi cho TikTok trong lúc chính app chưa kéo được số.
 */
import { kySoPheu } from "@/app/(app)/marketing/ky-so-pheu";
import { ChuThichNguon } from "@/components/marketing/chu-thich-nguon";
import { CHUA_KET_NOI_ANALYTICS, KhuTrongMarketing } from "@/components/marketing/khu-trong-marketing";
import { LuotXemDenDonSection } from "@/components/marketing/luot-xem-den-don-section";
import { BangLive, BangVideo } from "@/components/marketing/noi-dung-section";
import { CAU_CHUA_CO_SO } from "@/components/marketing/nguon-shop/loi-nhan-so-san";
import { DONG_MOI_TRANG_MARKETING } from "@/components/marketing/phan-trang-marketing";
import { SanPhamNguonSection } from "@/components/marketing/san-pham-nguon-section";
import type { DateRange } from "@/lib/date-range";
import { docSoTrang, veTrangCuoiNeuVuot } from "@/lib/pagination";
import { computeChannelDailyOrderCount } from "@/lib/reports/daily-series";
import { tinhChuThichDoTuoi } from "@/lib/reports/marketing/cau-do-tuoi-du-lieu";
import { ngayTrongKy } from "@/lib/reports/marketing/cong-so-san";
import { khachTheoKy } from "@/lib/reports/marketing/khach-tiktok";
import { liveTiktok } from "@/lib/reports/marketing/live-tiktok";
import { xepNgayTheoMoc } from "@/lib/reports/marketing/moc-du-lieu-san-sang";
import { docNguonDonTiktok } from "@/lib/reports/marketing/nguon-don/doc-nguon-don";
import type { KhoiNguon } from "@/lib/reports/marketing/nguon-doanh-so-tiktok";
import { pheuTiktok } from "@/lib/reports/marketing/pheu-tiktok";
import { sanPhamNguonTiktok } from "@/lib/reports/marketing/san-pham-nguon-tiktok";
import { lanChayOkGanNhatAnalyticsTheoStream, type StreamAnalytics } from "@/lib/reports/marketing/suc-khoe-dong-bo-analytics";
import { type CuaAi, videoTiktok } from "@/lib/reports/marketing/video-tiktok";
import { boLoiChoSuspense } from "@/lib/tai-chinh/bo-loi-cho-suspense";
import { nhanKySoSanh } from "@/lib/trang-chu/so-sanh-ky";

const KENH = "tiktok";

export type VaoBang = { sp: Record<string, string | undefined>; range: DateRange; now: Date };

type DoTuoi = { mocSanSang: string | null; soNgayChuaSanSang: number; soNgayThieu: number };

async function chuThichDoTuoi(d: DoTuoi, luong: StreamAnalytics, bayGio: Date) {
  const lanChay = await lanChayOkGanNhatAnalyticsTheoStream();
  return tinhChuThichDoTuoi({
    mocSanSang: d.mocSanSang,
    soNgayChuaSanSang: d.soNgayChuaSanSang,
    soNgayThieu: d.soNgayThieu,
    lanChayOkGanNhat: lanChay[luong],
    bayGio,
  });
}

/** Số trang của bảng, đã đưa về trang cuối nếu vượt. Video và Live có tham số trang riêng vì dài ngắn khác nhau. */
function chotTrang(sp: VaoBang["sp"], tong: number, thamSo: "trang" | "trangvideo" | "tranglive"): number {
  const trang = docSoTrang(sp[thamSo]);
  veTrangCuoiNeuVuot({ duongDan: "/marketing", sp, trang, tong, soDongMoiTrang: DONG_MOI_TRANG_MARKETING, thamSo });
  return trang;
}

/**
 * Không ngày nào của kỳ có số (chưa chốt hoặc chưa từng kéo): mọi số 0 và bảng rỗng lúc này là "chưa biết", không phải
 * "không có".
 */
export function kyKhongCoSo(d: { soNgayThieu: number; soNgayChuaSanSang: number }, range: DateRange): boolean {
  return d.soNgayThieu + d.soNgayChuaSanSang >= ngayTrongKy(range).length;
}

/*
 * Mỗi bảng tách "đọc" với "dựng": phần đọc được phép hỏng riêng và bắt lỗi ở nơi gọi; phần dựng chốt số trang (có thể
 * chuyển hướng bằng cách ném lỗi) nên không được nằm trong chỗ bắt lỗi.
 */
type VaoDoc = { cua: CuaAi; range: DateRange; now: Date };

export async function docBangVideo({ cua, range, now }: VaoDoc) {
  const video = await videoTiktok(range, { cua });
  return { video, chuThich: await chuThichDoTuoi(video, "tiktok/analytics_videos", now) };
}

export function veBangVideo({ video, chuThich }: Awaited<ReturnType<typeof docBangVideo>>, { cua, sp, range }: VaoBang & { cua: CuaAi }) {
  const trang = chotTrang(sp, video.video.length, "trangvideo");
  const loiTrong = kyKhongCoSo(video, range) ? CAU_CHUA_CO_SO : undefined;
  return <BangVideo video={video} cua={cua} sp={sp} trang={trang} chuThich={chuThich} loiTrong={loiTrong} />;
}

export async function bangVideoCua(vao: VaoBang & { cua: CuaAi }) {
  return veBangVideo(await docBangVideo(vao), vao);
}

export async function docBangLive({ cua, range, now }: VaoDoc) {
  const live = await liveTiktok(range, { cua });
  // Phiên live là thực thể có mã riêng, không phải chuỗi ngày: chỉ biết ngày nào đã vượt mốc TikTok báo, không có "ngày thiếu".
  const { soNgayChuaSanSang } = xepNgayTheoMoc(ngayTrongKy(range), new Set<string>(), live.mocSanSang);
  return { live, chuThich: await chuThichDoTuoi({ mocSanSang: live.mocSanSang, soNgayChuaSanSang, soNgayThieu: 0 }, "tiktok/analytics_lives", now) };
}

export function veBangLive({ live, chuThich }: Awaited<ReturnType<typeof docBangLive>>, { cua, sp }: VaoBang & { cua: CuaAi }, loiTrong?: string) {
  const trang = chotTrang(sp, live.phien.length, "tranglive");
  return <BangLive live={live} cua={cua} sp={sp} trang={trang} chuThich={chuThich} loiTrong={loiTrong} />;
}

export async function bangLiveCua(vao: VaoBang & { cua: CuaAi }) {
  const [duLieu, nguon] = await Promise.all([
    docBangLive(vao),
    // Chỉ để chọn câu cho bảng rỗng: đọc hỏng thì vẫn hiện danh sách.
    boLoiChoSuspense(docNguonDonTiktok(vao.range), null, "số theo nguồn của live KOC", "marketing"),
  ]);
  // Luồng live không có dòng theo ngày: kỳ có số hay không phải hỏi thêm luồng sản phẩm, và luồng live phải tới được kỳ này.
  const moc = duLieu.live.mocSanSang;
  if (moc === null && nguon !== null && nguon.mocSanSang === null) {
    return <KhuTrongMarketing tieuDe={vao.cua === "shop" ? "Các buổi live của shop" : "Các buổi live của KOC"} loiNhan={CHUA_KET_NOI_ANALYTICS} />;
  }
  const chuaCo = moc === null || moc < ngayTrongKy(vao.range)[0] || (nguon !== null && kyKhongCoSo(nguon, vao.range));
  return veBangLive(duLieu, vao, chuaCo ? CAU_CHUA_CO_SO : undefined);
}

export async function docBangSanPham(khoi: KhoiNguon, range: DateRange, now: Date) {
  const duLieu = await sanPhamNguonTiktok(range, khoi);
  return { khoi, duLieu, chuThich: await chuThichDoTuoi(duLieu, "tiktok/analytics_products", now) };
}

export function veBangSanPham({ khoi, duLieu, chuThich }: Awaited<ReturnType<typeof docBangSanPham>>, { sp, range }: VaoBang) {
  const trang = chotTrang(sp, duLieu.dong.length, "trang");
  const loiTrong = kyKhongCoSo(duLieu, range) ? CAU_CHUA_CO_SO : undefined;
  return <SanPhamNguonSection duLieu={duLieu} khoi={khoi} sp={sp} trang={trang} chuThichSanPham={chuThich} loiTrong={loiTrong} />;
}

/**
 * Đọc kỳ trước của một bộ số TikTok, lấy đúng số ngày mà kỳ này đã có số. Kỳ trước hụt ngày hoặc đọc hỏng ⇒ `null`:
 * mất huy hiệu chứ không kéo theo số của kỳ đang xem.
 */
export async function docKyTruoc<T extends { soNgayThieu: number; soNgayChuaSanSang: number }>(
  doc: (ky: DateRange) => Promise<T>,
  rangeGoc: DateRange,
  { range, now }: VaoBang,
  soNgayChuaSanSang: number,
  tenKhoi: string,
) {
  const ky = kySoPheu(rangeGoc, range, now, soNgayChuaSanSang);
  if (!ky) return null;
  const truoc = await boLoiChoSuspense<T | null>(doc(ky.ky), null, tenKhoi, "marketing");
  if (!truoc || truoc.soNgayThieu > 0 || truoc.soNgayChuaSanSang > 0) return null;
  const nhan =
    ky.soNgayRutGon === null
      ? `So với ${nhanKySoSanh(rangeGoc, now)}.`
      : `So với ${ky.soNgayRutGon} ngày đầu của kỳ trước, bằng số ngày TikTok đã có số.`;
  return { truoc, nhan, ky: ky.ky };
}

export async function khoiLuotXem(vao: VaoBang, rangeGoc: DateRange) {
  const { range, now } = vao;
  const [pheu, khach, donTheoNgay] = await Promise.all([
    pheuTiktok(range),
    khachTheoKy(range, { channelId: KENH }),
    computeChannelDailyOrderCount(range, KENH),
  ]);
  const chuThich = await chuThichDoTuoi(pheu, "tiktok/analytics_shop", now);
  const soSanh = await docKyTruoc(pheuTiktok, rangeGoc, vao, pheu.soNgayChuaSanSang, "phễu kỳ so sánh");
  return (
    <>
      <LuotXemDenDonSection pheu={pheu} khach={khach} donTheoNgay={donTheoNgay} chuThich={chuThich} soSanh={soSanh} />
      {/* Chưa kết nối thì phễu toàn "—": không giới thiệu một nguồn chưa có số nào. */}
      <ChuThichNguon nguon={pheu.mocSanSang === null ? ["PANCAKE"] : ["TIKTOK_SHOP_ANALYTICS", "PANCAKE"]} />
    </>
  );
}
