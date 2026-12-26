/** Hàng thẻ số (tối đa bốn) dùng chung cho Tổng quan và tab KOC. */
import { GHI_CHU, HoiKoc } from "@/components/marketing/koc/dinh-dang-koc";
import { HuyHieuSoSanh } from "@/components/tai-chinh/lai-lo/the-so-lai-lo";
import type { KhoaTuDienKoc } from "@/lib/marketing/koc/tu-dien-koc";
import type { HuyHieu } from "@/lib/tai-chinh/huy-hieu-so-sanh";
import { cn } from "@/lib/utils";

/** `huyHieu` vắng ⇒ không so kỳ trước: thiếu số thì để trống, không vẽ mức giảm giả. */
export type TheSo = { khoa: string; nhan: string; hoi: KhoaTuDienKoc; so: string; huyHieu?: HuyHieu; mau?: string; phu?: string };

export function HangTheSo({ the }: { the: TheSo[] }) {
  return (
    <div className="@container">
      <div className={cn("grid grid-cols-2 gap-2.5", the.length > 3 ? "@min-[680px]:grid-cols-4" : "@min-[680px]:grid-cols-3")}>
        {the.map((t) => (
          <div key={t.khoa} data-the={t.khoa} className="flex min-w-0 flex-col items-start gap-1 rounded-xl bg-tq-the p-3 shadow-tq-the @min-[680px]:p-3.5">
            <p className="m-0 text-xs font-medium text-tq-chu-phu">
              {t.nhan}
              <HoiKoc khoa={t.hoi} nhan={t.nhan} />
            </p>
            <p className={cn("m-0 text-lg font-semibold tracking-[-0.3px] whitespace-nowrap tabular-nums @min-[340px]:text-xl @min-[860px]:text-2xl", t.mau ?? "text-tq-chu-dam")}>
              {t.so}
            </p>
            {t.huyHieu ? <HuyHieuSoSanh huyHieu={t.huyHieu} /> : null}
            {t.phu ? <p className={GHI_CHU}>{t.phu}</p> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
