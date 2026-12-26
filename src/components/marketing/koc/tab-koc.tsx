/**
 * Danh sách KOC của tab KOC: số của KOC → so với đơn không qua KOC → ai cần xem lại → mọi KOC. Server component.
 *
 * Quyền xem lợi nhuận đọc từ DỮ LIỆU: `tien === null` ⇒ không hiện lãi, mất vì hoàn, cũng không xếp theo chúng.
 */
import { BangDonTuDau } from "@/components/marketing/koc/bang-don-tu-dau";
import { BangKoc, GiaiThichCot } from "@/components/marketing/koc/bang-koc";
import { CanhBaoDuLieuKoc } from "@/components/marketing/koc/canh-bao-du-lieu-koc";
import { CanXemLai } from "@/components/marketing/koc/can-xem-lai";
import { GHI_CHU, HoiKoc, KHOI, ngayThang, TIEU_DE } from "@/components/marketing/koc/dinh-dang-koc";
import { ThanhTimVaXepKoc } from "@/components/marketing/koc/thanh-tim-va-xep-koc";
import { TheSoKoc } from "@/components/marketing/koc/the-so-koc";
import { DONG_MOI_TRANG_MARKETING, PhanTrangMarketing } from "@/components/marketing/phan-trang-marketing";
import { cauKyChuaCo, kyChuaCoDuLieuKoc } from "@/lib/marketing/koc/ky-chua-co-du-lieu";
import type { DuLieuTabKoc, XepKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { cauRutKySoSanh } from "@/lib/marketing/koc/so-sanh-nhom-koc";
import { locVaXepKoc } from "@/lib/marketing/koc/tong-hop-koc";
import { cn } from "@/lib/utils";

export function TabKoc({ duLieu, ky, hrefDuocPhep, sp, xep, q, trang }: {
  duLieu: DuLieuTabKoc;
  /** Kỳ đang xem (đã kẹp về hôm nay), dạng "YYYY-MM-DD". */
  ky: { tu: string; den: string };
  /** Trang người xem vào được (`hrefDuocPhep` của nav-config) — link sang mục khác chỉ dựng khi có trong tập này. */
  hrefDuocPhep: readonly string[];
  sp: Record<string, string | undefined>;
  xep: XepKoc;
  q: string;
  trang: number;
}) {
  const coTien = duLieu.nay.tong.tien !== null;
  const xepDung: XepKoc = !coTien && (xep === "lai" || xep === "mat-vi-hoan") ? "doanh-thu" : xep;
  const { den, dongBoHong } = duLieu.khoangPhu;
  const thieuDuLieu = dongBoHong || den === null;
  const ds = locVaXepKoc(duLieu.nay.koc, q, xepDung);
  const truoc = duLieu.truocCungSoNgay && new Map(duLieu.truocCungSoNgay.koc.map((k) => [k.koc, k]));
  const { donNhieuKoc, tong } = duLieu.nay;
  const chuaCo = kyChuaCoDuLieuKoc(ky, duLieu.khoangPhu);
  // Đã có đơn mang hoa hồng thì danh sách KOC có dòng để hiện, không thay bằng câu "chưa có dữ liệu".
  const cauChuaCo = chuaCo === null || duLieu.nay.koc.length > 0 ? null : cauKyChuaCo(chuaCo, duLieu.khoangPhu.tu);
  const chuaRo = duLieu.nay.nhom.find((n) => n.nhom === "chua-ro")?.don ?? 0;
  const cauKhongKoc =
    chuaRo > 0
      ? `Trong các đơn đã có dữ liệu, chưa có đơn nào qua KOC (còn ${chuaRo} đơn chưa rõ nguồn).`
      : "Kỳ này chưa có đơn nào qua KOC.";

  return (
    <div className="flex min-w-0 flex-col gap-4 tabular-nums">
      <p className={GHI_CHU}>
        {/* Thẻ số bên dưới chỉ so số ngày đã có dữ liệu KOC: nói đúng kỳ đó ngay trên thẻ. */}
        {duLieu.rutKySoSanh ? cauRutKySoSanh(duLieu.rutKySoSanh) : `So với ${duLieu.nhanKySoSanh}`}
        {den ? `${duLieu.rutKySoSanh ? " " : " · "}Dữ liệu KOC có tới hết ngày ${ngayThang(den)}` : ""}
      </p>
      <CanhBaoDuLieuKoc khoangPhu={duLieu.khoangPhu} hrefDuocPhep={hrefDuocPhep} />
      <TheSoKoc duLieu={duLieu} chuaCo={chuaCo !== null} />
      <BangDonTuDau duLieu={duLieu} chuaCo={chuaCo !== null} />
      <CanXemLai ds={duLieu.canXemLai} chung={duLieu.tiLeHoanChung} sp={sp} coTien={coTien} thieuDuLieu={thieuDuLieu} cauChuaCo={cauChuaCo} chuaRo={chuaRo} />
      <section aria-label="Tất cả KOC" className={KHOI}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className={TIEU_DE}>Tất cả KOC</h2>
          <ThanhTimVaXepKoc sp={sp} q={q} xep={xepDung} coTien={coTien} />
        </div>
        {ds.length === 0 ? (
          <p className={cn(GHI_CHU, "py-4")}>{cauChuaCo ?? (duLieu.nay.koc.length === 0 ? cauKhongKoc : "Không có KOC nào khớp.")}</p>
        ) : (
          <>
            <BangKoc ds={ds.slice((trang - 1) * DONG_MOI_TRANG_MARKETING, trang * DONG_MOI_TRANG_MARKETING)} truoc={truoc} sp={sp} coTien={coTien} />
            <GiaiThichCot coTien={coTien} />
            {/* Nút chuyển trang dùng chung còn nhỏ: nới vùng chạm trên điện thoại tại đây. */}
            <div className="max-md:[&_a]:inline-grid max-md:[&_a]:size-11 max-md:[&_a]:place-items-center">
              <PhanTrangMarketing sp={sp} trang={trang} tong={ds.length} donVi="KOC" />
            </div>
          </>
        )}
        {donNhieuKoc > 0 ? (
          <p className={cn(GHI_CHU, "mt-2")}>
            {donNhieuKoc} đơn có sản phẩm từ nhiều KOC, cả đơn tính cho người có phần tiền hàng lớn nhất.
            <HoiKoc khoa="koc-nhieu-koc" nhan="Đơn nhiều KOC" />
          </p>
        ) : null}
        {tong.tien && tong.tien.donThieuGiaVon > 0 ? (
          <p className={cn(GHI_CHU, "mt-2")}>
            {tong.tien.donThieuGiaVon} đơn thiếu giá vốn.
            <HoiKoc khoa="koc-thieu-gia-von" nhan="Thiếu giá vốn" />
          </p>
        ) : null}
        {tong.khongRo > 0 ? <p className={cn(GHI_CHU, "mt-2")}>{tong.khongRo} đơn sàn không báo rõ hoàn hay hủy, đang tính vào cột Hủy.</p> : null}
      </section>
    </div>
  );
}
