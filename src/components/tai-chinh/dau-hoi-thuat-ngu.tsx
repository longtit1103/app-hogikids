"use client";

/**
 * Dấu "?" giải thích thuật ngữ của trang Tài chính (spec §5) — hành vi chép bản mẫu chủ shop đã duyệt:
 * - máy có chuột (`(hover: hover) and (pointer: fine)`): rê ~120ms thì hiện, rời ~100ms thì ẩn, rê vào chính
 *   ô giải thích thì giữ; bấm = ghim (rời chuột không ẩn), bấm lần nữa = bỏ ghim + đóng;
 * - cảm ứng: chạm mở ngay, chạm lần hai đóng;
 * - bàn phím: focus hiện, blur ẩn; Esc đóng; bấm ra ngoài đóng; cuộn trang đóng (trừ 400ms đầu sau khi hiện
 *   do focus — trình duyệt tự cuộn tới nút); đổi cỡ cửa sổ đóng;
 * - "cuộn" = NÚT ĐÃ DỊCH trong khung nhìn so với lúc mở. Sự kiện `scroll` mà nút đứng yên thì bỏ qua: trình
 *   duyệt bắn `scroll` ở khung hình KẾ TIẾP sau khi vị trí cuộn đổi, nên cú cuộn ngay TRƯỚC lần bấm (cuộn tới
 *   nút rồi bấm liền) có thể tới SAU khi ô đã mở và đóng nhầm nó; ô `fixed` vẫn đúng chỗ khi nút không dịch;
 * - MỖI LÚC MỘT ô: mở cái mới thì cái đang mở đóng.
 * `\n` trong câu = tách đoạn `<p>`. Vùng chạm 44px (nút 18px + `before:-inset-[13px]`). Ô kẹp trong viewport.
 * Không dùng `info-tip.tsx` (hành vi khác, đang dùng ở nơi khác — giữ nguyên).
 *
 * Truyền `children` ⇒ chữ đó làm nút thay cho "?" (huy hiệu so kỳ rút gọn): cùng hành vi, giao diện lấy trọn từ
 * `className`, tên đọc lấy từ chính chữ bên trong.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { TU_DIEN, type KhoaTuDien } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

const TRE_HIEN_MS = 120;
const TRE_AN_MS = 100;
const MIEN_CUON_SAU_FOCUS_MS = 400;
const LE_MAN_HINH = 8;
const KHOANG_CACH = 6;
/** Nút dịch dưới ngưỡng này (px) coi như đứng yên — chống sai số làm tròn toạ độ. */
const NGUONG_DICH_PX = 1;

/** Hàm đóng của ô đang mở (nếu có) — để mở ô mới thì đóng ô cũ. */
let dongODangMo: (() => void) | null = null;

function coChuot(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: hover) and (pointer: fine)").matches
  );
}

/** Rê chuột thật (bỏ qua sự kiện con trỏ do chạm/bút sinh ra). */
function laReChuot(e: React.PointerEvent): boolean {
  return e.pointerType !== "touch" && e.pointerType !== "pen" && coChuot();
}

export type DauHoiThuatNguProps = {
  /** Khoá từ điển; bỏ qua khi có `noiDung`. */
  khoa?: KhoaTuDien;
  /** Câu đã dựng sẵn (câu động, hoặc câu từ điển ghép thêm hint/note) — ưu tiên hơn `khoa`. */
  noiDung?: string;
  /** Tên thuật ngữ cho trình đọc màn hình: "Giải thích: {nhan}". */
  nhan: string;
  className?: string;
  children?: React.ReactNode;
};

export function DauHoiThuatNgu({ khoa, noiDung, nhan, className, children }: DauHoiThuatNguProps) {
  const laDauHoi = children === undefined;
  const cau = noiDung ?? (khoa ? TU_DIEN[khoa] : "");
  const id = useId();
  const nutRef = useRef<HTMLButtonElement>(null);
  const oRef = useRef<HTMLDivElement>(null);
  const [mo, setMo] = useState(false);
  const [viTri, setViTri] = useState<{ left: number; top: number } | null>(null);
  const ghim = useRef(false);
  const vuaBam = useRef(false);
  // -Infinity = chưa từng hiện do focus (0 sẽ áp nhầm miễn cuộn trong 400ms đầu sau khi tải trang).
  const lucHienDoFocus = useRef(Number.NEGATIVE_INFINITY);
  /** Toạ độ nút trong khung nhìn lúc ô được đặt chỗ — mốc để biết sự kiện cuộn có thật làm nút dịch không. */
  const nutKhiMo = useRef<{ left: number; top: number } | null>(null);
  const hgHien = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hgAn = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const dong = useCallback(() => {
    clearTimeout(hgHien.current);
    clearTimeout(hgAn.current);
    ghim.current = false;
    setMo(false);
    setViTri(null);
    if (dongODangMo === dong) dongODangMo = null;
  }, []);

  const hien = useCallback(() => {
    clearTimeout(hgHien.current);
    clearTimeout(hgAn.current);
    if (dongODangMo !== null && dongODangMo !== dong) dongODangMo();
    dongODangMo = dong;
    setMo(true);
  }, [dong]);

  const henAn = useCallback(() => {
    clearTimeout(hgAn.current);
    if (!ghim.current) hgAn.current = setTimeout(dong, TRE_AN_MS);
  }, [dong]);

  // Gỡ đăng ký + hẹn giờ khi component rời cây.
  useEffect(
    () => () => {
      clearTimeout(hgHien.current);
      clearTimeout(hgAn.current);
      if (dongODangMo === dong) dongODangMo = null;
    },
    [dong],
  );

  // Đặt ô ngay dưới nút (lật lên trên nếu thiếu chỗ), kẹp trong viewport — trước khi trình duyệt vẽ.
  useLayoutEffect(() => {
    if (!mo || !nutRef.current || !oRef.current) return;
    const r = nutRef.current.getBoundingClientRect();
    nutKhiMo.current = { left: r.left, top: r.top };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(oRef.current.offsetWidth, vw - 2 * LE_MAN_HINH);
    const h = oRef.current.offsetHeight;
    const left = Math.max(LE_MAN_HINH, Math.min(r.left, vw - w - LE_MAN_HINH));
    let top = r.bottom + KHOANG_CACH;
    if (top + h > vh - LE_MAN_HINH && r.top - h - KHOANG_CACH > LE_MAN_HINH) top = r.top - h - KHOANG_CACH;
    setViTri({ left, top: Math.max(LE_MAN_HINH, top) });
  }, [mo]);

  // Đóng khi: Esc · bấm ra ngoài · cuộn · đổi cỡ cửa sổ.
  useEffect(() => {
    if (!mo) return;
    const khiPhim = (e: KeyboardEvent) => {
      if (e.key === "Escape") dong();
    };
    const khiBam = (e: MouseEvent) => {
      const t = e.target as Node | null;
      if (t && (nutRef.current?.contains(t) || oRef.current?.contains(t))) return;
      dong();
    };
    const khiCuon = () => {
      if (performance.now() - lucHienDoFocus.current < MIEN_CUON_SAU_FOCUS_MS) return;
      const goc = nutKhiMo.current;
      const r = nutRef.current?.getBoundingClientRect();
      if (goc && r && Math.abs(r.top - goc.top) < NGUONG_DICH_PX && Math.abs(r.left - goc.left) < NGUONG_DICH_PX) return;
      dong();
    };
    document.addEventListener("keydown", khiPhim);
    document.addEventListener("click", khiBam, true);
    window.addEventListener("scroll", khiCuon, { passive: true });
    window.addEventListener("resize", dong);
    return () => {
      document.removeEventListener("keydown", khiPhim);
      document.removeEventListener("click", khiBam, true);
      window.removeEventListener("scroll", khiCuon);
      window.removeEventListener("resize", dong);
    };
  }, [mo, dong]);

  return (
    <>
      <button
        ref={nutRef}
        type="button"
        aria-label={laDauHoi ? `Giải thích: ${nhan}` : undefined}
        aria-expanded={mo}
        aria-describedby={mo ? id : undefined}
        className={cn(
          laDauHoi && [
            "relative ml-1 inline-grid size-[18px] flex-none place-items-center rounded-full border border-[#9a9a9a] bg-white p-0 align-middle text-[11px] leading-none font-semibold text-[#4d4d4d]",
            "before:absolute before:-inset-[13px] before:content-['']",
            "hover:border-[#4d4d4d] hover:text-[#1a1a1a] aria-expanded:border-[#4d4d4d] aria-expanded:text-[#1a1a1a]",
          ],
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
          className,
        )}
        onPointerDown={() => {
          vuaBam.current = true;
        }}
        onPointerEnter={(e) => {
          if (!laReChuot(e)) return;
          clearTimeout(hgAn.current);
          if (mo) return;
          clearTimeout(hgHien.current);
          hgHien.current = setTimeout(hien, TRE_HIEN_MS);
        }}
        onPointerLeave={(e) => {
          if (!laReChuot(e)) return;
          clearTimeout(hgHien.current);
          if (mo) henAn();
        }}
        onClick={() => {
          vuaBam.current = false;
          if (coChuot()) {
            if (ghim.current) dong();
            else {
              ghim.current = true;
              hien();
            }
          } else if (mo) dong();
          else hien();
        }}
        onFocus={() => {
          // Focus do BẤM (chuột/chạm) ⇒ để `onClick` quyết; chỉ focus bằng bàn phím mới tự hiện.
          if (vuaBam.current) return;
          lucHienDoFocus.current = performance.now();
          hien();
        }}
        onBlur={(e) => {
          vuaBam.current = false;
          if (e.relatedTarget instanceof Node && oRef.current?.contains(e.relatedTarget)) return;
          if (!ghim.current) dong();
        }}
      >
        {laDauHoi ? "?" : children}
      </button>
      {mo &&
        createPortal(
          <div
            ref={oRef}
            id={id}
            role="tooltip"
            style={{
              left: viTri?.left ?? 0,
              top: viTri?.top ?? 0,
              visibility: viTri ? "visible" : "hidden",
            }}
            className="fixed z-[95] max-w-[min(300px,calc(100vw-16px))] rounded-[10px] bg-white px-3 py-2.5 text-[13px] leading-[1.45] text-tq-chu shadow-[0_8px_24px_rgba(0,0,0,.16),0_0_0_1px_rgba(0,0,0,.07)] [&_p+p]:mt-2 [&_p+p]:border-t [&_p+p]:border-hairline [&_p+p]:pt-2"
            // Cổng portal vẫn nổi bọt theo cây React: chạm vào ô giải thích không được bấm luôn hàng chứa nút.
            onClick={(e) => e.stopPropagation()}
            onPointerEnter={(e) => {
              if (laReChuot(e)) clearTimeout(hgAn.current);
            }}
            onPointerLeave={(e) => {
              if (laReChuot(e)) henAn();
            }}
          >
            {cau.split("\n").map((doan, i) => (
              <p key={i} className="m-0">
                {doan}
              </p>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
