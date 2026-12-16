"use client";

/**
 * Khối "Nhà cung cấp" của tab Vay & nợ: "Còn nợ nhà cung cấp: X ₫" + danh sách phiếu nhập đã ghi vào sổ nợ
 * (tổng · đã trả trước + dòng tiền · còn nợ / trả thừa / cần thu hồi · tuổi nợ). Còn nợ suy từ dòng tiền, không
 * có cột lưu sẵn (`docPhieuConNo`). Phiếu đã trả đủ gom vào một câu. Từ 1024px là bảng thật; dưới đó mỗi phiếu
 * một thẻ. Nút "Xoá" chỉ ở phiếu chưa có dòng tiền nào (cùng câu `lyDoKhongXoaPhieu` với server).
 */
import Link from "next/link";

import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { useGhiNhanh } from "@/components/tai-chinh/ghi-nhanh-ngu-canh";
import { NhanTrangThaiPhieu } from "@/components/no-phai-tra/nhan-trang-thai-phieu";
import { XoaPhieuNoButton } from "@/components/no-phai-tra/xoa-phieu-no-button";
import { Button } from "@/components/ui/button";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import { lyDoKhongXoaPhieu } from "@/lib/no-phai-tra/ly-do-khong-xoa-phieu";
import type { PhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

import { conMayNgay } from "./chu-vay-no";

type Quyen = Pick<QuyenTaiChinh, "suaSoQuy">;

/** Còn phiếu nào chưa huỷ mà còn nợ > 0 — điều kiện của nút "Trả tiền hàng" (cùng cổng thật của form). */
export function coPhieuConNo(phieu: readonly PhieuConNo[]): boolean {
  return phieu.some((p) => !p.daHuy && p.conNo > 0);
}

/** Nút "Trả tiền hàng" — mở form ghi tiền (trả gộp nhiều phiếu) qua ngữ cảnh "+ Ghi". */
export function NutTraTienHang({ phieu, daBat, quyen }: { phieu: readonly PhieuConNo[]; daBat: boolean; quyen: Quyen }) {
  const { moForm } = useGhiNhanh();
  if (!quyen.suaSoQuy || !daBat || !coPhieuConNo(phieu)) return null;
  return (
    <Button type="button" className="min-h-11" onClick={() => moForm({ loai: "tra-tien-hang" })}>
      Trả tiền hàng
    </Button>
  );
}

function tuoiNo(p: PhieuConNo, homNay: Date): string {
  return p.trangThai === "CON_NO" ? `${Math.max(0, conMayNgay(homNay, p.ngayPhieu))} ngày` : "—";
}

function DaTra({ p }: { p: PhieuConNo }) {
  return (
    <>
      {formatVnd(p.daTraTruoc + p.daTra)}
      {(p.daTraTruoc > 0 || p.daHoan > 0) && (
        <span className="block text-xs font-normal text-tq-chu-phu">
          {p.daTraTruoc > 0 && <>trước {formatVnd(p.daTraTruoc)}</>}
          {p.daTraTruoc > 0 && p.daHoan > 0 && " · "}
          {p.daHoan > 0 && <>hoàn {formatVnd(p.daHoan)}</>}
        </span>
      )}
    </>
  );
}

const Tong = ({ p }: { p: PhieuConNo }) =>
  p.daHuy ? <span className="text-tq-chu-phu">đã huỷ</span> : <>{formatVnd(p.tongTien)}</>;

function NutXoa({ p, quyen }: { p: PhieuConNo; quyen: Quyen }) {
  if (!quyen.suaSoQuy || lyDoKhongXoaPhieu({ soDongTien: p.soDongTien }) !== null) return null;
  return <XoaPhieuNoButton phieuNhapId={p.id} maPhieu={p.maPhieu} />;
}

export function KhoiNhaCungCap({ phieu, quyen, homNay }: { phieu: readonly PhieuConNo[]; quyen: Quyen; homNay: Date }) {
  const hienThi = phieu.filter((p) => p.trangThai !== "DA_TRA_DU");
  const soDaTraDu = phieu.length - hienThi.length;
  const tongConNo = phieu.reduce((s, p) => s + (p.conNo > 0 ? p.conNo : 0), 0);

  return (
    <div className="rounded-xl bg-tq-the shadow-tq-the" data-testid="khoi-nha-cung-cap">
      <p className="px-4 pt-3 pb-2 text-sm text-tq-chu-dam">
        <b>Còn nợ nhà cung cấp: {formatVnd(tongConNo)}</b>
        <DauHoiThuatNgu khoa="no-ncc" nhan="Nợ nhà cung cấp" />
      </p>

      {phieu.length === 0 ? (
        <p className="px-4 pb-3 text-xs text-tq-chu-phu">Chưa có phiếu nhập nào trong sổ nợ.</p>
      ) : (
        hienThi.length > 0 && (
          <>
            <table className="hidden w-full text-[13px] lg:table">
              <thead className="border-y border-hairline text-left text-tq-chu-phu">
                <tr>
                  <th className="px-4 py-2 font-normal">Phiếu</th>
                  <th className="py-2 pr-2 font-normal">Ngày</th>
                  <th className="py-2 pr-2 text-right font-normal">Tổng</th>
                  <th className="py-2 pr-2 text-right font-normal">Đã trả</th>
                  <th className="py-2 pr-2 text-right font-normal">Còn nợ</th>
                  <th className="py-2 pr-2 text-right font-normal">
                    Tuổi nợ
                    <DauHoiThuatNgu khoa="tuoi-no" nhan="Tuổi nợ" />
                  </th>
                  {quyen.suaSoQuy && <th className="w-0 py-2 pr-4" aria-label="Thao tác" />}
                </tr>
              </thead>
              <tbody className="text-tq-chu">
                {hienThi.map((p) => (
                  <tr key={p.id} data-testid="phieu-no-dong" className="border-b border-hairline/60 last:border-0">
                    <td className="px-4 py-2 font-semibold">{p.maPhieu}</td>
                    <td className="py-2 pr-2">{formatNgayVn(p.ngayPhieu, "dd/MM/yyyy")}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">
                      <Tong p={p} />
                    </td>
                    <td className="py-2 pr-2 text-right tabular-nums">
                      <DaTra p={p} />
                    </td>
                    <td className="py-2 pr-2 text-right">
                      <NhanTrangThaiPhieu trangThai={p.trangThai} conNo={p.conNo} />
                    </td>
                    <td className="py-2 pr-2 text-right tabular-nums text-tq-chu-phu">{tuoiNo(p, homNay)}</td>
                    {quyen.suaSoQuy && (
                      <td className="py-2 pr-4 text-right">
                        <NutXoa p={p} quyen={quyen} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="flex flex-col border-t border-hairline lg:hidden">
              {hienThi.map((p) => (
                <li key={p.id} className="border-b border-hairline/60 px-4 py-2.5 text-[13px] last:border-0">
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <b className="font-semibold">{p.maPhieu}</b> · {formatNgayVn(p.ngayPhieu, "dd/MM/yyyy")}
                    </span>
                    <span className="shrink-0 text-right">
                      <NhanTrangThaiPhieu trangThai={p.trangThai} conNo={p.conNo} />
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-start justify-between gap-3 text-xs text-tq-chu-phu">
                    <span className="min-w-0">
                      tổng <Tong p={p} /> · đã trả <DaTra p={p} />
                    </span>
                    <span className="shrink-0">tuổi nợ {tuoiNo(p, homNay)}</span>
                  </div>
                  {quyen.suaSoQuy && lyDoKhongXoaPhieu({ soDongTien: p.soDongTien }) === null && (
                    <div className="mt-1">
                      <NutXoa p={p} quyen={quyen} />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </>
        )
      )}
      {soDaTraDu > 0 && (
        <p className="px-4 pt-2 text-xs text-tq-chu-phu">{soDaTraDu.toLocaleString("vi-VN")} phiếu đã trả đủ (ẩn).</p>
      )}
      <p className="border-t border-hairline px-4 py-3 text-[13px]">
        <Link href="/tai-chinh/chi-phi-nhap-hang" className="inline-flex min-h-11 items-center text-tq-chu underline underline-offset-2">
          Ghi nhận phiếu nhập Pancake vào sổ nợ (Chi phí nhập hàng từ Pancake) →
        </Link>
      </p>
    </div>
  );
}
