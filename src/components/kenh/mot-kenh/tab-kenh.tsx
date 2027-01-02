/**
 * B7 — hai tab "Đơn hàng" | "Chi phí quảng cáo" (neo `#don-hang`, `scroll-margin-top` cho thanh trên dính).
 * Tab là link thật `?tab=` (đúng tên + giá trị link cũ), giữ kỳ, KHÔNG giữ bộ lọc riêng tab. Thân tab dùng lại
 * `ChannelOrdersTab` / `ChannelAdsExpensesTab` (hành vi đang chạy: tìm, phân trang, khoá `ADS_API`, sửa/xoá theo quyền).
 */
import Link from "next/link";

import { AddChannelAdsButton } from "@/components/kenh/add-channel-ads-button";
import { ChannelAdsExpensesTab } from "@/components/kenh/channel-ads-expenses-tab";
import { ChannelOrdersTab } from "@/components/kenh/channel-orders-tab";
import { soDem } from "@/components/kenh/mot-kenh/dinh-dang-kenh";
import { hrefChuyenTabGiuKhoangNgay } from "@/lib/href-chuyen-tab-giu-khoang-ngay";
import { chiSoChung } from "@/lib/kenh/chi-so-kenh";
import type { DuLieuMotKenhTheoQuyen, TabKenh as GiaTriTab } from "@/lib/kenh/kieu-du-lieu-kenh";
import { cn } from "@/lib/utils";

export function TabKenh({ du }: { du: DuLieuMotKenhTheoQuyen }) {
  const { kenh, thamSo, quyenThaoTac, chiPhiQuangCao, nay } = du;
  const href = (tab: GiaTriTab): string =>
    `${hrefChuyenTabGiuKhoangNgay({ duongDan: `/kenh/${kenh.id}`, tabDich: tab, tabMacDinh: "don-hang", khoang: du.ky.thamSo })}#don-hang`;
  const tab = (t: GiaTriTab, nhan: string, dem?: number) => {
    const dang = thamSo.tab === t;
    return (
      <Link
        href={href(t)}
        scroll={false}
        aria-current={dang ? "page" : undefined}
        className={cn(
          "-mb-px inline-flex min-h-12 flex-none items-center gap-[7px] border-b-2 px-3.5 text-[13.5px] whitespace-nowrap md:min-h-[46px]",
          dang ? "border-tq-chu-dam font-bold text-tq-chu-dam" : "border-transparent text-tq-chu-phu hover:text-tq-chu-dam",
        )}
      >
        {nhan}
        {dem !== undefined ? <span className="rounded-full bg-tq-nen px-2 py-px text-[11.5px] font-medium text-tq-chu">{soDem(dem)}</span> : null}
      </Link>
    );
  };

  const nutGhi = quyenThaoTac.suaChiPhi ? (
    <AddChannelAdsButton
      channelId={kenh.id}
      channelName={kenh.ten}
      isActive={kenh.dangBat}
      categories={chiPhiQuangCao.danhMuc}
      channels={chiPhiQuangCao.kenhDangBat}
      mocKhoaSo={chiPhiQuangCao.mocKhoaSo}
      coHoSoViShopeeAds={chiPhiQuangCao.coHoSoViShopeeAds}
      className="w-full md:w-auto"
    />
  ) : null;

  return (
    <section id="don-hang" aria-label="Đơn hàng và chi phí quảng cáo của kênh" className="scroll-mt-20 rounded-xl bg-tq-the pb-1 shadow-tq-the">
      <nav aria-label="Tab kênh" className="flex gap-0.5 overflow-x-auto border-b border-[#d4d4d4] px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tab("don-hang", "Đơn hàng", du.donHang.demTrangThai.tatCa)}
        {tab("quang-cao", "Chi phí quảng cáo")}
      </nav>
      {thamSo.tab === "don-hang" ? (
        <ChannelOrdersTab
          rows={du.donHang.dong}
          total={du.donHang.tong}
          page={du.donHang.trang}
          channelId={kenh.id}
          channelName={kenh.ten}
          dem={du.donHang.demTrangThai}
        />
      ) : (
        <div className="px-3 pt-3 pb-2">
          <ChannelAdsExpensesTab
            rows={chiPhiQuangCao.dong}
            categories={chiPhiQuangCao.danhMuc}
            channels={chiPhiQuangCao.kenhDangBat}
            doanhThuTrenQc={chiSoChung(nay).doanhThuTrenQc}
            choPhepSua={quyenThaoTac.suaChiPhi}
            adsTinDungTang={nay.tinDungTang}
            nutGhi={nutGhi}
            mocKhoaSo={chiPhiQuangCao.mocKhoaSo}
            coHoSoViShopeeAds={chiPhiQuangCao.coHoSoViShopeeAds}
          />
        </div>
      )}
    </section>
  );
}
