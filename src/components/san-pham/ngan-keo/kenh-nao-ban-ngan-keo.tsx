/** "Kênh nào bán": thanh tỉ lệ + danh sách số cái theo từng kênh của kỳ đang chọn. Tập kênh động. */
import type { KenhVe } from "@/components/san-pham/ngan-keo/bieu-do-ban-ngay-ngan-keo";
import { formatSoDem } from "@/lib/format";

const phanTram = (x: number): string => `${(Math.round(x * 1000) / 10).toString().replace(".", ",")}%`;

export function KenhNaoBan({ theoKenh, kenh }: { theoKenh: Record<string, number>; kenh: readonly KenhVe[] }) {
  const tong = kenh.reduce((a, k) => a + (theoKenh[k.id] ?? 0), 0);
  return (
    <div>
      {tong > 0 ? (
        <div role="img" aria-label="Tỉ lệ số cái bán theo kênh" className="mb-2 flex h-3.5 gap-0.5 overflow-hidden rounded-full bg-[#ececec]">
          {kenh.map((k) => (
            <span key={k.id} className="block h-full min-w-0" style={{ width: `${((theoKenh[k.id] ?? 0) / tong) * 100}%`, background: k.mau }} />
          ))}
        </div>
      ) : null}
      <div className="grid gap-1 text-[13px]">
        {kenh.map((k) => (
          <div key={k.id} className="flex items-center gap-2">
            <i className="size-2.5 flex-none rounded-[3px]" style={{ background: k.mau }} />
            {k.ten}
            <b className="ml-auto font-semibold whitespace-nowrap text-tq-chu-dam">
              {formatSoDem(theoKenh[k.id] ?? 0)} cái · {tong ? phanTram((theoKenh[k.id] ?? 0) / tong) : "0,0%"}
            </b>
          </div>
        ))}
      </div>
    </div>
  );
}
