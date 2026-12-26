/**
 * Loại biến động kho của `inventory_histories` (Pancake), xếp theo `note_type`.
 *
 * Tài liệu Pancake không có bảng mã này; nghĩa dưới đây rút từ dữ liệu thật (mã × bảng chứng từ × chiều vào/ra). KHÔNG
 * xếp theo câu chữ ở `type`: câu lẫn Anh/Việt, và hàng của đơn quay lại kho cũng chỉ ghi "Nhập kho" y như phiếu nhập.
 * Module THUẦN, không import Prisma: ngăn kéo sản phẩm (phía trình duyệt) dùng chung qua `tham-so-nhap-xuat-kho`.
 * Mã lạ rơi vào `khac`; màn hình luôn in nguyên câu của Pancake nên loại mới vẫn đọc được, không bị giấu.
 */
export const LOAI_BIEN_DONG_KHO = ["nhap", "sua-nhap", "ban", "hoan", "kiem", "xuat", "dieu-chinh", "khac"] as const;
export type LoaiBienDongKho = (typeof LOAI_BIEN_DONG_KHO)[number];

export const TEN_LOAI_BIEN_DONG_KHO: Readonly<Record<LoaiBienDongKho, string>> = Object.freeze({
  nhap: "Nhập hàng",
  "sua-nhap": "Sửa phiếu nhập",
  ban: "Đơn lấy hàng",
  hoan: "Hàng của đơn về lại kho",
  kiem: "Kiểm hàng",
  xuat: "Xuất kho",
  "dieu-chinh": "Chỉnh tay",
  khac: "Khác",
});

/** `note_type` của Pancake → loại. 2, 1, 15 đi được cả hai chiều; chiều đọc ở dấu của số lượng. */
export const LOAI_THEO_NOTE_TYPE: Readonly<Record<string, LoaiBienDongKho>> = Object.freeze({
  "1": "dieu-chinh",
  "2": "kiem",
  "5": "nhap",
  "6": "ban",
  "10": "hoan",
  "14": "xuat",
  "15": "sua-nhap",
});

export const laLoaiBienDongKho = (x: string | undefined): x is LoaiBienDongKho =>
  x !== undefined && (LOAI_BIEN_DONG_KHO as readonly string[]).includes(x);
