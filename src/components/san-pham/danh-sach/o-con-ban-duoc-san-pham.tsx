/**
 * Ô "Còn bán được": hết hàng / không bán 30–60 ngày / "≈ N ngày" kèm thanh (≤7 ngày đỏ, ≤14 cam, >180 xám).
 * Chữ lấy từ `conBanDuoc` + `khongBan` do lớp thuần tính sẵn — không tính lại ở đây.
 */
import type { DongHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import { formatSoDem } from "@/lib/format";

export function OConBanDuoc({ d }: { d: Pick<DongHienThi, "ton" | "conBanDuoc" | "khongBan"> }) {
  if (d.ton <= 0) {
    return d.conBanDuoc === null ? (
      <span className="text-tq-chu-phu">—</span>
    ) : (
      <span className="inline-block rounded-md bg-tq-xau-nen px-2 py-px font-bold text-tq-xau-chu">Hết hàng</span>
    );
  }
  if (d.conBanDuoc === null) {
    return <span className="text-tq-chu-phu">Không bán {d.khongBan === 60 ? "60" : "30"}&nbsp;ngày</span>;
  }
  const con = d.conBanDuoc;
  const mau = con <= 7 ? "bg-[#c64545]" : con <= 14 ? "bg-[#e8a55a]" : con > 180 ? "bg-[#c4c4c4]" : "bg-[#8a8a8a]";
  const rong = Math.max(4, Math.min(100, (con / 90) * 100));
  return (
    <>
      <span className="font-semibold whitespace-nowrap text-tq-chu-dam">≈&nbsp;{formatSoDem(con)}&nbsp;ngày</span>
      <span aria-hidden className="mt-[5px] block h-[5px] max-w-[110px] overflow-hidden rounded-full bg-[#ececec] lg:max-w-full">
        <i className={`block h-full rounded-full ${mau}`} style={{ width: `${rong.toFixed(0)}%` }} />
      </span>
    </>
  );
}

