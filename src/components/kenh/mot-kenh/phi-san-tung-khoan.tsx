/**
 * B4 trái — "Phí sàn từng khoản": mỗi khoản = nhãn thật của app (gồm dòng dư), tổng = `phiSan` của kênh từng đồng.
 * Khoản tăng ≥ NGUONG_PHI_SAN_KHOAN_TANG_DO điểm ⇒ ô "Thay đổi" đỏ đậm. Bảng khi khung đủ rộng (`@container`), dưới
 * đó mỗi khoản hai dòng. `phiSan = 0` hoặc doanh thu ≤ 0 ⇒ trạng thái trống. Dùng được cho cả bản che (phí sàn
 * nằm trong số bản che được thấy).
 */
import { Ban } from "lucide-react";

import { HoiKenh, HuyHieuDiem } from "@/components/kenh/mot-kenh/huy-hieu-kenh";
import { pt1 } from "@/components/kenh/mot-kenh/dinh-dang-kenh";
import { NhanMoi } from "@/components/tai-chinh/nhan-moi";
import { chenhDiem } from "@/lib/kenh/chenh-diem-va-mau-kenh";
import { NGUONG_PHI_SAN_KHOAN_TANG_DO } from "@/lib/kenh/nguong-kenh";
import type { DongPhiSanChiTiet } from "@/lib/kenh/kieu-du-lieu-kenh";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";

const COT = "@[29rem]:grid-cols-[minmax(110px,1fr)_94px_60px_60px_88px]";

export function PhiSanTungKhoan({
  khoan,
  doanhThuNay,
  doanhThuTruoc,
  phiSanNay,
  homNay,
}: {
  khoan: DongPhiSanChiTiet[];
  doanhThuNay: number;
  doanhThuTruoc: number;
  phiSanNay: number;
  homNay: Date;
}) {
  const tieuDe = (
    <h2 id="phi-san-tieu-de" className="font-sans flex flex-wrap items-center gap-1 text-[15px] font-bold text-tq-chu-dam">
      Phí sàn từng khoản
      <NhanMoi homNay={homNay} />
    </h2>
  );
  const trong = phiSanNay <= 0 || doanhThuNay <= 0 || khoan.length === 0;
  const tiLe = (so: number, dt: number): number | null => (dt > 0 ? (so / dt) * 100 : null);
  const tongTruoc = khoan.reduce((s, k) => s + k.truoc, 0);
  const p1 = tiLe(phiSanNay, doanhThuNay);
  const p0 = tiLe(tongTruoc, doanhThuTruoc);
  const dTong = chenhDiem(p1, p0, true);

  return (
    <section
      id="phi-san-tung-khoan"
      aria-labelledby="phi-san-tieu-de"
      className="flex scroll-mt-20 flex-col rounded-xl bg-tq-the px-4 py-3.5 shadow-tq-the"
    >
      {tieuDe}
      {trong ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 py-7 text-center text-tq-chu-phu">
          <span className="grid size-11 place-items-center rounded-full bg-tq-nen text-[#4d4d4d]">
            <Ban aria-hidden className="size-[22px]" />
          </span>
          <b className="text-[15px] font-semibold text-tq-chu-dam">Kênh này không mất phí sàn.</b>
          <span className="text-sm">Trong kỳ không có hoa hồng hay phí thanh toán của sàn.</span>
        </div>
      ) : (
        <>
          <div className="mt-0.5 mb-2.5 flex flex-wrap items-center gap-2 text-[13.5px]">
            <span>Tỉ lệ phí sàn thật:</span>
            <b className="text-xl font-semibold tracking-[-0.3px] text-tq-chu-dam">{pt1(p1)}</b>
            <span>doanh thu</span>
            <HoiKenh khoa="ti-le-phi-san" nhan="Tỉ lệ phí sàn thật" />
            <HuyHieuDiem d={dTong} tangLaXau kieu="vien" khongDoi="không đổi so cùng kỳ" />
            {dTong != null && Math.abs(dTong) >= 0.05 ? <span className="text-xs text-tq-chu-phu">so cùng kỳ</span> : null}
          </div>
          <div className="@container -mx-4">
            <div className="hidden border-y border-[#ebebeb] bg-[#f7f7f7] px-4 py-[9px] text-xs font-medium text-tq-chu-phu @[29rem]:grid @[29rem]:grid-cols-[minmax(110px,1fr)_94px_60px_60px_88px] @[29rem]:gap-x-3">
              <div>Khoản</div>
              <div className="text-right">Số tiền</div>
              <div className="text-right">% doanh thu</div>
              <div className="text-right">Cùng kỳ</div>
              <div className="text-right">Thay đổi</div>
            </div>
            {khoan.map((k) => (
              <Dong key={k.khoa} nhan={k.nhan} nay={k.nay} truoc={k.truoc} canhBao={k.canhBao} chuThich={k.chuThich} doanhThuNay={doanhThuNay} doanhThuTruoc={doanhThuTruoc} />
            ))}
            <Dong nhan="Tổng phí sàn" nay={phiSanNay} truoc={tongTruoc} tong doanhThuNay={doanhThuNay} doanhThuTruoc={doanhThuTruoc} />
          </div>
          <p className="mt-2.5 text-xs text-tq-chu-phu">Lấy đúng số Pancake trả về trên từng đơn.</p>
        </>
      )}
    </section>
  );
}

function Dong({
  nhan,
  nay,
  truoc,
  tong = false,
  canhBao = false,
  chuThich = null,
  doanhThuNay,
  doanhThuTruoc,
}: {
  nhan: string;
  nay: number;
  truoc: number;
  tong?: boolean;
  canhBao?: boolean;
  chuThich?: string | null;
  doanhThuNay: number;
  doanhThuTruoc: number;
}) {
  const p1 = doanhThuNay > 0 ? (nay / doanhThuNay) * 100 : null;
  const p0 = doanhThuTruoc > 0 ? (truoc / doanhThuTruoc) * 100 : null;
  const d = chenhDiem(p1, p0, true);
  const tangDo = d != null && d >= NGUONG_PHI_SAN_KHOAN_TANG_DO;
  return (
    <div
      data-khoan={tong ? "tong" : nhan}
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 border-b border-[#f0f0f0] px-4 py-[11px] text-[13px] last:border-b-0",
        "@[29rem]:items-center @[29rem]:py-2.5",
        COT,
        tong && "bg-[#f3f3f3] font-bold text-tq-chu-dam",
      )}
    >
      <div className="min-w-0">
        {nhan}
        {canhBao ? <span className="ml-1.5 text-xs font-medium text-tq-xau-chu">(dữ liệu lạ)</span> : null}
        {chuThich ? <div className="text-xs font-normal text-tq-chu-phu">{chuThich}</div> : null}
      </div>
      <div className="text-right whitespace-nowrap tabular-nums @[29rem]:col-start-2 @[29rem]:row-start-1">{formatVnd(nay)}</div>
      <div className="col-start-1 row-start-2 text-xs text-tq-chu-phu tabular-nums @[29rem]:col-start-3 @[29rem]:row-start-1 @[29rem]:text-right @[29rem]:text-[13px] @[29rem]:text-inherit">
        {pt1(p1)}
        <span className="@[29rem]:hidden"> doanh thu · cùng kỳ {pt1(p0)}</span>
      </div>
      <div className="hidden text-right tabular-nums @[29rem]:col-start-4 @[29rem]:row-start-1 @[29rem]:block">{pt1(p0)}</div>
      <div className="col-start-2 row-start-2 text-right text-xs @[29rem]:col-start-5 @[29rem]:row-start-1 @[29rem]:text-[13px]">
        <HuyHieuDiem d={d} tangLaXau khongDoi={tong ? "không đổi" : "—"} className={cn(tangDo && !tong && "font-bold")} />
      </div>
    </div>
  );
}
