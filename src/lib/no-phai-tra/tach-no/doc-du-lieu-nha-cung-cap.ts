import { maPhieuHien } from "@/lib/nhap-hang/doi-chieu-phieu-nhap";
import { docPhieuChoGhiNo } from "@/lib/no-phai-tra/doc-phieu-cho-ghi-no";
import type {
  DuLieuNhaCungCap,
  LanTraNhaCungCap,
  PhieuMoiChoGhiNo,
} from "@/lib/no-phai-tra/tach-no/kieu-nha-cung-cap";
import type { NhaCungCapGon } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";
import { prisma } from "@/lib/prisma";

export function docDanhBaNoiNo(): Promise<NhaCungCapGon[]> {
  return prisma.nhaCungCap.findMany({ select: { id: true, ten: true, moTa: true }, orderBy: [{ ten: "asc" }, { id: "asc" }] });
}

/** Phiếu trước ngày mở sổ không vào đây: phải khai phần đã trả, việc của màn Chi phí nhập hàng. */
async function docPhieuMoi(xemGiaVon: boolean): Promise<PhieuMoiChoGhiNo[]> {
  return (await docPhieuChoGhiNo({ xemGiaVon }))
    .filter((p) => !p.truocD0)
    .map((p) => ({
      uuid: p.uuid,
      maPhieu: maPhieuHien(p),
      ngay: p.ngay,
      soLuong: p.soLuong ?? null,
      tongTien: p.soTien,
      canChia: Math.max(0, p.soTien - (p.soNguon ?? 0)),
      ghiChu: p.ghiChu,
    }));
}

/** Một lượt trả chạm nhiều phiếu là nhiều dòng tiền cùng `yeuCauId` ⇒ gộp lại, người dùng chỉ nhớ đã chuyển một lần. */
async function docLanTra(): Promise<LanTraNhaCungCap[]> {
  const rows = await prisma.cashMovement.findMany({
    where: { kind: { in: ["SUPPLIER_PAY", "SUPPLIER_REFUND"] }, nhaCungCapId: { not: null } },
    select: { id: true, nhaCungCapId: true, date: true, amount: true, kind: true, yeuCauId: true },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
  });
  const lan = new Map<string, LanTraNhaCungCap>();
  for (const r of rows) {
    if (r.nhaCungCapId === null) continue;
    const khoa = [r.yeuCauId ?? r.id, r.nhaCungCapId, r.kind, r.date.getTime()].join("|");
    const co = lan.get(khoa);
    if (co) co.soTien += r.amount;
    else lan.set(khoa, { id: r.id, nhaCungCapId: r.nhaCungCapId, ngay: r.date, soTien: r.amount, hoan: r.kind === "SUPPLIER_REFUND" });
  }
  return [...lan.values()];
}

/**
 * Dữ liệu khối "Nhà cung cấp". Chưa bật theo dõi nợ ⇒ không đọc phiếu mới: trước mốc, phiếu nhập còn đi đường Chi phí nhập
 * hàng. `xemGiaVon` = người xem có `gia-von-loi-nhuan:xem`; thiếu ⇒ không trả số lượng (tổng ÷ số lượng = giá nhập), cũng
 * không trả ghi chú phiếu vì ghi chú hay mang số chiếc và đơn giá.
 */
export async function docDuLieuNhaCungCap(q: { daBat: boolean; xemGiaVon: boolean }): Promise<DuLieuNhaCungCap> {
  const [noi, phieuMoi, lanTra] = await Promise.all([
    docDanhBaNoiNo(),
    q.daBat ? docPhieuMoi(q.xemGiaVon) : Promise.resolve([]),
    docLanTra(),
  ]);
  return { noi, phieuMoi, lanTra };
}
