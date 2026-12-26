/**
 * Màn trống của tab Live shop: chỉ dùng khi shop không live trên những ngày đã có số (không phiên VÀ khối live bằng 0).
 * Còn ngày chưa có số thì câu phải dừng ở ngày cuối đã có.
 */
import Link from "next/link";

import { KHOI } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import { formatVnd } from "@/lib/format";
import { hrefMarketing } from "@/lib/marketing/koc/tham-so-marketing";

export function LiveShopTrong({ toiNgay, doanhSoLiveKoc, sp }: {
  /** `dd/MM` ngày cuối đã có số; `null` = mọi ngày của kỳ đã có số. */
  toiNgay: string | null;
  doanhSoLiveKoc: number | null;
  sp: Record<string, string | undefined>;
}) {
  return (
    <section className={KHOI}>
      <h2 className="font-sans text-base font-semibold text-tq-chu-dam">
        {toiNgay === null ? "Shop chưa live buổi nào trong kỳ này" : `Tới hết ngày ${toiNgay}, shop chưa live buổi nào trong kỳ này.`}
      </h2>
      <p className="mt-1 text-[13px] text-tq-chu-phu">
        {doanhSoLiveKoc === null ? null : <>Live của KOC mang về {formatVnd(doanhSoLiveKoc)} (số do TikTok báo). </>}
        <Link href={hrefMarketing(sp, { tab: "koc", xem: "live" })} className="inline-flex min-h-11 items-center underline underline-offset-2 md:min-h-0">
          Xem live của KOC
        </Link>
      </p>
    </section>
  );
}
