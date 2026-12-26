import { Prisma } from "@/generated/prisma/client";

import { docDemSan, docTiLeSan, docTienSan } from "./doc-so-san";

/**
 * MỘT PHIÊN LIVE TikTok, đọc được cả HAI khuôn của `shop_lives/performance`. Kho thô giữ phiên cũ theo khuôn 202509 mãi
 * mãi, nên khuôn 202609 là THÊM chứ không thay:
 *
 *   | | 202509 (ngừng 31/01/2027) | 202609 |
 *   |---|---|---|
 *   | giờ | `"1785563299"` (epoch giây) | `"2026-12-07 17:59:24"` (giờ của shop, không đuôi múi giờ) |
 *   | tài khoản | `username` | `creator.user_name` |
 *   | loại tài khoản | không có | `creator.author_type` |
 *   | đơn · khách | `sku_orders` · `customers` | `live_attributed_sku_orders` · `attributed_customers` |
 *   | doanh số | `gmv` | `live_attributed_gmv` |
 *   | bấm ra đơn · SP thêm vào live | `sales_performance.click_to_order_rate` · `.products_added` | `traffic.ctor_sku_order` · `.products_added` |
 *   | `interaction_performance` | chỉ phiên của shop | phiên của KOC cũng có ⇒ không còn là dấu hiệu phiên của ai |
 *
 * Các cặp trên đã so trên cùng một tập phiên thật (30 ngày): trùng đủ phiên, giờ mới là giờ VN ở mọi phiên; đơn,
 * khách, SP bằng nhau ở mọi phiên; tỉ lệ bấm ra đơn chỉ lệch do làm tròn. Doanh số bằng nhau ở mọi phiên KOC.
 *
 * 🔴 Phiên của SHOP bản 202609 trả tiền bằng USD làm tròn tới 1 đô, kể cả khi gửi `currency=LOCAL`. Workflow hỏi thêm tổng
 * của từng phiên (`performance_per_minutes`, VND, làm tròn ra đúng `gmv` cũ ở 4/4 phiên đã thử) và gắn vào bản ghi dưới tên
 * `_tong_theo_phut`. App chỉ nhận VND: thiếu cả hai thì null ("—"). KHÔNG tự nhân tỉ giá: API không cho biết tỉ giá, và số
 * USD đã mất phần lẻ.
 */

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : {});
const chu = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

/** Đúng 10 chữ số (2001–2286): mili giây hay chuỗi số dài là sai khuôn, không ép kiểu rồi tràn số. */
const EPOCH_GIAY = "^[0-9]{10}$";
const NGAY_GIO =
  "^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01]) ([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$";
const RE_EPOCH = new RegExp(EPOCH_GIAY);
const RE_NGAY_GIO = new RegExp(NGAY_GIO);

/**
 * Giờ bắt đầu theo giờ VN, khuôn `YYYY-MM-DD HH:MM:SS`; NULL khi không đọc được. So bằng CHUỖI nên chuỗi giờ của khuôn
 * mới không bị ép kiểu (một giá trị hỏng là văng cả truy vấn). Nhánh epoch đổi múi giờ TƯỜNG MINH: GUC TimeZone của
 * session prod đang là UTC, phiên 00:00–06:59 giờ VN sẽ lùi sang hôm trước.
 */
export const BAT_DAU_VN_SQL = Prisma.sql`(CASE
  WHEN payload->>'start_time' ~ ${EPOCH_GIAY}
    THEN to_char(to_timestamp((payload->>'start_time')::bigint) AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI:SS')
  WHEN payload->>'start_time' ~ ${NGAY_GIO} THEN payload->>'start_time'
END) COLLATE "C"`;

const LECH_VN_MS = 7 * 3_600_000;

/** Mốc giây của `start_time`/`end_time`, cả hai khuôn; không đọc được ⇒ null (KHÔNG rơi về 0 = 1970). */
export function docMocLive(v: unknown): number | null {
  if (typeof v !== "string") return null;
  if (RE_EPOCH.test(v)) return Number(v);
  if (!RE_NGAY_GIO.test(v)) return null;
  const ms = Date.parse(`${v.replace(" ", "T")}Z`);
  // `2026-02-31` đúng khuôn mà không có trên lịch: JS tự cuộn sang tháng 3 nên phải so lại.
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 19).replace("T", " ") !== v) return null;
  return (ms - LECH_VN_MS) / 1000;
}

/** `YYYY-MM-DDTHH:MM:SS+07:00`, không dựa vào TZ của tiến trình. */
export function isoGioVn(epochGiay: number): string {
  return `${new Date(epochGiay * 1000 + LECH_VN_MS).toISOString().slice(0, 19)}+07:00`;
}

/** Tài liệu 202609 ghi không đuôi; tham số gọi và danh sách video thì có `_ACCOUNTS`. Nhận cả hai. */
function loaiTaiKhoan(v: unknown): "shop" | "koc" | null {
  if (typeof v !== "string") return null;
  const loai = v.replace(/_ACCOUNTS$/, "");
  if (loai === "OFFICIAL" || loai === "MARKETING") return "shop";
  return loai === "AFFILIATE" ? "koc" : null;
}

export type PhienLiveTho = {
  tieuDe: string | null;
  taiKhoan: string | null;
  /** TikTok ghi thẳng phiên của ai (chỉ khuôn 202609); null ⇒ người đọc phải suy từ dấu hiệu khác. */
  loai: "shop" | "koc" | null;
  /** Epoch giây; null ⇒ phiên không xếp được vào ngày nào. */
  batDau: number | null;
  ketThuc: number | null;
  donSku: number | null;
  gmvSan: number | null;
  khach: number | null;
  clickSangDon: number | null;
  spThemVaoLive: number | null;
  /** Chỉ khuôn 202509 mới dùng được để nhận ra phiên của shop; khuôn 202609 suy theo `loai`. */
  coTuongTac: boolean;
};

export function docPhienLive(payload: unknown): PhienLiveTho {
  const p = obj(payload);
  const sales = obj(p.sales_performance);
  const creator = obj(p.creator);
  const chung = {
    tieuDe: chu(p.title),
    taiKhoan: chu(creator.user_name) ?? chu(p.username),
    loai: loaiTaiKhoan(creator.author_type),
    batDau: docMocLive(p.start_time),
    ketThuc: docMocLive(p.end_time),
  };
  const coKhoiTuongTac = typeof p.interaction_performance === "object" && p.interaction_performance !== null;
  if (p.creator !== undefined || p.traffic !== undefined) {
    const traffic = obj(p.traffic);
    return {
      ...chung,
      donSku: docDemSan(sales.live_attributed_sku_orders),
      gmvSan: docTienSan(sales.live_attributed_gmv) ?? docTienSan(obj(p._tong_theo_phut).gmv),
      khach: docDemSan(sales.attributed_customers),
      // Không phải `traffic.ctor`: số đó là phép chia khác, và phiên của KOC không có.
      clickSangDon: docTiLeSan(traffic.ctor_sku_order),
      spThemVaoLive: docDemSan(traffic.products_added),
      coTuongTac: chung.loai === "shop" && coKhoiTuongTac,
    };
  }
  return {
    ...chung,
    donSku: docDemSan(sales.sku_orders),
    gmvSan: docTienSan(sales.gmv),
    khach: docDemSan(sales.customers),
    clickSangDon: docTiLeSan(sales.click_to_order_rate),
    spThemVaoLive: docDemSan(sales.products_added),
    coTuongTac: coKhoiTuongTac,
  };
}

/**
 * Mọi bản của MỘT phiên trong kho thô, MỚI TRƯỚC: lấy bản mới nhất đọc được giờ; bản đó thiếu doanh số thì mượn doanh số của
 * bản mới nhất có số. Lượt đêm nào không hỏi được tiền VND vẫn ghi một bản không có tiền, và bản đó không được che số đã có.
 * `viTri` = −1 khi không bản nào đọc ra giờ. `muonTien` = doanh số là của bản kéo trước, có thể đã cũ so với đơn và khách.
 */
export function gopBanPhienLive(ban: readonly unknown[]): { phien: PhienLiveTho; viTri: number; muonTien: boolean } {
  const doc = ban.map(docPhienLive);
  const viTri = doc.findIndex((p) => p.batDau !== null);
  const phien = doc[Math.max(viTri, 0)] ?? docPhienLive(null);
  const gmvSan = phien.gmvSan ?? doc.find((p) => p.gmvSan !== null)?.gmvSan ?? null;
  return { phien: { ...phien, gmvSan }, viTri, muonTien: gmvSan !== null && phien.gmvSan === null };
}
