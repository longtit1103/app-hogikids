/**
 * Khối "Dự kiến trong tháng" (gập dưới 768): ƯỚC TÍNH THEO ĐƠN đã giao, KHÔNG phải tiền thật — khác hẳn Quỹ.
 * Số lấy nguyên từ `computeCashFlow`; giữ cảnh báo "kỳ chưa ghi Nhập hàng" (số dư đang lạc quan), "còn N đơn chưa
 * giao", Đang chờ và bảng tiền ra theo danh mục.
 */
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { formatVnd } from "@/lib/format";
import type { CashFlow } from "@/lib/reports/cash-flow";
import { cauChenhLechDuKien } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

import { ChiTietMoTuMd } from "./chi-tiet-mo-tu-md";

function Cot({ nhan, khoa, children }: { nhan: string; khoa?: "du-kien-thu" | "tien-chi-that"; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-[10px] bg-[#fafafa] px-3.5 py-3">
      <div className="text-xs text-tq-chu-phu">
        {nhan}
        {khoa && <DauHoiThuatNgu khoa={khoa} nhan={nhan} />}
      </div>
      {children}
    </div>
  );
}

export function KhoiDuKienThang({
  flow,
  coNhapHang,
  laThangHienTai,
}: {
  flow: CashFlow;
  /** Kỳ đã ghi tiền hàng (`hasPurchaseSpend`, loader tính) — false và kỳ có phát sinh ⇒ cảnh báo lạc quan. */
  coNhapHang: boolean;
  laThangHienTai: boolean;
}) {
  const periodHasMoney = flow.expectedIn !== 0 || flow.cashOut !== 0;
  const thieuNhapHang = periodHasMoney && !coNhapHang;
  const vaoKhac = flow.otherIn + flow.thuNhapTaiChinh;
  const phanKhac = [
    flow.otherIn !== 0 && `vào khác +${formatVnd(flow.otherIn)}`,
    flow.thuNhapTaiChinh !== 0 && `lãi tiết kiệm +${formatVnd(flow.thuNhapTaiChinh)}`,
    flow.otherOut !== 0 && `ra khác −${formatVnd(flow.otherOut)}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <ChiTietMoTuMd
      className="rounded-xl border border-hairline bg-white"
      tieuDe="Dự kiến trong tháng"
      phu="ước tính theo đơn"
      testid="khoi-du-kien-thang"
    >
      <div className="px-4 pb-3.5">
        <span className="mb-2.5 inline-block rounded-md bg-[#fff4d6] px-2 py-[3px] text-[11px] font-bold tracking-[.4px] text-[#6b4a00]">
          ƯỚC TÍNH THEO ĐƠN — không phải tiền thật
        </span>
        <div className="grid gap-2.5 md:grid-cols-3">
          <Cot nhan="Dự kiến thu — đơn đã giao" khoa="du-kien-thu">
            <div className="mt-0.5 text-xl font-semibold tabular-nums">{formatVnd(flow.expectedIn)}</div>
            <p className="mt-1 text-xs text-tq-chu-phu">theo NGÀY ĐẶT · chưa đối soát</p>
          </Cot>
          <Cot nhan="Tiền chi thật" khoa="tien-chi-that">
            <div className="mt-0.5 text-xl font-semibold tabular-nums">{formatVnd(flow.cashOut)}</div>
            <p className="mt-1 text-xs text-tq-chu-phu">gồm Nhập hàng đã ghi tay</p>
          </Cot>
          <Cot nhan="Chênh lệch dự kiến">
            <DauHoiThuatNgu noiDung={cauChenhLechDuKien(vaoKhac, flow.otherOut, flow.napAdsTuViShopee)} nhan="Chênh lệch dự kiến" />
            <div className={cn("mt-0.5 text-xl font-semibold tabular-nums", flow.balance < 0 ? "text-error" : "text-success")}>
              {flow.balance > 0 ? "+" : ""}
              {formatVnd(flow.balance)}
            </div>
            {laThangHienTai && flow.pendingCount > 0 && (
              <p className="mt-1 text-xs text-tq-chu-phu">kỳ đang chạy — còn {flow.pendingCount} đơn chưa giao (xem Đang chờ)</p>
            )}
            {phanKhac && <p className="mt-1 text-xs text-tq-chu-phu">trong đó {phanKhac}</p>}
            {flow.napAdsTuViShopee !== 0 && (
              <p className="mt-1 text-xs text-tq-chu-phu" data-testid="du-kien-quang-cao-tu-vi">
                Quảng cáo Shopee trừ từ ví −{formatVnd(flow.napAdsTuViShopee)}
              </p>
            )}
            {thieuNhapHang && (
              <p className="mt-1 text-xs text-tq-chu-phu" data-testid="du-kien-thieu-nhap-hang">
                kỳ chưa ghi khoản Nhập hàng nào — số dư chưa trừ tiền nhập hàng, đang lạc quan hơn thực tế
              </p>
            )}
          </Cot>
        </div>
        <p className="mt-2 text-[12.5px] text-tq-chu-phu">
          Đang chờ (đơn chưa giao)
          <DauHoiThuatNgu khoa="dang-cho" nhan="Đang chờ" />: {formatVnd(flow.pendingIn)} · {flow.pendingCount} đơn — chưa tính
          vào số dư
        </p>
        {flow.outBreakdown.length > 0 && (
          <details className="mt-2 border-t border-hairline">
            <summary className="flex min-h-11 cursor-pointer items-center text-[13.5px] font-semibold text-tq-chu-dam">
              Tiền ra theo danh mục
            </summary>
            <ul className="flex flex-col gap-1 pb-2 text-sm">
              {flow.outBreakdown.map((b) => (
                <li key={b.categoryId} className="flex justify-between gap-3">
                  <span className="text-tq-chu">{b.name}</span>
                  <span className="tabular-nums text-tq-chu-dam">{formatVnd(b.amount)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        <div className="mt-2 flex flex-col gap-1 text-xs text-tq-chu-phu">
          <p>Số ước tính — chưa đối soát ngân hàng (chưa khớp net vs dự kiến, bank vs net).</p>
          <p>Nhập hàng tính vào tiền ra (khác Lãi/Lỗ — Lãi/Lỗ chỉ trừ giá vốn hàng đã bán, không trừ tiền nhập kho).</p>
          <p>Khoản ghi tay (vay, góp/rút vốn, trả nợ gốc, bán trực tiếp) chỉ vào quỹ — không vào Lãi/Lỗ.</p>
        </div>
      </div>
    </ChiTietMoTuMd>
  );
}
