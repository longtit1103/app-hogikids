/**
 * Khối "Tiền sàn" — "Tiền đã về (thật)" đa kênh + đối soát từng đơn. Là dòng tiền ĐỐI CHIẾU: độc lập doanh thu
 * và Lãi/Lỗ, không đổi số Quỹ. Số lấy nguyên từ `computeCashFlow` + hai bộ đối soát; không tính lại gì ở đây.
 */
import { DoiSoatSection } from "@/components/finance/doi-soat-section";
import { OViTiktokConLai } from "@/components/finance/o-vi-tiktok-con-lai";
import { ShopeeImportButton } from "@/components/finance/shopee-import-button";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import type { DuLieuTienQuy } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";

type DongTien = NonNullable<DuLieuTienQuy["dongTien"]>;

function O({ tieuDe, khoa, nhanKhoa, children }: { tieuDe: string; khoa: "quyet-toan-tiktok" | "net-vi-shopee"; nhanKhoa: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-[10px] bg-[#fafafa] p-3.5">
      <p className="text-xs text-tq-chu-phu">
        {tieuDe}
        <DauHoiThuatNgu khoa={khoa} nhan={nhanKhoa} />
      </p>
      {children}
    </div>
  );
}

export function KhoiTienSan({
  dongTien,
  choPhepSua,
  shopeeViToiNgay,
}: {
  dongTien: DongTien;
  /** `tai-chinh-dong-tien:sua` — hiện nút import file ví Shopee. */
  choPhepSua: boolean;
  /** Ngày cuối file ví Shopee đã nhập (`soQuy.canhBao.shopeeViToiNgay`); null/undefined ⇒ không in dòng này. */
  shopeeViToiNgay?: Date | null;
}) {
  const { cashFlow: flow, tiktok: doiSoatTiktok, shopee: doiSoatShopee, viTiktok } = dongTien;
  const tt = flow.actualIn.tiktok;
  const sp = flow.actualIn.shopee;
  const coSoLieu = tt !== null || sp !== null;

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-hairline bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[15px] font-semibold text-tq-chu-dam">Tiền đã về (thật)</p>
          {choPhepSua && <ShopeeImportButton />}
        </div>
        {coSoLieu ? (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {tt && (
              <O tieuDe="TikTok — net thực nhận" khoa="quyet-toan-tiktok" nhanKhoa="TikTok — net thực nhận">
                <p className="mt-0.5 text-xl font-semibold tabular-nums">{formatVnd(tt.net)}</p>
                <p className="mt-1 text-xs text-tq-chu-phu">đã trừ phí + ads, theo ngày sao kê</p>
                <div className="mt-2 flex flex-col gap-1 border-t border-hairline pt-2 text-xs text-tq-chu-phu">
                  <div className="flex justify-between gap-2">
                    <span>TikTok tự trừ ads (đối chiếu — theo đơn tạo trong kỳ, trục ngày khác net)</span>
                    <span className="whitespace-nowrap tabular-nums">− {formatVnd(tt.adsDeducted)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span>Đã rút về bank (lũy kế lệnh rút, khác cơ sở kỳ)</span>
                    <span className="whitespace-nowrap tabular-nums">{formatVnd(tt.bankPaid)}</span>
                  </div>
                </div>
                <OViTiktokConLai vi={viTiktok} />
              </O>
            )}
            {sp && (
              <O tieuDe="Shopee — net về ví" khoa="net-vi-shopee" nhanKhoa="Shopee — net về ví">
                <p className="mt-0.5 text-xl font-semibold tabular-nums">{formatVnd(sp.net)}</p>
                <p className="mt-1 text-xs text-tq-chu-phu">
                  Σ tiền vào ví (đã gộp hoàn/điều chỉnh), theo ngày giao dịch · từ file ví import tay
                </p>
                <div className="mt-2 flex flex-col gap-1 border-t border-hairline pt-2 text-xs text-tq-chu-phu">
                  <div className="flex justify-between gap-2">
                    <span>Đã rút về bank (lũy kế lệnh rút trong kỳ)</span>
                    <span className="whitespace-nowrap tabular-nums">{formatVnd(sp.withdrawn)}</span>
                  </div>
                  {flow.napAdsTuViShopee !== 0 && (
                    <div className="flex justify-between gap-2" data-testid="shopee-nap-quang-cao-tu-vi">
                      <span>Nạp quảng cáo từ ví (không nằm trong net về ví)</span>
                      <span className="whitespace-nowrap tabular-nums">−{formatVnd(flow.napAdsTuViShopee)}</span>
                    </div>
                  )}
                  {shopeeViToiNgay && <span>file ví nhập tới {formatNgayVn(shopeeViToiNgay, "dd/MM")}</span>}
                </div>
                {sp.unclassifiedCount > 0 && (
                  <p className="mt-2 rounded-lg bg-warning/10 px-2 py-1.5 text-xs text-warning" data-testid="shopee-chua-phan-loai">
                    ⚠️ {sp.unclassifiedCount} giao dịch loại chưa phân loại ({formatVnd(sp.unclassifiedAmount)}) — CHƯA tính
                    vào net về ví. Nếu Shopee thêm loại giao dịch mới, cần bổ sung cách phân loại.
                  </p>
                )}
              </O>
            )}
          </div>
        ) : (
          <p className="mt-2 text-xs text-tq-chu-phu">
            Sắp có — bật khi có settlement TikTok hoặc import file ví Shopee trong kỳ.
          </p>
        )}
        <p className="mt-3 border-t border-hairline pt-2 text-xs text-tq-chu-phu">
          Khác &quot;Quảng cáo&quot; ở Tiền ra (chi ads đã ghi sổ, gồm VAT): số ads TikTok trên là khoản TikTok tự trừ, chưa
          VAT. &quot;Tiền đã về&quot; là dòng tiền ĐỐI CHIẾU — độc lập doanh thu và Lãi/Lỗ.
        </p>
      </div>

      {(doiSoatTiktok || doiSoatShopee) && (
        <div className="flex flex-col gap-2">
          <p className="text-[15px] font-semibold text-tq-chu-dam">
            Đối soát từng đơn
            <DauHoiThuatNgu khoa="doi-soat" nhan="Đối soát từng đơn" />
          </p>
          {doiSoatTiktok && (
            <DoiSoatSection doiSoat={doiSoatTiktok} tenKenh="TikTok" nguon="quyết toán TikTok qua API" gapMacDinh />
          )}
          {/* Hai khối RIÊNG, không gộp số: hai kênh khác nguồn và khác độ phủ. */}
          {doiSoatShopee && (
            <DoiSoatSection doiSoat={doiSoatShopee} tenKenh="Shopee" nguon="ví Shopee nhập tay" gapMacDinh />
          )}
        </div>
      )}
    </div>
  );
}
