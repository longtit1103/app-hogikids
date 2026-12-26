"use client";

/** Ô tìm KOC và ô chọn cách xếp. Đổi một trong hai thì về trang đầu. */
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import type { XepKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { hrefMarketing } from "@/lib/marketing/koc/tham-so-marketing";

/** `canQuyen`: xếp theo tiền lãi/mất — người không xem giá vốn không có (thứ tự dòng cũng để lộ số). */
const CACH_XEP: readonly { khoa: XepKoc; nhan: string; canQuyen?: boolean }[] = [
  { khoa: "lai", nhan: "Lãi còn lại", canQuyen: true },
  { khoa: "mat-vi-hoan", nhan: "Mất vì hoàn", canQuyen: true },
  { khoa: "doanh-thu", nhan: "Doanh thu" },
  { khoa: "so-don", nhan: "Số đơn" },
];

const O_NHAP =
  "min-h-11 min-w-0 rounded-lg border border-[#d4d4d4] bg-white px-2.5 text-base text-tq-chu-dam focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2c6ecb] md:min-h-9 md:text-[13px]";

export function ThanhTimVaXepKoc({ sp, q, xep, coTien }: {
  sp: Record<string, string | undefined>;
  q: string;
  xep: XepKoc;
  coTien: boolean;
}) {
  const router = useRouter();
  const doi = (thamSo: Record<string, string | null>) => router.replace(hrefMarketing(sp, { ...thamSo, trang: null }), { scroll: false });
  const o = useRef<HTMLInputElement>(null);
  /** Chữ tìm mà ô này vừa gửi lên URL (hoặc đang bám theo). */
  const daGui = useRef(q);

  // Ô giữ nguyên (không remount) để không mất con trỏ; chỉ ghi đè chữ khi `q` đổi từ BÊN NGOÀI, không phải do ô gửi.
  useEffect(() => {
    if (q !== daGui.current && o.current) o.current.value = q;
    daGui.current = q;
  }, [q]);

  const chuTim = () => o.current!.value.trim();
  const tim = () => {
    if (chuTim() === q) return;
    daGui.current = chuTim();
    doi({ q: chuTim() || null });
  };

  return (
    <div className="flex w-full flex-wrap gap-2 @min-[680px]:w-auto">
      <form
        role="search"
        className="flex min-w-0 flex-1 @min-[680px]:flex-none"
        onSubmit={(e) => {
          e.preventDefault();
          tim();
        }}
      >
        <input
          ref={o}
          name="q"
          type="search"
          enterKeyHint="search"
          defaultValue={q}
          placeholder="Tìm KOC"
          aria-label="Tìm KOC"
          // Đang bấm sang một link thì không tự tìm: lượt điều hướng này sẽ giành mất cú bấm.
          onBlur={(e) => e.relatedTarget?.closest("a") || tim()}
          className={`${O_NHAP} w-full`}
        />
      </form>
      <select
        value={xep}
        aria-label="Xếp theo"
        onChange={(e) => {
          daGui.current = chuTim();
          doi({ xep: e.target.value, q: chuTim() || null });
        }}
        className={`${O_NHAP} max-w-full`}
      >
        {CACH_XEP.filter((c) => coTien || !c.canQuyen).map((c) => (
          <option key={c.khoa} value={c.khoa}>
            Xếp theo: {c.nhan}
          </option>
        ))}
      </select>
    </div>
  );
}
