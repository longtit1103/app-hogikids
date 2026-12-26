"use client";

/**
 * Ngăn chi tiết một KOC, mở khi URL có `?creator=`. Server đọc dữ liệu rồi truyền xuống; đóng là bỏ tham số.
 * Thiếu quyền giá vốn: cắt mọi số lãi, mất, quyết toán NGAY ĐẦU, kể cả khi dữ liệu còn mang theo.
 * Không bao giờ có tên khách.
 */
import { X } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { DanhSachDonKoc } from "@/components/marketing/koc/danh-sach-don-koc";
import { chuKenhChinh, GHI_CHU, KHOI, mauLai, phanTram, tenKoc, TIEU_DE } from "@/components/marketing/koc/dinh-dang-koc";
import { NutSaoChepDonHoan } from "@/components/marketing/koc/nut-sao-chep-don-hoan";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { formatPercent, formatSoDem, formatVnd } from "@/lib/format";
import type { ChiTietKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { hrefMarketing } from "@/lib/marketing/koc/tham-so-marketing";
import { vanBanDonHoan } from "@/lib/marketing/koc/van-ban-don-hoan";
import { cn } from "@/lib/utils";

function The({ nhan, so, phu, mau }: { nhan: string; so: string; phu?: string; mau?: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-tq-the p-3 shadow-tq-the">
      <p className="m-0 text-xs font-medium text-tq-chu-phu">{nhan}</p>
      <p className={cn("m-0 my-0.5 text-lg font-semibold sm:text-xl", mau ?? "text-tq-chu-dam")}>{so}</p>
      {phu ? <p className={GHI_CHU}>{phu}</p> : null}
    </div>
  );
}

function NoiDung({ chiTiet, nhanKy, coTien, tiLeHoanChung }: { chiTiet: ChiTietKoc; nhanKy: string; coTien: boolean; tiLeHoanChung: number | null }) {
  const [chiHoan, setChiHoan] = useState(true);
  const { nay, truoc, sanPham } = chiTiet;
  const donHoan = chiTiet.don.filter((d) => d.ketCuc === "hoan");
  const don = chiHoan ? donHoan : chiTiet.don;
  const che = (ct: ChiTietKoc): ChiTietKoc => (coTien ? ct : { ...ct, don: ct.don.map((d) => ({ ...d, tien: null, quyetToan: null })) });
  const nutChon = (chon: boolean, chu: string) => (
    <button
      type="button"
      aria-pressed={chiHoan === chon}
      onClick={() => setChiHoan(chon)}
      className="min-h-11 px-3 text-[13px] whitespace-nowrap focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#2c6ecb] aria-pressed:bg-[#1a1a1a] aria-pressed:font-semibold aria-pressed:text-white md:min-h-9"
    >
      {chu}
    </button>
  );

  return (
    <>
      <p className={GHI_CHU}>
        {nhanKy} · {chuKenhChinh(nay.kenhChinh)}
      </p>
      <div className="grid grid-cols-2 gap-2.5">
        <The nhan="Đơn" so={formatSoDem(nay.don)} phu={truoc ? `kỳ trước ${formatSoDem(truoc.don)}` : undefined} />
        <The nhan="Doanh thu" so={formatVnd(nay.doanhThu)} phu={truoc ? `kỳ trước ${formatVnd(truoc.doanhThu)}` : undefined} />
        <The nhan="Hoàn" so={`${nay.hoan} (${phanTram(nay.hoan, nay.don)})`} phu={tiLeHoanChung === null ? undefined : `mức chung ${formatPercent(tiLeHoanChung * 100)}`} />
        {coTien && nay.tien ? (
          <The
            nhan="Lãi còn lại (trước quảng cáo)"
            so={formatVnd(nay.tien.lai)}
            mau={mauLai(nay.tien.lai)}
            phu={nay.tien.donThieuGiaVon > 0 ? "thiếu giá vốn" : undefined}
          />
        ) : null}
      </div>

      <section aria-label="Sản phẩm qua KOC này" className={KHOI}>
        <h3 className={cn(TIEU_DE, "mb-2")}>Sản phẩm qua KOC này</h3>
        <table className="w-full table-fixed text-[13px]">
          <thead>
            <tr className="border-b border-[#ebebeb] text-xs text-tq-chu-phu">
              <th className="py-1.5 text-left font-medium">Sản phẩm</th>
              <th className="w-16 py-1.5 text-right font-medium">Đã bán</th>
              <th className="w-16 py-1.5 text-right font-medium">Bị hoàn</th>
            </tr>
          </thead>
          <tbody>
            {sanPham.map((s) => (
              <tr key={s.ten} className="border-b border-[#ebebeb] last:border-0">
                <td className="py-2 pr-2 break-words">{s.ten}</td>
                <td className="py-2 text-right">{formatSoDem(s.daBan)}</td>
                <td className="py-2 text-right">{formatSoDem(s.biHoan)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-label="Danh sách đơn" className={KHOI}>
        <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
          <div role="group" aria-label="Lọc đơn" className="inline-flex overflow-hidden rounded-[10px] border border-[#d4d4d4] bg-white">
            {nutChon(true, `Đơn hoàn (${donHoan.length})`)}
            {nutChon(false, `Tất cả đơn (${chiTiet.don.length})`)}
          </div>
          {donHoan.length > 0 ? <NutSaoChepDonHoan vanBan={vanBanDonHoan(che(chiTiet), nhanKy)} /> : null}
        </div>
        {don.length === 0 ? (
          <p className={GHI_CHU}>{chiHoan ? "Kỳ này không có đơn hoàn." : "Kỳ này không có đơn nào."}</p>
        ) : (
          <>
            {coTien ? <p className={GHI_CHU}>Bấm vào từng đơn để xem TikTok đã trừ gì: hoa hồng, phí, ship.</p> : null}
            <DanhSachDonKoc key={String(chiHoan)} don={don} coTien={coTien} hienKetCuc={!chiHoan} />
          </>
        )}
      </section>
    </>
  );
}

export function NganChiTietKoc({ chiTiet, nhanKy, coQuyenGiaVon, tiLeHoanChung }: {
  chiTiet: ChiTietKoc | null;
  nhanKy: string;
  coQuyenGiaVon: boolean;
  /** Đơn hoàn / mọi đơn TikTok cùng kỳ, dạng 0..1 (`DuLieuTabKoc.tiLeHoanChung`). */
  tiLeHoanChung: number | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  if (!chiTiet) return null;
  const dong = () => router.replace(hrefMarketing(Object.fromEntries(searchParams), { creator: null }), { scroll: false });

  return (
    <Sheet open onOpenChange={(mo) => !mo && dong()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="gap-0 overflow-y-auto bg-tq-nen text-tq-chu tabular-nums data-[side=right]:w-full data-[side=right]:sm:max-w-[620px]"
      >
        {/* Đệm đặt ở lớp trong: `SheetContent` tự đặt đệm safe-area, đè mất `p-4` ở cạnh trên và phải. */}
        <div className="flex flex-col gap-3 p-4">
          <div className="flex items-start justify-between gap-3">
            <SheetTitle className="min-w-0 font-sans text-xl font-semibold break-all text-tq-chu-dam">{tenKoc(chiTiet.koc)}</SheetTitle>
            <button
              type="button"
              onClick={dong}
              aria-label="Đóng"
              className="inline-grid size-11 flex-none place-items-center rounded-lg border border-[#d4d4d4] bg-white hover:bg-[#f7f7f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2c6ecb] md:size-9"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
          <NoiDung key={chiTiet.koc} chiTiet={chiTiet} nhanKy={nhanKy} coTien={coQuyenGiaVon && chiTiet.nay.tien !== null} tiLeHoanChung={tiLeHoanChung} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
