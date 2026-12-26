/**
 * Câu phụ dưới từng mục của menu "+ Ghi", thẻ mặc định của "Trả thẻ tín dụng" và gợi ý số tiền trả thẻ.
 * Thuần (không đọc DB/đồng hồ): chỉ đọc `DuLieuGhiNhanh` đã nạp. Trường dữ liệu `null` (người xem không có
 * quyền ghi form đó) ⇒ không có câu phụ.
 */
import { formatVnd } from "@/lib/format";
import { phieuConPhaiTra, tongConNoPhieu } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import type { DuLieuGhiNhanh } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { MucGhiNhanh } from "@/lib/tai-chinh/quyen-tai-chinh";
import type { TheKemTrangThai } from "@/lib/no-phai-tra/the-tin-dung-queries";

/** Số liệu một thẻ cho dòng gợi ý của "Trả thẻ tín dụng" (F2, loại `CARD_PAY`). */
export type GoiYTheTra = {
  id: string;
  /** Dư nợ ước tính; null = chưa có neo. */
  duNo: number | null;
  /** Nghĩa vụ kỳ sao kê gần nhất phải trả (`phaiTra.nghiaVuKy`); null = chưa có kỳ có hạn. */
  phaiTraKy: number | null;
};

const MUC_TINH = {
  "chi-phi": "Ship, đóng gói, mặt bằng, chi khác…",
  "tien-vao": "Góp vốn, vay vốn, thu khác, NCC hoàn tiền…",
  "tien-ra": "Rút vốn, trả nợ gốc, gửi tiết kiệm…",
} as const;

function theMo(du: DuLieuGhiNhanh): TheKemTrangThai[] | null {
  return du.theTruThe === null ? null : du.theTruThe.filter((t) => t.closedAt === null);
}

export function dongPhuGhiNhanh(muc: MucGhiNhanh, du: DuLieuGhiNhanh): string | null {
  switch (muc) {
    case "chi-phi":
    case "tien-vao":
    case "tien-ra":
      return MUC_TINH[muc];
    case "tra-the": {
      const the = theMo(du);
      if (the === null) return null;
      const conNo = the.filter((t) => t.duNo !== null && t.duNo > 0);
      if (conNo.length === 0) return "Chưa có dư nợ thẻ";
      const tong = conNo.reduce((s, t) => s + (t.duNo ?? 0), 0);
      return `Đang nợ ${formatVnd(tong)} trên ${conNo.length} thẻ`;
    }
    case "tra-tien-hang": {
      if (du.phieu === null) return null;
      const conNo = phieuConPhaiTra(du.phieu);
      if (conNo.length === 0) return "Không có phiếu còn nợ";
      return `Còn nợ ${formatVnd(tongConNoPhieu(du.phieu))} · ${conNo.length} phiếu`;
    }
    case "chot-so-du": {
      if (du.chotThangTruoc === null) return null;
      const thang = Number(du.chotThangTruoc.thangNhan.split("/")[0]);
      if (!Number.isInteger(thang)) return null;
      // Ba ca (`docChotThangTruoc`): tháng trước chưa chốt ⇒ đích là tháng trước; không thì đích là tháng đang
      // chạy — CHỈ báo "đã chốt" khi tháng đó thật có bản chốt (`chot`), chưa có thì nhắc chốt khi hết tháng.
      if (du.chotThangTruoc.chuaChot) return `Tháng ${thang} chưa chốt`;
      return du.chotThangTruoc.chot !== null ? `Tháng ${thang} đã chốt — sửa số` : `Tháng ${thang} — chốt khi hết tháng`;
    }
  }
}

/**
 * Thẻ điền sẵn cho "Trả thẻ tín dụng": thẻ MỞ có hạn trả sớm nhất (thẻ chưa có kỳ có hạn xếp sau). Người
 * thiếu quyền đọc dư nợ thẻ (`theTruThe` null) ⇒ thẻ mở đầu tiên trong danh sách chọn của form dòng tiền.
 */
export function theHanTraSomNhat(du: DuLieuGhiNhanh): string | undefined {
  const the = theMo(du);
  if (the !== null && the.length > 0) {
    const hanTra = (t: TheKemTrangThai): number => t.kyGanNhat?.hanTra?.getTime() ?? Number.POSITIVE_INFINITY;
    // Thẻ kỳ gần nhất ĐÃ trả đủ (nghĩa vụ kỳ ≤ 0) xếp sau thẻ còn phải trả — hạn của kỳ đã xong không còn là việc.
    const conPhaiTra = (t: TheKemTrangThai): number => ((t.phaiTra?.nghiaVuKy ?? 0) > 0 ? 0 : 1);
    return [...the].sort((a, b) => conPhaiTra(a) - conPhaiTra(b) || hanTra(a) - hanTra(b))[0].id;
  }
  const chon = du.noPhaiTra?.the ?? [];
  return (chon.find((t) => !t.dong && !t.chiTraThe) ?? chon.find((t) => !t.dong))?.id;
}

/** Gợi ý số tiền trả cho từng thẻ mở; thiếu quyền đọc thẻ ⇒ rỗng (F2 không hiện dòng gợi ý). */
export function goiYTraTheTuDuLieu(du: DuLieuGhiNhanh): GoiYTheTra[] {
  return (theMo(du) ?? []).map((t) => ({
    id: t.id,
    duNo: t.duNo,
    phaiTraKy: t.phaiTra === null ? null : t.phaiTra.nghiaVuKy,
  }));
}
