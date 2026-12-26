/** Hàng số tổng TikTok (đơn thật, so trọn kỳ trước) và dòng quảng cáo đã chi. */
import Link from "next/link";

import { GHI_CHU, LIEN_KET, mauLai, phanTram } from "@/components/marketing/koc/dinh-dang-koc";
import { HangTheSo, type TheSo } from "@/components/marketing/koc/hang-the-so";
import { coTheVaoHref } from "@/components/shell/nav-config";
import { formatSoDem, formatVnd } from "@/lib/format";
import { huyHieuDiem } from "@/lib/kenh/chenh-diem-va-mau-kenh";
import { hrefMotKenh } from "@/lib/kenh/tham-so-kenh";
import type { DuLieuTabKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { huyHieuSoSanh, type HuyHieu } from "@/lib/tai-chinh/huy-hieu-so-sanh";

/** Tỉ lệ so tỉ lệ tính bằng điểm; hoàn tăng là xấu. Thiếu một kỳ ⇒ "—". */
function huyHieuHoan(nay: number | null, truoc: number | null): HuyHieu {
  if (nay === null || truoc === null) return { chu: "—", tone: "trung" };
  return huyHieuDiem((nay - truoc) * 100, true) ?? { chu: "không đổi", tone: "trung" };
}

export function SoTongTiktok({ duLieu, sp, hrefDuocPhep }: {
  duLieu: DuLieuTabKoc;
  sp: Record<string, string | undefined>;
  /** Trang người xem vào được. Không vào được mục Kênh thì bỏ hẳn link, chỉ còn số quảng cáo. */
  hrefDuocPhep: readonly string[];
}) {
  const nay = duLieu.nay.tong;
  const truoc = duLieu.truoc.tong;
  const hoanTruoc = truoc.don > 0 ? truoc.hoan / truoc.don : null;
  const the: TheSo[] = [
    { khoa: "don", nhan: "Đơn TikTok", hoi: "koc-don", so: formatSoDem(nay.don), huyHieu: huyHieuSoSanh(nay.don, truoc.don, true) },
    { khoa: "doanh-thu", nhan: "Doanh thu", hoi: "koc-doanh-thu", so: formatVnd(nay.doanhThu), huyHieu: huyHieuSoSanh(nay.doanhThu, truoc.doanhThu, true) },
    { khoa: "hoan", nhan: "Tỉ lệ hoàn", hoi: "koc-ti-le-hoan", so: phanTram(nay.hoan, nay.don), huyHieu: huyHieuHoan(duLieu.tiLeHoanChung, hoanTruoc) },
  ];
  if (nay.tien) {
    the.push({
      khoa: "lai",
      nhan: "Lãi còn lại (trước quảng cáo)",
      hoi: "koc-lai-con-lai",
      so: formatVnd(nay.tien.lai),
      huyHieu: huyHieuSoSanh(nay.tien.lai, truoc.tien?.lai ?? 0, true),
      mau: mauLai(nay.tien.lai),
      phu: nay.tien.donThieuGiaVon > 0 ? `${nay.tien.donThieuGiaVon} đơn thiếu giá vốn` : undefined,
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <HangTheSo the={the} />
      <p className={GHI_CHU}>
        Quảng cáo đã chi <span className="whitespace-nowrap">{formatVnd(duLieu.chiQuangCao)}</span>
        {duLieu.tinDungTang > 0 ? (
          <>
            {" "}(đã trừ tín dụng TikTok tặng <span className="whitespace-nowrap">{formatVnd(duLieu.tinDungTang)}</span>)
          </>
        ) : null}
        .{" "}
        {coTheVaoHref(hrefDuocPhep, "/kenh") ? (
          <Link href={hrefMotKenh("tiktok", sp)} className={`${LIEN_KET} inline-flex min-h-11 items-center md:min-h-0`}>
            {nay.tien ? "Xem lãi sau quảng cáo và chi phí khác ở mục Kênh" : "Xem mục Kênh"}
          </Link>
        ) : null}
      </p>
    </div>
  );
}
