"use client";
/**
 * Màn "Điền nhanh giá vốn": phủ kín, liệt kê mọi mã còn thiếu giá vốn (sắp theo số đã bán), mỗi mã một ô; chỉ GHI NHÁP
 * trên màn hình cho tới khi bấm "Lưu N giá vốn". Mở bằng `?dien=1`; chỉ có ở bản đủ quyền + quyền sửa — bản che không
 * dựng gì (kể cả khi URL mang `dien=1`). Mọi lối thoát khi đã điền dở (nút đóng, Esc, nút Lùi của trình duyệt) ⇒ hỏi
 * "Bỏ thay đổi chưa lưu?"; màn có mục lịch sử riêng nên Lùi chỉ đóng màn chứ không rời trang.
 */
import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";

import { HoiSanPham, Tien } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import type { ApiTrangSanPham } from "@/components/san-pham/danh-sach/trang-danh-sach-san-pham";
import { HangDienNhanh } from "@/components/san-pham/ngan-keo/hang-dien-nhanh-ngan-keo";
import { HopHoiBoThayDoi } from "@/components/san-pham/ngan-keo/hop-hoi-bo-thay-doi-ngan-keo";
import type { HoiBo } from "@/components/san-pham/ngan-keo/use-dieu-khien-ngan-keo";
import type { LuuNganKeo, TaiDanhSachDienNhanh } from "@/components/san-pham/ngan-keo/kieu-ngan-keo-san-pham";
import { useDienNhanhNganKeo } from "@/components/san-pham/ngan-keo/use-dien-nhanh-ngan-keo";
import { useGiaPancakeNganKeo } from "@/components/san-pham/ngan-keo/use-gia-pancake-ngan-keo";
import { traTieuDiemVaoLop, useLopPhuNganKeo } from "@/components/san-pham/ngan-keo/use-lop-phu-ngan-keo";
import type { DuLieuTrangSanPhamTheoQuyen } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { formatSoDem } from "@/lib/format";

type Props = {
  api: ApiTrangSanPham;
  duLieu: DuLieuTrangSanPhamTheoQuyen;
  luu: LuuNganKeo;
  taiDanhSach: TaiDanhSachDienNhanh;
  onDaLuu?: () => void;
};

const NUT = "min-h-9 rounded-lg border border-[#d4d4d4] bg-white px-3 text-[13px] font-medium disabled:opacity-50 max-md:min-h-11";

export function ManDienNhanhSanPham({ api, duLieu, luu, taiDanhSach, onDaLuu }: Props) {
  const [daGan, setDaGan] = useState(false);
  useEffect(() => setDaGan(true), []);
  const duocPhep = duLieu.coQuyenGiaVon && duLieu.quyenThaoTac.coQuyenSua;
  // Màn đang HIỆN tách khỏi `?dien=` (như ngăn kéo): URL đổi do nút Lùi/Tới mà đang điền dở thì hỏi trước, không bỏ nháp.
  const [hienMan, setHienMan] = useState(api.tt.dien);
  const mo = daGan && duocPhep && hienMan;
  const giaPancake = useGiaPancakeNganKeo(duLieu.coQuyenGiaVon && mo ? duLieu.lechPancake : undefined);
  const dangDienRef = useRef(false);
  const dongMan = useCallback(() => {
    dangDienRef.current = false;
    api.dat({ dien: false });
  }, [api]);
  const dk = useDienNhanhNganKeo({ mo, taiDanhSach, luu, giaPancake, onDaLuu, dong: dongMan });
  const [hoi, setHoi] = useState<HoiBo | null>(null);
  const vung = useRef<HTMLDivElement>(null);
  const khung = useRef<HTMLDivElement>(null);
  const coDien = dk.tomTat.soDien > 0;
  useEffect(() => {
    dangDienRef.current = coDien;
  });
  const xinDong = () => (coDien ? setHoi({ bo: dongMan, giu: () => {} }) : dongMan());
  useLopPhuNganKeo({ mo, vung, khiEsc: xinDong, khiEscTrongHoi: () => setHoi(null) });

  // `?dien=` đổi (Lùi/Tới hoặc chính mình gọi `dat`): chưa điền gì ⇒ theo URL; đang điền dở ⇒ hỏi, "ở lại" đẩy lại mục lịch sử.
  const { dien: dienTrenUrl } = api.tt;
  const { baoDangSua } = api;
  useEffect(() => {
    if (dienTrenUrl === hienMan) {
      setHoi(null);
      return;
    }
    if (!dangDienRef.current) {
      setHienMan(dienTrenUrl);
      setHoi(null);
      return;
    }
    setHoi({
      bo: () => {
        dangDienRef.current = false;
        setHienMan(dienTrenUrl);
      },
      giu: () => api.dat({ dien: true }),
    });
    // Chỉ chạy khi URL đổi: đưa `hienMan`/`api` vào phụ thuộc sẽ hỏi lại ở mỗi lần vẽ.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dienTrenUrl]);

  // Đang điền dở mà màn mở thẳng từ link: chuyển sang dạng có mục lịch sử riêng để Lùi hỏi chứ không rời trang.
  useEffect(() => {
    if (mo && coDien) baoDangSua();
  }, [mo, coDien, baoDangSua]);
  // Mở màn: tiêu điểm vào ô giá vốn ĐẦU TIÊN (nhập liền một lèo bằng Enter/↓) thay vì nút "Đóng". Danh sách tải sau khi màn
  // mở nên chờ có dòng; chỉ lấy tiêu điểm nếu người dùng chưa tự chuyển sang chỗ khác (ô "Hiện cả mã chưa bán", nút…).
  const daDatTieuDiemDau = useRef(false);
  const coDong = dk.hien.length > 0;
  useEffect(() => {
    if (!mo) {
      daDatTieuDiemDau.current = false;
      return;
    }
    if (daDatTieuDiemDau.current || !coDong) return;
    daDatTieuDiemDau.current = true;
    const a = document.activeElement;
    const chuaDiDauKhac = !a || a === document.body || a === khung.current || a.getAttribute("aria-label") === "Đóng màn điền nhanh";
    if (chuaDiDauKhac) khung.current?.querySelector<HTMLElement>("[data-o-nhap]")?.focus();
  }, [mo, coDong]);
  // Hộp hỏi lại biến mất (sau "Ở lại") ⇒ nút đang giữ tiêu điểm không còn: trả tiêu điểm vào màn.
  const coHoi = hoi !== null;
  useEffect(() => {
    if (mo) traTieuDiemVaoLop(khung.current);
  }, [mo, coHoi]);

  useEffect(() => {
    if (!mo) return;
    const chan = (e: BeforeUnloadEvent) => {
      if (dk.tomTat.soDien === 0) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", chan);
    return () => window.removeEventListener("beforeunload", chan);
  }, [mo, dk.tomTat.soDien]);

  if (!mo) return null;
  const khiPhim = (e: KeyboardEvent<HTMLElement>) => {
    const dich = e.target as HTMLElement;
    if (!dich.matches("[data-o-nhap]") || e.nativeEvent.isComposing) return;
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void dk.luuTatCa();
      return;
    }
    if (e.key !== "Enter" && e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const o = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-o-nhap]")];
    const i = o.indexOf(dich) + (e.key === "ArrowUp" ? -1 : 1);
    (o[i] ?? (e.key === "ArrowUp" ? null : e.currentTarget.querySelector<HTMLElement>("[data-nut-luu-dien]:not(:disabled)")))?.focus();
  };
  const soMa = dk.hien.filter((d) => d.daBan > 0).length;

  return createPortal(
    <div ref={vung} data-lop-dien-nhanh className="fixed inset-0 z-[93]">
    <div ref={khung} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="dien-nhanh-tt" onKeyDown={khiPhim} data-man-dien-nhanh className="absolute inset-0 flex flex-col bg-tq-nen outline-none">
      <div className="border-b border-[#ebebeb] bg-white px-5 py-3 max-md:px-3.5">
        <div className="mx-auto w-full max-w-[960px]">
          <div className="flex items-center gap-2">
            <h2 id="dien-nhanh-tt" className="flex-1 font-sans text-[19px] font-semibold text-tq-chu-dam">
              Điền nhanh giá vốn
            </h2>
            <button type="button" aria-label="Đóng màn điền nhanh" onClick={xinDong} className="inline-grid size-9 place-items-center rounded-lg border border-[#d4d4d4] bg-white max-md:size-11">
              <X className="size-4" aria-hidden />
            </button>
          </div>
          {Array.isArray(dk.ds) ? (
            <p className="mt-1.5 text-[13.5px] text-tq-chu">
              {formatSoDem(soMa)} mã đã bán mà chưa có giá vốn
              {dk.laiDangDu > 0 ? (
                <>
                  {" "}— lãi kỳ này đang bị tính dư ít nhất <Tien v={dk.laiDangDu} />
                </>
              ) : null}
            </p>
          ) : null}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex min-h-9 items-center gap-2 text-[13px] max-md:min-h-11">
              <input type="checkbox" checked={dk.hienChuaBan} onChange={(e) => dk.setHienChuaBan(e.target.checked)} />
              Hiện cả mã chưa bán ({formatSoDem(dk.soChuaBan)})
            </label>
            <button type="button" className={NUT} disabled={dk.soCoPancake === 0} onClick={dk.dungPancake}>
              Dùng số Pancake cho {formatSoDem(dk.soCoPancake)} mã có sẵn
            </button>
          </div>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-3.5 pb-6 max-md:px-3">
        <div className="mx-auto w-full max-w-[960px] overflow-hidden rounded-xl border border-[#ebebeb] bg-white">
          {dk.ds === null ? (
            <p role="status" className="p-4 text-sm text-tq-chu-phu">Đang tải danh sách mã…</p>
          ) : dk.ds === "loi" ? (
            <p role="alert" className="p-4 text-sm text-tq-xau-chu">
              Không tải được danh sách mã.{" "}
              <button type="button" onClick={dk.taiLai} className="font-semibold underline">Thử lại</button>
            </p>
          ) : dk.hien.length === 0 ? (
            <p className="p-4 text-sm text-tq-chu">Mọi mã đã bán đều đã có giá vốn.</p>
          ) : (
            dk.hien.map((d) => <HangDienNhanh key={d.variantId} d={d} chu={dk.nhap[d.variantId]} giaPancake={giaPancake[d.variantId] ?? null} datChu={dk.datChu} />)
          )}
        </div>
      </div>
      <div className="border-t border-[#ebebeb] bg-white px-5 py-2.5 shadow-[0_-6px_16px_rgba(0,0,0,0.06)] max-md:px-3.5">
        <div className="mx-auto flex w-full max-w-[960px] flex-wrap items-center justify-between gap-x-3.5 gap-y-2">
          <div className="min-w-0 flex-[1_1_260px] text-[13.5px] text-tq-chu-dam" aria-live="polite">
            Đã điền {dk.tomTat.soDien}/{dk.hien.length} mã
            {dk.tomTat.soDien > 0 ? (
              <>
                {" "}· lãi kỳ này sẽ giảm <Tien v={dk.tomTat.laiGiam} /> (số đúng hơn)
              </>
            ) : null}
            <HoiSanPham khoa="gia-von-hien-hanh" nhan="Giá vốn hiện hành" />
            {dk.loiLuu ? <div role="alert" className="mt-1 text-tq-xau-chu">{dk.loiLuu}</div> : null}
          </div>
          <button
            type="button"
            data-nut-luu-dien
            disabled={dk.tomTat.soDien === 0 || dk.tomTat.coLoi || dk.dangLuu}
            onClick={() => void dk.luuTatCa()}
            className="min-h-9 rounded-lg bg-[#1a1a1a] px-4 text-[13px] font-semibold text-white disabled:opacity-50 max-md:min-h-11 max-md:w-full"
          >
            {dk.dangLuu ? "Đang lưu…" : `Lưu ${dk.tomTat.soDien} giá vốn`}
          </button>
        </div>
      </div>
      {hoi ? <HopHoiBoThayDoi soDoi={dk.tomTat.soDien} khiOLai={() => { hoi.giu(); setHoi(null); }} khiBo={() => { const h = hoi; setHoi(null); h.bo(); }} /> : null}
    </div>
    </div>,
    document.body,
  );
}
