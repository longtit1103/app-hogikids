"use client";

/**
 * B6 — "Doanh thu và quảng cáo theo ngày": cột = doanh thu (màu kênh, cùng nghĩa thẻ B2), đường = quảng cáo SÀN BÁO
 * (`quangCao + tinDungTang`, chưa trừ tín dụng TikTok tặng) trên trục phải riêng; hai trục cùng 4 vạch để thẳng hàng.
 * Kênh không quảng cáo ⇒ chỉ cột. Rê chuột/chạm = tooltip (doanh thu · quảng cáo · số đơn); bàn phím: Tab vào biểu
 * đồ rồi ←/→ chọn ngày, Esc bỏ chọn (số ngày chọn hiện ở dòng dưới, `role="status"`).
 */
import { useId, useState } from "react";
import { Bar, CartesianGrid, Cell, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { buocDep, ngayThang, nhanTrucTien, nhanTrucTienGon, soDem } from "@/components/kenh/mot-kenh/dinh-dang-kenh";
import { khoangNgayDai } from "@/lib/kenh/khoang-ngay-kenh";
import { HoiKenh } from "@/components/kenh/mot-kenh/huy-hieu-kenh";
import type { DiemNgayKenhCheTruong } from "@/lib/kenh/kieu-du-lieu-kenh";
import { formatVnd } from "@/lib/format";
import { tongTinDungChuoiNgay } from "@/lib/kenh/chu-thich-bieu-do-ngay";

/** Dưới bề rộng này (điện thoại) trục dùng nhãn gọn ("500k") để vùng vẽ không bị hai trục ăn mất. */
const RONG_HEP = 480;

const MAU_QC = "#2c6ecb";
const BAC_TRUC = 4;

type DiemVe = { ngay: string; doanhThu: number; qc: number; soDon: number };

function TipNgay({ d, coQc, tinDung }: { d: DiemVe; coQc: boolean; tinDung: boolean }) {
  return (
    <div className="rounded-lg bg-tq-chu-dam px-2.5 py-1.5 text-xs leading-normal text-white shadow-md">
      <b className="mb-0.5 block font-semibold">{ngayThang(d.ngay)}</b>
      <span className="flex justify-between gap-3.5">
        <span>Doanh thu</span>
        <span>{formatVnd(d.doanhThu)}</span>
      </span>
      {coQc ? (
        <span className="flex justify-between gap-3.5">
          <span>Quảng cáo{tinDung ? " (sàn báo)" : ""}</span>
          <span>{formatVnd(d.qc)}</span>
        </span>
      ) : null}
      <span className="flex justify-between gap-3.5">
        <span>Số đơn</span>
        <span>{soDem(d.soDon)}</span>
      </span>
    </div>
  );
}

type TooltipProps = { active?: boolean; payload?: readonly { payload?: DiemVe }[] };

export function BieuDoDoanhThuQuangCao({
  diem,
  mau,
}: {
  diem: DiemNgayKenhCheTruong[];
  /** Màu kênh (`Channel.color`). */
  mau: string;
}) {
  const idMoTa = useId();
  const [chon, setChon] = useState<number | null>(null);
  const [hep, setHep] = useState(false);
  const du: DiemVe[] = diem.map((d) => ({ ngay: d.ngay, doanhThu: d.doanhThu, qc: d.quangCao + d.tinDungTang, soDon: d.soDon }));
  const coQc = du.some((d) => d.qc !== 0);
  // Chú thích "chưa trừ tín dụng" tính theo CHÍNH chuỗi ngày đang vẽ (kỳ biểu đồ có thể dài hơn kỳ tính).
  const tinDungTang = tongTinDungChuoiNgay(diem);
  const coTinDung = tinDungTang > 0;
  const nhanTruc = hep ? nhanTrucTienGon : nhanTrucTien;
  const rongTruc = hep ? 44 : 78;
  const khongCoGi = du.every((d) => d.doanhThu === 0 && d.qc === 0 && d.soDon === 0);
  const bacL = buocDep(Math.max(...du.map((d) => d.doanhThu), 0), BAC_TRUC);
  const bacR = buocDep(Math.max(...du.map((d) => d.qc), 0), BAC_TRUC);
  const ticksL = Array.from({ length: BAC_TRUC + 1 }, (_, i) => bacL * i);
  const ticksR = Array.from({ length: BAC_TRUC + 1 }, (_, i) => bacR * i);

  if (du.length === 0 || khongCoGi) {
    return (
      <section id="bieu-do-ngay" aria-labelledby="bieu-do-tieu-de" className="scroll-mt-20 rounded-xl bg-tq-the px-4 py-3.5 shadow-tq-the">
        <h2 id="bieu-do-tieu-de" className="font-sans text-[15px] font-bold text-tq-chu-dam">Doanh thu và quảng cáo theo ngày</h2>
        <p className="py-9 text-center text-sm text-tq-chu-phu">
          {du.length === 0 ? "Chưa có số liệu theo ngày trong kỳ này." : "Kênh chưa có doanh thu hay quảng cáo trong kỳ này."}
        </p>
      </section>
    );
  }

  const khiPhim = (e: React.KeyboardEvent): void => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setChon((c) => Math.min(du.length - 1, c === null ? 0 : c + 1));
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setChon((c) => Math.max(0, c === null ? du.length - 1 : c - 1));
    } else if (e.key === "Escape") setChon(null);
  };
  const dangChon = chon !== null ? du[chon] : null;

  return (
    <section id="bieu-do-ngay" aria-labelledby="bieu-do-tieu-de" className="scroll-mt-20 rounded-xl bg-tq-the px-4 py-3.5 shadow-tq-the">
      <h2 id="bieu-do-tieu-de" className="font-sans mb-1 text-[15px] font-bold text-tq-chu-dam">
        Doanh thu và quảng cáo theo ngày
      </h2>
      <p className="mb-2.5 text-[12.5px] text-tq-chu-phu">
        {khoangNgayDai(du[0].ngay, du[du.length - 1].ngay)} · rê chuột hoặc chạm vào từng ngày để xem số.
      </p>
      <div
        tabIndex={0}
        role="group"
        aria-label={`Biểu đồ doanh thu${coQc ? " và quảng cáo" : ""} theo ngày. Dùng phím mũi tên trái phải để xem từng ngày.`}
        aria-describedby={idMoTa}
        onKeyDown={khiPhim}
        onBlur={() => setChon(null)}
        onMouseEnter={() => setChon(null)}
        className="h-[210px] w-full rounded-lg outline-offset-[3px] sm:h-[260px]"
      >
        <ResponsiveContainer width="100%" height="100%" onResize={(w) => setHep(w < RONG_HEP)}>
          <ComposedChart data={du} margin={{ top: 10, right: coQc ? 4 : 10, bottom: 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#ececec" vertical={false} />
            <XAxis dataKey="ngay" tickFormatter={(v) => ngayThang(String(v))} tick={{ fontSize: 11, fill: "#616161" }} axisLine={{ stroke: "#bdbdbd" }} tickLine={false} minTickGap={10} />
            <YAxis yAxisId="l" ticks={ticksL} domain={[0, bacL * BAC_TRUC]} tickFormatter={(v) => nhanTruc(Number(v))} tick={{ fontSize: 11, fill: "#616161" }} axisLine={false} tickLine={false} width={rongTruc} />
            {coQc ? (
              <YAxis yAxisId="r" orientation="right" ticks={ticksR} domain={[0, bacR * BAC_TRUC]} tickFormatter={(v) => nhanTruc(Number(v))} tick={{ fontSize: 11, fill: "#1d4f91" }} axisLine={false} tickLine={false} width={rongTruc} />
            ) : null}
            <Tooltip
              cursor={{ fill: "rgba(44,110,203,.10)" }}
              content={({ active, payload }: TooltipProps) => {
                const d = payload?.[0]?.payload;
                return active && d ? <TipNgay d={d} coQc={coQc} tinDung={coTinDung} /> : null;
              }}
            />
            <Bar yAxisId="l" dataKey="doanhThu" name="Doanh thu" maxBarSize={36} radius={[2, 2, 0, 0]} isAnimationActive={false}>
              {du.map((d, i) => (
                <Cell key={d.ngay} fill={mau} fillOpacity={chon === i ? 1 : 0.85} stroke={chon === i ? "#1a1a1a" : undefined} strokeWidth={chon === i ? 2 : 0} />
              ))}
            </Bar>
            {coQc ? (
              <Line yAxisId="r" type="linear" dataKey="qc" name="Quảng cáo" stroke={MAU_QC} strokeWidth={2.5} dot={{ r: 3, fill: MAU_QC, stroke: "#fff", strokeWidth: 1.5 }} isAnimationActive={false} />
            ) : null}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p id={idMoTa} role="status" className="mt-1 min-h-5 text-[12.5px] text-tq-chu">
        {dangChon
          ? `${ngayThang(dangChon.ngay)} · doanh thu ${formatVnd(dangChon.doanhThu)}${coQc ? ` · quảng cáo ${formatVnd(dangChon.qc)}` : ""} · ${soDem(dangChon.soDon)} đơn`
          : ""}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-x-[18px] gap-y-1 text-[12.5px] text-tq-chu">
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden className="inline-block size-2.5 rounded-sm" style={{ background: mau }} />
          Doanh thu
          <HoiKenh khoa="kenh-doanh-thu" nhan="Doanh thu" />
        </span>
        {coQc ? (
          <span className="inline-flex items-center gap-1.5">
            <i aria-hidden className="inline-block h-0 w-4 border-t-[2.5px]" style={{ borderColor: MAU_QC }} />
            Quảng cáo (trục phải)
            <HoiKenh khoa="kenh-quang-cao" nhan="Quảng cáo" />
          </span>
        ) : null}
      </div>
      {coTinDung ? (
        <p className="mt-2.5 text-xs text-tq-chu-phu">
          Quảng cáo theo số sàn báo, chưa trừ tín dụng TikTok tặng ({formatVnd(tinDungTang)}).
          <HoiKenh khoa="tin-dung-tang" nhan="Tín dụng TikTok tặng" />
        </p>
      ) : null}
    </section>
  );
}
