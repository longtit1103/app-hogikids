"use client";

/** Nút sao chép danh sách đơn hoàn để dán vào khung chat hỗ trợ TikTok; trình duyệt chặn thì phải nói ra. */
import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/** `navigator.clipboard` bị chặn (http, quyền) thì rơi về `execCommand` qua textarea. */
async function saoChepVanBan(chu: string, choDat: HTMLElement): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(chu);
    return true;
  } catch {
    // Textarea phải nằm TRONG ngăn chi tiết: đặt ở `body` thì bẫy focus của hộp thoại giành lại vùng chọn.
    const o = document.createElement("textarea");
    try {
      o.value = chu;
      o.setAttribute("readonly", "");
      o.style.position = "fixed";
      o.style.opacity = "0";
      choDat.appendChild(o);
      o.select();
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      o.remove();
    }
  }
}

export function NutSaoChepDonHoan({ vanBan }: { vanBan: string }) {
  const [ketQua, setKetQua] = useState<"xong" | "hong" | null>(null);
  const hen = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cho = useRef<HTMLDivElement>(null);
  useEffect(() => () => void (hen.current && clearTimeout(hen.current)), []);

  async function chep() {
    const xong = await saoChepVanBan(vanBan, cho.current!);
    setKetQua(xong ? "xong" : "hong");
    if (hen.current) clearTimeout(hen.current);
    hen.current = setTimeout(() => setKetQua(null), 5000);
  }

  return (
    <div ref={cho} className="flex min-w-0 flex-col items-end gap-1">
      <button
        type="button"
        onClick={chep}
        className="min-h-11 rounded-lg bg-[#1a1a1a] px-3 text-[13px] font-medium text-white hover:bg-[#303030] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2c6ecb] md:min-h-9"
      >
        Sao chép danh sách đơn hoàn
      </button>
      {/* Vùng `status` luôn có mặt để trình đọc màn hình đọc được khi chữ xuất hiện. */}
      <p role="status" className={cn("m-0 text-right text-xs empty:hidden", ketQua === "hong" ? "text-tq-xau-chu" : "text-tq-loi-nhuan-chu")}>
        {ketQua === "xong" ? "Đã sao chép, dán vào khung chat hỗ trợ TikTok" : ketQua === "hong" ? "Trình duyệt không cho sao chép" : null}
      </p>
    </div>
  );
}
