"use client";

/** Biểu đồ "Xu hướng ngày": lượt truy cập do TikTok báo cạnh số đơn hợp lệ từ Pancake, mỗi đường một trục. */
import { format, parse } from "date-fns";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { formatSoDem as soGon } from "@/lib/format";

function dayLabel(dateStr: string): string {
  return format(parse(dateStr, "yyyy-MM-dd", new Date()), "dd/MM");
}

function fullDayLabel(dateStr: string): string {
  return format(parse(dateStr, "yyyy-MM-dd", new Date()), "dd/MM/yyyy");
}

type ChartTooltipPayloadItem = { dataKey?: unknown; value?: unknown };

function XuHuongTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: readonly ChartTooltipPayloadItem[];
  label?: unknown;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const luotTruyCap = payload.find((p) => p.dataKey === "luotTruyCap")?.value;
  const donPancake = Number(payload.find((p) => p.dataKey === "donPancake")?.value ?? 0);
  return (
    <div className="rounded-lg border border-hairline bg-canvas p-2.5 text-xs shadow-sm">
      <p className="font-medium text-ink">{fullDayLabel(String(label))}</p>
      <div className="mt-1 flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-4 text-ink">
          <span>Lượt truy cập (sàn)</span>
          <span>{luotTruyCap === null || luotTruyCap === undefined ? "—" : soGon(Number(luotTruyCap))}</span>
        </div>
        <div className="flex items-center justify-between gap-4 text-ink">
          <span>Đơn hợp lệ</span>
          <span>{soGon(donPancake)}</span>
        </div>
      </div>
    </div>
  );
}

type DiemXuHuong = { date: string; luotTruyCap: number | null; donPancake: number };

export function XuHuongNgayChart({ diem }: { diem: DiemXuHuong[] }) {
  return (
    <div className="rounded-xl bg-tq-the p-3 shadow-tq-the md:px-4 md:py-3.5">
      <h3 className="font-sans text-base font-semibold text-tq-chu-dam">Xu hướng ngày</h3>
      <p className="text-xs text-muted-foreground">Lượt truy cập (sàn) vs Đơn hợp lệ</p>
      <div className="mt-4 h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={diem} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e6dfd8" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(v) => dayLabel(String(v))}
              tick={{ fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis yAxisId="traffic" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} width={56} />
            <YAxis
              yAxisId="orders"
              orientation="right"
              allowDecimals={false}
              tick={{ fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={40}
            />
            <Tooltip content={XuHuongTooltip} />
            {/* --primary (globals.css) — HEX trực tiếp: CSS custom property không resolve nhất quán
                qua thuộc tính SVG `stroke` (cùng lý do đã ghi ở `trang-chu/mau-trang-chu.ts`). */}
            <Line
              yAxisId="traffic"
              type="monotone"
              dataKey="luotTruyCap"
              name="Lượt truy cập (sàn)"
              stroke="#cc785c"
              strokeWidth={2}
              dot={false}
              connectNulls={false}
            />
            <Line
              yAxisId="orders"
              type="monotone"
              dataKey="donPancake"
              name="Đơn hợp lệ"
              stroke="#5db8a6"
              strokeWidth={2}
              strokeDasharray="4 4"
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Trục trái: lượt truy cập do sàn báo (đứt quãng ở ngày chưa có số). Trục phải: số đơn hợp lệ Pancake.
      </p>
    </div>
  );
}
