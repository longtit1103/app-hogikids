/**
 * Khối gập "Xem theo phiếu nhập": phần chia từng phiếu, đã trả trước / đã trả / còn nợ / tuổi nợ, sửa phần chia, xoá
 * phiếu ghi nhầm. Phiếu đã xong (`phieuDaXong`: hết nợ, hoặc trả dư ở phiếu này bù vừa hết nợ phiếu kia của cùng nơi) gom vào một câu. Còn nợ suy từ dòng tiền (`docPhieuConNo`).
 */
import Link from "next/link";

import { NhanTrangThaiPhieu } from "@/components/no-phai-tra/nhan-trang-thai-phieu";
import { XoaPhieuNoButton } from "@/components/no-phai-tra/xoa-phieu-no-button";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import { lyDoKhongXoaPhieu } from "@/lib/no-phai-tra/ly-do-khong-xoa-phieu";
import type { PhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import { cauChiaThua, phieuChiaThua, phieuDaXong, soCanChia } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import type { NhaCungCapGon } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

import { conMayNgay } from "../chu-vay-no";
import { HUY_HIEU, KE, MAU_VANG, MAU_XAM, NUT_CHU, THE } from "./lop-ncc";

function tuoiNo(p: PhieuConNo, homNay: Date): string {
  return p.trangThai === "CON_NO" ? `${Math.max(0, conMayNgay(homNay, p.ngayPhieu))} ngày` : "—";
}

function daTraChiTiet(p: PhieuConNo): string {
  const phan = [
    p.daTraTruoc > 0 ? `trước ${formatVnd(p.daTraTruoc)}` : "",
    p.daHoan > 0 ? `hoàn ${formatVnd(p.daHoan)}` : "",
  ].filter(Boolean);
  return phan.length > 0 ? ` (${phan.join(" · ")})` : "";
}

export function XemTheoPhieuNhap({
  phieu,
  noi,
  homNay,
  moSan,
  coSuaSoQuy,
  onSuaChia,
}: {
  phieu: readonly PhieuConNo[];
  noi: readonly NhaCungCapGon[];
  homNay: Date;
  moSan: boolean;
  /** Được xoá phiếu ghi nhầm. */
  coSuaSoQuy: boolean;
  /** Vắng ⇒ không được sửa phần chia. */
  onSuaChia?: (p: PhieuConNo) => void;
}) {
  const hienThi = phieu.filter((p) => !phieuDaXong(p, phieu)).reverse();
  const soDaTraDu = phieu.length - hienThi.length;
  const tenNoi = new Map(noi.map((n) => [n.id, n.ten]));

  return (
    <details className={THE} open={moSan}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 px-4 font-semibold text-tq-chu-dam [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="w-2.5 text-xl font-normal text-tq-chu-phu [details[open]_&]:rotate-90">
          ›
        </span>
        Xem theo phiếu nhập ({phieu.length})
      </summary>

      {phieu.length === 0 && (
        <p className={`border-t px-4 py-3 text-[13px] text-tq-chu-phu ${KE}`}>Chưa có phiếu nhập nào trong sổ nợ.</p>
      )}
      {hienThi.length > 0 && (
        <p className={`border-t px-4 pt-2 text-xs text-tq-chu-phu ${KE}`}>
          Tuổi nợ
          <DauHoiThuatNgu khoa="tuoi-no" nhan="Tuổi nợ" />
        </p>
      )}
      <ul>
        {hienThi.map((p) => {
          const suaDuoc = onSuaChia && !p.daHuy && (soCanChia(p) > 0 || p.dong.length > 0);
          const [thua] = phieuChiaThua([p]);
          const xoaDuoc = coSuaSoQuy && lyDoKhongXoaPhieu({ soDongTien: p.soDongTien }) === null;
          return (
            <li key={p.id} className={`border-b px-4 py-2.5 last:border-0 ${KE}`} data-testid="phieu-no-dong">
              <div className="flex justify-between gap-3 text-[13.5px]">
                <span>
                  <b className="font-semibold text-tq-chu-dam">{p.maPhieu}</b> · {formatNgayVn(p.ngayPhieu, "dd/MM")}
                </span>
                <b className="font-semibold text-tq-chu-dam tabular-nums">
                  {p.daHuy ? <span className="font-normal text-tq-chu-phu">đã huỷ</span> : formatVnd(p.tongTien)}
                </b>
              </div>
              {(p.dong.length > 0 || (!p.daHuy && p.chuaTach > 0)) && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {p.dong.map((d) => (
                    <span key={d.nhaCungCapId} className={`${HUY_HIEU} ${MAU_XAM}`}>
                      {tenNoi.get(d.nhaCungCapId) ?? "Nơi đã xoá"} {formatVnd(d.soTien)}
                    </span>
                  ))}
                  {!p.daHuy && p.chuaTach > 0 && (
                    <span className={`${HUY_HIEU} ${MAU_VANG}`}>Chưa rõ của ai {formatVnd(p.chuaTach)}</span>
                  )}
                </div>
              )}
              {thua && <p className="mt-1 text-[13px] text-tq-xau-chu">{cauChiaThua(thua)}</p>}
              <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-tq-chu-phu">
                <span>
                  đã trả {formatVnd(p.daTraTruoc + p.daTra)}
                  {daTraChiTiet(p)}
                </span>
                <span className="flex items-center gap-1">
                  · còn nợ <NhanTrangThaiPhieu trangThai={p.trangThai} conNo={p.conNo} />
                </span>
                <span>· tuổi nợ {tuoiNo(p, homNay)}</span>
              </p>
              {(suaDuoc || xoaDuoc) && (
                <div className="flex items-center justify-between gap-3">
                  {suaDuoc ? (
                    <button
                      type="button"
                      className={NUT_CHU}
                      aria-label={`Sửa phần chia phiếu ${p.maPhieu}`}
                      onClick={() => onSuaChia(p)}
                    >
                      Sửa phần chia
                    </button>
                  ) : (
                    <span />
                  )}
                  {xoaDuoc && <XoaPhieuNoButton phieuNhapId={p.id} maPhieu={p.maPhieu} className="h-11 min-w-11" />}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {soDaTraDu > 0 && (
        <p className={`border-t px-4 py-2 text-xs text-tq-chu-phu ${KE}`}>
          {soDaTraDu.toLocaleString("vi-VN")} phiếu đã trả đủ (ẩn).
        </p>
      )}
      <p className={`border-t px-4 py-1 ${KE}`}>
        <Link href="/tai-chinh/chi-phi-nhap-hang" className={`${NUT_CHU} px-0`}>
          Ghi nhận phiếu nhập Pancake vào sổ nợ (Chi phí nhập hàng từ Pancake) →
        </Link>
      </p>
    </details>
  );
}
