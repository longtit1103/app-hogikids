/** Bốn số của một nguồn, có so kỳ trước. Ở đây chỉ định dạng; `null` hiện "—" và không có huy hiệu. */
import { type ChiSoNguon, huyHieuCua } from "@/components/marketing/nguon-shop/so-sanh-nguon";
import { LuoiTheSo, TheSoMarketing } from "@/components/marketing/nguon-shop/the-so-marketing";
import { TU_DIEN_NGUON_SHOP } from "@/components/marketing/nguon-shop/tu-dien-nguon-shop";
import { formatSoDem, formatVnd } from "@/lib/format";

export function HangSoNguon({ chiSo, ghiChu }: { chiSo: readonly ChiSoNguon[]; ghiChu: string }) {
  return (
    <section aria-label="Số của nguồn">
      <LuoiTheSo>
        {chiSo.map((c) => (
          <TheSoMarketing key={c.khoa} khoa={c.khoa} nhan={c.nhan} hoi={TU_DIEN_NGUON_SHOP[c.khoa]} huyHieu={huyHieuCua(c)}>
            {c.nay === null ? "—" : c.khoa === "doanh-so" ? formatVnd(c.nay) : formatSoDem(c.nay)}
          </TheSoMarketing>
        ))}
      </LuoiTheSo>
      <p className="mt-2 text-xs text-tq-chu-phu">{ghiChu}</p>
    </section>
  );
}
