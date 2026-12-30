import { NhanAdsTrongNgay } from "@/components/ads/nhan-ads-trong-ngay";
import { TrangMotKenh } from "@/components/kenh/mot-kenh/trang-mot-kenh";
import { chuanHoaSearchParams } from "@/lib/chuan-hoa-search-params";
import { docLuaChonDaLuu } from "@/lib/date-range-cookie-server";
import { docDuLieuMotKenh } from "@/lib/kenh/doc-du-lieu-mot-kenh";
import { docThamSoMotKenh, giaiKyGocKenh, type SearchParamsKenh } from "@/lib/kenh/tham-so-kenh";
import { quyenGiaVonCua } from "@/lib/queries/che-gia-von-types";
import { yeuCauQuyenTrang } from "@/lib/quyen/cong-trang";
import { coQuyen } from "@/lib/quyen/nguoi-dung-phien";

/**
 * `/kenh/:id` — một kênh (B1–B7). Cổng + kỳ y `/kenh`. Link cũ `?tab=&q=&trang=&trang_thai=` giữ nguyên nghĩa
 * (`docThamSoMotKenh`); `?so_sanh=` cũ bỏ qua lặng lẽ. Kênh lạ ⇒ `redirect("/kenh?loi=khong_tim_thay")` và `?trang=`
 * vượt ⇒ về trang cuối: cả hai NÉM lỗi điều khiển của Next từ TRONG loader — page gọi thẳng, KHÔNG bọc try/catch.
 * `data-khoang-server` nằm ở khung gốc `TrangMotKenh`.
 */
export default async function KenhChiTietPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParamsKenh>;
}) {
  const nd = await yeuCauQuyenTrang("/kenh", "kenh:xem");
  const { id } = await params;
  // Tham số lặp (`?trang_thai=a&trang_thai=b`) là MẢNG lúc chạy ⇒ ép về chuỗi đầu ngay.
  const sp = chuanHoaSearchParams(await searchParams);
  const now = new Date();
  const { rangeGoc, nhanKy } = giaiKyGocKenh(sp, now, await docLuaChonDaLuu(now));

  // GHI DB (sinh chi phí định kỳ của các tháng chạm kỳ) trước khi đọc số — xem loader.
  const du = await docDuLieuMotKenh({
    rangeGoc,
    now,
    quyen: quyenGiaVonCua(nd),
    // Thêm/sửa/xoá chi phí quảng cáo là ghi Sổ chi phí — `chi-phi:sua` (action cũng tự kiểm).
    quyenThaoTac: {
      suaChiPhi: coQuyen(nd, "chi-phi:sua"),
      xemCaiDat: coQuyen(nd, "cai-dat:xem"),
      xemSanPham: coQuyen(nd, "san-pham:xem"),
    },
    kenhId: id,
    thamSo: docThamSoMotKenh(sp),
    nhanKy,
  });

  return (
    <>
      <div className="mb-3 empty:hidden">
        <NhanAdsTrongNgay ky={rangeGoc} bayGio={now} />
      </div>
      <TrangMotKenh du={du} homNay={now} />
    </>
  );
}
