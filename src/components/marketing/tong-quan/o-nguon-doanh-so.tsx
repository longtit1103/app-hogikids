/** Một ô nguồn doanh số: bấm cả ô để mở tab của nguồn. */
import Link from "next/link";

import { HuyHieuSoSanh } from "@/components/tai-chinh/lai-lo/the-so-lai-lo";
import { formatPercent, formatSoDem, formatVnd } from "@/lib/format";
import { huyHieuSoSanh } from "@/lib/tai-chinh/huy-hieu-so-sanh";

/** `null` = chưa biết (hiện "—", không so). `tiTrong` dạng 0..1, `null` = không chia được: bỏ cả phần trăm lẫn thanh. */
export type ONguon = {
  ma: string;
  ten: string;
  href: string;
  doanhSo: number | null;
  truoc: number | null;
  don: number | null;
  tiTrong: number | null;
};

export function ONguonDoanhSo({ ma, ten, href, doanhSo, truoc, don, tiTrong }: ONguon) {
  const phu = [
    tiTrong === null ? null : `${formatPercent(tiTrong * 100)} doanh số`,
    don === null ? null : `${formatSoDem(don)} đơn`,
  ].filter(Boolean);
  return (
    <Link
      href={href}
      data-nguon={ma}
      className="flex min-h-11 min-w-0 flex-col items-start rounded-xl bg-tq-the p-3.5 shadow-tq-the hover:bg-[#f7f7f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2c6ecb]"
    >
      <span className="text-[13px] font-semibold text-[#1d4f91]">{ten} ›</span>
      <b className="my-1 text-xl font-semibold whitespace-nowrap text-tq-chu-dam">{doanhSo === null ? "—" : formatVnd(doanhSo)}</b>
      {doanhSo !== null && truoc !== null ? <HuyHieuSoSanh huyHieu={huyHieuSoSanh(doanhSo, truoc, true)} /> : null}
      {phu.length > 0 ? <span className="mt-1.5 text-[12.5px] text-tq-chu-phu">{phu.join(" · ")}</span> : null}
      {tiTrong === null ? null : (
        <span aria-hidden className="mt-2.5 block h-1.5 w-full overflow-hidden rounded-full bg-[#ebebeb]">
          <i data-thanh className="block h-full bg-[#4a4a4a]" style={{ width: `${Math.min(100, Math.max(0, tiTrong * 100))}%` }} />
        </span>
      )}
    </Link>
  );
}
