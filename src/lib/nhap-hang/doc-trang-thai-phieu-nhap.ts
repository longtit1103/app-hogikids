import { coMocM, KEY_NO_PHAI_TRA_TU_NGAY } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { prisma } from "@/lib/prisma";

import {
  KEY_MOC_KIEM_PHIEU_NHAP,
  KEY_SO_PHIEU_NHAP_CHUA_GHI,
  KEY_SO_VIEC_HAU_KIEM_PHIEU_NHAP,
  trangThaiPhieuNhapChuaGhi,
  type TrangThaiPhieuNhap,
} from "./trang-thai-phieu-nhap";

/**
 * Đọc trạng thái nhắc việc phiếu nhập: 3 ô số đã chốt + mốc bật theo dõi nợ, trong MỘT câu `Setting` — chạy
 * ở layout mỗi request nên TUYỆT ĐỐI không quét Bronze. Nguồn chung của dải vàng và tab Sổ chi phí.
 */
export async function docTrangThaiPhieuNhap(): Promise<TrangThaiPhieuNhap> {
  const rows = await prisma.setting.findMany({
    where: {
      key: {
        in: [
          KEY_SO_PHIEU_NHAP_CHUA_GHI,
          KEY_SO_VIEC_HAU_KIEM_PHIEU_NHAP,
          KEY_MOC_KIEM_PHIEU_NHAP,
          KEY_NO_PHAI_TRA_TU_NGAY,
        ],
      },
    },
    select: { key: true, value: true },
  });
  const gia = (key: string) => rows.find((s) => s.key === key)?.value;
  return trangThaiPhieuNhapChuaGhi(
    gia(KEY_SO_PHIEU_NHAP_CHUA_GHI),
    gia(KEY_SO_VIEC_HAU_KIEM_PHIEU_NHAP),
    gia(KEY_MOC_KIEM_PHIEU_NHAP),
    coMocM(gia(KEY_NO_PHAI_TRA_TU_NGAY)),
  );
}
