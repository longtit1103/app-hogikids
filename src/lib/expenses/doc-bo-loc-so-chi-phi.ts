/**
 * Đọc tham số URL của Sổ chi phí thành bộ lọc truy vấn. Thuần.
 */
import type { ExpenseListParams } from "@/lib/expenses/expense-queries";
import { docSoTrang } from "@/lib/pagination";

type ExpenseSourceValue = NonNullable<ExpenseListParams["sources"]>[number];

/** `?nguon=` dùng slug tiếng Việt ở URL, map sang enum `ExpenseSource` của Prisma. */
const SOURCE_SLUG_MAP: Record<string, ExpenseSourceValue> = {
  nhap_tay: "MANUAL",
  dinh_ky: "RECURRING",
  import: "IMPORT",
  ads_api: "ADS_API",
};

const VALID_SORTS: ExpenseListParams["sort"][] = ["date_desc", "date_asc", "amount_desc", "amount_asc"];

function isValidSort(value: string | undefined): value is ExpenseListParams["sort"] {
  return VALID_SORTS.includes(value as ExpenseListParams["sort"]);
}

/** Các query param riêng của sổ chi phí (đọc từ URL của trang `/tai-chinh`). */
export type ExpenseLedgerParams = {
  danh_muc?: string;
  kenh?: string;
  nguon?: string;
  q?: string;
  sap_xep?: string;
  trang?: string;
  /** Param toàn trang — không dùng để lọc, chỉ giữ lại khi chuyển hướng về trang cuối. */
  tab?: string;
  tu?: string;
  den?: string;
  range?: string;
};

export type BoLocSoChiPhi = {
  /** Id danh mục hợp lệ trong `danh_muc` (đã đối chiếu `idHopLe`). */
  categoryIds: string[];
  channelId: ExpenseListParams["channelId"];
  sources: ExpenseSourceValue[];
  sort: ExpenseListParams["sort"];
  page: number;
};

/**
 * `idHopLe` = MỌI danh mục (cả đã ẩn): dòng "Khác" của bảng Lãi/Lỗ vẫn cộng chi phí thuộc danh mục ẩn nên link
 * drill của nó mang đúng id đó sang đây — đối chiếu với tập chỉ-hiện là id bị loại THẦM, bộ lọc bốc hơi.
 */
export function docBoLocSoChiPhi(sp: ExpenseLedgerParams, idHopLe: ReadonlySet<string>): BoLocSoChiPhi {
  const categoryIds = (sp.danh_muc ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => idHopLe.has(id));
  const sources = (sp.nguon ?? "")
    .split(",")
    .map((slug) => SOURCE_SLUG_MAP[slug.trim()])
    .filter((s): s is ExpenseSourceValue => Boolean(s));
  return {
    categoryIds,
    channelId: sp.kenh === "none" ? "none" : sp.kenh || undefined,
    sources,
    sort: isValidSort(sp.sap_xep) ? sp.sap_xep : "date_desc",
    page: docSoTrang(sp.trang),
  };
}
