/** Dựng tab Quảng cáo: tỷ trọng GMV Max, hàng số tổng so kỳ trước, rồi bảng chiến dịch. Không đọc lợi nhuận. SERVER-ONLY. */
import { endOfDay, startOfDay, subDays } from "date-fns";

import { kySoPheu } from "@/app/(app)/marketing/ky-so-pheu";
import { ChuThichNguon } from "@/components/marketing/chu-thich-nguon";
import { QuangCaoChienDichSection } from "@/components/marketing/quang-cao-chien-dich-section";
import { TheSoQuangCao } from "@/components/marketing/the-so-quang-cao";
import type { DateRange } from "@/lib/date-range";
import { formatPercent } from "@/lib/format";
import { tongQuangCao } from "@/lib/marketing/tong-quang-cao";
import { gmvMaxTheoSanPham } from "@/lib/reports/marketing/gmv-max-theo-san-pham";
import { pheuTiktok } from "@/lib/reports/marketing/pheu-tiktok";
import { quangCaoTheoChienDich } from "@/lib/reports/marketing/quang-cao-chien-dich";
import { boLoiChoSuspense } from "@/lib/tai-chinh/bo-loi-cho-suspense";
import { nhanKySoSanh } from "@/lib/trang-chu/so-sanh-ky";

/**
 * Hai vế để so kỳ. Số quảng cáo của HÔM NAY chưa trọn ngày (số tạm, hoặc chưa về), nên kỳ có hôm nay thì vế này chỉ tính
 * tới hôm qua và kỳ trước cũng bớt một ngày — so ngày dở với ngày trọn thì ngày nào cũng "giảm". Thẻ vẫn in đủ số tới hôm
 * nay. Đọc hỏng thì mất huy hiệu, không kéo theo số của kỳ đang xem.
 */
async function docKyTruocQuangCao(rangeGoc: DateRange, range: DateRange, now: Date) {
  const coHomNay = range.to >= startOfDay(now);
  const ky = kySoPheu(rangeGoc, range, now, coHomNay ? 1 : 0);
  if (!ky) return { naySo: null, truoc: null, chuaCoNgayNao: true, ghiChu: "Chi quảng cáo hôm nay chưa trọn ngày nên chưa so với kỳ trước." };
  const [truoc, naySo] = await Promise.all([
    quangCaoTheoChienDich(ky.ky),
    coHomNay ? quangCaoTheoChienDich({ from: range.from, to: endOfDay(subDays(now, 1)) }) : null,
  ]);
  return {
    naySo: naySo === null ? null : tongQuangCao(naySo),
    truoc: tongQuangCao(truoc),
    chuaCoNgayNao: false,
    ghiChu:
      ky.soNgayRutGon === null
        ? `So với ${nhanKySoSanh(rangeGoc, now)}.`
        : `So với ${ky.soNgayRutGon} ngày đầu của kỳ trước, không tính hôm nay vì chưa trọn ngày.`,
  };
}

const KHONG_SO_DUOC = { naySo: null, truoc: null, chuaCoNgayNao: false, ghiChu: "Chưa tải được số kỳ trước để so." };

export async function dungTabQuangCao({ hrefDuocPhep, rangeGoc, range, now }: {
  hrefDuocPhep: readonly string[];
  rangeGoc: DateRange;
  range: DateRange;
  now: Date;
}) {
  const [nay, kyTruoc, pheu] = await Promise.all([
    quangCaoTheoChienDich(range),
    boLoiChoSuspense(docKyTruocQuangCao(rangeGoc, range, now), KHONG_SO_DUOC, "quảng cáo kỳ so sánh", "marketing"),
    boLoiChoSuspense(pheuTiktok(range), null, "tỷ trọng GMV Max", "marketing"),
  ]);
  const tong = tongQuangCao(nay);
  const tiTrong = pheu?.tiTrongGmvMax ?? null;
  // Bảng con theo sản phẩm chia lại đúng số chi GMV Max (gồm VAT) đã có ở từng dòng, không đọc tiền lần hai.
  const chiGmvMax: Record<string, number> = {};
  for (const c of nay.chienDich) if (c.chiGmvMax !== null) chiGmvMax[c.campaignId] = c.chiGmvMax;
  return (
    <>
      {tiTrong === null ? null : (
        <p className="m-0 text-[13px] text-tq-chu-phu">
          {formatPercent(tiTrong * 100)} doanh thu TikTok có quảng cáo GMV Max. Phần này gồm cả đơn của KOC và đơn tự nhiên của
          sản phẩm đang chạy.
        </p>
      )}
      <TheSoQuangCao
        // Chỉ xem hôm nay mà sổ chưa có đồng nào: "—", vì 0 đ đọc như đã biết là không chi.
        nay={kyTruoc.chuaCoNgayNao && tong.chi === 0 ? { ...tong, chi: null } : tong}
        naySo={kyTruoc.naySo}
        truoc={kyTruoc.truoc}
        ghiChu={kyTruoc.ghiChu}
      />
      <QuangCaoChienDichSection dulieu={nay} itemTheoChienDich={await gmvMaxTheoSanPham(range, chiGmvMax)} hrefDuocPhep={hrefDuocPhep} />
      <ChuThichNguon nguon={["TIKTOK_ADS"]} />
    </>
  );
}
