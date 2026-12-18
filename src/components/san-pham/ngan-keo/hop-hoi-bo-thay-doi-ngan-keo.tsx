"use client";
/** Hộp "Bỏ thay đổi chưa lưu?" — mặc định tiêu điểm ở nút an toàn "Ở lại", Esc cũng là "Ở lại". */
import { useEffect, useRef } from "react";

export function HopHoiBoThayDoi({ soDoi, khiOLai, khiBo }: { soDoi: number; khiOLai: () => void; khiBo: () => void }) {
  const nutOLai = useRef<HTMLButtonElement>(null);
  useEffect(() => nutOLai.current?.focus(), []);
  return (
    <div className="fixed inset-0 z-[97] flex items-center justify-center bg-black/50 p-4" data-hoi-lai>
      <div role="alertdialog" aria-modal="true" aria-labelledby="hoi-bo-tt" aria-describedby="hoi-bo-nd" className="w-full max-w-[380px] rounded-[14px] bg-white p-5 shadow-2xl">
        <h3 id="hoi-bo-tt" className="mb-1.5 font-sans text-base font-semibold">
          Bỏ thay đổi chưa lưu?
        </h3>
        <p id="hoi-bo-nd" className="mb-3.5 text-[13.5px] text-tq-chu">
          Bạn đang có {soDoi} thay đổi chưa lưu. Nếu tiếp tục, các thay đổi này sẽ mất.
        </p>
        <div className="flex flex-wrap justify-end gap-2">
          <button ref={nutOLai} type="button" onClick={khiOLai} className="min-h-11 rounded-lg border border-[#d4d4d4] bg-white px-3.5 text-sm font-medium">
            Ở lại sửa tiếp
          </button>
          <button type="button" onClick={khiBo} className="min-h-11 rounded-lg bg-tq-chu-dam px-3.5 text-sm font-medium text-white">
            Bỏ thay đổi
          </button>
        </div>
      </div>
    </div>
  );
}
