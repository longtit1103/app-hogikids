"use client";

/**
 * Bảng Lãi/Lỗ trên `/tai-chinh` (spec §6, §7): CÂY THẬT `buildPnlLineItems` + `pnl-line-tree`, số so kỳ trước theo
 * từng id (`kySoSanh` do tab dựng). Mặc định nhóm có con GẬP; từ 1024 bung sẵn ba nhóm bản mẫu (Doanh thu, Chi phí
 * vận hành, Quảng cáo). Lần đầu người dùng thu/bung thì lựa chọn thành của họ (đổi cỡ cửa sổ không đè nữa). Khi IN
 * thì bung hết để PDF đủ chi tiết.
 *
 * Tiêu đề cột dính dưới thanh tab (`top-12`, chỉ từ 1024 — dưới đó bảng là thẻ nên không có tiêu đề cột).
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { COT_BANG_LAI_LO, DongBangLaiLo } from "@/components/tai-chinh/lai-lo/dong-bang-lai-lo";
import {
  computePnlLineDelta,
  displayValue,
  ID_DONG_TIN_DUNG_TIKTOK,
  type PnlLineItem,
} from "@/lib/reports/pnl-line-items";
import { resolvePnlDrillHref } from "@/lib/reports/pnl-drill-href";
import { expandableIds, visiblePnlItems } from "@/lib/reports/pnl-line-tree";
import { huyHieuSoSanh } from "@/lib/tai-chinh/huy-hieu-so-sanh";
import { HREF_SKU_THIEU_GIA_VON, nhanHienThi } from "@/lib/tai-chinh/nhan-dong-lai-lo";
import { nhanCot, type KyLaiLo } from "@/lib/tai-chinh/tham-so-tai-chinh";
import { dienTuDien } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

const TRUY_VAN_LON = "(min-width: 1024px)";
/** Nhóm bản mẫu bung sẵn từ 1024. */
const BUNG_SAN_TU_1024: readonly string[] = ["netOfDiscount", "opex", "ads"];

function dangKyManLon(khiDoi: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => {};
  const mql = window.matchMedia(TRUY_VAN_LON);
  mql.addEventListener("change", khiDoi);
  return () => mql.removeEventListener("change", khiDoi);
}
const docManLon = () => typeof window.matchMedia === "function" && window.matchMedia(TRUY_VAN_LON).matches;
/** Server + lượt hydrate đầu = false (không lệch DOM); sau đó theo cỡ thật. */
const docManLonTrenServer = () => false;

export type BangLaiLoProps = {
  ky: KyLaiLo;
  items: PnlLineItem[];
  itemsSoSanh: PnlLineItem[];
  /** Mẫu số "% doanh thu" = `pnlPercentBase` (tab tính, một nguồn với thẻ số). */
  doanhThu: number;
  /** Câu cảnh báo ảnh chụp tín dụng TikTok ngừng về; null = ổn. */
  canhBaoTinDung: string | null;
};

export function BangLaiLo({ ky, items, itemsSoSanh, doanhThu, canhBaoTinDung }: BangLaiLoProps) {
  const manLon = useSyncExternalStore(dangKyManLon, docManLon, docManLonTrenServer);
  const cha = expandableIds(items);
  const [ghiDe, setGhiDe] = useState<ReadonlySet<string> | null>(null);
  const [dangIn, setDangIn] = useState(false);

  useEffect(() => {
    // `flushSync`: bản bung phải có trong DOM trước khi trình duyệt dàn trang để in.
    const vao = () => flushSync(() => setDangIn(true));
    const ra = () => flushSync(() => setDangIn(false));
    window.addEventListener("beforeprint", vao);
    window.addEventListener("afterprint", ra);
    return () => {
      window.removeEventListener("beforeprint", vao);
      window.removeEventListener("afterprint", ra);
    };
  }, []);

  const macDinh = manLon ? new Set(BUNG_SAN_TU_1024.filter((id) => cha.has(id))) : new Set<string>();
  const dangMo: ReadonlySet<string> = dangIn ? cha : (ghiDe ?? macDinh);

  const thuBung = useCallback(
    (id: string) => {
      const tiep = new Set(dangMo);
      if (!tiep.delete(id)) tiep.add(id);
      setGhiDe(tiep);
    },
    [dangMo],
  );

  const tatCaDangMo = cha.size > 0 && [...cha].every((id) => dangMo.has(id));
  const bungThuTatCa = () => setGhiDe(tatCaDangMo ? new Set() : new Set(cha));

  const truoc = new Map(itemsSoSanh.map((i) => [i.id, i]));
  const hienThi = visiblePnlItems(items, new Set(dangMo));

  // Cảnh báo tín dụng neo dưới dòng tín dụng (hoặc dòng TikTok Ads nếu kỳ không có dòng tín dụng); cả hai đang
  // ẩn/vắng thì xuống chân bảng — không bao giờ nuốt mất cảnh báo.
  const idNeo =
    canhBaoTinDung === null
      ? null
      : ([ID_DONG_TIN_DUNG_TIKTOK, "ads:TIKTOK_ADS"].find((id) => hienThi.some((i) => i.id === id)) ?? null);
  const cauCanhBao = (
    <div
      data-testid="pnl-canh-bao-tin-dung-tiktok"
      className="mx-4 my-1.5 flex items-start gap-2 rounded-lg bg-[#fff3d6] px-3 py-2 text-[13px] leading-snug text-[#6b4a00]"
    >
      {canhBaoTinDung}
    </div>
  );

  const cot = nhanCot(ky);
  const nutBung = (lop: string) => (
    <button
      type="button"
      onClick={bungThuTatCa}
      className={cn("min-h-11 text-[13.5px] text-[#0b57d0] underline underline-offset-2 print:hidden", lop)}
    >
      {tatCaDangMo ? "Thu gọn tất cả" : "Bung tất cả"}
    </button>
  );

  return (
    <section aria-label="Bảng Lãi/Lỗ" className="rounded-xl bg-tq-the shadow-tq-the">
      <div className="flex items-center justify-between gap-2 px-4 pt-1.5 pb-1">
        <h2 className="flex items-center text-[15px] font-semibold text-tq-chu-dam">
          Bảng Lãi/Lỗ
          <DauHoiThuatNgu khoa="lai-lo" nhan="Bảng Lãi/Lỗ" />
        </h2>
        {nutBung("lg:hidden")}
      </div>
      <div role="table" aria-label="Lãi/Lỗ theo khoản mục">
        <div
          role="row"
          className={cn(
            "sticky top-12 z-10 hidden min-h-11 items-center gap-x-4 border-y border-[#ececec] bg-[#fafafa] px-4 text-[13px] text-tq-chu-phu lg:grid print:grid",
            COT_BANG_LAI_LO,
          )}
        >
          <div role="columnheader" className="flex items-center gap-2.5">
            Khoản mục {nutBung("hidden lg:inline")}
          </div>
          <div role="columnheader" className="text-right">
            Số tiền
          </div>
          <div role="columnheader" className="flex items-center justify-end">
            % doanh thu
            <DauHoiThuatNgu khoa="pct-dt" nhan="% doanh thu" />
          </div>
          <div role="columnheader" className="flex items-center justify-end">
            {cot.soSanh}
            <DauHoiThuatNgu
              noiDung={
                ky.cungKy !== null ? dienTuDien("so-cung-ky", { cungKy: ky.cungKy }) : dienTuDien("so-thang-truoc")
              }
              nhan={cot.soSanh}
            />
          </div>
        </div>
        {hienThi.map((item) => {
          const soTien = displayValue(item);
          const kyTruoc = truoc.get(item.id);
          const huyHieu = huyHieuSoSanh(soTien, kyTruoc ? displayValue(kyTruoc) : 0, nhanHienThi(item).tangLaTot);
          return (
            <div key={item.id} role="rowgroup">
              <DongBangLaiLo
                item={item}
                soTien={soTien}
                tiLe={doanhThu > 0 ? (soTien / doanhThu) * 100 : null}
                huyHieu={huyHieu}
                coCon={cha.has(item.id)}
                mo={dangMo.has(item.id)}
                onToggle={() => thuBung(item.id)}
                href={item.kind !== "total" && item.href ? resolvePnlDrillHref(item.href, ky.tinh.from) : undefined}
                tamTinh={item.id === "netProfit" && ky.dangChay}
                hrefThieuGiaVon={item.id === "cogs" ? resolvePnlDrillHref(HREF_SKU_THIEU_GIA_VON, ky.tinh.from) : undefined}
              />
              {item.id === idNeo ? cauCanhBao : null}
            </div>
          );
        })}
      </div>
      {canhBaoTinDung !== null && idNeo === null ? <div className="pb-2">{cauCanhBao}</div> : null}
    </section>
  );
}
