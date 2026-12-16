"use client";

/**
 * A2 trái dưới — biểu đồ đường THEO NGÀY, mỗi kênh một đường màu `Channel.color`. Chỉ số theo thẻ số đang chọn.
 * Chuỗi ngày là khối stream (`use` trong `<Suspense>`); lỗi khối ⇒ hộp lỗi riêng. Chú giải là nút bấm ẩn/hiện từng
 * kênh; kênh có tổng chỉ số = 0 ⇒ "· không có" (không bấm được). Tooltip (rê/chạm) liệt kê từng kênh + Tổng.
 * Bản che chỉ có doanh thu/quảng cáo/số đơn (không có `loiNhuan` trong dữ liệu).
 */
import { Suspense, use, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { HopLoiKhoi, KhungChoKhoi } from "@/components/kenh/so-kenh/hop-loi-khoi";
import { KHOI, TieuDeKhoi } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import type { KhoaChiSo } from "@/components/kenh/so-kenh/the-so-kenh";
import type { ChuoiNgayKenh, ChuoiNgayKenhChe, KetQuaKhoi } from "@/lib/kenh/kieu-du-lieu-kenh";
import { formatSoDem, formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";

type Chuoi = ChuoiNgayKenh | ChuoiNgayKenhChe;
type DiemBatKy = { doanhThu: number; quangCao: number; soDon: number; loiNhuan?: number };

const TIEU_DE: Record<KhoaChiSo, string> = {
  doanhThu: "Doanh thu theo ngày",
  loiNhuan: "Lợi nhuận các kênh theo ngày",
  quangCao: "Quảng cáo theo ngày",
  soDon: "Số đơn theo ngày",
};

const ngayDayDu = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const ngayGon = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Nhãn trục tung rút gọn: "1,5 tr" · "500 nghìn". Số đơn để nguyên. */
function nhanTruc(v: number, laTien: boolean): string {
  if (!laTien) return formatSoDem(v);
  if (v === 0) return "0";
  return Math.abs(v) >= 1e6 ? `${String(+(v / 1e6).toFixed(2)).replace(".", ",")} tr` : `${Math.round(v / 1e3)} nghìn`;
}

/** Thang "tròn" cho trục tung: tối đa ~4 khoảng (1, 2, 2,5, 5 × 10^n); có ngày lỗ thì trục kéo xuống dưới 0. */
function thangTron(max: number, min: number): { ticks: number[]; top: number; bottom: number } {
  const doRong = Math.max(max, 0) - Math.min(min, 0) || 1;
  const e = 10 ** Math.floor(Math.log10(doRong / 4));
  const buoc = [1, 2, 2.5, 5, 10].map((m) => m * e).find((x) => doRong / x <= 4 + 1e-9) ?? doRong / 4;
  const top = Math.ceil(Math.max(max, 0) / buoc - 1e-9) * buoc || buoc;
  const bottom = Math.floor(Math.min(min, 0) / buoc + 1e-9) * buoc;
  const ticks: number[] = [];
  for (let t = bottom; t <= top + 1e-6; t += buoc) ticks.push(Math.round(t * 100) / 100);
  return { ticks, top, bottom };
}

function giaTri(d: DiemBatKy, khoa: KhoaChiSo): number {
  return khoa === "loiNhuan" ? (d.loiNhuan ?? 0) : d[khoa];
}

type PayloadTip = { dataKey?: unknown; name?: unknown; value?: unknown; color?: unknown };

function TooltipKenh({ active, payload, label, laTien }: { active?: boolean; payload?: readonly PayloadTip[]; label?: unknown; laTien: boolean }) {
  if (!active || !payload || payload.length === 0) return null;
  const dinhDang = (v: number) => (laTien ? formatVnd(v) : `${formatSoDem(v)} đơn`);
  const tong = payload.reduce((s, p) => s + (typeof p.value === "number" ? p.value : 0), 0);
  return (
    <div className="rounded-lg bg-[#1a1a1a] px-2.5 py-2 text-xs leading-relaxed text-white shadow-lg">
      <b className="mb-0.5 block text-[12.5px]">{ngayDayDu(String(label))}</b>
      {payload.map((p) => (
        <div key={String(p.dataKey)} className="flex items-center gap-1.5">
          <i className="size-2 flex-none rounded-full ring-1 ring-white/60" style={{ background: String(p.color) }} />
          {String(p.name)}
          <em className="ml-auto pl-3.5 font-semibold not-italic">{dinhDang(Number(p.value))}</em>
        </div>
      ))}
      <div className="mt-1 flex justify-between gap-3.5 border-t border-[#4a4a4a] pt-1 font-semibold">
        <span>Tổng</span>
        <span>{dinhDang(tong)}</span>
      </div>
    </div>
  );
}

function NoiDungBieuDo({ khoi, chiSo }: { khoi: Promise<KetQuaKhoi<Chuoi[]>>; chiSo: KhoaChiSo }) {
  const kq = use(khoi);
  const [an, setAn] = useState<ReadonlySet<string>>(new Set());
  const laTien = chiSo !== "soDon";

  const { cacKenh, diem } = useMemo(() => {
    if (!kq.ok) return { cacKenh: [], diem: [] };
    const cacKenh = kq.duLieu.map((c) => ({
      id: c.kenhId,
      ten: c.ten,
      mau: c.mau,
      tong: c.diem.reduce((s, d) => s + giaTri(d, chiSo), 0),
    }));
    const ngay = [...new Set(kq.duLieu.flatMap((c) => c.diem.map((d) => d.ngay)))].sort();
    const diem = ngay.map((n) => {
      const hang: Record<string, number | string> = { ngay: n };
      for (const c of kq.duLieu) hang[c.kenhId] = giaTri(c.diem.find((d) => d.ngay === n) ?? { doanhThu: 0, quangCao: 0, soDon: 0, loiNhuan: 0 }, chiSo);
      return hang;
    });
    return { cacKenh, diem };
  }, [kq, chiSo]);

  if (!kq.ok) return <HopLoiKhoi loi={kq.loi} ten="biểu đồ theo ngày" />;
  const hien = cacKenh.filter((c) => c.tong !== 0 && !an.has(c.id));
  const khongCoSo = cacKenh.every((c) => c.tong === 0);
  const cacGiaTri = hien.flatMap((c) => diem.map((d) => Number(d[c.id])));
  const thang = thangTron(Math.max(0, ...cacGiaTri), Math.min(0, ...cacGiaTri));

  const bam = (id: string) =>
    setAn((truoc) => {
      const moi = new Set(truoc);
      if (moi.has(id)) moi.delete(id);
      else moi.add(id);
      return moi;
    });

  return (
    <>
      {khongCoSo ? (
        <p className="m-0 flex h-24 items-center justify-center text-[13px] text-tq-chu-phu">Chưa có số liệu trong kỳ này.</p>
      ) : (
        <div className="h-[180px] w-full md:h-[300px]">
          {hien.length === 0 ? (
            <p className="m-0 flex h-full items-center justify-center text-[13px] text-tq-chu-phu">Chọn ít nhất một kênh bên dưới để xem biểu đồ.</p>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={diem} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#ececec" vertical={false} />
                <XAxis dataKey="ngay" tickFormatter={(v) => ngayGon(String(v))} tick={{ fontSize: 11, fill: "#616161" }} axisLine={{ stroke: "#bdbdbd" }} tickLine={false} minTickGap={18} />
                <YAxis domain={[thang.bottom, thang.top]} ticks={thang.ticks} interval={0} tickFormatter={(v) => nhanTruc(Number(v), laTien)} tick={{ fontSize: 11, fill: "#616161" }} axisLine={false} tickLine={false} width={laTien ? 66 : 40} allowDecimals={false} />
                <Tooltip content={(p) => <TooltipKenh {...(p as object)} laTien={laTien} />} isAnimationActive={false} />
                {hien.map((c) => (
                  <Line key={c.id} type="monotone" dataKey={c.id} name={c.ten} stroke={c.mau} strokeWidth={2.2} dot={false} activeDot={{ r: 4, stroke: "#fff", strokeWidth: 1.5 }} isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      )}
      <div role="group" aria-label="Chọn kênh hiển thị trên biểu đồ" className="mt-2.5 flex flex-wrap gap-2">
        {cacKenh.map((c) =>
          c.tong === 0 ? (
            <button key={c.id} type="button" disabled className="inline-flex min-h-11 cursor-default items-center gap-1.5 rounded-full border border-dashed border-[#d4d4d4] bg-[#f7f7f7] px-3 text-[13px] whitespace-nowrap text-tq-chu-phu md:min-h-[34px]">
              <i className="size-2.5 flex-none rounded-full" style={{ background: c.mau }} />
              {c.ten} · không có
            </button>
          ) : (
            <button
              key={c.id}
              type="button"
              aria-pressed={!an.has(c.id)}
              onClick={() => bam(c.id)}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#d4d4d4] px-3 text-[13px] whitespace-nowrap hover:bg-[#f7f7f7] md:min-h-[34px]",
                an.has(c.id) ? "bg-[#f3f3f3] text-tq-chu-phu" : "bg-white",
              )}
            >
              <i className={cn("size-2.5 flex-none rounded-full", an.has(c.id) && "opacity-35")} style={{ background: c.mau }} />
              {c.ten}
            </button>
          ),
        )}
      </div>
    </>
  );
}

export function BieuDoNgayKenh({ chuoiNgay, chiSo, className }: { chuoiNgay: Promise<KetQuaKhoi<Chuoi[]>>; chiSo: KhoaChiSo; className?: string }) {
  return (
    <section aria-label="Biểu đồ theo ngày" className={cn(KHOI, className)}>
      <TieuDeKhoi>{TIEU_DE[chiSo]}</TieuDeKhoi>
      <Suspense fallback={<KhungChoKhoi nhan="biểu đồ theo ngày" className="h-[180px] md:h-[300px]" />}>
        <NoiDungBieuDo khoi={chuoiNgay} chiSo={chiSo} />
      </Suspense>
    </section>
  );
}
