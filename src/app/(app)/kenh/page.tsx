import { NhanAdsTrongNgay } from "@/components/ads/nhan-ads-trong-ngay";
import { ChannelNotFoundToast } from "@/components/kenh/channel-not-found-toast";
import { TrangSoKenh } from "@/components/kenh/so-kenh/trang-so-kenh";
import { chuanHoaSearchParams } from "@/lib/chuan-hoa-search-params";
import { docLuaChonDaLuu } from "@/lib/date-range-cookie-server";
import { docDuLieuSoKenh } from "@/lib/kenh/doc-du-lieu-so-kenh";
import { docThamSoSoKenh, giaiKyGocKenh, type SearchParamsKenh } from "@/lib/kenh/tham-so-kenh";
import { quyenGiaVonCua } from "@/lib/queries/che-gia-von-types";
import { yeuCauQuyenTrang } from "@/lib/quyen/cong-trang";
import { coQuyen } from "@/lib/quyen/nguoi-dung-phien";

/**
 * `/kenh` — so các kênh (A1–A5). Kỳ theo bộ chọn kỳ toàn cục (#254: `tu/den` > `range` > cookie > "Tháng này");
 * loader tự kẹp kỳ tính + giải kỳ so sánh từ kỳ GỐC. Thiếu `gia-von-loi-nhuan:xem` ⇒ loader dựng bản che ở server.
 * `data-khoang-server` + tiêu đề "Kênh" nằm ở khung gốc `TrangSoKenh` (page KHÔNG đặt lại — e2e đòi đúng một khung).
 * Toast `?loi=khong_tim_thay` là đích chuyển hướng của `/kenh/:id` kênh lạ.
 */
export default async function KenhPage({ searchParams }: { searchParams: Promise<SearchParamsKenh> }) {
  const nd = await yeuCauQuyenTrang("/kenh", "kenh:xem");
  const quyen = quyenGiaVonCua(nd);
  // Tham số lặp (`?xep=a&xep=b`) là MẢNG lúc chạy ⇒ ép về chuỗi đầu ngay.
  const sp = chuanHoaSearchParams(await searchParams);
  const now = new Date();
  const { rangeGoc, nhanKy } = giaiKyGocKenh(sp, now, await docLuaChonDaLuu(now));

  // GHI DB (sinh chi phí định kỳ của các tháng chạm kỳ) trước khi đọc số — xem loader.
  const du = await docDuLieuSoKenh({
    rangeGoc,
    now,
    quyen,
    quyenThaoTac: {
      suaChiPhi: coQuyen(nd, "chi-phi:sua"),
      xemCaiDat: coQuyen(nd, "cai-dat:xem"),
      xemSanPham: coQuyen(nd, "san-pham:xem"),
    },
    thamSo: docThamSoSoKenh(sp, quyen.coQuyenGiaVon),
    nhanKy,
  });

  return (
    <>
      <ChannelNotFoundToast />
      <div className="mb-3 empty:hidden">
        <NhanAdsTrongNgay ky={rangeGoc} bayGio={now} />
      </div>
      <TrangSoKenh du={du} homNay={now} />
    </>
  );
}
