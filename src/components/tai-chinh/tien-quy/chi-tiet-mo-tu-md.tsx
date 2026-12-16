"use client";

/**
 * `<details>` gập sẵn trên điện thoại, mở sẵn từ 768. Mở bằng effect sau hydrate nên HTML server
 * luôn đồng nhất; người dùng tự bấm đóng/mở thì không bị ghi đè lại.
 */
import { useEffect, useRef } from "react";

export function ChiTietMoTuMd({
  tieuDe,
  phu,
  className,
  testid,
  children,
}: {
  tieuDe: string;
  phu?: string;
  className?: string;
  testid?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (typeof window.matchMedia === "function" && window.matchMedia("(min-width: 768px)").matches && ref.current) {
      ref.current.open = true;
    }
  }, []);
  return (
    <details ref={ref} className={className} data-testid={testid}>
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-4 py-2 text-[15px] font-semibold text-tq-chu-dam">
        {tieuDe}
        {phu && <span className="text-[12.5px] font-normal text-tq-chu-phu">{phu}</span>}
      </summary>
      {children}
    </details>
  );
}
