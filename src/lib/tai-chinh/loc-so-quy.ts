/**
 * Lọc / nhóm dòng Sổ quỹ gộp của tab Tiền & quỹ — THUẦN (không Prisma/Next), dùng được ở client.
 * Chip lọc gộp 8 `NguonDongQuy` thành 4 nhóm người đọc hiểu; ô tìm không phân biệt dấu/hoa thường.
 */
import { CASH_MOVEMENT_KIND_META, chieuTien } from "@/lib/cash-movements/cash-movement-kinds";
import type { CashMovementRow, CashMovementRowCoBan } from "@/lib/cash-movements/cash-movement-queries";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import type { DongSoQuy, NguonDongQuy } from "@/lib/so-quy/dong-chay-so-quy-types";
import type { KhoaNgay } from "@/lib/so-quy/du-bao-quy-types";

export type NhomLocSoQuy = "tat-ca" | "ghi-tay" | "chi-phi" | "tien-san" | "ban-tai-shop";

/** Nguồn nào thuộc nhóm nào — mỗi nguồn đúng MỘT nhóm, nên tổng bốn nhóm = "tất cả". */
export const NGUON_THEO_NHOM: Readonly<Record<Exclude<NhomLocSoQuy, "tat-ca">, readonly NguonDongQuy[]>> = {
  "ghi-tay": ["GHI_TAY", "THU_NHAP"],
  "chi-phi": ["CHI_PHI", "CHI_PHI_ADS_GOP"],
  "tien-san": ["TIKTOK_VE_BANK", "SHOPEE_RUT_VI", "ADS_TIKTOK_TRU_VI"],
  "ban-tai-shop": ["BAN_TRUC_TIEP"],
};

const NHOM_CU_THE = Object.keys(NGUON_THEO_NHOM) as Exclude<NhomLocSoQuy, "tat-ca">[];

export function demTheoNhom(dong: readonly DongSoQuy[]): Record<NhomLocSoQuy, number> {
  const kq: Record<NhomLocSoQuy, number> = { "tat-ca": dong.length, "ghi-tay": 0, "chi-phi": 0, "tien-san": 0, "ban-tai-shop": 0 };
  for (const d of dong) {
    const nhom = NHOM_CU_THE.find((n) => NGUON_THEO_NHOM[n].includes(d.nguon));
    if (nhom) kq[nhom] += 1;
  }
  return kq;
}

/** Bỏ dấu + hạ chữ thường: "Mặt bằng" ⇒ "mat bang". */
function chuanHoa(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
}

export function locDongSoQuy(dong: readonly DongSoQuy[], loc: { nhom: NhomLocSoQuy; q: string }): DongSoQuy[] {
  const q = chuanHoa(loc.q.trim());
  const nguonHopLe = loc.nhom === "tat-ca" ? null : NGUON_THEO_NHOM[loc.nhom];
  return dong.filter((d) => {
    if (nguonHopLe && !nguonHopLe.includes(d.nguon)) return false;
    return q === "" || chuanHoa(d.dienGiai).includes(q);
  });
}

/** Dòng có NGÀY (giờ VN) sau hôm nay ⇒ khoản đã ghi trước, chưa tới ngày. Giữ nguyên thứ tự đầu vào. */
export function tachDaGhiTruoc(
  dong: readonly DongSoQuy[],
  homNay: KhoaNgay,
): { daGhiTruoc: DongSoQuy[]; daQua: DongSoQuy[] } {
  const daGhiTruoc: DongSoQuy[] = [];
  const daQua: DongSoQuy[] = [];
  for (const d of dong) (formatNgayVn(d.ngay, "yyyy-MM-dd") > homNay ? daGhiTruoc : daQua).push(d);
  return { daGhiTruoc, daQua };
}

const TIEN_TO_GHI_TAY = "GHI_TAY:";

/** `GHI_TAY:<id>` ⇒ `<id>`; khoá của nguồn khác ⇒ null. */
export function idGhiTay(key: string): string | null {
  if (!key.startsWith(TIEN_TO_GHI_TAY)) return null;
  const id = key.slice(TIEN_TO_GHI_TAY.length);
  return id === "" ? null : id;
}

/**
 * Dòng ghi tay → hàng hiển thị cho người CHỈ có quyền Dòng tiền (không có sổ chạy ⇒ không số dư; `soDu` = 0
 * chỉ để đủ kiểu, bảng ẩn cột này). Dòng không đổi quỹ (`ADS_TOPUP` bằng thẻ) có `thu = chi = 0`.
 * Bản cơ bản không mang `cardId` ⇒ không biết nạp bằng thẻ hay bank: coi như dòng RA (như bảng cũ hiện số trần).
 */
export function dongSoQuyTuGhiTay(row: CashMovementRow | CashMovementRowCoBan): DongSoQuy {
  const chieu = chieuTien(row.kind, { coCard: "cardId" in row && row.cardId !== null });
  const nhan = CASH_MOVEMENT_KIND_META[row.kind].label;
  const moTa = row.description.trim();
  return {
    key: `${TIEN_TO_GHI_TAY}${row.id}`,
    ngay: row.date,
    nguon: "GHI_TAY",
    dienGiai: moTa === "" ? nhan : `${nhan} — ${moTa}`,
    thu: chieu === "IN" ? row.amount : 0,
    chi: chieu === "OUT" ? row.amount : 0,
    soDu: 0,
  };
}
