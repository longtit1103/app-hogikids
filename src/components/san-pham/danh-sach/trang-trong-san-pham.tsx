/**
 * Trạng thái rỗng của bảng, hai trường hợp KHÁC nhau:
 *  - kỳ này chưa bán sản phẩm nào / chưa có sản phẩm (không có bộ lọc nào đang bật) — không có gì để "xoá lọc";
 *  - có bộ lọc mà không khớp dòng nào — kèm nút "Xoá bộ lọc"; nếu chỉ đang lọc theo MỘT nhóm việc có số đếm 0 thì
 *    dùng câu riêng của nhóm đó ("Không có sản phẩm nào sắp hết hàng." …).
 */
import type { KhoaViec } from "@/lib/san-pham/kieu-du-lieu-san-pham";

export const CAU_TRONG_VIEC: Readonly<Record<KhoaViec, string>> = Object.freeze({
  sapHet: "Không có sản phẩm nào sắp hết hàng.",
  daBanThieuGiaVon: "Mọi mã đã bán đều đã có giá vốn.",
  lechPancake: "Giá vốn trong app đang khớp với Pancake.",
  tonDong: "Không có hàng tồn đọng.",
});
export const CAU_KHONG_KHOP = "Không có sản phẩm nào khớp bộ lọc.";
export const CAU_CHUA_BAN = "Kỳ này chưa bán sản phẩm nào.";

export function TrangTrongSanPham({ cau, onXoaLoc }: { cau: string; onXoaLoc?: () => void }) {
  return (
    <div role="status" className="flex flex-col items-center gap-3 px-5 py-9 text-center text-tq-chu">
      <p className="m-0 max-w-[46ch] text-sm">{cau}</p>
      {onXoaLoc ? (
        <button type="button" onClick={onXoaLoc} className="inline-flex min-h-9 items-center rounded-lg border border-[#d4d4d4] bg-white px-3 text-[13px] font-medium text-tq-chu-dam hover:bg-[#f7f7f7] max-md:min-h-11">
          Xoá bộ lọc
        </button>
      ) : null}
    </div>
  );
}
