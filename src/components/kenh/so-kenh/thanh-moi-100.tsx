"use client";

/**
 * Thanh 5 đoạn "mỗi 100 đ doanh thu" của một kênh (A3): giá vốn · phí sàn · quảng cáo · chi phí khác · còn lại.
 * Số ghi trong đoạn khi đoạn ≥ 7; chữ trắng/đen theo độ tương phản (`chuTren`). Rê chuột / chạm đoạn ⇒ chú thích
 * "X đ trên mỗi 100 đ · số tiền · cùng kỳ Y đ" (vẽ qua portal vì khung xếp hạng là `@container`, giữ `fixed` nằm
 * trong khung). Chuột bấm đoạn = mở kênh (bấm vào link phủ cả dòng); chạm = chỉ hiện chú thích.
 * Dưới thanh: bảng rộng ⇒ "Còn lại 30,0 đ"; thẻ hẹp ⇒ năm chip có số.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { le1 } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import { chuTren, PHAN_100 } from "@/lib/kenh/chenh-diem-va-mau-kenh";
import type { ChiSoKenh } from "@/lib/kenh/chi-so-kenh";
import { NGUONG_SO_TRONG_DOAN } from "@/lib/kenh/nguong-kenh";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";

/** "45" hoặc "15,5". */
const nhanSo = (v: number) => (Number.isInteger(v) ? String(v) : le1(v));

/** Nửa bề rộng tối đa của chú thích — để kẹp tâm chú thích không tràn mép màn hình. */
const HALF_TIP = 160;

type Tip = { chu: string; x: number; y: number };

export function ThanhMoi100({ a, b }: { a: ChiSoKenh; b: ChiSoKenh }) {
  const m = a.moi100;
  const m0 = b.moi100;
  const [tip, setTip] = useState<Tip | null>(null);

  // Chạm/bấm ra ngoài thanh hoặc cuộn ⇒ đóng chú thích.
  useEffect(() => {
    if (!tip) return;
    const dong = () => setTip(null);
    const khiBam = (e: PointerEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest("[data-doan-thanh]")) dong();
    };
    document.addEventListener("pointerdown", khiBam);
    window.addEventListener("scroll", dong, { passive: true });
    return () => {
      document.removeEventListener("pointerdown", khiBam);
      window.removeEventListener("scroll", dong);
    };
  }, [tip]);

  if (!m) return null;
  const tien = { giaVon: a.giaVon, phiSan: a.phiSan, quangCao: a.quangCao, khac: a.khac, conLai: a.loiNhuan };
  const cacDoan = PHAN_100.filter((p) => m[p.khoa] > 0);
  const moTa = PHAN_100.map((p) => `${p.nhan} ${le1(m[p.khoa])} đ`).join(", ");

  const hien = (e: React.SyntheticEvent<HTMLElement>, khoa: (typeof PHAN_100)[number]) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTip({
      chu: `${khoa.nhan}: ${le1(m[khoa.khoa])} đ trên mỗi 100 đ · ${formatVnd(tien[khoa.khoa])} · cùng kỳ ${m0 ? `${le1(m0[khoa.khoa])} đ` : "—"}`,
      x: r.left + r.width / 2,
      y: r.top,
    });
  };

  return (
    <>
      <div role="img" aria-label={`Mỗi 100 đ doanh thu: ${moTa}`} className="flex h-[22px] w-full gap-px overflow-hidden rounded-full bg-white">
        {cacDoan.map((p) => (
          <span
            key={p.khoa}
            data-doan-thanh={p.khoa}
            style={{ flex: `${m[p.khoa]} 1 0`, background: p.mau, color: chuTren(p.mau) }}
            className="relative z-[2] flex min-w-0 cursor-default items-center justify-center overflow-hidden text-xs font-bold whitespace-nowrap"
            onPointerEnter={(e) => e.pointerType === "mouse" && hien(e, p)}
            onPointerLeave={(e) => e.pointerType === "mouse" && setTip(null)}
            onPointerDown={(e) => e.pointerType !== "mouse" && hien(e, p)}
            onClick={(e) => {
              // chuột: bấm đoạn = mở kênh; chạm: chỉ chú thích (link phủ cả dòng nằm ngay dưới)
              if ((e.nativeEvent as PointerEvent).pointerType === "touch") return;
              e.currentTarget.closest("[data-hang-kenh]")?.querySelector<HTMLAnchorElement>("a[data-lien-ket-hang]")?.click();
            }}
          >
            {m[p.khoa] >= NGUONG_SO_TRONG_DOAN ? nhanSo(m[p.khoa]) : ""}
          </span>
        ))}
      </div>
      <div className="mt-1 hidden text-[12.5px] text-tq-chu-phu @min-[980px]:block">
        {m.conLai < 0 ? (
          <>
            Lỗ <b className="font-bold text-tq-xau-chu">{le1(-m.conLai)} đ</b>
          </>
        ) : (
          <>
            Còn lại <b className="font-bold text-tq-loi-nhuan-chu">{le1(m.conLai)} đ</b>
          </>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5 @min-[980px]:hidden">
        {cacDoan.map((p) => (
          <span
            key={p.khoa}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-xs whitespace-nowrap",
              p.khoa === "conLai" ? (m.conLai < 0 ? "bg-tq-xau-nen font-bold text-tq-xau-chu" : "bg-tq-tot-nen font-bold text-tq-tot-chu") : "bg-[#f1f1f1] text-tq-chu",
            )}
          >
            <i className="size-2 flex-none rounded-full" style={{ background: p.mau }} />
            {p.khoa === "conLai" ? "Còn lại" : p.nhan} {nhanSo(m[p.khoa])}
          </span>
        ))}
      </div>
      {tip
        ? createPortal(
            <div
              role="tooltip"
              style={{ left: Math.min(Math.max(tip.x, HALF_TIP), window.innerWidth - HALF_TIP), top: tip.y - 8, transform: "translate(-50%, -100%)" }}
              className="pointer-events-none fixed z-[96] max-w-[min(320px,calc(100vw-16px))] rounded-lg bg-[#1a1a1a] px-2.5 py-[7px] text-xs leading-snug text-white"
            >
              {tip.chu}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
