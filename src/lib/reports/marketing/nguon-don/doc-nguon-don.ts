/**
 * Đơn TikTok đến từ đâu — sáu nguồn của trang Marketing, đọc `RawTiktokShopAnalyticsProduct`. SERVER-ONLY.
 *
 * Bất biến:
 *  - Mọi số là số TikTok tự báo, gồm cả đơn sau đó hủy hoặc hoàn. Không vào `pnl.ts`, không cộng hay so với đơn Pancake.
 *  - Ba nguồn của shop + cả khối KOC = tổng (đo 30 ngày: ngày nào cũng khớp từng đồng). Khối KOC gồm
 *    video, live và phần còn lại (gian hàng, link chia sẻ); TikTok chỉ báo số đơn cho CẢ khối KOC.
 *  - Phép trừ ra âm nghĩa là các khối đã chồng nhau: `chongNhau`, không chia phần trăm nữa, không hiện số âm.
 *  - Tab Cửa hàng chồng lên nhiều nguồn (đo cùng kỳ: lớn hơn cả thẻ sản phẩm) nên đứng riêng, không cộng.
 *  - Hụt ngày thật ⇒ mọi tổng là `null`; ngày TikTok chưa chốt số thì không.
 */
import { endOfDay, format } from "date-fns";

import type { DateRange } from "@/lib/date-range";
import { shopIdsChoVai } from "@/lib/ket-noi/cau-hinh-shop";
import { docDemSan, docTienSan } from "@/lib/marketing/doc-so-san";
import { prisma } from "@/lib/prisma";
import { cong, khoi, ngayTrongKy } from "@/lib/reports/marketing/cong-so-san";
import { mocDuLieuSanSang, xepNgayTheoMoc } from "@/lib/reports/marketing/moc-du-lieu-san-sang";
import { KHOI_NGUON, type KhoiNguon } from "@/lib/reports/marketing/nguon-doanh-so-tiktok";

export type MaNguonDon = "shop-video" | "shop-live" | "shop-the" | "koc-video" | "koc-live" | "koc-khac";

/** `don: null` = TikTok không báo số đơn cho nguồn này, hoặc kỳ hụt ngày. */
export type SoNguonDon = { doanhSo: number | null; don: number | null; hienThi: number | null; click: number | null };

export type NguonDonTiktok = {
  nguon: Record<MaNguonDon, SoNguonDon>;
  /** Cả khối KOC — nơi duy nhất có số đơn của KOC theo TikTok. */
  koc: SoNguonDon;
  tong: SoNguonDon;
  /** Tổng trừ bốn nguồn; bình thường bằng 0. `null` khi không tính được hoặc các khối chồng nhau. */
  chuaRo: number | null;
  chongNhau: boolean;
  tabCuaHang: number | null;
  soNgayThieu: number;
  soNgayChuaSanSang: number;
  /** `null` = chưa từng có số liệu TikTok. */
  mocSanSang: string | null;
};

type Hang = { ngay: string; payload: unknown };

/** Vắng khối ⇒ 0: TikTok bỏ hẳn khối của nguồn mà sản phẩm không có hoạt động. */
function congKhoi(rows: readonly Hang[], ma: KhoiNguon): SoNguonDon {
  const dn = KHOI_NGUON[ma];
  const so: SoNguonDon = { doanhSo: 0, don: dn.truongDon === null ? null : 0, hienThi: 0, click: 0 };
  for (const r of rows) {
    const k = khoi(r.payload, dn.khoa);
    if (k === undefined) continue;
    so.doanhSo = cong(so.doanhSo, docTienSan(k[dn.truongGmv]));
    if (dn.truongDon !== null) so.don = cong(so.don, docDemSan(k[dn.truongDon]));
    so.hienThi = cong(so.hienThi, docDemSan(k[dn.truongHienThi]));
    so.click = cong(so.click, docDemSan(k[dn.truongClick]));
  }
  return so;
}

const tru = (a: number | null, ...b: (number | null)[]) =>
  b.reduce<number | null>((s, x) => (s === null || x === null ? null : s - x), a);

export async function docNguonDonTiktok(range: DateRange): Promise<NguonDonTiktok> {
  const shopIds = await shopIdsChoVai(["tiktokShop"]);
  const [rows, moc] = await Promise.all([
    // externalId = <ngày>:<id sản phẩm>: so CHUỖI, không ép kiểu date (ép là dịch theo múi giờ của phiên DB).
    prisma.$queryRaw<Hang[]>`
      SELECT DISTINCT ON ("shopId", "externalId") left("externalId", 10) AS ngay, payload
      FROM "RawTiktokShopAnalyticsProduct"
      WHERE "shopId" = ANY(${shopIds}::text[])
        AND left("externalId", 10) >= ${format(range.from, "yyyy-MM-dd")}
        AND left("externalId", 10) <= ${format(endOfDay(range.to), "yyyy-MM-dd")}
      ORDER BY "shopId", "externalId", "fetchedAt" DESC, "id" DESC
    `,
    mocDuLieuSanSang(),
  ]);
  const { soNgayThieu, soNgayChuaSanSang } = xepNgayTheoMoc(ngayTrongKy(range), new Set(rows.map((r) => r.ngay)), moc.products);

  const khongBiet: SoNguonDon = { doanhSo: null, don: null, hienThi: null, click: null };
  const doc = (ma: KhoiNguon) => (soNgayThieu > 0 || moc.products === null ? khongBiet : congKhoi(rows, ma));
  const tong = doc("total");
  const koc = doc("affiliate_total");
  const shop = { "shop-video": doc("seller_video"), "shop-live": doc("seller_live"), "shop-the": doc("seller_product_card") };
  const kocVideo = doc("affiliate_video");
  const kocLive = doc("affiliate_live");
  // Mỗi số TikTok báo được làm tròn tới đồng rồi mới cộng: lệch trong phạm vi đó là 0, không phải chồng nhau.
  const boLamTron = (x: number | null) => (x !== null && Math.abs(x) <= rows.length ? 0 : x);
  const kocConLai = boLamTron(tru(koc.doanhSo, kocVideo.doanhSo, kocLive.doanhSo));
  const chuaRo = boLamTron(tru(tong.doanhSo, koc.doanhSo, ...Object.values(shop).map((s) => s.doanhSo)));
  const chongNhau = (kocConLai ?? 0) < 0 || (chuaRo ?? 0) < 0;

  return {
    nguon: {
      ...shop,
      "koc-video": kocVideo,
      "koc-live": kocLive,
      "koc-khac": { ...khongBiet, doanhSo: chongNhau ? null : kocConLai },
    },
    koc,
    tong,
    chuaRo: chongNhau ? null : chuaRo,
    chongNhau,
    tabCuaHang: doc("shop_tab").doanhSo,
    soNgayThieu,
    soNgayChuaSanSang,
    mocSanSang: moc.products,
  };
}
