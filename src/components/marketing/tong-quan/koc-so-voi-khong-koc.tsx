/** Hai dòng đơn thật: qua KOC và không qua KOC. Đơn chưa rõ nguồn không thuộc dòng nào. */
import { CanhBaoDuLieuKoc } from "@/components/marketing/koc/canh-bao-du-lieu-koc";
import {
  BANG, DAU_BANG, DONG, GHI_CHU, KHOI, mauLai, ngayThang, O, O_DAU_COT, O_TEN, phanTram, THAN_BANG, TIEU_DE,
} from "@/components/marketing/koc/dinh-dang-koc";
import { gopNhom, laNhomKoc } from "@/components/marketing/koc/gop-nhom-koc";
import { formatSoDem, formatVnd } from "@/lib/format";
import type { DuLieuTabKoc, SoKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { cn } from "@/lib/utils";

const COT_TIEN = ["Lãi còn lại (trước quảng cáo)", "Lãi mỗi đơn (trước quảng cáo)"] as const;

function Hang({ ma, ten, so, chuaBiet }: { ma: string; ten: string; so: SoKoc; chuaBiet: boolean }) {
  return (
    <tr data-nhom={ma} className={DONG}>
      <td className={cn(O_TEN, "font-semibold text-tq-chu-dam")}>{ten}</td>
      <O nhan="Đơn">{chuaBiet ? "—" : formatSoDem(so.don)}</O>
      <O nhan="Tỉ lệ hoàn">{phanTram(so.hoan, so.don)}</O>
      {so.tien ? (
        <>
          <O nhan={COT_TIEN[0]} rong className={chuaBiet ? undefined : mauLai(so.tien.lai)}>
            {chuaBiet ? "—" : formatVnd(so.tien.lai)}
          </O>
          <O nhan={COT_TIEN[1]} rong>
            {so.don > 0 ? formatVnd(so.tien.lai / so.don) : "—"}
          </O>
        </>
      ) : null}
    </tr>
  );
}

export function KocSoVoiKhongKoc({ duLieu, chuaCo, hrefDuocPhep }: {
  duLieu: DuLieuTabKoc;
  /** Chưa ngày nào của kỳ có dữ liệu KOC: nhóm 0 đơn là chưa biết. */
  chuaCo: boolean;
  hrefDuocPhep: readonly string[];
}) {
  const { tong, nhom } = duLieu.nay;
  const coTien = tong.tien !== null;
  const hang = [
    { ma: "qua-koc", ten: "Qua KOC", so: gopNhom(nhom.filter(laNhomKoc), coTien) },
    { ma: "khong-koc", ten: "Không qua KOC", so: gopNhom(nhom.filter((n) => n.nhom === "khong-koc"), coTien) },
  ];
  const chuaRo = nhom.find((n) => n.nhom === "chua-ro")?.don ?? 0;
  const { den } = duLieu.khoangPhu;

  return (
    <section aria-label="KOC so với đơn không qua KOC" className={KHOI}>
      <h2 className={TIEU_DE}>KOC so với đơn không qua KOC</h2>
      <p className={cn(GHI_CHU, "mb-2.5")}>Đơn thật trong app{den ? `. Dữ liệu KOC có tới hết ngày ${ngayThang(den)}` : ""}</p>
      <CanhBaoDuLieuKoc khoangPhu={duLieu.khoangPhu} hrefDuocPhep={hrefDuocPhep} />
      <table className={BANG}>
        <thead className={DAU_BANG}>
          <tr>
            {["Nhóm", "Đơn", "Tỉ lệ hoàn", ...(coTien ? COT_TIEN : [])].map((c) => (
              <th key={c} className={O_DAU_COT}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody className={THAN_BANG}>
          {hang.map((h) => (
            <Hang key={h.ma} {...h} chuaBiet={chuaCo && h.so.don === 0} />
          ))}
        </tbody>
      </table>
      {chuaRo > 0 ? <p className={cn(GHI_CHU, "mt-2")}>{chuaRo} đơn chưa rõ nguồn, không nằm trong hai dòng trên.</p> : null}
    </section>
  );
}
