"use client";
/**
 * Trang danh sách Sản phẩm (phía trình duyệt): thẻ số → việc cần làm → nhận xét → thanh công cụ → bảng (theo sản phẩm
 * hoặc từng cỡ/màu).
 *
 * Dữ liệu đã nạp đủ từ server; lọc, sắp xếp, tìm, phân trang chạy TẠI ĐÂY bằng hàm thuần phase 01 (`locSanPham` →
 * `xepSanPham` → `phanTrang`) nên không gọi lại server. Chỉ đổi kênh (số bán theo kênh) mới về server, qua
 * `use-trang-thai-san-pham-url.ts` (đổi cách xem cũng vậy: dòng từng mã chỉ được dựng khi cần; trong lúc chờ vẫn giữ bảng
 * sản phẩm cũ). `children` là chỗ cắm ngăn kéo chi tiết (nhận trạng thái + hàm đóng).
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";

import { BangMaSanPham } from "@/components/san-pham/danh-sach/bang-ma-san-pham";
import { BangSanPham } from "@/components/san-pham/danh-sach/bang-san-pham";
import { nutChipMa, nutChipSanPham } from "@/components/san-pham/danh-sach/chip-tinh-trang-san-pham";
import { ChonCachXem } from "@/components/san-pham/danh-sach/chon-cach-xem";
import { laViecDay, type DongHienThi, type DongMaHienThi, type MaDich } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import { nhomViecDangLoc } from "@/components/san-pham/danh-sach/loc-theo-viec-san-pham";
import { HangBanChuaCoMa } from "@/components/san-pham/danh-sach/hang-ban-chua-co-ma";
import { NhanXetSanPham } from "@/components/san-pham/danh-sach/nhan-xet-san-pham";
import { dungChipTinhTrang, ThanhCongCuSanPham } from "@/components/san-pham/danh-sach/thanh-cong-cu-san-pham";
import { TheSoSanPham } from "@/components/san-pham/danh-sach/the-so-san-pham";
import { tinhTongLoc } from "@/components/san-pham/danh-sach/tong-loc-san-pham";
import { CAU_KHONG_KHOP, CAU_TRONG_VIEC } from "@/components/san-pham/danh-sach/trang-trong-san-pham";
import { useBangMaSanPham } from "@/components/san-pham/danh-sach/use-bang-ma-san-pham";
import { useLechPancakeDaDoc } from "@/components/san-pham/danh-sach/use-lech-pancake-da-doc";
import { useTrangThaiSanPhamUrl, type DatTrangThaiSanPham } from "@/components/san-pham/danh-sach/use-trang-thai-san-pham-url";
import { ViecCanLamSanPham } from "@/components/san-pham/danh-sach/viec-can-lam-san-pham";
import { TAT_CA_KENH, type DuLieuTrangSanPhamTheoQuyen, type KhoaViec, type LocLienQuan, type TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { khoaXepChoPhep, locSanPham, phanTrang, xepSanPham } from "@/lib/san-pham/xep-loc-san-pham";

/** Những gì ngăn kéo / màn điền nhanh (nối ở bước sau) cần từ trang. */
export type ApiTrangSanPham = {
  tt: TrangThaiUrlSanPham;
  dat: DatTrangThaiSanPham;
  dongSanPham: () => void;
  /** Lớp phủ (ngăn kéo / Điền nhanh) báo "đang có nháp chưa lưu" để nút Lùi không rời hẳn trang. Gọi lại nhiều lần vẫn an toàn. */
  baoDangSua: () => void;
  /** Sản phẩm của tập đang lọc theo đúng thứ tự bảng (để chuyển sản phẩm trước/sau). */
  dongLoc: readonly DongHienThi[];
  /** Cỡ/màu ngăn kéo cần cuộn tới; cuộn xong thì gọi `xongMaDich`. */
  maDich?: MaDich | null;
  xongMaDich?: () => void;
};

type Props = {
  duLieu: DuLieuTrangSanPhamTheoQuyen;
  /** Mở màn Điền nhanh; nhận `api` của trang để người nối tự ghi `?dien=1` lên URL. Vắng ⇒ không có nút. */
  onDienNhanh?: (api: ApiTrangSanPham) => void;
  children?: (api: ApiTrangSanPham) => ReactNode;
};

export function TrangDanhSachSanPham({ duLieu, onDienNhanh, children }: Props) {
  const day = duLieu.coQuyenGiaVon;
  const dong: readonly DongHienThi[] = duLieu.dong;
  const idKenh = useMemo(() => duLieu.kenhLoc.map((k) => k.id), [duLieu.kenhLoc]);
  const { tt, dat, moSanPham, dongSanPham, baoDangSua, dangDoiKenh } = useTrangThaiSanPhamUrl({ thamSo: duLieu.thamSo, coQuyenGiaVon: day, idKenh });
  const lech = useLechPancakeDaDoc(duLieu.coQuyenGiaVon ? duLieu.lechPancake : undefined);

  const dongMa: readonly DongMaHienThi[] | null = duLieu.dongMa;
  // Bộ lọc của cách xem Sản phẩm lúc còn ở đó: dùng để giữ nguyên bảng cũ khi đang chờ server dựng dòng từng mã.
  const [boLocSanPham, setBoLocSanPham] = useState({ viec: tt.viec, nhan: tt.nhan, trang: tt.trang });
  if (tt.xem === "san-pham" && (boLocSanPham.viec !== tt.viec || boLocSanPham.nhan !== tt.nhan || boLocSanPham.trang !== tt.trang)) {
    setBoLocSanPham({ viec: tt.viec, nhan: tt.nhan, trang: tt.trang });
  }
  const xemMa = tt.xem === "ma" && dongMa !== null;
  const choDongMa = tt.xem === "ma" && dongMa === null;
  const ttBang: TrangThaiUrlSanPham = choDongMa ? { ...tt, ...boLocSanPham, xem: "san-pham" } : tt;
  const ma = useBangMaSanPham(dongMa, dong, tt, day);
  const [maDich, setMaDich] = useState<MaDich | null>(null);

  const danhMuc = useMemo(() => [...new Set(dong.map((d) => d.danhMuc))].sort((a, b) => a.localeCompare(b, "vi")), [dong]);
  const demChip = useMemo(() => dungChipTinhTrang(dong, day), [dong, day]);
  const chip = xemMa && dongMa ? nutChipMa(dongMa, tt, dat) : nutChipSanPham(demChip, ttBang, dat);
  const nhom = nhomViecDangLoc(duLieu.viec, ttBang.viec, lech);

  const dongLoc = useMemo(
    () => xepSanPham(locSanPham(dong, { idTrongViec: nhom.tinh === "ok" ? nhom.ids : null, nhan: ttBang.nhan, dm: tt.dm, q: tt.q }), tt.xep, tt.chieu),
    [dong, nhom, ttBang.nhan, tt.dm, tt.q, tt.xep, tt.chieu],
  );
  const tong = useMemo(() => tinhTongLoc(dongLoc), [dongLoc]);
  const trang = phanTrang(dongLoc, ttBang.trang);
  const trangDung = xemMa ? ma.trang.trang : trang.trang;
  // Số trang trên URL vượt số trang thật (link cũ, lọc làm ít dòng đi): bảng đã kẹp, URL cũng về đúng trang đã kẹp.
  // `dat` ghi bằng replaceState nên không sinh thêm mục lịch sử. Đang chờ dòng từng mã thì chưa biết số trang thật.
  useEffect(() => {
    if (!choDongMa && trangDung !== tt.trang) dat({ trang: trangDung });
  }, [choDongMa, trangDung, tt.trang, dat]);

  let cauTrong: string | undefined;
  let choXoaLoc: (() => void) | undefined;
  if (xemMa) {
    const dangLoc = tt.tinhTrangMa !== null || tt.dm !== null || tt.q.trim() !== "";
    if (dong.length === 0) cauTrong = "Chưa có sản phẩm nào.";
    else if (ma.loc.length === 0) {
      cauTrong = "Không có mã nào khớp bộ lọc.";
      choXoaLoc = dangLoc ? () => dat({ tinhTrangMa: null, dm: null, q: "" }) : undefined;
    }
  } else {
    const dangLoc = ttBang.viec !== null || ttBang.nhan !== null || tt.dm !== null || tt.q.trim() !== "";
    const xoaLoc = () => dat({ viec: null, nhan: null, dm: null, q: "" });
    if (dong.length === 0) cauTrong = "Chưa có sản phẩm nào.";
    else if (nhom.tinh === "cho") cauTrong = "Đang đọc giá vốn từ Pancake…";
    else if (nhom.tinh === "loi") {
      cauTrong = "Không đọc được giá vốn Pancake lúc này. Tải lại trang để thử lại.";
      choXoaLoc = xoaLoc;
    } else if (dongLoc.length === 0) {
      const chiViec = ttBang.viec !== null && ttBang.nhan === null && tt.dm === null && tt.q.trim() === "";
      cauTrong = chiViec && nhom.tinh === "ok" && nhom.soLuong === 0 ? CAU_TRONG_VIEC[ttBang.viec as KhoaViec] : CAU_KHONG_KHOP;
      choXoaLoc = dangLoc ? xoaLoc : undefined;
    }
  }

  const moTuDongSanPham = (id: string) => {
    setMaDich(null);
    moSanPham(id);
  };
  const moTuDongMa = (spId: string, variantId: string) => {
    setMaDich({ sp: spId, variantId });
    moSanPham(spId);
  };
  const xongMaDich = useCallback(() => setMaDich(null), []);

  const apLoc = (l: LocLienQuan) => {
    // Câu nhận xét chỉ chọn một trong "nhóm việc" / "nhãn tình trạng" (hai thứ loại trừ nhau trên URL). Nhận xét nói về sản
    // phẩm nên luôn đưa về cách xem Sản phẩm.
    dat({
      xem: "san-pham",
      ...(l.viec && (day || (l.viec !== "daBanThieuGiaVon" && l.viec !== "lechPancake")) ? { viec: l.viec } : l.tinhTrang ? { nhan: l.tinhTrang } : {}),
      ...(l.xep && khoaXepChoPhep(l.xep, day) ? { xep: l.xep, chieu: "giam" as const } : {}),
      ...(l.kenh ? { kenh: l.kenh } : {}),
    });
  };
  const chonViec = (k: KhoaViec) => dat({ viec: tt.viec === k ? null : k });
  const chuaCoMa = duLieu.dongKhongKhopSku;
  const { kyTinh } = duLieu.ky;
  const api: ApiTrangSanPham = { tt, dat, dongSanPham, baoDangSua, dongLoc: xemMa ? ma.sanPham : dongLoc, maDich, xongMaDich };

  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      <TheSoSanPham theSo={duLieu.theSo} />
      <ViecCanLamSanPham
        viec={duLieu.viec}
        dang={ttBang.viec}
        onChon={chonViec}
        dangLocKenh={tt.kenh !== TAT_CA_KENH}
        lechPancake={duLieu.coQuyenGiaVon ? duLieu.lechPancake : undefined}
        onDienNhanh={onDienNhanh && laViecDay(duLieu.viec) ? () => onDienNhanh(api) : undefined}
      />
      <NhanXetSanPham nhanXet={duLieu.nhanXet} dangLocKenh={tt.kenh !== TAT_CA_KENH} onXem={apLoc} />
      <ThanhCongCuSanPham
        tt={ttBang}
        dat={dat}
        kenhLoc={duLieu.kenhLoc}
        danhMuc={danhMuc}
        chip={chip}
        coQuyenGiaVon={day}
        dauThe={<ChonCachXem xem={tt.xem} soSanPham={duLieu.theSo.tongSanPham} soMa={duLieu.theSo.tongMa} dat={dat} />}
      />
      {xemMa ? (
        <BangMaSanPham
          tt={tt}
          dat={dat}
          day={day}
          dongTrang={ma.trang.dong}
          tong={ma.tong}
          trang={ma.trang.trang}
          tongTrang={ma.trang.tongTrang}
          danhMuc={danhMuc}
          cauTrong={cauTrong}
          onXoaLoc={choXoaLoc}
          chuaBanKyNay={duLieu.theSo.soSanPhamCoBan === 0}
          dangChoServer={dangDoiKenh}
          onMo={moTuDongMa}
        />
      ) : (
        <BangSanPham
          tt={ttBang}
          dat={dat}
          day={day}
          dongTrang={trang.dong}
          tong={tong}
          trang={trang.trang}
          tongTrang={trang.tongTrang}
          danhMuc={danhMuc}
          cauTrong={cauTrong}
          onXoaLoc={choXoaLoc}
          chuaBanKyNay={duLieu.theSo.soSanPhamCoBan === 0}
          dangChoServer={dangDoiKenh}
          onMo={moTuDongSanPham}
        />
      )}
      {chuaCoMa ? (
        <HangBanChuaCoMa
          key={[kyTinh.tu, kyTinh.den, duLieu.thamSo.kenh, chuaCoMa.soDong, chuaCoMa.soCai, chuaCoMa.doanhThu].join("|")}
          tong={chuaCoMa}
          ky={kyTinh}
          kenh={duLieu.thamSo.kenh}
          coQuyenGiaVon={day}
        />
      ) : null}
      {children?.(api)}
    </div>
  );
}
