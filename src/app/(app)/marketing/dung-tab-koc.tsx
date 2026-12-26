/**
 * Dựng tab KOC, kèm ngăn chi tiết khi URL có `?creator=`. SERVER-ONLY.
 *
 * Bảng chờ xong mới trả (phải biết số dòng để đưa trang vượt về trang cuối); ngăn chi tiết stream riêng, chậm hay hỏng
 * cũng không kéo theo tab.
 */
import Link from "next/link";
import { Suspense } from "react";

import { GHI_CHU, KHOI, LIEN_KET, tenKoc } from "@/components/marketing/koc/dinh-dang-koc";
import { NganChiTietKoc } from "@/components/marketing/koc/ngan-chi-tiet-koc";
import { TabKoc } from "@/components/marketing/koc/tab-koc";
import { DONG_MOI_TRANG_MARKETING } from "@/components/marketing/phan-trang-marketing";
import type { DateRange } from "@/lib/date-range";
import type { ChiTietKoc, XepKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { hrefMarketing } from "@/lib/marketing/koc/tham-so-marketing";
import { locVaXepKoc } from "@/lib/marketing/koc/tong-hop-koc";
import { docSoTrang, veTrangCuoiNeuVuot } from "@/lib/pagination";
import type { QuyenGiaVon } from "@/lib/queries/che-gia-von-types";
import { docChiTietKoc } from "@/lib/reports/marketing/koc/doc-chi-tiet-koc";
import { docDuLieuTabKoc } from "@/lib/reports/marketing/koc/doc-du-lieu-tab-koc";
import { boLoiChoSuspense } from "@/lib/tai-chinh/bo-loi-cho-suspense";
import { cn } from "@/lib/utils";

type Sp = Record<string, string | undefined>;

/** Không có ngăn để mở thì phải nói vì sao: "không có đơn" và "đọc hỏng" là hai câu khác nhau. */
async function NganKoc({ cho, koc, sp, khoangNgay, quyen, tiLeHoanChung }: {
  cho: Promise<ChiTietKoc | null | "LOI">;
  koc: string;
  sp: Sp;
  khoangNgay: string;
  quyen: QuyenGiaVon;
  tiLeHoanChung: number | null;
}) {
  const chiTiet = await cho;
  if (chiTiet !== null && chiTiet !== "LOI") {
    return <NganChiTietKoc chiTiet={chiTiet} nhanKy={khoangNgay} coQuyenGiaVon={quyen.coQuyenGiaVon} tiLeHoanChung={tiLeHoanChung} />;
  }
  return (
    <div role="status" className={KHOI}>
      <p className={GHI_CHU}>
        {chiTiet === "LOI" ? (
          "Chưa tải được chi tiết KOC này. Tải lại trang để thử lại."
        ) : (
          <>
            <b className="break-all">{tenKoc(koc)}</b> chưa có đơn nào trong kỳ này. Đổi kỳ để xem đơn cũ hơn.
          </>
        )}{" "}
        <Link href={hrefMarketing(sp, { creator: null })} scroll={false} className={cn(LIEN_KET, "inline-flex min-h-11 items-center md:min-h-0")}>
          Bỏ chọn KOC này
        </Link>
      </p>
    </div>
  );
}

export async function dungTabKoc({ ky, sp, hrefDuocPhep, rangeGoc, now, quyen, xep, q, creator, khoangNgay }: {
  /** Kỳ đang xem đã kẹp về hôm nay. */
  ky: { tu: string; den: string };
  sp: Sp;
  hrefDuocPhep: readonly string[];
  /** Kỳ CHƯA kẹp của bộ chọn; hai bộ đọc tự kẹp và tự giải kỳ so sánh. */
  rangeGoc: DateRange;
  now: Date;
  quyen: QuyenGiaVon;
  xep: XepKoc;
  q: string;
  /** `""` = nhóm TikTok không báo tên, vẫn là một ngăn hợp lệ; `null` = không mở ngăn. */
  creator: string | null;
  /** Khoảng ngày bằng số: ngăn chép nó vào văn bản gửi TikTok, "Tháng này" thì người nhận không hiểu. */
  khoangNgay: string;
}) {
  const cho =
    creator === null
      ? null
      : boLoiChoSuspense<ChiTietKoc | null | "LOI">(docChiTietKoc(creator, rangeGoc, now, quyen), "LOI", "ngăn chi tiết KOC", "marketing");
  const duLieu = await docDuLieuTabKoc(rangeGoc, now, quyen);
  const trang = docSoTrang(sp.trang);
  veTrangCuoiNeuVuot({
    duongDan: "/marketing",
    sp,
    trang,
    tong: locVaXepKoc(duLieu.nay.koc, q, xep).length,
    soDongMoiTrang: DONG_MOI_TRANG_MARKETING,
  });
  return (
    <>
      {cho !== null && creator !== null ? (
        <Suspense fallback={null}>
          <NganKoc cho={cho} koc={creator} sp={sp} khoangNgay={khoangNgay} quyen={quyen} tiLeHoanChung={duLieu.tiLeHoanChung} />
        </Suspense>
      ) : null}
      <TabKoc duLieu={duLieu} ky={ky} hrefDuocPhep={hrefDuocPhep} sp={sp} xep={xep} q={q} trang={trang} />
    </>
  );
}
