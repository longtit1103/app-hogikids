/** Khung giữ chỗ trong lúc một khối ở giữa trang còn đang tải, để phần dưới không nhảy. Và câu báo khi khối đó hỏng. */
import { GHI_CHU, KHOI } from "@/components/marketing/koc/dinh-dang-koc";

export function KhungCho({ cao }: { cao: string }) {
  return (
    <div data-khung-cho role="status" className={`${KHOI} ${cao} animate-pulse motion-reduce:animate-none`}>
      <p className={GHI_CHU}>Đang tải…</p>
    </div>
  );
}

export function KhoiHong({ ten }: { ten: string }) {
  return (
    <div role="status" className={KHOI}>
      <p className={GHI_CHU}>Chưa tải được {ten}. Tải lại trang để thử lại.</p>
    </div>
  );
}
