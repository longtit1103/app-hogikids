/** Hàng số riêng của đơn qua KOC, so cùng số ngày đã có dữ liệu KOC, và câu nhắc phụ thuộc một KOC. */
import { HoiKoc, mauLai, phanTram } from "@/components/marketing/koc/dinh-dang-koc";
import { gopNhom, laNhomKoc } from "@/components/marketing/koc/gop-nhom-koc";
import { HangTheSo, type TheSo } from "@/components/marketing/koc/hang-the-so";
import { formatPercent, formatSoDem, formatVnd } from "@/lib/format";
import type { DuLieuTabKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { huyHieuSoSanh } from "@/lib/tai-chinh/huy-hieu-so-sanh";

/** `chuaCo` = chưa ngày nào của kỳ có dữ liệu KOC: 0 đơn lúc đó là chưa biết, mọi số là "—". */
export function TheSoKoc({ duLieu, chuaCo }: { duLieu: DuLieuTabKoc; chuaCo: boolean }) {
  const coTien = duLieu.nay.tong.tien !== null;
  const nay = gopNhom(duLieu.nay.nhom.filter(laNhomKoc), coTien);
  const truocNhom = duLieu.truocCungSoNgay;
  const chuaBiet = chuaCo && nay.don === 0;
  const truoc = !chuaBiet && truocNhom ? gopNhom(truocNhom.nhom.filter(laNhomKoc), coTien) : null;
  const so = (chu: string) => (chuaBiet ? "—" : chu);
  const chung = duLieu.tiLeHoanChung;
  const the: TheSo[] = [
    { khoa: "don", nhan: "Đơn qua KOC", hoi: "koc-don-qua-koc", so: so(formatSoDem(nay.don)), huyHieu: truoc ? huyHieuSoSanh(nay.don, truoc.don, true) : undefined },
    {
      khoa: "doanh-thu",
      nhan: "Doanh thu qua KOC",
      hoi: "koc-doanh-thu-qua-koc",
      so: so(formatVnd(nay.doanhThu)),
      huyHieu: truoc ? huyHieuSoSanh(nay.doanhThu, truoc.doanhThu, true) : undefined,
    },
    {
      khoa: "hoan",
      nhan: "Tỉ lệ hoàn",
      hoi: "koc-ti-le-hoan",
      so: phanTram(nay.hoan, nay.don),
      phu: chung === null ? undefined : `mức chung ${formatPercent(chung * 100)}`,
    },
  ];
  if (nay.tien) {
    the.push({
      khoa: "lai",
      nhan: "Lãi còn lại (trước quảng cáo)",
      hoi: "koc-lai-con-lai",
      so: so(formatVnd(nay.tien.lai)),
      huyHieu: truoc?.tien ? huyHieuSoSanh(nay.tien.lai, truoc.tien.lai, true) : undefined,
      mau: chuaBiet ? undefined : mauLai(nay.tien.lai),
      phu: nay.tien.donThieuGiaVon > 0 ? `${nay.tien.donThieuGiaVon} đơn thiếu giá vốn` : undefined,
    });
  }
  const phuThuoc = duLieu.phuThuoc;

  return (
    <div className="flex flex-col gap-3">
      <HangTheSo the={the} />
      {phuThuoc ? (
        <p className="m-0 rounded-lg bg-[#fff1d6] px-3 py-2.5 text-[13px] leading-snug text-[#7a4f01]">
          <b>Phụ thuộc một KOC:</b> <span className="break-all">{phuThuoc.koc}</span> mang về {phuThuoc.don}/{phuThuoc.tongDon} đơn KOC (
          {phanTram(phuThuoc.don, phuThuoc.tongDon)}). Nếu người này nghỉ, đơn sẽ giảm mạnh.
          <HoiKoc khoa="koc-phu-thuoc" nhan="Phụ thuộc một KOC" />
        </p>
      ) : null}
    </div>
  );
}
