import { bangLiveCua, bangVideoCua } from "@/app/(app)/marketing/dung-bang-noi-dung";
import { dungTabKoc } from "@/app/(app)/marketing/dung-tab-koc";
import { dungTabNguonShop } from "@/app/(app)/marketing/dung-tab-nguon-shop";
import { dungTabQuangCao } from "@/app/(app)/marketing/dung-tab-quang-cao";
import { dungTabTongQuan } from "@/app/(app)/marketing/dung-tab-tong-quan";
import { NhanAdsTrongNgay } from "@/components/ads/nhan-ads-trong-ngay";
import { ChuyenXemKoc } from "@/components/marketing/chuyen-xem-noi-dung";
import { MarketingTabNav } from "@/components/marketing/marketing-tab-nav";
import { hrefDuocPhep } from "@/components/shell/nav-config";
import { PageTitle } from "@/components/shell/page-title";
import { chuanHoaSearchParams } from "@/lib/chuan-hoa-search-params";
import { clampRangeEndToNow, khoangServerThuocTinh, serializeDateRange } from "@/lib/date-range";
import { docLuaChonDaLuu } from "@/lib/date-range-cookie-server";
import { khoangNgayDai, khoangNgayGon } from "@/lib/kenh/khoang-ngay-kenh";
import { giaiKyGocKenh, type SearchParamsKenh } from "@/lib/kenh/tham-so-kenh";
import { chuanHoaThamSoMarketing, docThamSoMarketing } from "@/lib/marketing/koc/tham-so-marketing";
import { quyenGiaVonCua } from "@/lib/queries/che-gia-von-types";
import { yeuCauQuyenTrang } from "@/lib/quyen/cong-trang";

/**
 * `/marketing` — TikTok, chia theo nguồn ra đơn: Tổng quan (mặc định) · KOC · Video shop · Live shop · Thẻ sản phẩm ·
 * Quảng cáo. Mỗi tab chỉ đọc dữ liệu của chính nó.
 *
 * Bất biến:
 *  - Trang chỉ đọc và hiển thị. Không bộ đọc nào của mục này được lọt vào `pnl.ts`, trang chủ hay `/kenh`
 *    (`tests/unit/marketing/khong-ro-ri-vao-pnl.test.ts`); chiều ngược lại — mượn `calcPnl` — là cố ý, để doanh thu và
 *    quảng cáo chỉ có một công thức.
 *  - Thiếu `gia-von-loi-nhuan:xem` ⇒ bộ đọc KOC không trả lãi, phí, quyết toán. Các tab khác không đọc lợi nhuận.
 *  - Số KOC và phép so kỳ trước nhận kỳ GỐC của bộ chọn (chưa kẹp về hôm nay): có kỳ gốc mới biết đang so tháng này với
 *    tháng trước. Các bảng còn lại nhận kỳ đã kẹp.
 *  - Các khối dựng link nhận tham số ĐÃ chuẩn hoá (`sp`), để link cũ không làm lượt bấm sau rơi sang tab khác.
 */
export default async function MarketingPage({ searchParams }: { searchParams: Promise<SearchParamsKenh> }) {
  const nd = await yeuCauQuyenTrang("/marketing", "marketing:xem");
  const quyen = quyenGiaVonCua(nd);
  const thamSo = chuanHoaSearchParams(await searchParams);
  const now = new Date();
  const { rangeGoc, nhanKy } = giaiKyGocKenh(thamSo, now, await docLuaChonDaLuu(now));
  const range = clampRangeEndToNow(rangeGoc, now);
  const { tu, den } = serializeDateRange(range);
  const { tab, xem, xep, q, creator } = docThamSoMarketing(thamSo, quyen.coQuyenGiaVon);
  const sp = chuanHoaThamSoMarketing(thamSo);
  const hrefs = hrefDuocPhep(nd);
  const vao = { sp, range, now };

  const noiDungKoc = () => {
    if (xem === "video") return bangVideoCua({ cua: "koc", ...vao });
    if (xem === "live") return bangLiveCua({ cua: "koc", ...vao });
    return dungTabKoc({ ky: { tu, den }, sp, hrefDuocPhep: hrefs, rangeGoc, now, quyen, xep, q, creator, khoangNgay: khoangNgayDai(tu, den) });
  };
  const noiDung =
    tab === "tong-quan"
      ? await dungTabTongQuan({ ky: { tu, den }, hrefDuocPhep: hrefs, rangeGoc, quyen, ...vao })
      : tab === "koc"
        ? await noiDungKoc()
        : tab === "quang-cao"
          ? await dungTabQuangCao({ hrefDuocPhep: hrefs, rangeGoc, range, now })
          : await dungTabNguonShop({ nguon: tab, rangeGoc, ...vao });

  return (
    <div className="flex min-w-0 flex-col gap-4" data-khoang-server={khoangServerThuocTinh(range)}>
      <div className="flex min-w-0 flex-col gap-1">
        <PageTitle title="Marketing" />
        <p className="m-0 text-[13px] text-tq-chu-phu">
          <span className="hidden md:inline">
            TikTok · {nhanKy ? `${nhanKy} · ` : null}
            {khoangNgayDai(tu, den)}
          </span>
          <span className="md:hidden">TikTok · {khoangNgayGon(tu, den)}</span>
        </p>
      </div>
      <MarketingTabNav tab={tab} sp={sp} />
      {tab === "quang-cao" || tab === "tong-quan" ? <NhanAdsTrongNgay ky={range} bayGio={now} /> : null}
      {tab === "koc" ? <ChuyenXemKoc xem={xem} sp={sp} /> : null}
      {noiDung}
    </div>
  );
}
