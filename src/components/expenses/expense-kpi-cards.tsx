import { ChuHuyHieuSoKy } from "@/components/tai-chinh/chu-huy-hieu-so-ky";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import type { DateRange } from "@/lib/date-range";
import type { ExpenseSummary } from "@/lib/expenses/expense-queries";
import { nhanKySoSanh } from "@/lib/expenses/so-chi-phi-dieu-huong";
import { formatPercent, formatVnd } from "@/lib/format";
import { huyHieuSoSanh, type HuyHieu } from "@/lib/tai-chinh/huy-hieu-so-sanh";
import { rutTrieu } from "@/lib/tai-chinh/rut-gon-so";
import { cauQuangCaoChuaTruTinDung } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

/**
 * Ba thẻ đầu tab Sổ chi phí — thuần hiển thị (server component). Cả ba số đều là chi phí nên chiều tốt/xấu
 * giống nhau: khoản PHÌNH RA (▲) là xấu, co lại (▼) là tốt (`huyHieuSoSanh(-số, -kỳ trước, false)`).
 * Phép so GIỮ như cũ (khoảng liền trước cùng độ dài, `getExpenseSummary`); nhãn "so dd/MM–dd/MM" ghi đúng
 * khoảng đó. Dưới 768 số tiền rút gọn "55,2 tr" (spec §7).
 */

const CAU_QUANG_CAO_KHONG_SO = "Số ads tự về mỗi đêm từ Meta/TikTok, chưa trừ tín dụng TikTok tặng (đã trừ ở Lãi/Lỗ).";

const LOP_TONE: Record<HuyHieu["tone"], string> = {
  tot: "bg-tq-tot-nen text-tq-tot-chu",
  xau: "bg-tq-xau-nen text-tq-xau-chu",
  trung: "bg-surface-soft text-tq-chu-phu",
};

function HuyHieuSoKy({ hienTai, kyTruoc, nhanKy }: { hienTai: number; kyTruoc: number; nhanKy: string }) {
  // Chi phí lưu số dương; đảo dấu để `huyHieuSoSanh` hiểu đây là khoản chi.
  const h = huyHieuSoSanh(-hienTai, -kyTruoc, false);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      <span
        data-tone={h.tone}
        className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold", LOP_TONE[h.tone])}
      >
        <ChuHuyHieuSoKy chu={h.chu} day={h.day} />
      </span>
      <span className="text-[11px] text-tq-chu-phu">{nhanKy}</span>
    </span>
  );
}

function SoTien({ vnd, className }: { vnd: number; className?: string }) {
  return (
    <>
      <span className={cn("md:hidden", className)}>{rutTrieu(vnd)}</span>
      <span className={cn("hidden md:inline", className)}>{formatVnd(vnd)}</span>
    </>
  );
}

function The({ nhan, hoi, children }: { nhan: string; hoi?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-hairline bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,.04)]">
      <p className="flex items-center text-[13px] text-tq-chu-phu">
        {nhan}
        {hoi}
      </p>
      {children}
    </div>
  );
}

export function ExpenseKpiCards({
  summary,
  range,
  tinDungTiktok = null,
}: {
  summary: ExpenseSummary;
  /** Kỳ đang xem — để nhãn "so …" ghi đúng khoảng liền trước. Thiếu ⇒ "so kỳ trước". */
  range?: DateRange;
  /**
   * Tín dụng TikTok tặng của kỳ (đồng) cho câu "?" Quảng cáo; `null`/vắng ⇒ câu KHÔNG nêu số (người xem không
   * có quyền thấy số lãi/lỗ thì không được đọc ra số tín dụng).
   */
  tinDungTiktok?: number | null;
}) {
  const nhanKy = range ? nhanKySoSanh(range) : "so kỳ trước";
  const top = summary.topCategory;

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      <The nhan="Tổng chi phí" hoi={<DauHoiThuatNgu khoa="tong-chi-phi" nhan="Tổng chi phí" />}>
        <p className="mt-1.5 text-[22px] leading-tight font-semibold text-tq-chu-dam md:text-[26px]">
          <SoTien vnd={summary.total} />
        </p>
        <div className="mt-1.5">
          <HuyHieuSoKy hienTai={summary.total} kyTruoc={summary.totalPrev} nhanKy={nhanKy} />
        </div>
      </The>

      <The nhan="Danh mục lớn nhất">
        <p className="mt-1.5 truncate text-[17px] leading-tight font-semibold text-tq-chu-dam md:text-[22px]">
          {top ? `${top.name} · ${formatPercent(top.pct)}` : "—"}
        </p>
        {top && (
          <p className="mt-1.5 text-xs text-tq-chu-phu">
            <SoTien vnd={top.amount} />
          </p>
        )}
      </The>

      <The
        nhan="Quảng cáo"
        hoi={
          <DauHoiThuatNgu
            nhan="Quảng cáo"
            noiDung={tinDungTiktok === null ? CAU_QUANG_CAO_KHONG_SO : cauQuangCaoChuaTruTinDung(tinDungTiktok)}
          />
        }
      >
        <p className="mt-1.5 text-[22px] leading-tight font-semibold text-tq-chu-dam md:text-[26px]">
          <SoTien vnd={summary.adsTotal} />
        </p>
        <div className="mt-1.5">
          <HuyHieuSoKy hienTai={summary.adsTotal} kyTruoc={summary.adsTotalPrev} nhanKy={nhanKy} />
        </div>
      </The>
    </div>
  );
}
