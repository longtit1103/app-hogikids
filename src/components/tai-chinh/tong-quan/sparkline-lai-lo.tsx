/**
 * Đường nhỏ lợi nhuận ròng 6 tháng trong thẻ Tổng quan (spec §7): SVG thuần, chỉ hiện từ 1024. Đoạn cuối (tháng
 * đang chạy, tạm tính) nét đứt. Nhận Promise (loader không chờ) và đọc bằng `use` — caller bọc `<Suspense>`.
 */
import { use } from "react";

import type { DiemChuoiLaiLo } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";

const W = 92;
const H = 32;
const MAU = "#29845a";

export function SparklineLaiLo({ chuoi }: { chuoi: Promise<DiemChuoiLaiLo[]> }) {
  const rows = use(chuoi);
  if (rows.length < 2) return null;

  const v = rows.map((r) => r.netProfit);
  const cao = Math.max(...v);
  const thap = Math.min(...v);
  const khoang = cao - thap;
  const buoc = (W - 8) / (rows.length - 1);
  // Mọi tháng bằng nhau ⇒ đường phẳng giữa khung (tránh chia cho 0).
  const diem = v.map((x, i): [number, number] => [4 + i * buoc, khoang === 0 ? H / 2 : H - 4 - ((x - thap) / khoang) * (H - 8)]);
  const dau = diem.slice(0, -1);
  const [xc, yc] = diem[diem.length - 1];
  const [xt, yt] = diem[diem.length - 2];
  const nhan = (r: DiemChuoiLaiLo) => `T${Number(r.month.slice(5, 7))}`;

  return (
    <span className="hidden flex-none lg:block">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`Lợi nhuận ròng ${nhan(rows[0])} đến ${nhan(rows[rows.length - 1])}`}>
        <path d={`M${dau.map((p) => p.join(",")).join(" L")}`} fill="none" stroke={MAU} strokeWidth={2} strokeLinecap="round" />
        <path d={`M${xt},${yt} L${xc},${yc}`} fill="none" stroke={MAU} strokeWidth={2} strokeDasharray="3 3" />
        <circle cx={xc} cy={yc} r={3} fill={MAU} />
      </svg>
    </span>
  );
}
