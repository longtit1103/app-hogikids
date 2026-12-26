/**
 * Dựng ba tab nguồn của shop (Video, Live, Thẻ sản phẩm): bốn số so kỳ trước, danh sách riêng, sản phẩm đúng khối. Mọi số
 * là số TikTok báo, không đọc lợi nhuận. SERVER-ONLY.
 *
 * Bất biến:
 *  - Số không biết là `null`, không phải 0: kỳ TikTok chưa chốt thì bộ đọc cộng ra 0, để nguyên sẽ thành "giảm 100%" hoặc
 *    "shop chưa live".
 *  - Hàng số, danh sách, bảng sản phẩm hỏng riêng từng khối. Chốt số trang (ném lỗi chuyển hướng) nằm ngoài chỗ bắt lỗi.
 */
import {
  docBangLive,
  docBangSanPham,
  docBangVideo,
  docKyTruoc,
  kyKhongCoSo,
  type VaoBang,
  veBangLive,
  veBangSanPham,
  veBangVideo,
} from "@/app/(app)/marketing/dung-bang-noi-dung";
import { docSoLiveShop, docSoVideoShop } from "@/app/(app)/marketing/so-nguon-shop";
import { CHUA_KET_NOI_ANALYTICS, KhuTrongMarketing } from "@/components/marketing/khu-trong-marketing";
import { HangSoNguon } from "@/components/marketing/nguon-shop/hang-so-nguon";
import { LiveShopTrong } from "@/components/marketing/nguon-shop/live-shop-trong";
import { CAU_CHUA_CO_SO, CAU_CHUA_DU_SO, CAU_CHUA_NHAN_RA_LIVE, CAU_CHUA_RO_LIVE } from "@/components/marketing/nguon-shop/loi-nhan-so-san";
import { cauGhiChu, type ChiSoNguon } from "@/components/marketing/nguon-shop/so-sanh-nguon";
import { KhoiHong } from "@/components/marketing/tong-quan/khung-cho";
import type { DateRange } from "@/lib/date-range";
import { ngayTrongKy } from "@/lib/reports/marketing/cong-so-san";
import { docNguonDonTiktok, type SoNguonDon } from "@/lib/reports/marketing/nguon-don/doc-nguon-don";
import { boLoiChoSuspense } from "@/lib/tai-chinh/bo-loi-cho-suspense";

type Nguon = "video-shop" | "live-shop" | "the-san-pham";

const NGUON = {
  "video-shop": { ten: "Video shop", ma: "shop-video", khoi: "seller_video" },
  "live-shop": { ten: "Live shop", ma: "shop-live", khoi: "seller_live" },
  "the-san-pham": { ten: "Thẻ sản phẩm", ma: "shop-the", khoi: "seller_product_card" },
} as const;

const KHONG_BIET: SoNguonDon = { doanhSo: null, don: null, hienThi: null, click: null };

const boLoi = <T,>(p: Promise<T>, ten: string) => boLoiChoSuspense<T | null>(p, null, ten, "marketing");

export async function dungTabNguonShop({ nguon, sp, rangeGoc, range, now }: {
  nguon: Nguon;
  sp: Record<string, string | undefined>;
  rangeGoc: DateRange;
  range: DateRange;
  now: Date;
}): Promise<React.ReactNode> {
  const vao: VaoBang = { sp, range, now };
  const vaoShop = { ...vao, cua: "shop" as const };
  const { ten, ma, khoi } = NGUON[nguon];
  const [duLieu, video, live, sanPham] = await Promise.all([
    boLoi(docNguonDonTiktok(range), "số theo nguồn"),
    nguon === "video-shop" ? boLoi(docBangVideo(vaoShop), "video của shop") : null,
    nguon === "live-shop" ? boLoi(docBangLive(vaoShop), "buổi live của shop") : null,
    boLoi(docBangSanPham(khoi, range, now), "sản phẩm theo nguồn"),
  ]);
  if (duLieu && duLieu.mocSanSang === null) return <KhuTrongMarketing tieuDe={ten} loiNhan={CHUA_KET_NOI_ANALYTICS} />;

  const days = ngayTrongKy(range);
  const khongCoSo = duLieu !== null && kyKhongCoSo(duLieu, range);
  const so = duLieu === null || khongCoSo ? KHONG_BIET : duLieu.nguon[ma];
  const soNgaySanPham = duLieu === null ? 0 : days.length - duLieu.soNgayChuaSanSang;
  const [kyTruoc, soVideo] = await Promise.all([
    duLieu ? docKyTruoc(docNguonDonTiktok, rangeGoc, vao, duLieu.soNgayChuaSanSang, "nguồn đơn kỳ so sánh") : null,
    nguon === "video-shop" ? docSoVideoShop(video?.video ?? null, rangeGoc, vao) : null,
  ]);
  // Số ngày đầu kỳ mà cả luồng sản phẩm lẫn luồng live đều đã có số: chỉ đoạn này mới kết luận và so được.
  const mocLive = live?.live.mocSanSang ?? null;
  const soNgayChung = mocLive === null ? 0 : Math.min(soNgaySanPham, days.filter((d) => d <= mocLive).length);

  // Còn phiên không rõ ngày thì chưa được nói "chưa live": có thể chính là buổi của kỳ này.
  const khongPhien = live !== null && live.live.phien.length === 0 && live.live.soPhienKhongRoNgay === 0;
  if (duLieu && soNgayChung > 0 && khongPhien && so.doanhSo === 0 && !so.don) {
    const [, thang, ngay] = days[soNgayChung - 1].split("-");
    const toiNgay = soNgayChung === days.length ? null : `${ngay}/${thang}`;
    return <LiveShopTrong toiNgay={toiNgay} doanhSoLiveKoc={duLieu.nguon["koc-live"].doanhSo} sp={sp} />;
  }

  const truoc = kyTruoc?.truoc.nguon[ma] ?? KHONG_BIET;
  const o = (khoa: ChiSoNguon["khoa"], nhan: string, truong: keyof SoNguonDon): ChiSoNguon => ({
    khoa,
    nhan,
    nay: so[truong],
    soSanh: kyTruoc ? { nay: so[truong], truoc: truoc[truong], nhan: kyTruoc.nhan } : null,
  });
  let cuoi: ChiSoNguon[];
  if (nguon === "video-shop") cuoi = soVideo ?? [];
  else if (nguon === "live-shop") {
    cuoi = await docSoLiveShop({ live: live?.live ?? null, doanhSo: so.doanhSo, soNgaySanPham, soNgayChung, kyTruoc, rangeGoc, vao });
  } else cuoi = [o("luot-hien", "Lượt hiện", "hienThi"), o("luot-bam", "Lượt bấm", "click")];
  const chiSo = [o("doanh-so", "Doanh số", "doanhSo"), o("don", "Đơn", "don"), ...cuoi];

  const thieu = (duLieu?.soNgayThieu ?? 0) > 0;
  let loiTrongLive: string | undefined;
  if (duLieu === null) loiTrongLive = CAU_CHUA_RO_LIVE;
  else if (mocLive === null || khongCoSo) loiTrongLive = CAU_CHUA_CO_SO;
  else loiTrongLive = (so.doanhSo ?? 0) > 0 || (so.don ?? 0) > 0 ? CAU_CHUA_NHAN_RA_LIVE : CAU_CHUA_DU_SO;

  return (
    <>
      {duLieu ? (
        <HangSoNguon
          chiSo={chiSo}
          ghiChu={cauGhiChu(chiSo, { khongCoSo, thieu, kyTruocThieu: !thieu && soNgaySanPham > 0 && kyTruoc === null })}
        />
      ) : (
        <KhoiHong ten="số của nguồn này" />
      )}
      {nguon === "the-san-pham" ? (
        <p className="m-0 text-[13px] text-tq-chu-phu">Khách tự vào trang sản phẩm, không qua video hay live.</p>
      ) : null}
      {nguon === "video-shop" ? (video ? veBangVideo(video, vaoShop) : <KhoiHong ten="danh sách video" />) : null}
      {nguon === "live-shop" ? (live ? veBangLive(live, vaoShop, loiTrongLive) : <KhoiHong ten="danh sách buổi live" />) : null}
      {sanPham ? veBangSanPham(sanPham, vao) : <KhoiHong ten="bảng sản phẩm" />}
    </>
  );
}
