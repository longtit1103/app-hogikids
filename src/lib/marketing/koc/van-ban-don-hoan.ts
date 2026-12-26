/**
 * Văn bản thuần "danh sách đơn hoàn" của một KOC để dán cho hỗ trợ TikTok. Hàm thuần.
 *
 * Chỉ gồm đơn hoàn. Mỗi đơn mất bao nhiêu theo luật chung ở `tien-don-hoan.ts`; đơn hoàn mà TikTok vẫn trả tiền phải ghi ra
 * để không bị lấy làm bằng chứng nhầm. Bị che tiền (`tien: null`) ⇒ không có số tiền nào, kể cả số quyết toán.
 */
import type { ChiTietKoc, DonCuaKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { tienDonHoan } from "@/lib/marketing/koc/tien-don-hoan";

function dongDon(d: DonCuaKoc): string {
  const [, thang, ngay] = d.ngay.split("-");
  const phan = [d.maDon, `${ngay}/${thang}`, [...new Set(d.sanPham.map((s) => s.ten))].join(", ")];
  if (d.nhieuKoc) phan.push("đơn có nhiều KOC");
  const { mat, vanTra } = tienDonHoan(d);
  phan.push(mat ?? "", vanTra ?? "");
  return phan.filter((x) => x !== "").join(" · ");
}

export function vanBanDonHoan(ct: ChiTietKoc, nhanKy: string): string {
  const ten = ct.koc === "" ? "(TikTok không báo tên)" : ct.koc;
  return [`KOC: ${ten} (${nhanKy})`, ...ct.don.filter((d) => d.ketCuc === "hoan").map(dongDon)].join("\n");
}
