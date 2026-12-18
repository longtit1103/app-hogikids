"use client";
/**
 * Biểu đồ cột xếp chồng số cái bán theo ngày × kênh (30 ngày gần nhất, đúng bản mẫu). Tập kênh ĐỘNG: các kênh của bộ
 * lọc trang cộng mọi kênh xuất hiện trong chuỗi (kênh lạ lấy màu xám). Vẽ theo bề rộng thật của khung để chữ không méo;
 * bàn phím: ←/→ chọn ngày, Home/End nhảy đầu/cuối, chú thích ngày đọc được qua vùng `aria-live`.
 */
import { useEffect, useRef, useState } from "react";

import { formatSoDem } from "@/lib/format";
import type { DiemNgaySanPham, KenhLoc } from "@/lib/san-pham/kieu-du-lieu-san-pham";

export const SO_NGAY_BIEU_DO = 30;
const CAO = 168;
const TRAI = 30;
const PHAI = 2;
const TREN = 8;
const DUOI = 22;

const nhanNgay = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Trần trục tung "đẹp" (4, 6, 10, 20, 50…) và chẵn để vạch giữa không lẻ. */
export function tranTrucTung(v: number): number {
  if (v <= 4) return 4;
  const mag = 10 ** Math.floor(Math.log10(v));
  const n = v / mag;
  let m = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
  if (m % 2) m += 1;
  return m;
}

export type KenhVe = { id: string; ten: string; mau: string };

/** Kênh để vẽ: theo thứ tự bộ lọc, rồi kênh lạ có trong chuỗi. */
export function kenhDeVe(kenhLoc: readonly KenhLoc[], chuoi: readonly DiemNgaySanPham[]): KenhVe[] {
  const ra: KenhVe[] = kenhLoc.map((k) => ({ id: k.id, ten: k.ten, mau: k.mau }));
  const co = new Set(ra.map((k) => k.id));
  for (const d of chuoi) for (const id of Object.keys(d.kenh)) if (!co.has(id)) { co.add(id); ra.push({ id, ten: id, mau: "#9a9a9a" }); }
  return ra;
}

export function BieuDoBanNgay({ chuoi, kenh }: { chuoi: readonly DiemNgaySanPham[]; kenh: readonly KenhVe[] }) {
  const ngay = chuoi.slice(-SO_NGAY_BIEU_DO);
  const khung = useRef<HTMLDivElement>(null);
  const [rong, setRong] = useState(560);
  const [chon, setChon] = useState(-1);
  useEffect(() => {
    const e = khung.current;
    if (!e || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setRong(Math.max(240, Math.round(e.clientWidth))));
    ro.observe(e);
    return () => ro.disconnect();
  }, []);

  const n = ngay.length;
  const tong = ngay.map((d) => kenh.reduce((a, k) => a + (d.kenh[k.id]?.soLuong ?? 0), 0));
  const mx = tranTrucTung(Math.max(1, ...tong));
  const ih = CAO - TREN - DUOI;
  const iw = rong - TRAI - PHAI;
  const bw = n ? iw / n : iw;

  const chonTheoChuot = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left - TRAI) / iw) * n);
    setChon(i >= 0 && i < n ? i : -1);
  };
  const khiPhim = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      setChon((c) => Math.max(0, Math.min(n - 1, (c < 0 ? n : c) + (e.key === "ArrowLeft" ? -1 : 1))));
    } else if (e.key === "Home") setChon(0);
    else if (e.key === "End") setChon(n - 1);
  };

  const d = chon >= 0 ? ngay[chon] : null;
  return (
    <div>
      <div
        ref={khung}
        role="group"
        tabIndex={0}
        aria-label="Biểu đồ số cái bán 30 ngày gần nhất theo kênh. Dùng phím mũi tên trái phải để xem từng ngày."
        data-bieu-do-ban
        className="relative w-full"
        onPointerMove={chonTheoChuot}
        onPointerDown={chonTheoChuot}
        onPointerLeave={(e) => e.pointerType === "mouse" && setChon(-1)}
        onKeyDown={khiPhim}
        onBlur={() => setChon(-1)}
      >
        <svg viewBox={`0 0 ${rong} ${CAO}`} width={rong} height={CAO} aria-hidden focusable="false" className="block w-full overflow-visible">
          {[0, mx / 2, mx].map((t) => {
            const y = TREN + ih - (t / mx) * ih;
            return (
              <g key={t}>
                <line x1={TRAI} x2={rong - PHAI} y1={y} y2={y} stroke="#ebebeb" />
                <text x={TRAI - 5} y={y + 4} textAnchor="end" fontSize="11" fill="#616161">
                  {t}
                </text>
              </g>
            );
          })}
          {chon >= 0 ? <rect x={TRAI + chon * bw} y={TREN} width={bw} height={ih} fill="#f1f1f1" /> : null}
          {ngay.map((dn, i) => {
            let y = TREN + ih;
            return (
              <g key={dn.ngay}>
                {kenh.map((k) => {
                  const h = ((dn.kenh[k.id]?.soLuong ?? 0) / mx) * ih;
                  if (h <= 0) return null;
                  y -= h;
                  return <rect key={k.id} x={TRAI + i * bw + 1} y={y} width={Math.max(1, bw - 2)} height={h} fill={k.mau} rx="1" />;
                })}
                {i % 6 === 0 ? (
                  <text x={TRAI + i * bw + bw / 2} y={CAO - 6} textAnchor="middle" fontSize="11" fill="#616161">
                    {nhanNgay(dn.ngay)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
        {d ? (
          <div className="pointer-events-none absolute top-1 z-[5] rounded-lg bg-[#1a1a1a] px-2.5 py-2 text-xs leading-[1.55] whitespace-nowrap text-white" style={{ left: Math.max(0, Math.min(TRAI + chon * bw + bw / 2 + 10, rong - 150)) }}>
            <b className="mb-0.5 block">{nhanNgay(d.ngay)}</b>
            {kenh.map((k) => (
              <div key={k.id} className="flex items-center gap-1.5">
                <i className="size-2 rounded-full" style={{ background: k.mau }} />
                {k.ten}
                <em className="ml-auto pl-3.5 font-semibold not-italic">{formatSoDem(d.kenh[k.id]?.soLuong ?? 0)} cái</em>
              </div>
            ))}
            <div className="mt-0.5 flex justify-between gap-3.5 border-t border-[#4a4a4a] pt-0.5">
              <span>Tổng</span>
              <b>{formatSoDem(tong[chon])} cái</b>
            </div>
          </div>
        ) : null}
        <span className="sr-only" aria-live="polite">
          {d ? `${nhanNgay(d.ngay)}: ${kenh.map((k) => `${k.ten} ${d.kenh[k.id]?.soLuong ?? 0} cái`).join(", ")}` : ""}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1.5 text-[12.5px] text-tq-chu-phu">
        {kenh.map((k) => (
          <span key={k.id} className="inline-flex items-center gap-1.5">
            <i className="inline-block size-2.5 rounded-[3px]" style={{ background: k.mau }} />
            {k.ten}
          </span>
        ))}
      </div>
    </div>
  );
}
