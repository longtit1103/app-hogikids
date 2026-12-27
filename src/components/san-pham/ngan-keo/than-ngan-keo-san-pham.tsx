"use client";
/**
 * Thân ngăn kéo (phần cuộn): đầu sản phẩm, thẻ số, biểu đồ bán theo ngày, kênh nào bán, gợi ý lượng hàng, bảng cỡ/màu,
 * liên kết sang Đơn hàng. Thẻ số lấy từ DÒNG BẢNG (hiện ngay khi mở); phần còn lại chờ `taiChiTiet`.
 * Bản che: không có giá vốn / lãi / Điền nhanh / "Áp một giá vốn" trong cây DOM — các khối đó chỉ dựng khi
 * `chiTiet.coQuyenGiaVon`, và dữ liệu bản che không mang trường đó.
 */
import Link from "next/link";
import type { MouseEvent } from "react";

import { HoiSanPham } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { DanhSachNhan } from "@/components/san-pham/danh-sach/huy-hieu-nhan-san-pham";
import type { DongHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import { ApMotGiaVon } from "@/components/san-pham/ngan-keo/ap-mot-gia-von-ngan-keo";
import { BangMaNganKeo } from "@/components/san-pham/ngan-keo/bang-ma-ngan-keo";
import { BieuDoBanNgay, kenhDeVe } from "@/components/san-pham/ngan-keo/bieu-do-ban-ngay-ngan-keo";
import { GoiYLuongHang } from "@/components/san-pham/ngan-keo/goi-y-luong-hang-ngan-keo";
import type { DongNhap } from "@/components/san-pham/ngan-keo/hang-ma-ngan-keo";
import { KenhNaoBan } from "@/components/san-pham/ngan-keo/kenh-nao-ban-ngan-keo";
import { TheSoNganKeo } from "@/components/san-pham/ngan-keo/the-so-ngan-keo";
import type { TrangThaiChiTiet } from "@/components/san-pham/ngan-keo/use-chi-tiet-ngan-keo";
import { formatSoDem } from "@/lib/format";
import { hrefNhapXuatKho } from "@/lib/nhap-xuat-kho/tham-so-nhap-xuat-kho";
import { TAT_CA_KENH, type DuLieuTrangSanPhamTheoQuyen } from "@/lib/san-pham/kieu-du-lieu-san-pham";

type Props = {
  dong: DongHienThi;
  tt: TrangThaiChiTiet;
  duLieu: DuLieuTrangSanPhamTheoQuyen;
  kenh: string;
  nhap: Record<string, DongNhap>;
  giaPancake: Record<string, number | null>;
  datChu: (variantId: string, truong: "von" | "nguong", chu: string | undefined) => void;
  taiLai: () => void;
  /** Đang gửi lượt lưu: khoá mọi ô nhập và nút điền để số đang gõ không bị lượt lưu xoá mất. */
  dangLuu: boolean;
  /** Bấm liên kết khi còn thay đổi chưa lưu: cha hỏi trước rồi mới đi. */
  khiBamLienKet: (href: string, e: MouseEvent) => void;
};

const KHOI = "min-w-0";
const TIEU_DE = "mb-2 flex font-sans flex-wrap items-center gap-1 text-sm font-semibold text-tq-chu-dam";
const GHI = "ml-1 text-xs font-normal text-tq-chu-phu";
const ngayVn = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function ThanNganKeo({ dong, tt, duLieu, kenh, nhap, giaPancake, datChu, taiLai, dangLuu, khiBamLienKet }: Props) {
  const chiTiet = tt.tinh === "ok" ? tt.chiTiet : null;
  const coQuyenSua = duLieu.quyenThaoTac.coQuyenSua;
  const tenKenh = kenh === TAT_CA_KENH ? "Tất cả kênh" : (duLieu.kenhLoc.find((k) => k.id === kenh)?.ten ?? kenh);
  const kenhVe = chiTiet ? kenhDeVe(duLieu.kenhLoc, chiTiet.chuoiNgay) : [];
  const chuaBan = dong.daBan === 0;
  const sapHet = dong.nhan.some((n) => n === "sap-het" || n === "het-hang");
  const sku0 = chiTiet?.ma[0]?.sku;
  const lienKet = (href: string) => ({ href, onClick: (e: MouseEvent) => khiBamLienKet(href, e) });

  return (
    <div className="@container/dr flex min-h-0 flex-1 flex-col gap-[18px] overflow-y-auto px-5 pt-4 pb-6 max-md:px-3.5" data-than-ngan-keo>
      <div className={KHOI}>
        <h3 className="font-sans text-lg leading-[1.3] font-semibold text-tq-chu-dam [overflow-wrap:anywhere]">{dong.ten}</h3>
        <div className="mt-0.5 text-xs text-tq-chu-phu">
          {dong.danhMuc} · {formatSoDem(dong.soMa)} mã
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <DanhSachNhan nhan={dong.nhan} />
        </div>
        <p className="mt-2 text-xs text-tq-chu-phu">Tên, giá bán và tồn kho lấy từ Pancake — sửa tại Pancake.</p>
      </div>

      <section className={KHOI} aria-label="Số liệu kỳ này">
        <h4 className={TIEU_DE}>
          {duLieu.ky.nhanKy ?? "Kỳ đang xem"}
          <span className={GHI}>
            {ngayVn(duLieu.ky.kyTinh.tu)}–{ngayVn(duLieu.ky.kyTinh.den)} · {tenKenh}
          </span>
        </h4>
        <TheSoNganKeo dong={dong} nhanKyTruoc={duLieu.ky.nhanKySoSanh} />
      </section>

      {tt.tinh === "cho" ? (
        <p role="status" className="text-sm text-tq-chu-phu">
          Đang tải chi tiết…
        </p>
      ) : null}
      {tt.tinh === "loi" ? (
        <div role="alert" className="rounded-[10px] bg-tq-xau-nen p-3 text-sm text-tq-xau-chu">
          Không tải được chi tiết sản phẩm.{" "}
          <button type="button" onClick={taiLai} className="font-semibold underline">
            Thử lại
          </button>
        </div>
      ) : null}

      {chiTiet ? (
        <>
          <section className={KHOI} aria-label="Bán theo ngày">
            <h4 className={TIEU_DE}>
              Bán theo ngày<span className={GHI}>30 ngày gần nhất, mọi kênh</span>
            </h4>
            <BieuDoBanNgay chuoi={chiTiet.chuoiNgay} kenh={kenhVe} />
          </section>
          <section className={KHOI} aria-label="Kênh nào bán">
            <h4 className={TIEU_DE}>
              Kênh nào bán<span className={GHI}>{duLieu.ky.nhanKy ?? "Kỳ đang xem"}, số cái</span>
            </h4>
            {chuaBan ? <p className="text-[13px] text-tq-chu-phu">Chưa bán cái nào trong kỳ này</p> : <KenhNaoBan theoKenh={chiTiet.theoKenh} kenh={kenhVe} />}
          </section>
          {sapHet ? <GoiYLuongHang chiTiet={chiTiet} /> : null}
          <section className={KHOI} aria-label="Từng cỡ và màu">
            <h4 className={TIEU_DE}>
              Từng cỡ và màu
              {chiTiet.coQuyenGiaVon ? <HoiSanPham khoa="gia-von-hien-hanh" nhan="Giá vốn hiện hành" /> : null}
            </h4>
            {/* Khoá cả cụm ô + nút điền trong lúc lưu (fieldset disabled khoá mọi ô/nút bên trong); mở lại khi xong hoặc lỗi. */}
            <fieldset disabled={dangLuu} className="m-0 min-w-0 border-0 p-0" data-khoa-khi-luu={dangLuu ? "1" : undefined}>
              {chiTiet.coQuyenGiaVon && coQuyenSua ? (
                <ApMotGiaVon khiAp={(v) => chiTiet.ma.forEach((m) => datChu(m.variantId, "von", formatSoDem(v)))} />
              ) : null}
              <BangMaNganKeo chiTiet={chiTiet} coQuyenSua={coQuyenSua} nguongMacDinh={duLieu.nguongMacDinh} nhap={nhap} giaPancake={giaPancake} datChu={datChu} />
            </fieldset>
          </section>
          {sku0 ? (
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px]">
              <Link {...lienKet(`/don-hang?q=${encodeURIComponent(sku0)}`)} className="text-[#2c6ecb] underline max-md:min-h-11 max-md:content-center">
                Xem các đơn có sản phẩm này →
              </Link>
              <Link {...lienKet(hrefNhapXuatKho({ sp: dong.id }))} className="text-[#2c6ecb] underline max-md:min-h-11 max-md:content-center">
                Xem nhập – xuất kho →
              </Link>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
