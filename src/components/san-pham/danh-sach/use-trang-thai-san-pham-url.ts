"use client";
/**
 * Trạng thái lọc / sắp xếp / tìm / trang / ngăn kéo của trang Sản phẩm, đồng bộ với URL.
 *
 * Mọi đổi bộ lọc chạy ở CLIENT (không gọi server): trạng thái nằm trong `useState`, URL được ghi bằng History API
 * (`replaceState`; `pushState` riêng cho ngăn kéo để nút Lùi đóng ngăn kéo). Next.js đồng bộ `pushState/replaceState`
 * gốc vào router nên link chia sẻ + tải lại đều ra đúng trạng thái.
 *
 * Chỉ ĐỔI KÊNH (số bán theo kênh) và ĐỔI CÁCH XEM (dòng từng mã chỉ được dựng khi cần) mới gọi server ⇒ `router.replace` bọc `useTransition`;
 * `dangDoiKenh` bật trong lúc chờ để giao diện mờ đi + hiện thanh tiến trình. Khi server trả `thamSo` mới thì trạng
 * thái nội bộ được đồng bộ lại theo (so khoá query, không so tham chiếu, để một lần làm mới không đổi gì thì không
 * ghi đè bộ lọc đang gõ dở).
 */
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { boDauTraSku, ganDauKhongTraSku, tinhTrangThaiMoi, urlTuTrangThai } from "@/components/san-pham/danh-sach/tinh-trang-thai-moi";
import type { TrangThaiUrlSanPham } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { dungQuery, giaiThamSoSanPham, GIA_TRI_TRA_SKU, THAM_SO_TRA_SKU } from "@/lib/san-pham/tham-so-san-pham";

export type DatTrangThaiSanPham = (chon: Partial<TrangThaiUrlSanPham>) => void;

/** `q` của trạng thái này do tra SKU sinh ra: có ngăn kéo + có `q` + URL mang dấu `tra=sku` (xem `moTuLienKetSku`). */
function qDoTraSku(tt: TrangThaiUrlSanPham, search: string): boolean {
  return Boolean(tt.sp && tt.q.trim() && new URLSearchParams(search).get(THAM_SO_TRA_SKU) === GIA_TRI_TRA_SKU);
}

type Tuy = {
  /** Trạng thái server đã chuẩn hoá từ URL. */
  thamSo: TrangThaiUrlSanPham;
  coQuyenGiaVon: boolean;
  /** Id các kênh có nút lọc — để chuẩn hoá `kenh` lạ khi quay lại bằng nút Lùi. Truyền mảng ổn định (useMemo). */
  idKenh: readonly string[];
};

export function useTrangThaiSanPhamUrl({ thamSo, coQuyenGiaVon, idKenh }: Tuy) {
  const router = useRouter();
  const [dangDoiKenh, batDauDoiKenh] = useTransition();
  const khoaServer = dungQuery(thamSo).toString();
  const [khoaGoc, setKhoaGoc] = useState(khoaServer);
  const [tt, setTt] = useState<TrangThaiUrlSanPham>(thamSo);
  if (khoaGoc !== khoaServer) {
    setKhoaGoc(khoaServer);
    setTt(thamSo);
  }

  // Bản sao đọc được trong hàm hẹn giờ / sự kiện mà không dính trạng thái cũ.
  const ttRef = useRef(tt);
  useEffect(() => {
    ttRef.current = tt;
  }, [tt]);
  /**
   * Đang chờ server trả dữ liệu của kênh / cách xem vừa chọn. Trong lúc đó KHÔNG được ghi URL bằng History API: Next coi
   * đó là điều hướng mới và huỷ lượt đang chờ, để lại URL nói một đằng, bảng (và số theo kênh) một nẻo. Nên mọi thay đổi
   * lúc chờ cũng đi qua router, và mở ngăn kéo / Điền nhanh lúc chờ bị bỏ qua (dữ liệu dưới lớp phủ sắp đổi).
   */
  const dangCho = useRef(false);
  useEffect(() => {
    dangCho.current = dangDoiKenh;
  });
  /** Ngăn kéo mở bằng pushState trong phiên này ⇒ đóng = `history.back()`; mở từ link chia sẻ ⇒ đóng = replaceState. */
  const daDayNganKeo = useRef(false);
  /** Như trên cho màn Điền nhanh (`?dien=1`). */
  const daDayDienNhanh = useRef(false);
  /**
   * `q` đang có là do TRA SKU sinh ra (server chuyển `?q=<sku>` sang `?sp=…&q=…&tra=sku`) — nhận biết bằng dấu tường minh
   * `tra=sku` trên URL, KHÔNG đoán từ việc có cả `sp` lẫn `q` (người dùng đang lọc rồi bấm một dòng, tải lại, cũng ra URL
   * đó và `q` là của họ). Đúng dấu ⇒ đóng ngăn kéo bỏ luôn `q` (kèm dấu), nếu không tải lại sẽ mở lại đúng ngăn kéo vừa
   * đóng. Mở sản phẩm khác hay tự đổi `q` ⇒ `q` thành của người dùng ⇒ hết dấu. Lùi/Tới ⇒ đọc lại dấu từ URL của mục
   * lịch sử vừa về (mục còn `tra=sku` thì `q` vẫn do tra SKU sinh — như tải lại chính URL đó).
   */
  const moTuLienKetSku = useRef(typeof window !== "undefined" && qDoTraSku(thamSo, window.location.search));
  const dat = useCallback<DatTrangThaiSanPham>(
    (chonGoc) => {
      const cu = ttRef.current;
      let chon = chonGoc;
      if (dangCho.current && ((chon.sp && !cu.sp) || (chon.dien && !cu.dien))) return;
      if (chon.sp || chon.q !== undefined) moTuLienKetSku.current = false;
      else if (chon.sp === null && cu.sp && moTuLienKetSku.current) {
        moTuLienKetSku.current = false;
        chon = { ...chon, q: "" };
      }
      const moi = tinhTrangThaiMoi(cu, chon);
      if (dungQuery(moi).toString() === dungQuery(cu).toString()) return;
      ttRef.current = moi;
      setTt(moi);
      // `tra=sku` chỉ có nghĩa khi `q` còn do tra SKU sinh ra: hết đúng thì bỏ khỏi URL.
      const urlMoi = urlTuTrangThai(window.location.href, moi);
      const url = moTuLienKetSku.current ? urlMoi : boDauTraSku(urlMoi);
      if (moi.kenh !== cu.kenh || moi.xem !== cu.xem || dangCho.current) {
        dangCho.current = true;
        batDauDoiKenh(() => router.replace(moTuLienKetSku.current ? url : ganDauKhongTraSku(url), { scroll: false }));
      } else if (chon.sp && !cu.sp) {
        daDayNganKeo.current = true;
        window.history.pushState(null, "", url);
      } else if (chon.dien && !cu.dien) {
        daDayDienNhanh.current = true;
        window.history.pushState(null, "", url);
      } else if (chon.dien === false && cu.dien && daDayDienNhanh.current) {
        // Điền nhanh mở bằng pushState ⇒ đóng = lùi đúng một mục (nút Lùi của trình duyệt cũng đóng được).
        daDayDienNhanh.current = false;
        window.history.back();
      } else {
        window.history.replaceState(null, "", url);
      }
    },
    [router],
  );

  /**
   * Ngăn kéo / Điền nhanh có bản nháp chưa lưu mà được mở thẳng từ link (`?sp=…`, `?dien=1` — không có mục lịch sử riêng):
   * nút Lùi sẽ rời hẳn /san-pham và mất nháp. Chuyển về dạng "mở bằng pushState" ngay lúc bắt đầu sửa: mục hiện tại
   * thành trang danh sách (bỏ `sp`/`dien`), rồi đẩy thêm mục có ngăn kéo — Lùi lúc đó chỉ đóng lớp, và lớp tự hỏi
   * "Bỏ thay đổi chưa lưu?". Đã mở bằng pushState thì không làm gì.
   */
  const baoDangSua = useCallback(() => {
    const cu = ttRef.current;
    const canChuyenSp = Boolean(cu.sp) && !daDayNganKeo.current;
    const canChuyenDien = cu.dien && !daDayDienNhanh.current;
    if (!canChuyenSp && !canChuyenDien) return;
    const boQ = canChuyenSp && moTuLienKetSku.current;
    const goc = { ...cu, ...(canChuyenSp ? { sp: null } : {}), ...(canChuyenDien ? { dien: false } : {}), ...(boQ ? { q: "" } : {}) };
    const href = window.location.href;
    // Mục "danh sách" đã bỏ `q` do tra SKU ⇒ bỏ luôn dấu; mục có ngăn kéo (đẩy sau) giữ nguyên cả `q` lẫn dấu.
    const mucDanhSach = urlTuTrangThai(href, goc);
    window.history.replaceState(null, "", boQ ? boDauTraSku(mucDanhSach) : mucDanhSach);
    window.history.pushState(null, "", urlTuTrangThai(href, cu));
    if (canChuyenSp) daDayNganKeo.current = true;
    if (canChuyenDien) daDayDienNhanh.current = true;
  }, []);

  const moSanPham = useCallback((id: string) => dat({ sp: id }), [dat]);
  const dongSanPham = useCallback(() => {
    if (daDayNganKeo.current) {
      daDayNganKeo.current = false;
      window.history.back();
    } else {
      dat({ sp: null });
    }
  }, [dat]);

  /**
   * Đọc lại trạng thái từ URL khi (1) nút Lùi / Tới, và (2) trang vừa được gắn lại. Ca (2): bộ lọc chỉ nằm trên URL do
   * trình duyệt ghi, nên đi sang trang khác rồi Lùi về thì Next dựng lại trang từ dữ liệu cũ của server (chưa có bộ lọc)
   * dưới một URL có bộ lọc — URL mới là đúng.
   */
  useEffect(() => {
    const khiQuayLai = () => {
      const sp = Object.fromEntries(new URL(window.location.href).searchParams);
      const { trangThai } = giaiThamSoSanPham(sp, coQuyenGiaVon, idKenh);
      daDayNganKeo.current = false;
      daDayDienNhanh.current = false;
      moTuLienKetSku.current = qDoTraSku(trangThai, window.location.search);
      ttRef.current = trangThai;
      setTt(trangThai);
    };
    const cuaUrl = giaiThamSoSanPham(Object.fromEntries(new URL(window.location.href).searchParams), coQuyenGiaVon, idKenh).trangThai;
    if (dungQuery(cuaUrl).toString() !== dungQuery(ttRef.current).toString()) khiQuayLai();
    window.addEventListener("popstate", khiQuayLai);
    return () => window.removeEventListener("popstate", khiQuayLai);
  }, [coQuyenGiaVon, idKenh]);

  return { tt, dat, moSanPham, dongSanPham, baoDangSua, dangDoiKenh };
}
