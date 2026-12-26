import Link from "next/link";

import { formatVnd } from "@/lib/format";
import { hrefMoDonHang } from "@/lib/orders/doc-tham-so-don-hang";
import type { DonPhiHoanGhiNham } from "@/lib/reports/phi-hoan-ghi-nham";

/** Khối "Phí đơn hoàn Pancake ghi nhầm" trong đối soát TikTok. CHỈ CẢNH BÁO — luật và lý do ở `phi-hoan-ghi-nham.ts`. */
export function DoiSoatPhiHoanGhiNham({ danhSach }: { danhSach: DonPhiHoanGhiNham[] }) {
  if (danhSach.length === 0) return null;
  const tong = danhSach.reduce((s, d) => s + d.truThua, 0);
  return (
    <div className="mt-3 border-t border-hairline pt-3" data-testid="doi-soat-phi-hoan-ghi-nham">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-ink">Phí đơn hoàn Pancake ghi nhầm</p>
        <p className="font-serif tabular-nums text-error">Lãi/Lỗ đang trừ thừa {formatVnd(tong)}</p>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Pancake lấy tiền hàng TikTok trừ lại làm phí sàn, nên Lãi/Lỗ trừ nhiều hơn phí thật. App không tự sửa: báo hỗ trợ
        Pancake sửa phí của đơn, số sẽ tự về khi đồng bộ lại.
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-hairline text-left text-xs text-muted-foreground">
              <th className="py-1.5 pr-2 font-normal">Đơn</th>
              <th className="py-1.5 pr-2 text-right font-normal">Phí Pancake ghi</th>
              <th className="py-1.5 pr-2 text-right font-normal">Phí TikTok giữ thật</th>
              <th className="py-1.5 text-right font-normal">Trừ thừa</th>
            </tr>
          </thead>
          <tbody>
            {danhSach.map((d) => (
              <tr key={d.id} className="border-b border-hairline/60 last:border-0">
                <td className="py-1.5 pr-2">
                  <Link href={hrefMoDonHang(d.id)} className="text-ink underline-offset-2 hover:underline">
                    #{d.code}
                  </Link>
                  <span className="ml-1 text-xs text-muted-foreground" title={d.pancakeId}>
                    …{d.pancakeId.slice(-6)}
                  </span>
                </td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{formatVnd(d.phiApp)}</td>
                <td className="py-1.5 pr-2 text-right tabular-nums">{formatVnd(d.phiThat)}</td>
                <td className="py-1.5 text-right tabular-nums text-error">{formatVnd(d.truThua)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
