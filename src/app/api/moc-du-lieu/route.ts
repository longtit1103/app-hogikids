import { docMocDuLieu } from "@/lib/lam-moi/doc-moc-du-lieu";
import { congRoute } from "@/lib/quyen/cong-route";

const KHONG_LUU = { "Cache-Control": "no-store" } as const;

/**
 * GET /api/moc-du-lieu — dấu mốc dữ liệu máy đổi lần cuối, cho trang đang mở biết lúc nào cần dựng lại.
 * Chỉ cần đăng nhập, không đòi quyền module: dấu là các mốc giờ, không mang số liệu. Chỉ ĐỌC.
 */
export async function GET(): Promise<Response> {
  const c = await congRoute();
  if (!c.ok) return c.response;
  try {
    return Response.json({ moc: await docMocDuLieu() }, { headers: KHONG_LUU });
  } catch (e) {
    console.error("[moc-du-lieu] không đọc được dấu mốc:", e);
    return Response.json({ error: "Không đọc được dấu mốc", code: "LOI_HE_THONG" }, { status: 500, headers: KHONG_LUU });
  }
}
