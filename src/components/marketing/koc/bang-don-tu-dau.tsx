/** "KOC so với đơn không qua KOC": mỗi đơn đúng một nhóm nguồn, dòng Tổng khớp hàng số ở tab Tổng quan. */
import {
  BANG, DAU_BANG, DONG, GHI_CHU, HoiKoc, KHOI, mauLai, NHAN_NHOM, O, O_DAU_COT, O_TEN, phanTram, Phu, THAN_BANG, TIEU_DE,
} from "@/components/marketing/koc/dinh-dang-koc";
import { HuyHieuSoSanh } from "@/components/tai-chinh/lai-lo/the-so-lai-lo";
import { formatSoDem, formatVnd } from "@/lib/format";
import { huyHieuDiem } from "@/lib/kenh/chenh-diem-va-mau-kenh";
import type { DuLieuTabKoc, SoKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { huyHieuSoSanh } from "@/lib/tai-chinh/huy-hieu-so-sanh";
import { cn } from "@/lib/utils";

/** `truoc` vắng ⇒ không so kỳ trước. `chuaBiet` ⇒ chưa có dữ liệu KOC để biết nhóm có đơn hay không, mọi số là "—". */
function HangNhom({ ma, ten, so, truoc, tongDon, hoi, chuaBiet }: {
  ma: string; ten: string; so: SoKoc; truoc?: SoKoc; tongDon: number; hoi?: React.ReactNode; chuaBiet?: boolean;
}) {
  const laTong = ma === "tong";
  if (chuaBiet) {
    const cot = ["Đơn", "% đơn", "Doanh thu", "Tỉ lệ hoàn"];
    if (so.tien) cot.push("Lãi còn lại (trước quảng cáo)", "Lãi mỗi đơn (trước quảng cáo)");
    return (
      <tr data-nhom={ma} className={DONG}>
        <td className={cn(O_TEN, "font-semibold text-tq-chu-dam")}>{ten}</td>
        {cot.map((c) => (
          <O key={c} nhan={c} rong={c.startsWith("Lãi")}>—</O>
        ))}
      </tr>
    );
  }
  const diem = truoc && so.don > 0 && truoc.don > 0 ? huyHieuDiem((so.hoan / so.don - truoc.hoan / truoc.don) * 100, true) : null;
  return (
    <tr data-nhom={ma} className={cn(DONG, laTong && "-mx-2 rounded-lg bg-[#fafafa] px-2 font-semibold text-tq-chu-dam")}>
      <td className={cn(O_TEN, "font-semibold text-tq-chu-dam", laTong && "@min-[680px]:pl-0")}>
        {ten}
        {hoi}
      </td>
      <O nhan="Đơn">
        {formatSoDem(so.don)}
        {truoc && (so.don > 0 || truoc.don > 0) ? (
          <Phu>
            <HuyHieuSoSanh huyHieu={huyHieuSoSanh(so.don, truoc.don, true)} />
          </Phu>
        ) : null}
      </O>
      <O nhan="% đơn">{phanTram(so.don, tongDon)}</O>
      <O nhan="Doanh thu">{formatVnd(so.doanhThu)}</O>
      <O nhan="Tỉ lệ hoàn">
        {phanTram(so.hoan, so.don)}
        {diem ? (
          <Phu>
            <HuyHieuSoSanh huyHieu={diem} />
          </Phu>
        ) : null}
      </O>
      {so.tien ? (
        <>
          <O nhan="Lãi còn lại (trước quảng cáo)" rong className={mauLai(so.tien.lai)}>
            {formatVnd(so.tien.lai)}
          </O>
          <O nhan="Lãi mỗi đơn (trước quảng cáo)" rong>
            {so.don > 0 ? formatVnd(so.tien.lai / so.don) : "—"}
          </O>
        </>
      ) : null}
    </tr>
  );
}

/** `chuaCo` = chưa ngày nào của kỳ có dữ liệu KOC. */
export function BangDonTuDau({ duLieu, chuaCo }: { duLieu: DuLieuTabKoc; chuaCo: boolean }) {
  const { tong, nhom } = duLieu.nay;
  // Nhóm so theo cùng số ngày đã có dữ liệu KOC; dòng Tổng không phụ thuộc dữ liệu đó nên so trọn kỳ như hàng thẻ.
  const nhomTruoc = duLieu.truocCungSoNgay?.nhom;
  const tongTruoc = duLieu.soSanhNhomDuoc ? duLieu.truoc.tong : undefined;
  const chuaRo = nhom.find((n) => n.nhom === "chua-ro")?.don ?? 0;

  return (
    <section aria-label="KOC so với đơn không qua KOC" className={KHOI}>
      <h2 className={TIEU_DE}>
        KOC so với đơn không qua KOC
        <HoiKoc khoa="koc-don-tu-dau" nhan="KOC so với đơn không qua KOC" />
      </h2>
      <p className={cn(GHI_CHU, "mb-2.5")}>Đơn thật trong app. Mỗi đơn chỉ nằm ở một nhóm, cộng lại đúng bằng tổng</p>
      {tong.don === 0 ? <p className={cn(GHI_CHU, "mb-2")}>Kỳ này chưa có đơn TikTok nào.</p> : null}
      <table className={BANG}>
        <thead className={DAU_BANG}>
          <tr>
            <th className={O_DAU_COT}>Nguồn</th>
            <th className={O_DAU_COT}>Đơn</th>
            <th className={O_DAU_COT}>% đơn</th>
            <th className={O_DAU_COT}>Doanh thu</th>
            <th className={O_DAU_COT}>Tỉ lệ hoàn</th>
            {tong.tien ? (
              <>
                <th className={O_DAU_COT}>Lãi còn lại (trước quảng cáo)</th>
                <th className={O_DAU_COT}>
                  Lãi mỗi đơn (trước quảng cáo)
                  <HoiKoc khoa="koc-lai-moi-don" nhan="Lãi mỗi đơn" />
                </th>
              </>
            ) : null}
          </tr>
        </thead>
        <tbody className={THAN_BANG}>
          {nhom.map((n) => (
            <HangNhom
              key={n.nhom}
              ma={n.nhom}
              ten={NHAN_NHOM[n.nhom]}
              so={n}
              truoc={nhomTruoc?.find((x) => x.nhom === n.nhom)}
              tongDon={tong.don}
              // Nhóm đã có đơn (và "Chưa rõ nguồn") là số thật; nhóm 0 đơn thì chưa biết.
              chuaBiet={chuaCo && n.don === 0}
              hoi={
                n.nhom === "koc-khac" ? <HoiKoc khoa="koc-nhom-khac" nhan="KOC khác" />
                : n.nhom === "chua-ro" ? <HoiKoc khoa="koc-chua-ro-nguon" nhan="Chưa rõ nguồn" />
                : undefined
              }
            />
          ))}
          <HangNhom ma="tong" ten="Tổng TikTok" so={tong} truoc={tongTruoc} tongDon={tong.don} />
        </tbody>
      </table>
      {duLieu.rutKySoSanh && tongTruoc ? <p className={cn(GHI_CHU, "mt-2")}>Riêng dòng Tổng so với trọn kỳ trước.</p> : null}
      {chuaRo > 0 ? <p className={cn(GHI_CHU, "mt-2")}>{chuaRo} đơn chưa rõ nguồn vì đặt vào ngày chưa có dữ liệu KOC.</p> : null}
    </section>
  );
}
