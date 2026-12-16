/** Quyền mẫu cho test tab Vay & nợ — dựng từ `quyenTaiChinh` thật (không gõ tay cờ), cùng helper người dùng giả. */
import { nguoiDungGia } from "../../helpers/nguoi-dung-gia";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import { quyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

export const quyenDayDu = quyenTaiChinh(nguoiDungGia());
export const nhanVienQuyen = (...quyen: Quyen[]) => quyenTaiChinh(nguoiDungGia({ role: "STAFF", quyen: new Set(quyen) }));
