"use client";
/**
 * Ngăn kéo chi tiết sản phẩm. Gắn vào chỗ cắm `children` của `TrangDanhSachSanPham` (nhận `api`). Dựng bằng portal vào
 * `document.body`: nền `inert`, tiêu điểm quay trong ngăn kéo, Esc xin đóng, trả tiêu điểm về nút đã mở.
 *
 * Ngăn kéo KHÔNG import action hay route: `luu` và `taiChiTiet` do người dựng trang truyền vào.
 * Phím: Enter trong ô ⇒ sang ô kế (hết ô ⇒ nút Lưu); Ctrl/Cmd+Enter ⇒ Lưu; Esc ở ô đã sửa ⇒ huỷ riêng ô đó.
 */
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";

import type { ApiTrangSanPham } from "@/components/san-pham/danh-sach/trang-danh-sach-san-pham";
import type { DongHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import { DauNganKeo } from "@/components/san-pham/ngan-keo/dau-ngan-keo-san-pham";
import { HopHoiBoThayDoi } from "@/components/san-pham/ngan-keo/hop-hoi-bo-thay-doi-ngan-keo";
import type { LuuNganKeo, TaiChiTietNganKeo } from "@/components/san-pham/ngan-keo/kieu-ngan-keo-san-pham";
import { ThanNganKeo } from "@/components/san-pham/ngan-keo/than-ngan-keo-san-pham";
import { ThanhDayNganKeo } from "@/components/san-pham/ngan-keo/thanh-day-ngan-keo";
import { useCuonToiMa } from "@/components/san-pham/ngan-keo/use-cuon-toi-ma";
import { useDieuKhienNganKeo } from "@/components/san-pham/ngan-keo/use-dieu-khien-ngan-keo";
import { useGiaPancakeNganKeo } from "@/components/san-pham/ngan-keo/use-gia-pancake-ngan-keo";
import { traTieuDiemVaoLop, useLopPhuNganKeo } from "@/components/san-pham/ngan-keo/use-lop-phu-ngan-keo";
import type { DuLieuTrangSanPhamTheoQuyen } from "@/lib/san-pham/kieu-du-lieu-san-pham";

type Props = {
  api: ApiTrangSanPham;
  duLieu: DuLieuTrangSanPhamTheoQuyen;
  luu: LuuNganKeo;
  taiChiTiet: TaiChiTietNganKeo;
  /** Sau mỗi lần lưu thành công (trang làm mới số ở bảng). */
  onDaLuu?: () => void;
};

export function NganKeoSanPham({ api, duLieu, luu, taiChiTiet, onDaLuu }: Props) {
  const router = useRouter();
  const [daGan, setDaGan] = useState(false);
  useEffect(() => setDaGan(true), []);
  const dk = useDieuKhienNganKeo({ sp: api.tt.sp, kenh: api.tt.kenh, dat: api.dat, luu, taiChiTiet, onDaLuu });
  const giaPancake = useGiaPancakeNganKeo(duLieu.coQuyenGiaVon && dk.hien ? duLieu.lechPancake : undefined);
  const vung = useRef<HTMLDivElement>(null);
  const khung = useRef<HTMLElement>(null);

  const dong = useCallback(() => dk.hoiRoiLam(api.dongSanPham), [dk, api.dongSanPham]);
  const mo = daGan && dk.hien !== null;
  useLopPhuNganKeo({
    mo,
    vung,
    khiEsc: dong,
    khiEscTrongHoi: () => dk.setHoi(null),
  });

  useCuonToiMa({ khung, maDich: api.maDich, hien: mo ? dk.hien : null, sanSang: dk.tt.tinh === "ok", xong: api.xongMaDich });

  // Đang sửa dở: báo cho trang để nút Lùi quay về danh sách (và bị chặn hỏi) thay vì rời hẳn /san-pham.
  const { baoDangSua } = api;
  useEffect(() => {
    if (mo && dk.coDoi) baoDangSua();
  }, [mo, dk.coDoi, baoDangSua]);

  // Thanh dưới ẩn khi hết thay đổi (sau Lưu / Bỏ) và hộp hỏi lại biến mất (sau "Ở lại sửa tiếp"): nút đang giữ tiêu
  // điểm không còn trên màn hình ⇒ trả tiêu điểm vào ngăn kéo, không để rơi về body.
  const coHoi = dk.hoi !== null;
  useEffect(() => {
    if (mo) traTieuDiemVaoLop(khung.current);
  }, [mo, dk.coDoi, coHoi, dk.dangLuu]);

  if (!mo || !dk.hien) return null;
  const dongSp: DongHienThi | undefined = (duLieu.dong as readonly DongHienThi[]).find((d) => d.id === dk.hien);
  const ds = api.dongLoc;
  const chiSo = ds.findIndex((d) => d.id === dk.hien);
  const sangSp = (id: string) => dk.hoiRoiLam(() => api.dat({ sp: id }));
  const khiBamLienKet = (href: string, e: MouseEvent) => {
    if (!dk.coDoi) return;
    e.preventDefault();
    dk.hoiRoiLam(() => router.push(href));
  };
  const khiPhim = (e: KeyboardEvent<HTMLElement>) => {
    const dich = e.target as HTMLElement;
    if (e.key !== "Enter" || e.nativeEvent.isComposing || !dich.matches("[data-o-nhap]")) return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      void dk.luuNhap();
      return;
    }
    const o = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-o-nhap]")];
    (o[o.indexOf(dich) + 1] ?? e.currentTarget.querySelector<HTMLElement>("[data-nut-luu]:not(:disabled)"))?.focus();
  };

  return createPortal(
    <div ref={vung} data-lop-ngan-keo className="fixed inset-0 z-[90]">
      <div className="absolute inset-0 bg-black/40" onClick={dong} aria-hidden="true" />
      <aside
        ref={khung}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Chi tiết sản phẩm"
        onKeyDown={khiPhim}
        className="absolute inset-y-0 right-0 flex w-full flex-col bg-white shadow-2xl outline-none md:w-[min(760px,100%)]"
      >
        <DauNganKeo
          coTruoc={chiSo > 0}
          coSau={chiSo >= 0 && chiSo < ds.length - 1}
          khiTruoc={() => sangSp(ds[chiSo - 1].id)}
          khiSau={() => sangSp(ds[chiSo + 1].id)}
          khiDong={dong}
        />
        {dongSp ? (
          <ThanNganKeo
            dong={dongSp}
            tt={dk.tt}
            duLieu={duLieu}
            kenh={dk.kenhHien}
            nhap={dk.nhap}
            giaPancake={giaPancake}
            datChu={dk.datChu}
            taiLai={dk.taiLai}
            dangLuu={dk.dangLuu}
            khiBamLienKet={khiBamLienKet}
          />
        ) : (
          <p role="alert" className="p-5 text-sm text-tq-chu-phu">
            Không tìm thấy sản phẩm này.
          </p>
        )}
        {dk.thongBao ? (
          <div
            role={dk.thongBao.loai === "ok" ? "status" : "alert"}
            data-thong-bao={dk.thongBao.loai}
            className={dk.thongBao.loai === "ok" ? "border-t border-[#ebebeb] bg-tq-tot-nen px-4 py-2 text-[13px] text-tq-tot-chu" : "border-t border-[#ebebeb] bg-tq-xau-nen px-4 py-2 text-[13px] text-tq-xau-chu"}
          >
            {dk.thongBao.chu}
            {dk.thongBao.loai === "xung-dot" ? (
              <button type="button" onClick={dk.taiLaiSoMoi} className="ml-2 font-semibold underline">
                Tải lại số mới
              </button>
            ) : null}
          </div>
        ) : null}
        <ThanhDayNganKeo tomTat={dk.tomTat} laiDoi={dk.laiDoi} dangLuu={dk.dangLuu} day={duLieu.coQuyenGiaVon} khiLuu={() => void dk.luuNhap()} khiBo={dk.boNhap} khiBamLienKet={khiBamLienKet} />
      </aside>
      {dk.hoi ? (
        <HopHoiBoThayDoi
          soDoi={Math.max(1, dk.tomTat.soDoi)}
          khiOLai={() => {
            dk.hoi?.giu();
            dk.setHoi(null);
          }}
          khiBo={() => {
            const h = dk.hoi;
            dk.setHoi(null);
            h?.bo();
          }}
        />
      ) : null}
    </div>,
    document.body,
  );
}
