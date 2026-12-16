"use client";

/**
 * Khối "Việc cần làm" của Tổng quan (spec §4): các việc tài chính tới hạn/sắp tới, ĐỎ trước CAM. Mỗi việc có một
 * nút hành động — link sang trang/tab xử lý, hoặc mở form ĐANG CÓ qua `useGhiNhanh().moForm` (form tự ẩn nút khi
 * không có provider/không đủ quyền). Nhận Promise và đọc bằng `use` — caller bọc `<Suspense>` có khung chờ.
 */
import Link from "next/link";
import { use } from "react";

import { useGhiNhanh } from "@/components/tai-chinh/ghi-nhanh-ngu-canh";
import type { ViecCanLam } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { cn } from "@/lib/utils";

const NUT =
  "inline-flex min-h-11 items-center rounded-lg border border-[#c9c9c9] bg-white px-3 text-[13px] font-medium whitespace-nowrap text-tq-chu-dam hover:bg-[#f7f7f7] md:min-h-9 max-[480px]:col-start-2 max-[480px]:justify-self-start";

export function KhungViecCanLam({ children, dem }: { children: React.ReactNode; dem?: number }) {
  return (
    <section aria-label="Việc cần làm" className="min-w-0 rounded-xl bg-tq-the p-4 shadow-tq-the">
      <h2 className="mb-2 flex items-center gap-2 text-base font-semibold text-tq-chu-dam">
        Việc cần làm
        {dem ? (
          <span className="rounded-full bg-[#fff0d6] px-[7px] py-px text-[11.5px] leading-snug font-bold text-[#7a4f01]">
            {dem}
          </span>
        ) : null}
      </h2>
      {children}
    </section>
  );
}

export function ViecCanLamKhoi({ viec }: { viec: Promise<ViecCanLam[]> }) {
  const danhSach = use(viec);
  const { moForm, duocMo } = useGhiNhanh();
  // Đỏ trước cam, giữ nguyên thứ tự gốc trong cùng mức (sort ổn định).
  const xep = [...danhSach].sort((a, b) => Number(b.muc === "do") - Number(a.muc === "do"));

  return (
    <KhungViecCanLam dem={xep.length}>
      {xep.length === 0 ? (
        <p className="py-3 text-sm text-tq-chu-phu">Không có việc tài chính nào cần làm.</p>
      ) : (
        <ul className="m-0 list-none p-0">
          {xep.map((v) => {
            const hd = v.hanhDong;
            return (
              <li
                key={v.khoa}
                className="grid grid-cols-[10px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 border-t border-[#ececec] py-3 first:border-t-0 first:pt-0.5 max-[480px]:grid-cols-[10px_minmax(0,1fr)]"
              >
                <span
                  role="img"
                  aria-label={v.muc === "do" ? "Tới hạn" : "Sắp tới"}
                  data-muc={v.muc}
                  className={cn("mt-1.5 size-2.5 rounded-full", v.muc === "do" ? "bg-[#c64545]" : "bg-[#e8a55a]")}
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-tq-chu-dam">{v.cauChinh}</div>
                  {v.dongPhu ? <div className="mt-0.5 text-[13px] text-tq-chu-phu">{v.dongPhu}</div> : null}
                </div>
                {hd?.kieu === "link" ? (
                  <Link href={hd.href} className={NUT}>
                    {hd.nhan}
                  </Link>
                ) : hd?.kieu === "form" && duocMo(hd.yeuCau.loai) ? (
                  <button type="button" onClick={() => moForm(hd.yeuCau)} className={NUT}>
                    {hd.nhan}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </KhungViecCanLam>
  );
}
