/** Quảng cáo đã chi và phần doanh thu có GMV Max. Là lớp chồng lên các nguồn, không phải một nguồn. */
import Link from "next/link";

import { GHI_CHU, HoiKoc, KHOI, TIEU_DE } from "@/components/marketing/koc/dinh-dang-koc";
import { formatPercent, formatVnd } from "@/lib/format";
import { hrefMarketing } from "@/lib/marketing/koc/tham-so-marketing";

export function QuangCaoGopSuc({ chi, tiTrong, sp }: {
  chi: number;
  /** Phần doanh thu có GMV Max, 0..1; `null` = chưa có số, bỏ câu. */
  tiTrong: number | null;
  sp: Record<string, string | undefined>;
}) {
  return (
    <section aria-label="Quảng cáo góp sức" className={KHOI}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className={TIEU_DE}>
          Quảng cáo góp sức bao nhiêu
          <HoiKoc khoa="koc-gop-suc-quang-cao" nhan="Quảng cáo góp sức" />
        </h2>
        <Link
          href={hrefMarketing(sp, { tab: "quang-cao" })}
          className="inline-flex min-h-11 items-center rounded-lg border border-[#d4d4d4] bg-white px-3 text-[13px] font-medium whitespace-nowrap text-tq-chu-dam hover:bg-[#f7f7f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2c6ecb] md:min-h-9"
        >
          Xem quảng cáo
        </Link>
      </div>
      <p className="m-0 mb-1">
        Đã chi <b className="whitespace-nowrap">{formatVnd(chi)}</b>.
        {tiTrong === null ? null : (
          <>
            {" "}
            <b>{formatPercent(tiTrong * 100)}</b> doanh thu TikTok có quảng cáo GMV Max.
          </>
        )}
      </p>
      {tiTrong === null ? null : <p className={GHI_CHU}>Phần này đã nằm trong các nguồn ở trên, không cộng thêm.</p>}
    </section>
  );
}
