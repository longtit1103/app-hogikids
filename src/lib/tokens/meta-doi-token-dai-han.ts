/**
 * Đổi token Meta ngắn hạn (Graph API Explorer, sống 1–2h) sang token DÀI HẠN (60 ngày) rồi hỏi
 * hạn THẬT — port đúng bước ①② của `scripts/meta-ads-lay-token.ts` để trang Cài đặt tự làm được,
 * chủ shop không phải chạy script trên máy dev nữa. Script vẫn giữ nguyên (đường dự phòng).
 *
 * ⚠️ Chỉ SINH LỢI khi token vào là token TƯƠI vừa lấy ở Graph API Explorer: đổi lại token dài hạn
 * đang chạy thì Meta trả token mới nhưng GIỮ NGUYÊN hạn cũ (đo 2026-07-25, chênh 0 ngày).
 *
 * Bất biến: mọi Error ném ra từ đây KHÔNG chứa giá trị token/app secret — message sẽ hiện
 * nguyên văn trên UI. (Message lỗi của Meta chỉ mô tả nguyên nhân, không nhại lại input.)
 */

/**
 * Phiên bản Graph API của MỌI lời gọi Meta từ app và script. Phải bằng `CONFIG.graphVersion` của
 * `n8n/meta-ads-nightly.json` (test `tests/ingest/meta-ads-phien-ban-va-so-tien.test.ts` chặn lệch).
 * Hạn dùng tra ở changelog RIÊNG của Marketing API — ngắn hơn hạn của phần nền Graph API.
 */
export const META_GRAPH_VERSION = "v27.0";
const GRAPH = `https://graph.facebook.com/${META_GRAPH_VERSION}`;
/** Meta thường trả lời <2s; 15s là đủ phân biệt "chậm" với "không tới nơi". */
const TIMEOUT_MS = 15_000;

export type KetQuaDoiTokenMeta = {
  tokenMoi: string;
  /** epoch GIÂY. 0 = không hết hạn. */
  hetHanEpoch: number;
  dataAccessHetHanEpoch: number;
  conSong: boolean;
  quyen: string[];
};

type LoiGraph = { message?: string; code?: number };

/**
 * Quyền cho phép đọc chi tiêu quảng cáo (Insights) — Meta nhận MỘT TRONG HAI: `ads_read` (chỉ đọc)
 * hoặc `ads_management` (quản lý, bao luôn đọc). Không có quyền nào ⇒ lượt kéo Meta Ads đêm lỗi.
 */
export const QUYEN_DOC_QUANG_CAO: readonly string[] = ["ads_read", "ads_management"];

/**
 * Thông báo hiện nguyên văn trên UI / body route khi token mới không đọc được quảng cáo (hằng chuỗi,
 * không chứa token/secret). Hướng dẫn tick `ads_read` (đủ để đọc, ít quyền hơn `ads_management`).
 * Nói rõ: chưa lưu gì, token cũ giữ nguyên ⇒ lượt đêm vẫn chạy bằng token cũ tới khi có token đủ quyền.
 */
export const THONG_BAO_THIEU_QUYEN_DOC_QUANG_CAO =
  "Token mới chưa có quyền đọc quảng cáo (ads_read) — chưa lưu gì, token cũ vẫn giữ nguyên. " +
  "Hãy tạo lại token TƯƠI ở Graph API Explorer, tick quyền ads_read trong mục Permissions rồi bấm Generate Access Token, " +
  "dán lại và đổi. GIỮ NGUYÊN App Secret — không đổi/Reset App Secret.";

/** Thông báo khi `debug_token` báo token không còn hiệu lực (hoặc không thuộc Meta App đang lưu). */
export const THONG_BAO_TOKEN_META_HET_HIEU_LUC =
  "Facebook báo token KHÔNG còn hiệu lực (hoặc token không thuộc Meta App đang lưu ở Cài đặt) — chưa lưu gì, " +
  "token cũ vẫn giữ nguyên. Lấy lại token tươi rồi thử lại.";

/**
 * Token có đọc được quảng cáo không? FAIL-CLOSED: `scopes` vắng / không phải mảng ⇒ coi như thiếu
 * (không đoán "chắc là có"); so khớp NGUYÊN chuỗi từng quyền trong `QUYEN_DOC_QUANG_CAO`, không so một phần.
 * Dùng chung cổng lưu token và probe "Kiểm tra kết nối" — một nguồn sự thật.
 */
export function coQuyenDocQuangCao(quyen: unknown): boolean {
  return Array.isArray(quyen) && quyen.some((q) => typeof q === "string" && QUYEN_DOC_QUANG_CAO.includes(q));
}

/**
 * CỔNG DUY NHẤT trước mọi lần ghi token Meta MỚI vào kho (server action "Đổi & lưu" và route
 * `POST /api/ingest/meta-token`). Trả lý do chặn (hiện nguyên văn được) hoặc `null` = cho lưu.
 * Token chết hoặc không đọc được quảng cáo mà vẫn lưu thì đè mất token cũ đang chạy, lượt đêm lỗi.
 */
export function lyDoKhongLuuTokenMeta(tt: { conSong: boolean; quyen: unknown }): string | null {
  if (tt.conSong !== true) return THONG_BAO_TOKEN_META_HET_HIEU_LUC;
  if (!coQuyenDocQuangCao(tt.quyen)) return THONG_BAO_THIEU_QUYEN_DOC_QUANG_CAO;
  return null;
}

export type ThongTinTokenMeta = Omit<KetQuaDoiTokenMeta, "tokenMoi">;

/**
 * Hỏi Facebook (`debug_token`) hạn THẬT + còn sống + quyền của một token, xác thực bằng app token
 * `appId|appSecret`. Ném Error với message cố định (không chứa token/secret) khi không gọi được.
 * `data` vắng (Graph trả `error`, vd token không thuộc app) ⇒ `conSong=false`, `quyen=[]` (fail-closed).
 */
export async function hoiThongTinTokenMeta(args: {
  token: string;
  appId: string;
  appSecret: string;
}): Promise<ThongTinTokenMeta> {
  const { token, appId, appSecret } = args;
  const qs = new URLSearchParams({ input_token: token, access_token: `${appId}|${appSecret}` });
  let dbg: { data?: { expires_at?: number; is_valid?: boolean; scopes?: unknown; data_access_expires_at?: number } };
  try {
    dbg = (await (
      await fetch(`${GRAPH}/debug_token?${qs}`, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    ).json()) as typeof dbg;
  } catch {
    throw new Error("Không hỏi được Facebook thông tin token (mạng hoặc Facebook đang lỗi).");
  }
  const d = dbg?.data ?? {};
  return {
    hetHanEpoch: Number(d.expires_at ?? 0),
    dataAccessHetHanEpoch: Number(d.data_access_expires_at ?? 0),
    conSong: d.is_valid === true,
    // Chỉ nhận mảng chuỗi — kiểu lạ (chuỗi/đối tượng) ⇒ rỗng ⇒ cổng `coQuyenDocQuangCao` chặn.
    quyen: Array.isArray(d.scopes) ? d.scopes.filter((q): q is string => typeof q === "string") : [],
  };
}

export async function doiTokenMetaDaiHan(args: {
  tokenTuoi: string;
  appId: string;
  appSecret: string;
}): Promise<KetQuaDoiTokenMeta> {
  const { tokenTuoi, appId, appSecret } = args;

  // ① Đổi sang token dài hạn (60 ngày).
  const qs = new URLSearchParams({
    grant_type: "fb_exchange_token",
    client_id: appId,
    client_secret: appSecret,
    fb_exchange_token: tokenTuoi,
  });
  let doi: { access_token?: string; error?: LoiGraph };
  try {
    doi = (await (
      await fetch(`${GRAPH}/oauth/access_token?${qs}`, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    ).json()) as typeof doi;
  } catch {
    throw new Error("Không gọi được Facebook (mạng hoặc Facebook đang lỗi) — thử lại sau ít phút.");
  }
  if (doi.error || !doi.access_token) {
    throw new Error(
      `Facebook từ chối đổi token: ${doi.error?.message ?? "không rõ nguyên nhân"} (mã ${doi.error?.code ?? "?"}). ` +
        "Hãy lấy lại token TƯƠI ở Graph API Explorer từ đúng Meta App (so App ID với ô App ID ở Cài đặt) rồi đổi lại. " +
        "GIỮ NGUYÊN App Secret — không đổi/Reset App Secret."
    );
  }
  const tokenMoi = doi.access_token;

  // ② Hỏi Facebook hạn THẬT của token mới — `expires_in` của bước ① không phải lúc nào cũng có.
  let thongTin: ThongTinTokenMeta;
  try {
    thongTin = await hoiThongTinTokenMeta({ token: tokenMoi, appId, appSecret });
  } catch {
    throw new Error("Đổi token xong nhưng không hỏi được hạn — thử lại (token vừa đổi chưa được lưu).");
  }
  return { tokenMoi, ...thongTin };
}
