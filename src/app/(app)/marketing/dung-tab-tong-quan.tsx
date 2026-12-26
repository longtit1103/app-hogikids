/**
 * Dựng tab Tổng quan: số tổng → doanh số theo nguồn → quảng cáo → KOC so với đơn không qua KOC → từ lượt xem tới đơn.
 * SERVER-ONLY.
 *
 * Hàng số tổng và bảng KOC chờ xong mới trả; ba khối số TikTok báo stream riêng, chậm hay hỏng cũng không kéo theo chúng.
 */
import { Suspense } from "react";

import { khoiLuotXem, type VaoBang } from "@/app/(app)/marketing/dung-bang-noi-dung";
import { kySoPheu } from "@/app/(app)/marketing/ky-so-pheu";
import { GHI_CHU, TIEU_DE } from "@/components/marketing/koc/dinh-dang-koc";
import { DoanhSoTheoNguon } from "@/components/marketing/tong-quan/doanh-so-theo-nguon";
import { KhoiHong, KhungCho } from "@/components/marketing/tong-quan/khung-cho";
import { KocSoVoiKhongKoc } from "@/components/marketing/tong-quan/koc-so-voi-khong-koc";
import { QuangCaoGopSuc } from "@/components/marketing/tong-quan/quang-cao-gop-suc";
import { SoTongTiktok } from "@/components/marketing/tong-quan/so-tong-tiktok";
import type { DateRange } from "@/lib/date-range";
import { kyChuaCoDuLieuKoc } from "@/lib/marketing/koc/ky-chua-co-du-lieu";
import type { QuyenGiaVon } from "@/lib/queries/che-gia-von-types";
import { tinhChuThichDoTuoi } from "@/lib/reports/marketing/cau-do-tuoi-du-lieu";
import { ngayTrongKy } from "@/lib/reports/marketing/cong-so-san";
import { docDuLieuTabKoc } from "@/lib/reports/marketing/koc/doc-du-lieu-tab-koc";
import { docNguonDonTiktok } from "@/lib/reports/marketing/nguon-don/doc-nguon-don";
import { pheuTiktok } from "@/lib/reports/marketing/pheu-tiktok";
import { lanChayOkGanNhatAnalyticsTheoStream } from "@/lib/reports/marketing/suc-khoe-dong-bo-analytics";
import { boLoiChoSuspense } from "@/lib/tai-chinh/bo-loi-cho-suspense";
import { nhanKySoSanh } from "@/lib/trang-chu/so-sanh-ky";

/** Số theo nguồn của kỳ đang xem, kèm kỳ so sánh chỉ khi đủ ngày: đọc hỏng kỳ trước thì mất huy hiệu, không mất số. */
async function docNguonCoSoSanh(rangeGoc: DateRange, range: DateRange, now: Date) {
  const [nguon, lanChay] = await Promise.all([docNguonDonTiktok(range), lanChayOkGanNhatAnalyticsTheoStream()]);
  const ky = kySoPheu(rangeGoc, range, now, nguon.soNgayChuaSanSang);
  const doc = ky ? await boLoiChoSuspense(docNguonDonTiktok(ky.ky), null, "doanh số theo nguồn kỳ so sánh", "marketing") : null;
  return {
    nguon,
    truoc: doc && doc.soNgayThieu === 0 && doc.soNgayChuaSanSang === 0 && doc.mocSanSang !== null ? doc : null,
    chuaCoSo: nguon.soNgayChuaSanSang >= ngayTrongKy(range).length,
    nhanSoSanh:
      ky?.soNgayRutGon != null
        ? `So với ${ky.soNgayRutGon} ngày đầu của kỳ trước, bằng số ngày TikTok đã có số.`
        : `So với ${nhanKySoSanh(rangeGoc, now)}.`,
    chuThich: tinhChuThichDoTuoi({
      mocSanSang: nguon.mocSanSang,
      soNgayChuaSanSang: nguon.soNgayChuaSanSang,
      soNgayThieu: nguon.soNgayThieu,
      lanChayOkGanNhat: lanChay["tiktok/analytics_products"],
      bayGio: now,
    }),
  };
}

async function KhoiNguon({ cho, sp }: { cho: Promise<Awaited<ReturnType<typeof docNguonCoSoSanh>> | null>; sp: VaoBang["sp"] }) {
  const d = await cho;
  return d ? <DoanhSoTheoNguon {...d} sp={sp} /> : <KhoiHong ten="doanh số theo nguồn" />;
}

async function KhoiQuangCao({ cho, chi, sp }: { cho: Promise<number | null>; chi: number; sp: VaoBang["sp"] }) {
  return <QuangCaoGopSuc chi={chi} tiTrong={await cho} sp={sp} />;
}

async function KhoiCho({ cho }: { cho: Promise<React.ReactNode> }) {
  return await cho;
}

export async function dungTabTongQuan({ ky, sp, hrefDuocPhep, rangeGoc, range, now, quyen }: VaoBang & {
  /** Kỳ đang xem đã kẹp về hôm nay. */
  ky: { tu: string; den: string };
  hrefDuocPhep: readonly string[];
  rangeGoc: DateRange;
  quyen: QuyenGiaVon;
}) {
  const nguon = boLoiChoSuspense(docNguonCoSoSanh(rangeGoc, range, now), null, "doanh số theo nguồn", "marketing");
  const tiTrong = boLoiChoSuspense(pheuTiktok(range).then((p) => p.tiTrongGmvMax), null, "tỷ trọng GMV Max", "marketing");
  const luotXem = boLoiChoSuspense<React.ReactNode>(
    khoiLuotXem({ sp, range, now }, rangeGoc),
    <KhoiHong ten="số lượt xem tới đơn" />,
    "lượt xem tới đơn",
    "marketing",
  );
  const duLieu = await docDuLieuTabKoc(rangeGoc, now, quyen);
  const chuaCo = kyChuaCoDuLieuKoc(ky, duLieu.khoangPhu) !== null;

  return (
    <div className="flex min-w-0 flex-col gap-4 tabular-nums">
      <p className={GHI_CHU}>So với {duLieu.nhanKySoSanh}</p>
      <SoTongTiktok duLieu={duLieu} sp={sp} hrefDuocPhep={hrefDuocPhep} />
      <Suspense fallback={<KhungCho cao="min-h-[960px] md:min-h-[430px]" />}>
        <KhoiNguon cho={nguon} sp={sp} />
      </Suspense>
      <Suspense fallback={<KhungCho cao="min-h-28" />}>
        <KhoiQuangCao cho={tiTrong} chi={duLieu.chiQuangCao} sp={sp} />
      </Suspense>
      <KocSoVoiKhongKoc duLieu={duLieu} chuaCo={chuaCo} hrefDuocPhep={hrefDuocPhep} />
      <h2 className={TIEU_DE}>Từ lượt xem tới đơn</h2>
      <Suspense fallback={<KhungCho cao="min-h-64" />}>
        <KhoiCho cho={luotXem} />
      </Suspense>
    </div>
  );
}
