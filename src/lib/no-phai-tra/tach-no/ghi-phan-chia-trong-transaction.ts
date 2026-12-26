import type { Prisma } from "@/generated/prisma/client";

import { formatVnd } from "@/lib/format";
import { LoiPhieu } from "@/lib/no-phai-tra/luat-da-tra-truoc-phieu";
import {
  docPhieuConNo,
  khoaCacPhieu,
  vanTayPhieuConNo,
  type PhieuConNo,
} from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import { kiemChiaPhieu, soCanChia, viTriLonNhat, type ThemPhan } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import type { NoiDaKiem } from "@/lib/no-phai-tra/tach-no/schema-tach-no";
import { chuanHoaTen } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

/**
 * Các bước dùng chung TRONG transaction của đường ghi phần chia nợ theo nơi. Không hàm nào ở đây ghi dòng tiền.
 *
 * THỨ TỰ KHOÁ: phiếu (`khoaCacPhieu`) → danh bạ nơi (`timHoacTaoNoi`, theo `tenChuan`) → phần chia. Đảo lại là hai lượt
 * cùng tạo một nơi mới giữ chéo nhau (một bên chờ khoá phiếu, một bên chờ dòng nơi chưa commit).
 */

export function loiDanhSachDaDoi(): LoiPhieu {
  return new LoiPhieu("Sổ nợ vừa thay đổi (có lượt ghi khác) — chưa ghi gì. Tải lại trang rồi làm lại.", "DANH_SACH_DA_DOI");
}

/**
 * Khoá phiếu rồi đọc lại CẢ danh sách và so vân tay người dùng vừa nhìn. `ids` bỏ trống ⇒ khoá mọi phiếu chưa huỷ: phân bổ
 * theo nơi có thể chạm bất kỳ phiếu nào còn phần chưa tách, và chưa đọc sau khoá thì chưa biết là phiếu nào. Phiếu mới ghi
 * chen giữa câu lấy id và lúc khoá xong ⇒ vân tay khác ⇒ từ chối.
 */
export async function khoaVaKiemVanTay(
  tx: Prisma.TransactionClient,
  vanTay: string,
  ids?: readonly string[],
): Promise<PhieuConNo[]> {
  const canKhoa = ids ?? (await tx.phieuNhapNo.findMany({ where: { daHuy: false }, select: { id: true } })).map((p) => p.id);
  await khoaCacPhieu(tx, canKhoa);
  const phieu = await docPhieuConNo(tx);
  if (vanTayPhieuConNo(phieu) !== vanTay) throw loiDanhSachDaDoi();
  return phieu;
}

export type NoiGhi = { id: string; ten: string };

/**
 * Mỗi lựa chọn ⇒ một nơi trong danh bạ, giữ nguyên thứ tự. Tên mới trùng tên bỏ dấu với nơi đã có ⇒ dùng nơi đó (loại hàng
 * giữ của nơi cũ). Hai lượt cùng tạo một tên: `ON CONFLICT DO NOTHING` chờ lượt kia commit rồi câu đọc sau thấy dòng của nó
 * (READ COMMITTED). Một nơi xuất hiện hai lần ⇒ từ chối, vì không biết ý người gửi là cộng hay ghi đè.
 */
export async function timHoacTaoNoi(tx: Prisma.TransactionClient, chon: readonly NoiDaKiem[]): Promise<NoiGhi[]> {
  const khoa = chon.map((c) => (c.tenMoi === undefined ? null : chuanHoaTen(c.tenMoi)));
  const moi = new Map(chon.flatMap((c, i) => (khoa[i] === null ? [] : [[khoa[i], c] as const])));
  const theoTen = [...moi].sort(([a], [b]) => (a < b ? -1 : 1));
  // Từng câu theo thứ tự `tenChuan`: hai lượt cùng tạo hai tên không giữ chéo nhau.
  for (const [tenChuan, c] of theoTen) {
    await tx.nhaCungCap.createMany({ data: { ten: c.tenMoi as string, tenChuan, moTa: c.moTa ?? "" }, skipDuplicates: true });
  }
  const co = await tx.nhaCungCap.findMany({
    where: {
      OR: [
        { id: { in: chon.flatMap((c) => (c.nhaCungCapId === undefined ? [] : [c.nhaCungCapId])) } },
        { tenChuan: { in: theoTen.map(([t]) => t) } },
      ],
    },
    select: { id: true, ten: true, tenChuan: true },
  });
  const daCo = new Set<string>();
  return chon.map((c, i) => {
    const n = co.find((x) => (khoa[i] === null ? x.id === c.nhaCungCapId : x.tenChuan === khoa[i]));
    if (n === undefined) throw new LoiPhieu("Không tìm thấy nơi nợ đã chọn — tải lại trang", "KHONG_TIM_THAY");
    if (daCo.has(n.id)) throw new LoiPhieu(`${n.ten} xuất hiện hai lần — gộp thành một dòng`, "NOI_TRUNG");
    daCo.add(n.id);
    return { id: n.id, ten: n.ten };
  });
}

/** Giao thêm nghĩa vụ cho nơi: đã có phần trong phiếu thì cộng dồn. Phiếu phải đang khoá. */
export async function congThemPhan(tx: Prisma.TransactionClient, themPhan: readonly ThemPhan[]): Promise<void> {
  for (const { phieuNhapId, nhaCungCapId, soTien } of themPhan) {
    await tx.phieuNhapNoDong.upsert({
      where: { phieuNhapId_nhaCungCapId: { phieuNhapId, nhaCungCapId } },
      create: { phieuNhapId, nhaCungCapId, soTien },
      update: { soTien: { increment: soTien } },
    });
  }
}

export type PhanMoi = { noi: NoiGhi; soTien: number };

/** Tạo phần chia mới; `createdAt` lệch 1ms mỗi dòng để thứ tự đọc lại đúng thứ tự người dùng nhập. */
export async function taoPhanChia(
  tx: Prisma.TransactionClient,
  phieuNhapId: string,
  phan: readonly PhanMoi[],
): Promise<void> {
  if (phan.length === 0) return;
  const goc = Date.now();
  await tx.phieuNhapNoDong.createMany({
    data: phan.map((p, i) => ({ phieuNhapId, nhaCungCapId: p.noi.id, soTien: p.soTien, createdAt: new Date(goc + i) })),
  });
}

/** Số tiền từng dòng sau khi dồn phần lệch làm tròn vào dòng lớn nhất; lệch quá ngưỡng ⇒ từ chối. */
export function khopTongPhieu(canChia: number, soTien: readonly number[]): number[] {
  if (canChia === 0) {
    if (soTien.length > 0) {
      throw new LoiPhieu("Phiếu này đã trả hết theo Sổ chi phí — không còn phần nào để chia", undefined, "dong");
    }
    return [];
  }
  if (soTien.length === 0) throw new LoiPhieu("Chưa chia phiếu cho nơi nào", undefined, "dong");
  const { kieu, lech } = kiemChiaPhieu(canChia, soTien);
  const lon = viTriLonNhat(soTien);
  // Dồn mà dòng lớn nhất không còn dương thì phần lệch không phải do làm tròn.
  if (kieu === "LECH" || soTien[lon] + lech <= 0) {
    throw new LoiPhieu(
      `Các phần cộng lại ${lech > 0 ? "còn thiếu" : "thừa"} ${formatVnd(Math.abs(lech))} so với phiếu (${formatVnd(canChia)})`,
      undefined,
      "dong",
    );
  }
  return soTien.map((v, i) => (i === lon ? v + lech : v));
}

/**
 * Thay CẢ BỘ phần chia của một phiếu (đang khoá). Phần thiếu nằm lại "chưa rõ nợ ai". Nơi đã có dòng tiền trong phiếu thì
 * không bỏ hẳn được (khoá ngoại sẽ từ chối, nên nói trước bằng câu có đường gỡ); không còn nợ phần nào thì để phần đó 0đ. Phần
 * 0đ của nơi chưa có tiền là phần không tồn tại ⇒ từ chối.
 */
export async function thayPhanChia(tx: Prisma.TransactionClient, phieu: PhieuConNo, phan: readonly PhanMoi[]): Promise<void> {
  if (phieu.daHuy) throw new LoiPhieu(`Phiếu ${phieu.maPhieu} đã huỷ — không còn nợ để chia`, "PHIEU_DA_HUY");
  const coTien = new Set(phieu.dong.filter((d) => d.daTra > 0 || d.daHoan > 0).map((d) => d.nhaCungCapId));
  if (phan.some((p) => p.soTien === 0 && !coTien.has(p.noi.id))) {
    throw new LoiPhieu("Số tiền phải lớn hơn 0", undefined, "dong");
  }
  const tran = soCanChia(phieu);
  const tong = phan.reduce((s, p) => s + p.soTien, 0);
  if (tong > tran) {
    throw new LoiPhieu(
      `Các phần cộng lại ${formatVnd(tong)}, vượt ${formatVnd(tran)} của phiếu ${phieu.maPhieu}`,
      undefined,
      "dong",
    );
  }
  const giu = new Map(phan.map((p) => [p.noi.id, p.soTien]));
  const bo = phieu.dong.filter((d) => !giu.has(d.nhaCungCapId));
  const boCoTien = bo.map((d) => d.nhaCungCapId).filter((id) => coTien.has(id));
  if (boCoTien.length > 0) {
    const ten = await tx.nhaCungCap.findMany({ where: { id: { in: boCoTien } }, select: { ten: true }, orderBy: { ten: "asc" } });
    throw new LoiPhieu(
      `${ten.map((n) => n.ten).join(", ")} đã có tiền trả/hoàn ở phiếu ${phieu.maPhieu} — giữ lại phần của nơi này (không còn nợ thì để 0), hoặc sửa các lần trả đó trước`,
      "NOI_DA_CO_TIEN",
      "dong",
    );
  }
  if (bo.length > 0) {
    await tx.phieuNhapNoDong.deleteMany({
      where: { phieuNhapId: phieu.id, nhaCungCapId: { in: bo.map((d) => d.nhaCungCapId) } },
    });
  }
  for (const d of phieu.dong) {
    const soTien = giu.get(d.nhaCungCapId);
    if (soTien === undefined || soTien === d.soTien) continue;
    await tx.phieuNhapNoDong.update({
      where: { phieuNhapId_nhaCungCapId: { phieuNhapId: phieu.id, nhaCungCapId: d.nhaCungCapId } },
      data: { soTien },
    });
  }
  const daCo = new Set(phieu.dong.map((d) => d.nhaCungCapId));
  await taoPhanChia(tx, phieu.id, phan.filter((p) => !daCo.has(p.noi.id)));
}
