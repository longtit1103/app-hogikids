import { docTinhTrangAdsTrongNgay } from "@/lib/ads/tinh-trang-ads-trong-ngay";
import type { DateRange } from "@/lib/date-range";
import { boQuaLoiCanhBao } from "@/lib/nhac-viec/doc-tin-hieu-nhac-viec";
import { cn } from "@/lib/utils";

/**
 * Dòng "Quảng cáo hôm nay là số tạm, cập nhật lúc HH:mm" — chỉ hiện khi kỳ đang xem có hôm nay. SERVER-ONLY. Đọc hỏng thì
 * ẩn dòng này, không kéo sập trang.
 */
export async function NhanAdsTrongNgay({ ky, bayGio }: { ky: DateRange; bayGio: Date }) {
  // `ky.to` có thể đã kẹp về "bây giờ" nên so với đầu ngày VN, không so với `bayGio`.
  const dauHomNay = new Date(bayGio);
  dauHomNay.setHours(0, 0, 0, 0);
  if (ky.to < dauHomNay || ky.from > bayGio) return null;
  const t = await docTinhTrangAdsTrongNgay(bayGio).catch(boQuaLoiCanhBao("adsTrongNgay", null));
  if (t === null) return null;
  return (
    <p
      data-testid="nhan-ads-trong-ngay"
      className={cn("m-0 text-[13px]", t.canhBao ? "font-medium text-warning" : "text-tq-chu-phu")}
    >
      {t.cau}
    </p>
  );
}
