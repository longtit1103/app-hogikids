/**
 * Kiểu dùng chung của ngăn kéo sản phẩm. Ngăn kéo KHÔNG import action hay route: người dựng trang truyền hàm `luu` và
 * `taiChiTiet` qua props, nên các kiểu vào/ra của hai hàm đó khai báo lại ở đây (khớp hình dạng thật, chỉ để gõ code —
 * server vẫn là bên kiểm cuối).
 */
import type { ActionResult } from "@/lib/actions/action-result";
import type { ChiTietSanPhamTheoQuyen } from "@/lib/san-pham/kieu-du-lieu-san-pham";

/** Một mã trong lượt lưu. Trường không gửi = giữ nguyên; `...Goc` = giá trị lúc mở ngăn kéo (bắt buộc kèm trường sửa). */
export type DongLuuNganKeo = {
  variantId: string;
  costPrice?: number;
  costPriceGoc?: number;
  lowStockThreshold?: number | null;
  lowStockThresholdGoc?: number | null;
};
export type DauVaoLuuNganKeo = { productId: string; dong: DongLuuNganKeo[] };
export type KetQuaLuuNganKeo = {
  soMaDoiGiaVon: number;
  soMaDoiNguong: number;
  dong: { variantId: string; costPrice?: number; lowStockThreshold?: number | null }[];
};
export type LuuNganKeo = (dauVao: DauVaoLuuNganKeo) => Promise<ActionResult<KetQuaLuuNganKeo>>;

/** Mã lỗi server trả khi người khác vừa sửa cùng ô — giao diện hiện khung "Tải lại số mới". */
export const MA_NGUOI_KHAC_SUA = "DA_NGUOI_KHAC_SUA";

/** Kênh + kỳ của TRANG, chép nguyên vào lời gọi chi tiết để số ở ngăn kéo cùng kỳ với số ở dòng bảng. */
export type ThamSoTaiChiTiet = { sp: string; kenh: string; tu?: string; den?: string; range?: string };
/**
 * Hàm này PHẢI giữ nguyên danh tính giữa các lần vẽ (người dựng trang bọc `useMemo`/giữ qua ref): hook tải chi tiết phụ
 * thuộc vào nó, truyền hàm tạo mới mỗi lần vẽ sẽ tải lặp vô hạn và làm giá trị gốc âm thầm đổi theo số mới của DB (vô hiệu
 * hoá cảnh báo "người khác vừa sửa"). Cùng luật cho `TaiDanhSachDienNhanh` bên dưới.
 */
export type TaiChiTietNganKeo = (t: ThamSoTaiChiTiet, huy?: AbortSignal) => Promise<ChiTietSanPhamTheoQuyen>;

/** Một mã thiếu giá vốn của màn "Điền nhanh" (mọi sản phẩm, sắp theo số đã bán). */
export type DongDienNhanh = {
  productId: string;
  tenSanPham: string;
  variantId: string;
  sku: string;
  nhan: string;
  giaBan: number;
  /** Số cái đã bán trong kỳ, mọi kênh. */
  daBan: number;
};
export type TaiDanhSachDienNhanh = () => Promise<DongDienNhanh[]>;
