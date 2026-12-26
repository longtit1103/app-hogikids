"use client";

/**
 * Biểu đồ cột 12 tháng gần nhất (spec §3, §6): đổi chỉ số bằng chip (lợi nhuận ròng · doanh thu · chi phí vận
 * hành), cột tháng đang xem ĐẬM, tháng hiện tại sọc + "tạm tính". Chuỗi là `computeMonthlyTrend(12)` — luôn kết
 * thúc ở THÁNG HIỆN TẠI; tháng đang xem ngoài 12 tháng ⇒ không cột đậm.
 *
 * Bấm cột = chọn kỳ qua `useDateRange` (cùng cookie với bộ chọn kỳ trên thanh trên — không có bộ chọn tháng
 * trong trang): tháng hiện tại ⇒ preset "this_month", tháng khác ⇒ trọn tháng đó. Mỗi tháng còn có một nút ẩn có
 * nhãn để dùng bàn phím/trình đọc màn hình (Recharts không có điều hướng bàn phím).
 */
import { endOfMonth, format, startOfMonth } from "date-fns";
import Link from "next/link";
import { useId, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { NhanMoi } from "@/components/tai-chinh/nhan-moi";
import { useDateRange } from "@/components/shell/date-range-provider";
import { formatPercent, formatVnd } from "@/lib/format";
import type { DiemChuoiLaiLo } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { rutTrieu } from "@/lib/tai-chinh/rut-gon-so";
import { cn } from "@/lib/utils";

/** Một tháng của chuỗi kèm hai trường dựng thêm cho biểu đồ (`doanhThu` = sau voucher; `chiPhiVanHanh` dương). */
export type DiemBieuDo12 = DiemChuoiLaiLo;

type ChiSo = "ln" | "dt" | "cp";

const CHIP: ReadonlyArray<{ chiSo: ChiSo; nhan: string; mau: string }> = [
  { chiSo: "ln", nhan: "Lợi nhuận ròng", mau: "#29845a" },
  { chiSo: "dt", nhan: "Doanh thu", mau: "#2c6ecb" },
  { chiSo: "cp", nhan: "Chi phí vận hành", mau: "#e8a55a" },
];

const gtri = (d: DiemBieuDo12, c: ChiSo): number => (c === "ln" ? d.netProfit : c === "dt" ? d.doanhThu : d.chiPhiVanHanh);

/** "yyyy-MM" → [năm, tháng] (cắt chuỗi, không qua múi giờ). */
function namThang(month: string): [number, number] {
  return [Number(month.slice(0, 4)), Number(month.slice(5, 7))];
}

/** "Tháng 10/2026" (+ " (tạm tính)" cho tháng hiện tại). */
export function nhanThang(month: string, tamTinh: boolean): string {
  const [n, t] = namThang(month);
  return `Tháng ${t}/${n}${tamTinh ? " (tạm tính)" : ""}`;
}

/** Nhãn trục: "T10"; tháng 1 không đứng đầu chuỗi (vắt năm) thêm năm: "T1/27". */
export function nhanTrucThang(month: string, viTri: number): string {
  const [n, t] = namThang(month);
  return t === 1 && viTri > 0 ? `T1/${String(n).slice(2)}` : `T${t}`;
}

/** Dòng tooltip: "Tháng 10/2026 · Lợi nhuận ròng 41.300.000 ₫ · bằng 13,9% doanh thu". */
export function nhanTooltip(d: DiemBieuDo12, chiSo: ChiSo, tamTinh: boolean): string {
  const ten = CHIP.find((c) => c.chiSo === chiSo)?.nhan ?? "";
  const so = gtri(d, chiSo);
  const tiLe = chiSo !== "dt" && d.doanhThu > 0 ? ` · bằng ${formatPercent((so / d.doanhThu) * 100)} doanh thu` : "";
  return `${nhanThang(d.month, tamTinh)} · ${ten} ${formatVnd(so)}${tiLe}`;
}

type DiemVe = { nhanTruc: string; gt: number; chon: boolean; tamTinh: boolean; tip: string };

function TooltipCot({ active, payload }: { active?: boolean; payload?: ReadonlyArray<{ payload?: DiemVe }> }) {
  const d = payload?.[0]?.payload;
  if (!active || !d) return null;
  return (
    <div data-testid="tooltip-bieu-do-12-thang" className="rounded-lg bg-white px-3 py-2 text-xs text-tq-chu shadow-tq-the">
      {d.tip}
    </div>
  );
}

export function BieuDo12Thang({
  chuoi,
  thangChon,
  homNay,
}: {
  chuoi: DiemBieuDo12[];
  /** Tháng chứa `range.to` của kỳ đang xem. */
  thangChon: Date;
  /** Có thì hiện nhãn "Mới" cạnh tiêu đề (tự tắt theo ngày). */
  homNay?: Date;
}) {
  const { selectPreset, applyCustomRange } = useDateRange();
  const [chiSo, setChiSo] = useState<ChiSo>("ln");
  const idSoc = `soc-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  // Chuỗi luôn đủ 12 tháng (tháng không có số vẫn có dòng 0) ⇒ rỗng CHỈ khi đọc lỗi (dự phòng của loader). Nói ra,
  // đừng biến mất — mất biểu đồ lặng lẽ trông như "chưa có dữ liệu".
  if (chuoi.length === 0) {
    return (
      <p data-testid="bieu-do-12-thang-loi" className="rounded-xl bg-tq-the p-4 text-sm text-tq-chu-phu shadow-tq-the">
        Không đọc được số 12 tháng gần nhất — tải lại trang sau ít phút.
      </p>
    );
  }

  const mau = CHIP.find((c) => c.chiSo === chiSo)?.mau ?? "#29845a";
  const cuoi = chuoi.length - 1;
  const keyChon = format(thangChon, "yyyy-MM");
  const viTriChon = chuoi.findIndex((d) => d.month === keyChon);
  const thangHienTai = namThang(chuoi[cuoi].month)[1];

  const diem: DiemVe[] = chuoi.map((d, i) => ({
    nhanTruc: nhanTrucThang(d.month, i),
    gt: gtri(d, chiSo),
    chon: i === viTriChon,
    tamTinh: i === cuoi,
    tip: nhanTooltip(d, chiSo, i === cuoi),
  }));

  function chonThang(i: number) {
    if (i === cuoi) {
      selectPreset("this_month");
      return;
    }
    const [n, t] = namThang(chuoi[i].month);
    const dau = startOfMonth(new Date(n, t - 1, 1));
    applyCustomRange({ from: dau, to: endOfMonth(dau) });
  }

  return (
    <section aria-label="Biểu đồ 12 tháng" className="rounded-xl bg-tq-the p-4 shadow-tq-the">
      <div className="mb-2 flex flex-wrap items-center gap-x-1.5 gap-y-2">
        <h2 className="text-[15px] font-semibold text-tq-chu-dam">12 tháng gần nhất</h2>
        {homNay ? <NhanMoi homNay={homNay} className="ml-0" /> : null}
        <div role="group" aria-label="Chỉ số biểu đồ" className="flex flex-wrap items-center gap-2 md:ml-auto">
          {CHIP.map((c) => (
            <button
              key={c.chiSo}
              type="button"
              aria-pressed={c.chiSo === chiSo}
              onClick={() => setChiSo(c.chiSo)}
              className="inline-flex min-h-11 flex-none items-center rounded-full border border-[#c9c9c9] bg-white px-3 text-[13px] whitespace-nowrap hover:bg-[#f7f7f7] aria-pressed:border-[#1a1a1a] aria-pressed:bg-[#1a1a1a] aria-pressed:text-white md:min-h-[34px]"
            >
              {c.nhan}
            </button>
          ))}
        </div>
      </div>

      <div className="h-[210px] w-full cursor-pointer md:h-[240px]" data-testid="bieu-do-12-thang">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={diem}
            margin={{ top: 12, right: 6, bottom: 0, left: 0 }}
            onClick={(st) => {
              const i = Number(st.activeTooltipIndex);
              if (Number.isInteger(i) && i >= 0 && i < chuoi.length) chonThang(i);
            }}
          >
            <defs>
              <pattern id={idSoc} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="7" height="7" fill={mau} />
                <rect width="3" height="7" fill="#ffffff" opacity={0.5} />
              </pattern>
            </defs>
            <CartesianGrid vertical={false} stroke="#ececec" />
            <XAxis
              dataKey="nhanTruc"
              tickLine={false}
              axisLine={false}
              interval={0}
              tick={(p: { x?: number | string; y?: number | string; index?: number; payload?: { value?: string | number } }) => {
                const i = p.index ?? 0;
                const chon = diem[i]?.chon === true;
                const x = Number(p.x);
                const y = Number(p.y);
                return (
                  <g>
                    <text x={x} y={y + 12} textAnchor="middle" fontSize={11} fontWeight={chon ? 700 : 400} fill={chon ? "#1a1a1a" : "#616161"}>
                      {String(p.payload?.value ?? "")}
                    </text>
                    {i === cuoi ? (
                      <text x={x} y={y + 25} textAnchor="middle" fontSize={10} fill="#616161">
                        tạm tính
                      </text>
                    ) : null}
                  </g>
                );
              }}
              height={36}
            />
            <YAxis
              width={46}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: "#616161" }}
              tickFormatter={(v: number) => (v === 0 ? "0 tr" : rutTrieu(v))}
            />
            <Tooltip content={<TooltipCot />} cursor={false} isAnimationActive={false} />
            <Bar dataKey="gt" radius={3} maxBarSize={38} isAnimationActive={false}>
              {diem.map((d, i) => (
                <Cell
                  key={chuoi[i].month}
                  fill={d.tamTinh ? `url(#${idSoc})` : mau}
                  fillOpacity={d.chon ? 1 : 0.45}
                  stroke={d.chon ? "#1a1a1a" : "none"}
                  strokeWidth={d.chon ? 1.5 : 0}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <ul className="sr-only">
        {chuoi.map((d, i) => (
          <li key={d.month}>
            <button
              type="button"
              aria-label={nhanThang(d.month, i === cuoi)}
              aria-current={i === viTriChon ? "true" : undefined}
              onClick={() => chonThang(i)}
              className={cn("focus-visible:not-sr-only focus-visible:underline")}
            >
              {nhanThang(d.month, i === cuoi)}
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-tq-chu-phu">
        <span>{`Cột đậm = tháng đang chọn · cột sọc = T${thangHienTai} tạm tính`}</span>
        <Link href="/kenh" className="inline-flex min-h-11 items-center text-[#0b57d0] underline underline-offset-2">
          Xem theo kênh
        </Link>
      </div>
    </section>
  );
}
