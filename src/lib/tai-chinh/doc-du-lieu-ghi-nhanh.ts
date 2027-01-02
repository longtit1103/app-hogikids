import { format } from "date-fns";

import { docMocM } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { docLuaChonDongTienNo } from "@/lib/no-phai-tra/lua-chon-dong-tien-no";
import { docPhieuConNo, vanTayPhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import { coHoSoViShopeeAds } from "@/lib/no-phai-tra/shopee-ads-mot-duong-nap-the";
import { phieuConPhaiTra } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import { docDanhBaNoiNo } from "@/lib/no-phai-tra/tach-no/doc-du-lieu-nha-cung-cap";
import { docTheKemTrangThai } from "@/lib/no-phai-tra/the-tin-dung-queries";
import { prisma } from "@/lib/prisma";
import { listKhoanVay } from "@/lib/so-quy/khoan-vay-queries";
import { ngayMoSo } from "@/lib/so-quy/so-quy-queries";
import { docChotThangTruoc } from "@/lib/tai-chinh/doc-chot-thang-truoc";
import type { DuLieuGhiNhanh } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { mucGhiNhanhDuocMo, quyenTruongGhiNhanh, type QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";
import { listSoTietKiem } from "@/lib/tiet-kiem/so-tiet-kiem-queries";

/**
 * Chạy `doc` khi `co`, không thì `null` mà KHÔNG gọi truy vấn. Lỗi đọc ⇒ `null` + ghi tên vào `hong` — một trường
 * phụ hỏng KHÔNG được làm tắt cả nút "+ Ghi"; mục menu cần đúng trường đó thì bị bỏ (xem cuối `docDuLieuGhiNhanh`).
 */
function neu<T>(co: boolean, doc: () => Promise<T>, ten: string, hong: Set<string>): Promise<T | null> {
  if (!co) return Promise.resolve(null);
  return doc().catch((e: unknown) => {
    console.error(`[tai-chinh] Ghi nhanh: không đọc được ${ten} — bỏ mục cần nó`, e);
    hong.add(ten);
    return null;
  });
}

/**
 * Dữ liệu form của nút "+ Ghi" (F1–F4 là form ĐANG CÓ). Mỗi trường CHỈ nạp khi người xem có quyền GHI form dùng nó
 * (`quyenTruongGhiNhanh`, spec §2) — không quyền ⇒ `null` và KHÔNG truy vấn (không lộ dữ liệu ngoài quyền qua props
 * client). Mục menu (`muc`) tính từ quyền + đã bật theo dõi nợ + số thẻ mở / phiếu còn nợ đã nạp.
 */
export async function docDuLieuGhiNhanh(q: QuyenTaiChinh, now: Date): Promise<DuLieuGhiNhanh> {
  // Mốc M chỉ là MỘT ngày (một ô `Setting`, không số tiền) — cần để biết trường nào được nạp.
  const moc = await docMocM();
  const daBat = moc !== null;
  const duoc = quyenTruongGhiNhanh(q, daBat);
  const hong = new Set<string>();

  const [danhMuc, kenh, the, loans, soTietKiem, d0, noPhaiTra, phieu, noiNo, chotThangTruoc, coHoSoVi] = await Promise.all([
    neu(
      duoc.categories,
      () => prisma.expenseCategory.findMany({ where: { isHidden: false }, select: { id: true, name: true } }),
      "danhMuc",
      hong,
    ),
    neu(
      duoc.channels,
      () =>
        prisma.channel.findMany({
          where: { isActive: true },
          orderBy: { sortOrder: "asc" },
          select: { id: true, name: true, color: true },
        }),
      "kenh",
      hong,
    ),
    // Ô "Trừ vào thẻ" của F1: chỉ thẻ ĐANG MỞ và chỉ sau khi bật (y Sổ chi phí cũ).
    neu(duoc.theTruThe && daBat, async () => (await docTheKemTrangThai()).filter((t) => t.closedAt === null), "theTruThe", hong),
    neu(duoc.loans, listKhoanVay, "khoanVay", hong),
    neu(duoc.soTietKiem, listSoTietKiem, "soTietKiem", hong),
    neu(duoc.d0, ngayMoSo, "d0", hong),
    neu(duoc.noPhaiTra, docLuaChonDongTienNo, "noPhaiTra", hong),
    neu(duoc.phieu, () => docPhieuConNo(), "phieu", hong),
    neu(duoc.noiNo, docDanhBaNoiNo, "noiNo", hong),
    neu(duoc.chotThangTruoc, () => docChotThangTruoc(now), "chotThangTruoc", hong),
    neu(duoc.coHoSoViShopeeAds, coHoSoViShopeeAds, "hoSoViShopeeAds", hong),
  ]);

  const theMo = noPhaiTra?.the.filter((t) => !t.dong).length ?? 0;
  // Cùng luật nút "Trả tiền" của khối Nhà cung cấp — đếm lệch là mục mở ra form không có nơi nào để trả.
  const soPhieuConNo = phieu === null ? 0 : phieuConPhaiTra(phieu).length;
  return {
    // Trường thiếu vì đọc lỗi ⇒ bỏ mục cần nó (form mở ra sẽ thiếu lựa chọn bắt buộc). Thẻ/phiếu lỗi tự rơi ra vì
    // đếm về 0; danh mục (F1) và chốt tháng trước (F4) phải bỏ tay.
    muc: mucGhiNhanhDuocMo(q, { daBat, soTheMo: theMo, soPhieuConNo }).filter(
      (m) => !(m === "chi-phi" && hong.has("danhMuc")) && !(m === "chot-so-du" && hong.has("chotThangTruoc")),
    ),
    categories: danhMuc,
    channels: kenh,
    theTruThe: the,
    loans,
    soTietKiem,
    d0,
    noPhaiTra,
    phieu,
    noiNo,
    vanTay: duoc.vanTay && phieu !== null ? vanTayPhieuConNo(phieu) : null,
    mocM: duoc.mocM && moc !== null ? format(moc, "yyyy-MM-dd") : null,
    mocKhoaSoChiPhi: duoc.mocKhoaSoChiPhi && moc !== null ? format(moc, "yyyy-MM-dd") : null,
    coHoSoViShopeeAds: coHoSoVi === true,
    chotThangTruoc,
  };
}
