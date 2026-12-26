/**
 * Bố cục lưới của bảng sản phẩm, dùng chung cho dòng tiêu đề, dòng dữ liệu và dòng tổng.
 *
 *  - Dưới 1024px: mỗi dòng là một thẻ lưới 3 cột, 3 hàng (chủ shop chốt 18/12, khác bản mẫu có chủ đích — bản mẫu 3 hàng số):
 *      hàng 1: tên (cả 3 cột) · hàng 2: đã bán | doanh thu | tồn · hàng 3: còn bán được | lãi (2 cột cuối).
 *    Bản che không có ô Lãi: hàng 3 chỉ còn "còn bán được" ở cột 1.
 *    Mọi ô số theo MỘT khuôn 3 tầng: nhãn / số chính / dòng phụ nhỏ (% so kỳ trước, biên %, "N mã dưới ngưỡng"),
 *    dòng phụ luôn ở dòng riêng ngay dưới số; các ô căn trên để nhãn cùng hàng thẳng nhau.
 *  - Từ 1024px: bảng. Số cột phụ thuộc BỀ RỘNG KHUNG BẢNG (container `bang`), không phụ thuộc màn hình, vì thanh bên
 *    ăn mất một phần: từ 1000px đủ cột (có nét 30 ngày + cột Giá vốn); dưới 1000px bỏ hai thứ đó.
 * Hai điều kiện "từ 1000" / "dưới 1000" loại trừ nhau nên không phụ thuộc thứ tự CSS sinh ra.
 */
export const LUOI_DAY_DU =
  "lg:@min-[1000px]/bang:grid-cols-[minmax(180px,2fr)_112px_108px_132px_88px_112px_156px] lg:@max-[999px]/bang:grid-cols-[minmax(170px,1fr)_92px_112px_116px_60px_108px]";
export const LUOI_CHE =
  "lg:@min-[1000px]/bang:grid-cols-[minmax(220px,2.6fr)_124px_124px_96px_124px] lg:@max-[999px]/bang:grid-cols-[minmax(170px,1fr)_92px_112px_60px_108px]";

export const luoiBang = (day: boolean): string => (day ? LUOI_DAY_DU : LUOI_CHE);

/**
 * Cách xem từng cỡ/màu: cột theo bản mẫu đã duyệt (24/12). Khác bảng sản phẩm, giá vốn không ẩn ở khung hẹp. Ở dạng thẻ
 * (dưới 1024px) các ô tự xếp theo lưới 3 cột, chỉ ô tên chiếm cả hàng.
 */
const LUOI_MA_DAY_DU =
  "lg:@min-[1000px]/bang:grid-cols-[minmax(220px,2.4fr)_72px_84px_88px_146px_108px_124px] lg:@max-[999px]/bang:grid-cols-[minmax(156px,1fr)_44px_54px_62px_144px_82px_104px]";
const LUOI_MA_CHE =
  "lg:@min-[1000px]/bang:grid-cols-[minmax(220px,2.6fr)_88px_96px_100px_150px] lg:@max-[999px]/bang:grid-cols-[minmax(170px,1fr)_60px_72px_84px_130px]";

export const luoiBangMa = (day: boolean): string => (day ? LUOI_MA_DAY_DU : LUOI_MA_CHE);
export const O_TEN_MA = "col-[1/-1] lg:col-auto";
export const O_SO_MA = "lg:text-right";
export const O_CON_MA = "lg:pl-3";

/** Khung dòng (dòng dữ liệu + dòng tổng). */
export const KHUNG_DONG =
  "relative grid min-w-0 grid-cols-3 gap-x-2.5 gap-y-2 border-t border-[#ececec] p-3 text-[13px] items-start lg:items-center lg:gap-y-0 lg:px-3 lg:py-[11px] lg:@min-[1000px]/bang:gap-x-3 lg:@min-[1000px]/bang:px-4";

/** Vị trí từng ô ở dạng thẻ (dưới 1024px); từ 1024px trả về tự xếp theo cột bảng. */
export const O_TEN = "col-[1/-1] row-[1] lg:col-auto lg:row-auto";
export const O_BAN = "col-[1] row-[2] lg:col-auto lg:row-auto lg:flex lg:flex-col lg:items-end lg:gap-0.5 lg:text-right";
export const O_DOANH_THU = "col-[2] row-[2] lg:col-auto lg:row-auto lg:text-right";
export const O_TON = "col-[3] row-[2] lg:col-auto lg:row-auto lg:text-right";
export const O_CON = "col-[1] row-[3] lg:col-auto lg:row-auto";
export const O_LAI = "col-[2/-1] row-[3] lg:col-auto lg:row-auto lg:text-right";
/** Cột Giá vốn chỉ có khi bảng đủ rộng. */
export const O_VON = "hidden lg:@min-[1000px]/bang:block lg:@min-[1000px]/bang:text-right";
/** Nhãn nhỏ cạnh số ở dạng thẻ; ẩn khi đã có tiêu đề cột. */
export const NHAN_O = "mb-0.5 block text-[11.5px] text-tq-chu-phu lg:hidden";
