import { cache } from "react";

import {
  KEY_MOC_KIEM_GIA_VON,
  KEY_SO_LECH_GIA_VON,
  trangThaiLechGiaVon,
} from "@/lib/gia-von/trang-thai-lech-gia-von";
import type { TinHieuNhacViec } from "@/lib/nhac-viec/cau-nhac-viec";
import {
  KEY_MOC_KIEM_PHIEU_NHAP,
  KEY_SO_PHIEU_NHAP_CHUA_GHI,
  KEY_SO_VIEC_HAU_KIEM_PHIEU_NHAP,
  trangThaiPhieuNhapChuaGhi,
} from "@/lib/nhap-hang/trang-thai-phieu-nhap";
import { prisma } from "@/lib/prisma";
import { coQuyen, type NguoiDung } from "@/lib/quyen/nguoi-dung-phien";
import { docCanhBaoSapCan } from "@/lib/so-quy/du-bao-quy-queries";
import { demKhoanVayCoKyChoDuyet } from "@/lib/so-quy/khoan-vay-queries";

export type { TinHieuNhacViec } from "@/lib/nhac-viec/cau-nhac-viec";

/**
 * Một nguồn nhắc việc hỏng KHÔNG được kéo sập trang: đọc ở MỌI request (layout), một câu truy vấn lỗi tạm thời
 * sẽ biến cả app thành màn lỗi. Bắt lỗi từng nguồn, ghi log, trả giá trị "không có việc". CHỈ dùng cho nguồn
 * cảnh báo — KHÔNG bọc đọc phiên/quyền.
 */
export function boQuaLoiCanhBao<T>(ten: string, macDinh: T): (loi: unknown) => T {
  return (loi) => {
    console.error(`[layout] không đọc được nguồn cảnh báo "${ten}" — bỏ qua`, loi);
    return macDinh;
  };
}

type DongSetting = { key: string; value: string };

/**
 * Đọc bốn tín hiệu nhắc việc tài chính theo quyền của `nd` — MỘT nguồn cho dải vàng của khung app và "Việc cần
 * làm" của trang Tài chính (cùng cổng ⇒ cùng số). Không có quyền ⇒ KHÔNG truy vấn và trả giá trị "không việc"
 * (không suy banner từ dữ liệu rỗng, không lộ số qua tín hiệu).
 *
 * Giá vốn + phiếu nhập: CHỈ đọc ô `Setting` mà lượt đêm đã chốt — phép đếm thật phải quét trọn Bronze nên TUYỆT
 * ĐỐI không chạy ở đây. Lỗi đọc ⇒ `null` (KHÁC mảng rỗng: rỗng = mức "chua-kiem" và sẽ in banner oan) ⇒ coi như
 * khớp. Kỳ vay chờ: phép đếm BOUNDED theo số khoản vay. Quỹ sắp cạn: `docCanhBaoSapCan` tự bắt lỗi, không reject.
 *
 * Nhớ theo request (React `cache`, khoá = `nd` — `docNguoiDungPhien` cũng nhớ theo request nên layout và trang
 * nhận CÙNG đối tượng): layout và trang Tài chính đọc chung một lượt.
 */
export const docTinHieuNhacViec: (nd: NguoiDung) => Promise<TinHieuNhacViec> = cache(async (nd: NguoiDung) => {
  const coGiaVon = coQuyen(nd, "san-pham:xem") && coQuyen(nd, "gia-von-loi-nhuan:xem");
  const coSoQuy = coQuyen(nd, "tai-chinh-so-quy:xem");
  const coChiPhi = coQuyen(nd, "chi-phi:xem");
  const [mocGiaVon, soKhoanVayCoKyCho, mocPhieuNhap, canhBaoSapCanQuy] = await Promise.all([
    coGiaVon
      ? prisma.setting
          .findMany({
            where: { key: { in: [KEY_SO_LECH_GIA_VON, KEY_MOC_KIEM_GIA_VON] } },
            select: { key: true, value: true },
          })
          .catch(boQuaLoiCanhBao<DongSetting[] | null>("lechGiaVon", null))
      : Promise.resolve(null),
    coSoQuy ? demKhoanVayCoKyChoDuyet().catch(boQuaLoiCanhBao("kyVayChoDuyet", 0)) : Promise.resolve(0),
    coChiPhi
      ? prisma.setting
          .findMany({
            where: {
              key: { in: [KEY_SO_PHIEU_NHAP_CHUA_GHI, KEY_SO_VIEC_HAU_KIEM_PHIEU_NHAP, KEY_MOC_KIEM_PHIEU_NHAP] },
            },
            select: { key: true, value: true },
          })
          .catch(boQuaLoiCanhBao<DongSetting[] | null>("phieuNhapChuaGhi", null))
      : Promise.resolve(null),
    coSoQuy ? docCanhBaoSapCan() : Promise.resolve(null),
  ]);
  const gia = (rows: DongSetting[], key: string) => rows.find((s) => s.key === key)?.value;
  return {
    lechGiaVon: mocGiaVon
      ? trangThaiLechGiaVon(gia(mocGiaVon, KEY_SO_LECH_GIA_VON), gia(mocGiaVon, KEY_MOC_KIEM_GIA_VON))
      : { soLech: 0, mocLuc: null, gioTruoc: null, muc: "khop" },
    soKhoanVayCoKyCho,
    phieuNhapChuaGhi: mocPhieuNhap
      ? trangThaiPhieuNhapChuaGhi(
          gia(mocPhieuNhap, KEY_SO_PHIEU_NHAP_CHUA_GHI),
          gia(mocPhieuNhap, KEY_SO_VIEC_HAU_KIEM_PHIEU_NHAP),
          gia(mocPhieuNhap, KEY_MOC_KIEM_PHIEU_NHAP),
        )
      : { soChoDuyet: 0, soViecHauKiem: 0, mocLuc: null, muc: "khop" },
    canhBaoSapCanQuy,
  };
});
