/**
 * Khung trang Tài chính mới (spec §7): tiêu đề (chỉ từ 768 — dưới đó thanh trên đã có tên trang) + dòng phụ
 * bản dài/ngắn, thanh 5 tab dính kèm ô "+ Ghi", rồi nội dung tab. KHÔNG có bộ chọn tháng trong trang (chủ shop
 * chốt 15/12): kỳ chọn ở bộ chọn kỳ trên thanh trên (#254); tab theo tháng mà kỳ chung không trọn tháng thì
 * truyền `chuThichKy` (`chuThichKyKhongTronThang`).
 */
import type { TabTaiChinh } from "@/lib/tai-chinh/tham-so-tai-chinh";

import { ThanhTabTaiChinh, type MucTabTaiChinh } from "./thanh-tab-tai-chinh";

export type KhungTrangTaiChinhProps = {
  tab: TabTaiChinh;
  tabs: readonly MucTabTaiChinh[];
  dongPhu: { dai: string; ngan: string };
  nutGhi: React.ReactNode;
  /** Câu "Đang xem tháng chứa ngày …" khi kỳ chung không trọn tháng; null/vắng = không hiện. */
  chuThichKy?: string | null;
  children: React.ReactNode;
};

export function KhungTrangTaiChinh({ tab, tabs, dongPhu, nutGhi, chuThichKy, children }: KhungTrangTaiChinhProps) {
  return (
    <div className="-mx-4 -mt-6 -mb-16 flex flex-col bg-tq-nen px-4 pt-3 pb-16 font-sans md:-mx-6 md:-mb-6 md:px-6 md:pt-6 md:pb-6">
      <div className="mb-2 min-w-0 md:mb-3">
        <h1 className="hidden text-2xl leading-tight font-semibold tracking-[-0.3px] text-tq-chu-dam md:block">Tài chính</h1>
        <p className="min-w-0 truncate text-[13px] text-tq-chu-phu md:mt-1 md:whitespace-normal">
          <span className="hidden md:inline">{dongPhu.dai}</span>
          <span className="md:hidden">{dongPhu.ngan}</span>
        </p>
      </div>
      <ThanhTabTaiChinh tab={tab} tabs={tabs} nutGhi={nutGhi} />
      {chuThichKy ? <p className="-mt-2 mb-3 text-xs text-tq-chu-phu">{chuThichKy}</p> : null}
      <div data-tab-dang-mo={tab}>{children}</div>
    </div>
  );
}
