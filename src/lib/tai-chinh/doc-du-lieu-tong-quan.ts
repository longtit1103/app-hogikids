import type { DateRange } from "@/lib/date-range";
import type { NguoiDung } from "@/lib/quyen/nguoi-dung-phien";
import { boLoiChoSuspense } from "@/lib/tai-chinh/bo-loi-cho-suspense";
import { docLaiLoTongQuan } from "@/lib/tai-chinh/doc-lai-lo-tong-quan";
import { docQuyTongQuan } from "@/lib/tai-chinh/doc-quy-tong-quan";
import { docViecCanLam } from "@/lib/tai-chinh/doc-viec-can-lam";
import type { DuLieuTongQuan, ViecCanLam } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

/**
 * Đọc Việc cần làm lỗi ⇒ MỘT mục đỏ báo lỗi, KHÔNG trả danh sách rỗng: rỗng đọc thành "không còn việc gì" — đúng
 * lúc có thể đang sót kỳ vay chưa duyệt / thẻ tới hạn.
 */
export const VIEC_KHI_LOI: readonly ViecCanLam[] = Object.freeze([
  {
    khoa: "viec-can-lam:loi",
    muc: "do",
    cauChinh: "Không đọc được danh sách việc cần làm",
    dongPhu: "Tải lại trang; vẫn lỗi thì kiểm tra trực tiếp tab Vay & nợ và Tiền & quỹ",
    hanhDong: { kieu: "link", nhan: "Tải lại", href: "/tai-chinh" },
  },
]);

/** Việc cần làm dạng Promise KHÔNG BAO GIỜ reject (lỗi ⇒ `VIEC_KHI_LOI`) — cho `<Suspense>` và huy hiệu thanh tab. */
export function docViecCanLamAnToan(nd: NguoiDung, q: QuyenTaiChinh, now: Date): Promise<ViecCanLam[]> {
  return boLoiChoSuspense(docViecCanLam(nd, q, now), [...VIEC_KHI_LOI], "Việc cần làm");
}

/**
 * Ghép tab Tổng quan theo quyền: khối Lãi/Lỗ ⇐ `xemLaiLo`, khối Quỹ ⇐ `xemSoQuy`; thiếu quyền ⇒ `null` và KHÔNG
 * gọi loader khối đó (không `calcPnl`, không sổ quỹ). Việc cần làm stream riêng (Suspense). Trang đã dựng sẵn
 * Promise Việc cần làm cho huy hiệu thanh tab ⇒ truyền vào `viecSan` để không đọc hai lượt trong một request.
 */
export async function docDuLieuTongQuan(
  range: DateRange,
  q: QuyenTaiChinh,
  nd: NguoiDung,
  now: Date,
  viecSan?: Promise<ViecCanLam[]>,
): Promise<DuLieuTongQuan> {
  const viec = viecSan ?? docViecCanLamAnToan(nd, q, now);
  const khoiLoi: ("lai-lo" | "quy")[] = [];
  const an = <T,>(p: Promise<T | null>, khoi: "lai-lo" | "quy"): Promise<T | null> =>
    p.catch((e: unknown) => {
      console.error(`[tai-chinh] Tổng quan: không đọc được khối ${khoi} — hiện hộp lỗi`, e);
      khoiLoi.push(khoi);
      return null;
    });
  const [laiLo, quy] = await Promise.all([
    q.xemLaiLo ? an(docLaiLoTongQuan(range, now), "lai-lo") : Promise.resolve(null),
    an(docQuyTongQuan(q, now), "quy"),
  ]);
  return { khoiLoi, laiLo, quy, viec };
}
