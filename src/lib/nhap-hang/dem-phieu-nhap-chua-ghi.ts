import { docMocM } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { docPhieuChoGhiNo } from "@/lib/no-phai-tra/doc-phieu-cho-ghi-no";
import { hauKiemPhieu } from "@/lib/no-phai-tra/phieu-nhap-no-queries";

import { docDeXuatPhieuNhap } from "./doc-phieu-nhap-bronze";

/** Hai loại việc của dải nhắc việc phiếu nhập — xem `trang-thai-phieu-nhap.ts` về lý do tách. */
export type SoViecPhieuNhap = {
  /** Phiếu Pancake chờ ghi: chưa vào Sổ chi phí, hoặc chưa vào sổ nợ khi đã bật theo dõi nợ phải trả. */
  choDuyet: number;
  /** Phiếu ĐÃ ghi nay cần kiểm lại (Pancake huỷ / đổi tổng…); chưa bật thì gồm cả phiếu trạng thái lạ chưa ghi. */
  hauKiem: number;
};

/**
 * ĐẾM việc phiếu nhập Pancake còn treo — cho lượt đêm ghi mốc `Setting` và banner nhắc việc.
 *
 * CÙNG NGUỒN với màn `/tai-chinh/chi-phi-nhap-hang` — bấm vào dải là phải thấy đúng số việc đó. Màn đổi nguồn
 * theo mốc bật nợ phải trả thì ở đây cũng vậy:
 * - Đã bật: phiếu đi vào sổ nợ `PhieuNhapNo` chứ không sinh dòng Sổ chi phí, nên đếm theo Sổ chi phí là con số
 *   tăng mãi mà màn thì trống. Phiếu trước ngày mở sổ không nhắc (màn cũng ẩn mặc định). Hậu kiểm đếm PHIẾU,
 *   không đếm cảnh báo: một phiếu có thể mang hai cảnh báo.
 * - Chưa bật: phiếu chưa có dòng Sổ chi phí.
 *
 * Đếm CẢ hậu kiểm chứ không chỉ phiếu chờ: duyệt hết phiếu chờ là số về 0 và banner tắt, trong khi cảnh báo
 * "phiếu đã ghi nay bị huỷ bên Pancake" vẫn nằm im trong màn — chỉ ai TỰ NHỚ mở màn đó mới thấy. Ca này
 * đã xảy ra thật trên prod.
 *
 * Phải đọc trọn Bronze (không có đường tắt: luật lọc là hàm của payload — `created_type`, `status`, ngày VN đều
 * nằm trong JSON), nên TUYỆT ĐỐI không gọi hàm này trong layout mỗi request; layout chỉ đọc con số đã chốt
 * trong `Setting`. Cùng khuôn `demLechGiaVon`.
 */
export async function demPhieuNhapChuaGhi(): Promise<SoViecPhieuNhap> {
  if ((await docMocM()) === null) {
    const { deXuat, soViecHauKiem } = await docDeXuatPhieuNhap();
    return { choDuyet: deXuat.length, hauKiem: soViecHauKiem };
  }
  const [choGhiNo, canhBao] = await Promise.all([docPhieuChoGhiNo(), hauKiemPhieu()]);
  return {
    choDuyet: choGhiNo.filter((p) => !p.truocD0).length,
    hauKiem: new Set(canhBao.map((c) => c.phieuNhapId)).size,
  };
}
