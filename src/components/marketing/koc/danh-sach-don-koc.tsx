"use client";

/**
 * Danh sách đơn trong ngăn chi tiết. Người xem được tiền: bấm một đơn để xem TikTok đã trừ gì. Số TikTok chỉ để đối
 * chiếu, không cộng vào lãi trước quảng cáo. Người không xem được: chỉ mã đơn, ngày, sản phẩm, giá trị.
 */
import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { HoiKoc, ngayThang } from "@/components/marketing/koc/dinh-dang-koc";
import { formatVnd } from "@/lib/format";
import type { DonCuaKoc, KetCucDon, QuyetToanDonHoan } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { tienDonHoan } from "@/lib/marketing/koc/tien-don-hoan";

const NHAN_KET_CUC: Readonly<Record<KetCucDon, string>> = {
  "hop-le": "Hợp lệ",
  hoan: "Hoàn",
  huy: "Hủy",
  "khong-ro": "Chưa rõ hoàn hay hủy",
};

/** Mỗi lượt dựng từng này dòng: một KOC lớn có vài trăm đơn. Văn bản sao chép vẫn đủ mọi đơn hoàn. */
const DON_MOI_LUOT = 50;

const NHAN_CANH_BAO = "rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap";

/**
 * Các dòng luôn cộng đúng bằng dòng ròng ở cuối. `hoaHong` nằm TRONG `phi` nên tách "phí khác" ra; `rong` của TikTok
 * GỒM cả khoản điều chỉnh, phần chênh so với doanh thu + phí + vận chuyển hiện thành "Điều chỉnh khác".
 */
function QuyetToan({ q }: { q: QuyetToanDonHoan | null }) {
  if (!q) return <p className="m-0 text-tq-chu-phu">TikTok chưa quyết toán đơn này, chưa có số để đối chiếu.</p>;
  const dieuChinh = q.rong - (q.doanhThu + q.phi + q.ship);
  const dong = (nhan: string, so: number, dam?: boolean) => (
    <div className={dam ? "flex justify-between gap-3 border-t border-[#ebebeb] pt-1 font-semibold text-tq-chu-dam" : "flex justify-between gap-3"}>
      <span>{nhan}</span>
      <span className="whitespace-nowrap">{formatVnd(so)}</span>
    </div>
  );
  return (
    <>
      <p className="m-0 mb-1 font-medium text-tq-chu-phu">
        TikTok quyết toán
        <HoiKoc khoa="koc-tiktok-quyet-toan" nhan="TikTok quyết toán" />
      </p>
      <div data-quyet-toan className="flex flex-col gap-1">
        {q.doanhThu !== 0 ? dong("Doanh thu TikTok tính", q.doanhThu) : null}
        {dong("Hoa hồng", q.hoaHong)}
        {dong("Phí khác", q.phi - q.hoaHong)}
        {dong("Vận chuyển", q.ship)}
        {dieuChinh !== 0 ? dong("Điều chỉnh khác", dieuChinh) : null}
        {dong("TikTok quyết toán ròng", q.rong, true)}
      </div>
    </>
  );
}

function Don({ d, coTien, hienKetCuc }: { d: DonCuaKoc; coTien: boolean; hienKetCuc: boolean }) {
  const [mo, setMo] = useState(false);
  const { mat, daChot, vanTra } = tienDonHoan(coTien ? d : { ketCuc: d.ketCuc, tien: null, quyetToan: null });
  const q = coTien && d.ketCuc === "hoan" ? d.quyetToan : null;
  const vanMatHoaHong = q && q.doanhThu === 0 && q.hoaHong !== 0;
  const dau = (
    <span className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold break-all text-tq-chu-dam">{d.maDon}</span>
        <span className="text-xs text-tq-chu-phu">
          {ngayThang(d.ngay)}
          {hienKetCuc ? ` · ${NHAN_KET_CUC[d.ketCuc]}` : ""}
        </span>
      </span>
      <span className="break-words">{d.sanPham.map((s) => `${s.ten} × ${s.soLuong}`).join(", ")}</span>
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="whitespace-nowrap">Giá trị {formatVnd(d.giaTriDon)}</span>
        {mat ? <span className={daChot ? "font-semibold whitespace-nowrap text-tq-xau-chu" : "text-tq-chu-phu"}>{mat}</span> : null}
      </span>
      {vanMatHoaHong || vanTra || d.nhieuKoc ? (
        <span className="flex flex-wrap gap-1.5">
          {d.nhieuKoc ? <span className={`${NHAN_CANH_BAO} bg-tq-nen text-tq-chu-phu`}>đơn có nhiều KOC</span> : null}
          {vanMatHoaHong ? <span className={`${NHAN_CANH_BAO} bg-tq-xau-nen text-tq-xau-chu`}>vẫn mất hoa hồng</span> : null}
          {vanTra ? <span className={`${NHAN_CANH_BAO} bg-[#fff1d6] text-[#7a4f01]`}>{vanTra}</span> : null}
        </span>
      ) : null}
    </span>
  );

  return (
    <li data-don={d.maDon} className="border-t border-[#ebebeb] first:border-t-0">
      {coTien ? (
        <>
          <button
            type="button"
            aria-expanded={mo}
            onClick={() => setMo(!mo)}
            className="flex min-h-11 w-full items-start gap-2 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#2c6ecb]"
          >
            {dau}
            <ChevronDown aria-hidden className={mo ? "mt-0.5 size-4 flex-none rotate-180" : "mt-0.5 size-4 flex-none"} />
          </button>
          {mo ? (
            <div className="mb-2.5 rounded-lg bg-[#fafafa] px-3 py-2">
              <QuyetToan q={d.quyetToan} />
            </div>
          ) : null}
        </>
      ) : (
        <div className="flex py-2.5">{dau}</div>
      )}
    </li>
  );
}

export function DanhSachDonKoc({ don, coTien, hienKetCuc }: { don: DonCuaKoc[]; coTien: boolean; hienKetCuc: boolean }) {
  const [so, setSo] = useState(DON_MOI_LUOT);
  return (
    <>
      <ul className="m-0 list-none p-0 text-[13px]">
        {don.slice(0, so).map((d) => (
          <Don key={d.id} d={d} coTien={coTien} hienKetCuc={hienKetCuc} />
        ))}
      </ul>
      {don.length > so ? (
        <button
          type="button"
          onClick={() => setSo(so + DON_MOI_LUOT)}
          className="min-h-11 w-full rounded-lg border border-[#d4d4d4] bg-white text-[13px] font-medium text-tq-chu-dam hover:bg-[#f7f7f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2c6ecb] md:min-h-9"
        >
          Xem thêm (còn {don.length - so} đơn)
        </button>
      ) : null}
    </>
  );
}
