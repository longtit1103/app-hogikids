/**
 * Loader `/kenh/:id` (một kênh, B1–B7). Page giải kỳ gốc (#254) + quyền + tham số rồi gọi hàm này; chạy độc lập
 * được để test tích hợp gọi thẳng.
 *
 * Kênh không tồn tại ⇒ `redirect("/kenh?loi=khong_tim_thay")`; `?trang=` vượt ⇒ `veTrangCuoiNeuVuot` (cả hai NÉM
 * lỗi điều khiển của Next — không bọc try/catch). Số kênh B2/B3 + chuỗi ngày lấy từ `docSoLieuKenh` (một lần đọc
 * mỗi kỳ). GHI DB: sinh chi phí định kỳ trước khi đọc. Thiếu quyền giá vốn ⇒ bản che: không gọi lãi đơn, không
 * select giá vốn sản phẩm.
 */
import { endOfDay, format } from "date-fns";
import { redirect } from "next/navigation";

import { serializeDateRange } from "@/lib/date-range";
import { sangExpenseRow } from "@/lib/expenses/expense-queries";
import { cheDuLieuMotKenh } from "@/lib/kenh/che-du-lieu-kenh";
import { demTrangThaiDon } from "@/lib/kenh/dem-trang-thai-don";
import { dongKenhTrongKy } from "@/lib/kenh/doc-du-lieu-so-kenh";
import { chuoiNgayRong, docSoLieuKenh, type SoLieuKenh } from "@/lib/kenh/doc-so-lieu-kenh";
import type { DiemNgayKenh, DocDuLieuMotKenh, DuLieuMotKenh } from "@/lib/kenh/kieu-du-lieu-kenh";
import { boKhoi, giaiKyTrangKenh, sinhChiPhiDinhKyChoKy } from "@/lib/kenh/ky-va-khoi-trang-kenh";
import { laiTruocQuangCaoDon } from "@/lib/kenh/lai-truoc-quang-cao-don";
import { docPhiSanTungKhoan } from "@/lib/kenh/phi-san-tung-khoan-kenh";
import { bangSanPhamKenh, bangSanPhamKenhChe } from "@/lib/kenh/san-pham-kenh-tu-lai-san-pham";
import { ORDER_STATUS_META } from "@/lib/orders/order-status-meta";
import { veTrangCuoiNeuVuot } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import { docMocM } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { coHoSoViShopeeAds } from "@/lib/no-phai-tra/shopee-ads-mot-duong-nap-the";
import { getOrderListPage, ORDER_PAGE_SIZE } from "@/lib/queries/orders";
import { hoanHuyTach } from "@/lib/reports/hoan-huy-tach";
import { hrefSanPham, TRANG_THAI_MAC_DINH } from "@/lib/san-pham/tham-so-san-pham";

const diemCuaKenh = (soLieu: SoLieuKenh, kenhId: string): DiemNgayKenh[] =>
  soLieu.chuoiNgay.theoKenh.get(kenhId) ?? chuoiNgayRong(soLieu.chuoiNgay.ngay);

export const docDuLieuMotKenh: DocDuLieuMotKenh = async ({ rangeGoc, now, quyen, quyenThaoTac, kenhId, thamSo, nhanKy }) => {
  const kenhTho = await prisma.channel.findUnique({ where: { id: kenhId }, select: { id: true } });
  if (!kenhTho) redirect("/kenh?loi=khong_tim_thay");

  const ky = giaiKyTrangKenh(rangeGoc, now, thamSo.ky, nhanKy);
  await sinhChiPhiDinhKyChoKy(ky);

  const [soNay, soTruoc, hoanHuy, trangDon, demTrangThai, dongAds, danhMuc, mocM] = await Promise.all([
    docSoLieuKenh(ky.kyTinh),
    docSoLieuKenh(ky.kySoSanh),
    hoanHuyTach(ky.kyTinh, { channelId: kenhId }),
    getOrderListPage({
      channels: [kenhId],
      from: ky.kyTinh.from,
      to: ky.kyTinh.to,
      page: thamSo.trang,
      q: thamSo.q,
      statuses: thamSo.trangThai.length ? thamSo.trangThai : undefined,
    }),
    demTrangThaiDon({ kenhId, from: ky.kyTinh.from, to: ky.kyTinh.to, q: thamSo.q }),
    prisma.expense.findMany({
      where: { categoryId: "ads", channelId: kenhId, date: { gte: ky.kyTinh.from, lte: endOfDay(ky.kyTinh.to) } },
      orderBy: { date: "desc" },
      include: { category: true, channel: true },
    }),
    prisma.expenseCategory.findMany({ where: { isHidden: false }, select: { id: true, name: true } }),
    // Cùng luật Sổ chi phí: chỉ người sửa được chi phí mới có form cần mốc này.
    quyenThaoTac.suaChiPhi ? docMocM() : Promise.resolve(null),
  ]);

  // `?trang=` vượt trang cuối ⇒ về trang cuối, giữ bộ lọc (chỉ tab Đơn hàng dùng `trang`; tab này là mặc định nên
  // không ghi `tab=` vào URL).
  if (thamSo.tab === "don-hang") {
    const trangThai = thamSo.trangThai.map((s) => ORDER_STATUS_META[s].slug).join(",");
    veTrangCuoiNeuVuot({
      duongDan: `/kenh/${kenhId}`,
      sp: { q: thamSo.q || undefined, trang_thai: trangThai || undefined, ...thamSo.ky },
      trang: thamSo.trang,
      tong: trangDon.total,
      soDongMoiTrang: ORDER_PAGE_SIZE,
    });
  }

  const kenh = soNay.moiKenh.find((k) => k.id === kenhId);
  // Kênh bị xoá giữa câu kiểm đầu hàm và lần đọc số — xử như kênh lạ.
  if (!kenh) redirect("/kenh?loi=khong_tim_thay");
  const coHoSoVi = mocM !== null && (await coHoSoViShopeeAds());
  const kenhDangBat = soNay.moiKenh.filter((k) => k.dangBat);
  const [nay, truoc] = await Promise.all([
    dongKenhTrongKy(soNay, kenh, ky.kyTinh),
    dongKenhTrongKy(soTruoc, kenh, ky.kySoSanh),
  ]);
  const kyXem = serializeDateRange(ky.kyTinh);
  const hrefXemTatCa = quyenThaoTac.xemSanPham ? hrefSanPham({ ...TRANG_THAI_MAC_DINH, kenh: kenhId }, kyXem) : null;

  const chung = {
    ky: ky.thongTin,
    thamSo,
    quyenThaoTac,
    kenh,
    boChuyenKenh: soNay.moiKenh.filter((k) => k.dangBat || k.id === kenhId),
    hoanHuy: { hoan: hoanHuy.hoan, huy: hoanHuy.huy, khongRo: hoanHuy.khongRoMa },
    phiSanTungKhoan: boKhoi(
      docPhiSanTungKhoan(kenh, { range: ky.kyTinh, platformFee: nay.phiSan }, { range: ky.kySoSanh, platformFee: truoc.phiSan }),
      "phí sàn từng khoản"
    ),
    chiPhiQuangCao: {
      dong: dongAds.map(sangExpenseRow),
      danhMuc,
      kenhDangBat: kenhDangBat.map((k) => ({ id: k.id, name: k.ten, color: k.mau })),
      mocKhoaSo: mocM && format(mocM, "yyyy-MM-dd"),
      coHoSoViShopeeAds: coHoSoVi,
    },
    nay,
    truoc,
    chuoiNgay: boKhoi(
      ky.motNgay
        ? docSoLieuKenh(ky.kyBieuDo).then((s) => diemCuaKenh(s, kenhId))
        : Promise.resolve(diemCuaKenh(soNay, kenhId)),
      "chuỗi ngày một kênh"
    ),
  };

  if (!quyen.coQuyenGiaVon) {
    return cheDuLieuMotKenh({
      ...chung,
      sanPham: boKhoi(bangSanPhamKenhChe(ky.kyTinh, kenhId, hrefXemTatCa), "sản phẩm trên kênh"),
      donHang: { dong: trangDon.rows, tong: trangDon.total, trang: thamSo.trang, demTrangThai },
    });
  }

  // Từ đây chắc chắn có quyền giá vốn (nhánh che đã trả ở trên) — thu hẹp kiểu cho hai hàm đọc giá vốn.
  const coQuyen = { coQuyenGiaVon: true as const };
  const lai = await laiTruocQuangCaoDon(trangDon.rows.map((r) => r.id), coQuyen);
  const kenhKhac = kenhDangBat.filter((k) => k.id !== kenhId);
  const duLieu: DuLieuMotKenh = {
    ...chung,
    coQuyenGiaVon: true,
    sanPham: boKhoi(bangSanPhamKenh(ky.kyTinh, kenhId, kenhKhac, hrefXemTatCa, coQuyen), "sản phẩm trên kênh"),
    donHang: {
      dong: trangDon.rows.map((r) => ({ ...r, laiTruocQuangCao: lai.get(r.id) ?? 0 })),
      tong: trangDon.total,
      trang: thamSo.trang,
      demTrangThai,
    },
  };
  return duLieu;
};
