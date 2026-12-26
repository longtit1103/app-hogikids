/**
 * "KOC cần xem lại": mỗi người một dòng lý do bằng lời. Ai vào danh sách và thứ tự đã tính sẵn ở `canXemLaiKoc`.
 * Thiếu dữ liệu KOC thì danh sách trống KHÔNG được đọc thành "không có ai".
 */
import Link from "next/link";

import { GHI_CHU, HoiKoc, KHOI, LIEN_KET, phanTram, tenKoc, TIEU_DE } from "@/components/marketing/koc/dinh-dang-koc";
import { formatPercent, formatVnd } from "@/lib/format";
import type { DongCanXemLai } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { hrefMarketing } from "@/lib/marketing/koc/tham-so-marketing";
import { cn } from "@/lib/utils";

const SO_DONG_HIEN = 5;
const SO_VOI_CHUNG = { cao: "cao hơn", ngang: "ngang", thap: "thấp hơn" } as const;

function LyDo({ k, chung }: { k: DongCanXemLai; chung: number | null }) {
  const { tien } = k;
  const phan: React.ReactNode[] = [];
  // Khoản TikTok vẫn trả cho đơn hoàn KHÔNG nằm trong lãi: nói "đang lỗ" mà bỏ nó là có thể gỡ nhầm người.
  const vanTra =
    tien && k.tiktokVanTra ? <>{k.tiktokVanTra.don} đơn hoàn TikTok vẫn trả {formatVnd(k.tiktokVanTra.tien)}</> : null;
  const dangLo = tien !== null && k.lyDo.includes("lo");
  if (tien && dangLo) {
    phan.push(<b className="text-tq-xau-chu">Đang lỗ {formatVnd(-tien.lai)} trước quảng cáo</b>);
    if (vanTra) phan.push(vanTra);
  }
  if (k.lyDo.includes("hoan-nhieu")) {
    phan.push(
      <>
        Hoàn {k.hoan}/{k.don} đơn ({phanTram(k.hoan, k.don)})
        {chung === null ? "" : `, ${SO_VOI_CHUNG[k.mucHoan]} mức chung ${formatPercent(chung * 100)}`}
        {k.mauHayHoan ? `. Hay hoàn nhất: ${k.mauHayHoan}` : ""}
      </>,
    );
    if (vanTra && !dangLo) phan.push(vanTra);
  }
  if (tien && k.hoan > 0) {
    phan.push(
      <>
        Mất vì hoàn
        {/* Chưa chốt được đồng nào thì không in "0 ₫": số thật chưa biết, không phải bằng không. */}
        {tien.matViHoan === 0 && tien.donChuaChotPhi > 0
          ? `: chưa ghi phí, ${tien.donChuaChotPhi} đơn`
          : ` ${formatVnd(tien.matViHoan)}${tien.donChuaChotPhi > 0 ? ` (${tien.donChuaChotPhi} đơn chưa ghi phí)` : ""}`}
        {tien.lai > 0 ? (
          <>
            , <b className="text-tq-loi-nhuan-chu">vẫn lãi {formatVnd(tien.lai)}</b> trước quảng cáo
          </>
        ) : null}
      </>,
    );
  }
  if (tien && tien.donThieuGiaVon > 0) phan.push(<>{tien.donThieuGiaVon} đơn thiếu giá vốn</>);
  return (
    <p className="m-0 mt-1 text-[13px] leading-snug break-words">
      {phan.map((p, i) => (
        <span key={i}>
          {i > 0 ? " · " : ""}
          {p}
        </span>
      ))}
    </p>
  );
}

export function CanXemLai({ ds, chung, sp, coTien, thieuDuLieu, cauChuaCo, chuaRo }: {
  ds: DongCanXemLai[];
  chung: number | null;
  sp: Record<string, string | undefined>;
  coTien: boolean;
  thieuDuLieu: boolean;
  /** Cả kỳ chưa có ngày nào dữ liệu KOC phủ tới: câu này thay mọi kết luận. */
  cauChuaCo: string | null;
  /** Số đơn chưa rõ nguồn: còn thì "không có ai" chỉ đúng trên các đơn đã có dữ liệu. */
  chuaRo: number;
}) {
  const dong = (k: DongCanXemLai) => {
    const href = hrefMarketing(sp, { creator: k.koc });
    return (
      <div key={k.koc} data-can-xem={k.koc} className="flex flex-col items-start gap-2 border-t border-[#ebebeb] py-3 @min-[680px]:flex-row @min-[680px]:items-center @min-[680px]:justify-between @min-[680px]:gap-3">
        <div className="min-w-0">
          <Link href={href} scroll={false} className={cn(LIEN_KET, "inline-flex min-h-11 items-center text-sm font-semibold break-all md:min-h-0")}>
            {tenKoc(k.koc)}
          </Link>
          <LyDo k={k} chung={chung} />
        </div>
        <Link href={href} scroll={false} className="inline-flex min-h-11 flex-none items-center rounded-lg border border-[#d4d4d4] bg-white px-3 text-[13px] font-medium whitespace-nowrap text-tq-chu-dam hover:bg-[#f7f7f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2c6ecb] md:min-h-9">
          Xem đơn hoàn
        </Link>
      </div>
    );
  };
  const conLai = ds.slice(SO_DONG_HIEN);

  return (
    <section aria-label="KOC cần xem lại" className={KHOI}>
      <h2 className={TIEU_DE}>
        KOC cần xem lại
        {ds.length > 0 ? (
          <span className="rounded-full bg-[#ffe8cc] px-2 py-0.5 text-xs font-medium whitespace-nowrap text-[#7a3e00]">{ds.length} người</span>
        ) : null}
        <HoiKoc khoa={coTien ? "koc-can-xem-lai" : "koc-can-xem-lai-nv"} nhan="KOC cần xem lại" />
      </h2>
      <p className={cn(GHI_CHU, "mb-2.5")}>
        {coTien ? "Đang lỗ, hoặc" : "Có"} từ 3 đơn hoàn trở lên. KOC dưới 5 đơn không tính vào đây.
      </p>
      {cauChuaCo ? (
        <p className={GHI_CHU}>{cauChuaCo}</p>
      ) : ds.length === 0 && chuaRo > 0 ? (
        <p className={GHI_CHU}>Trong các đơn đã có dữ liệu, chưa có KOC nào cần xem lại (còn {chuaRo} đơn chưa rõ nguồn).</p>
      ) : thieuDuLieu ? (
        <p className={cn(GHI_CHU, "mb-2")}>Dữ liệu KOC đang thiếu nên chưa kết luận được đủ ai cần xem lại.</p>
      ) : ds.length === 0 ? (
        <p className={GHI_CHU}>Kỳ này chưa có KOC nào cần xem lại.</p>
      ) : null}
      {ds.slice(0, SO_DONG_HIEN).map(dong)}
      {conLai.length > 0 ? (
        <details className="group">
          <summary className={cn(LIEN_KET, "flex min-h-11 cursor-pointer items-center border-t border-[#ebebeb] text-[13px] font-medium md:min-h-9")}>
            <span className="group-open:hidden">Xem tất cả {ds.length} người</span>
            <span className="hidden group-open:inline">Thu gọn</span>
          </summary>
          {conLai.map(dong)}
        </details>
      ) : null}
    </section>
  );
}
