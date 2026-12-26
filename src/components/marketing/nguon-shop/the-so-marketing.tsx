/** Một thẻ số và lưới bốn thẻ của trang Marketing. Lưới đổi số cột theo bề rộng khối chứa nên không cuộn ngang. */
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { HuyHieuSoSanh } from "@/components/tai-chinh/lai-lo/the-so-lai-lo";
import { huyHieuSoSanh, type HuyHieu } from "@/lib/tai-chinh/huy-hieu-so-sanh";

/** Thiếu số một trong hai kỳ, hoặc cả hai bằng 0 ⇒ không có huy hiệu (không dựng "giảm 100%" từ chỗ chưa có số). */
export function huyHieuNeuCo(nay: number | null, truoc: number | null, tangLaTot: boolean | null): HuyHieu | null {
  if (nay === null || truoc === null || (nay === 0 && truoc === 0)) return null;
  return huyHieuSoSanh(nay, truoc, tangLaTot);
}

export function LuoiTheSo({ children }: { children: React.ReactNode }) {
  return (
    <div className="@container">
      <div className="grid grid-cols-2 gap-2.5 @min-[680px]:grid-cols-4 @min-[680px]:gap-3.5">{children}</div>
    </div>
  );
}

export function TheSoMarketing({ khoa, nhan, hoi, cau, huyHieu, children }: {
  khoa: string;
  nhan: string;
  hoi: string;
  /** Chữ nhỏ trước và sau số để thẻ đọc thành một câu. */
  cau?: readonly [string, string];
  huyHieu: HuyHieu | null;
  /** Số đã định dạng. */
  children: React.ReactNode;
}) {
  return (
    <div data-chi-so={khoa} className="flex min-w-0 flex-col gap-1.5 rounded-xl bg-tq-the p-3 shadow-tq-the @min-[680px]:p-3.5">
      <div className="flex items-center text-xs font-medium text-tq-chu-phu">
        <span>{nhan}</span>
        <DauHoiThuatNgu noiDung={hoi} nhan={nhan} />
      </div>
      {cau ? <div className="text-xs text-tq-chu-phu">{cau[0]}</div> : null}
      <div data-so className="text-lg font-semibold tracking-[-0.3px] whitespace-nowrap text-tq-chu-dam tabular-nums @min-[340px]:text-xl @min-[860px]:text-2xl [&>span]:flex-wrap">
        {children}
      </div>
      {cau ? <div className="text-xs text-tq-chu-phu">{cau[1]}</div> : null}
      {huyHieu ? <HuyHieuSoSanh huyHieu={huyHieu} /> : null}
    </div>
  );
}
