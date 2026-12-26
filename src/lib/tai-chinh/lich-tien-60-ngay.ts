import { khoaNgayVn } from "@/lib/so-quy/dong-chay-so-quy";
import { docDuBaoQuy } from "@/lib/so-quy/du-bao-quy-queries";
import type { KhoaNgay } from "@/lib/so-quy/du-bao-quy-types";
import type { KhoanTietKiemDaoHan, LichTien60Ngay } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { listSoTietKiem, type SoTietKiemRow } from "@/lib/tiet-kiem/so-tiet-kiem-queries";

/**
 * Lịch tiền 60 ngày (trang Tài chính) — CHỈ HIỂN THỊ. Hai phần, không trộn:
 * 1. Dự báo quỹ 60 ngày = đúng lõi dự báo của Sổ quỹ (`docDuBaoQuy({ soNgayToi: 60 })`): quỹ hôm nay + khoản đã
 *    ghi trước + kỳ trả nợ + chi phí định kỳ + phần sao kê thẻ. Banner "quỹ sắp cạn" và Việc cần làm vẫn xét 30
 *    ngày (đọc riêng, khoá nhớ riêng).
 * 2. Sổ tiết kiệm đáo hạn trong cửa sổ — ĐỨNG RIÊNG, KHÔNG cộng vào đường dự báo (chưa chắc chủ shop rút về quỹ;
 *    tiền gốc chỉ vào quỹ khi tất toán thật). Số = gốc đang gửi + lãi dự kiến, cùng số bảng Tiết kiệm.
 *
 * Lưới `khong-dung-tien-du-kien` soi file này như `src/lib/so-quy/**`: không tiền dự kiến theo đơn, không net sàn,
 * không ví sàn, không P&L.
 */

const SO_NGAY_LICH = 60;

function ddMM(k: KhoaNgay): string {
  return `${k.slice(8, 10)}/${k.slice(5, 7)}`;
}

/**
 * Sổ tiết kiệm CHƯA tất toán có ngày đáo hạn ≤ `den` ⇒ một khoản "nhận lại" mỗi sổ. Sổ đã quá ngày đáo hạn mà chưa
 * tất toán ⇒ đặt ở `homNay` (tiền đã sẵn sàng rút, chỉ là chưa ghi) — cùng cách dự báo đặt kỳ trả nợ quá hạn.
 */
export function khoanTietKiemDaoHan(
  sos: readonly Pick<SoTietKiemRow, "id" | "name" | "bank" | "dangGui" | "laiDuKien" | "maturityDate" | "closedAt">[],
  homNay: KhoaNgay,
  den: KhoaNgay,
): KhoanTietKiemDaoHan[] {
  const ra: KhoanTietKiemDaoHan[] = [];
  for (const s of sos) {
    if (s.closedAt !== null) continue;
    const soTien = s.dangGui + s.laiDuKien;
    if (s.dangGui <= 0 || soTien <= 0) continue;
    const daoHan = khoaNgayVn(s.maturityDate);
    if (daoHan > den) continue;
    const quaHan = daoHan < homNay;
    const ten = s.bank.trim() !== "" && !s.name.includes(s.bank) ? `${s.name} (${s.bank})` : s.name;
    ra.push({
      ngay: quaHan ? homNay : daoHan,
      soTien,
      moTa: quaHan
        ? `Sổ tiết kiệm ${ten} — đã đáo hạn, chưa tất toán (đáo hạn ${ddMM(daoHan)})`
        : `Sổ tiết kiệm ${ten} đáo hạn`,
      savingsId: s.id,
    });
  }
  return ra.sort((a, b) => (a.ngay < b.ngay ? -1 : a.ngay > b.ngay ? 1 : 0));
}

/**
 * Đọc Lịch tiền 60 ngày. Dự báo ném (hai lượt đọc lệch nhau, dòng chạy lệch thẻ…) ⇒ `{ trangThai: "LOI" }` + log —
 * khối hiện hộp lỗi, tab vẫn trả 200 (y cách tab Sổ quỹ cũ bọc `docDuBaoQuy`).
 */
export async function docLichTien60Ngay(): Promise<LichTien60Ngay> {
  try {
    const [duBao, sos] = await Promise.all([docDuBaoQuy({ soNgayToi: SO_NGAY_LICH }), listSoTietKiem()]);
    if (duBao.trangThai === "CHUA_MO_SO") return { trangThai: "CHUA_MO_SO" };
    const den = duBao.duBao[duBao.duBao.length - 1]?.ngay ?? duBao.homNay;
    return { ...duBao, tietKiemDaoHan: khoanTietKiemDaoHan(sos, duBao.homNay, den) };
  } catch (e) {
    console.error("[tai-chinh] docLichTien60Ngay lỗi — khối Lịch tiền hiện hộp lỗi, tab vẫn hiện", e);
    return { trangThai: "LOI" };
  }
}
