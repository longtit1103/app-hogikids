"use client";
/**
 * Hành vi của một lớp phủ kiểu hộp thoại (ngăn kéo, màn "Điền nhanh"): nền `inert`, tiêu điểm vào lớp khi mở và QUAY
 * trong lớp (Tab / Shift+Tab), `Esc` xin đóng (trừ ô nhập đã sửa: Esc huỷ riêng ô), trả tiêu điểm về nút đã mở khi tắt. Hộp "Bỏ thay đổi chưa lưu?" nằm
 * TRONG lớp nhưng được ưu tiên: khi nó mở (`[data-hoi-lai]`), Tab quay trong riêng hộp đó.
 *
 * Lớp phủ dựng bằng portal vào `document.body`, nên "nền" = mọi phần tử con khác của `body`.
 */
import { useEffect, useRef, type RefObject } from "react";

const CHON_DUOC = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Phần tử đang được vẽ ra (không `display:none` ở chính nó hay tổ tiên, không `visibility:hidden`). Phải hỏi trình duyệt
 * chứ không soi tên lớp CSS: nút "Quay lại" `md:hidden` vẫn nằm trong cây DOM ở màn rộng nhưng không nhận tiêu điểm được.
 */
export function dangHienTrenManHinh(e: HTMLElement): boolean {
  return e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
}

/** Phần tử có thể nhận tiêu điểm và đang hiện. */
export function lietKeTieuDiem(goc: HTMLElement): HTMLElement[] {
  return [...goc.querySelectorAll<HTMLElement>(CHON_DUOC)].filter((e) => !e.closest("[hidden],[inert]") && e.getAttribute("aria-hidden") !== "true" && dangHienTrenManHinh(e));
}

/**
 * Tiêu điểm đang "lạc" (về `body`, ra ngoài lớp, hoặc nằm trên nút vừa bị ẩn) ⇒ đặt lại vào chính lớp để Tab / Shift+Tab
 * vẫn quay trong lớp và trình đọc màn hình không mất vị trí. Không đụng tiêu điểm đang nằm đúng chỗ.
 */
export function traTieuDiemVaoLop(goc: HTMLElement | null): void {
  if (!goc) return;
  const a = document.activeElement as HTMLElement | null;
  const lac = !a || a === document.body || !goc.contains(a) || !dangHienTrenManHinh(a);
  if (lac) goc.focus();
}

type Tuy = {
  mo: boolean;
  vung: RefObject<HTMLElement | null>;
  /** Người dùng bấm Esc (khi không có hộp hỏi lại mở). */
  khiEsc: () => void;
  /** Hộp hỏi lại đang mở — Esc khi đó = "Ở lại". */
  khiEscTrongHoi?: () => void;
  /** Phần tử nhận tiêu điểm đầu tiên (mặc định phần tử chọn được đầu tiên). */
  tieuDiemDau?: () => HTMLElement | null;
};

export function useLopPhuNganKeo({ mo, vung, khiEsc, khiEscTrongHoi, tieuDiemDau }: Tuy): void {
  // Giữ hàm mới nhất mà không gắn lại bộ lắng nghe mỗi lần render.
  const moi = useRef({ khiEsc, khiEscTrongHoi, tieuDiemDau });
  useEffect(() => {
    moi.current = { khiEsc, khiEscTrongHoi, tieuDiemDau };
  });

  useEffect(() => {
    const goc = vung.current;
    if (!mo || !goc) return;
    const opener = document.activeElement as HTMLElement | null;

    const daKhoa: Element[] = [];
    for (const e of Array.from(document.body.children)) {
      if (e === goc || e.contains(goc) || e.hasAttribute("inert")) continue;
      e.setAttribute("inert", "");
      daKhoa.push(e);
    }
    (moi.current.tieuDiemDau?.() ?? lietKeTieuDiem(goc)[0] ?? goc).focus();

    const khiPhim = (e: KeyboardEvent) => {
      const hoi = goc.querySelector<HTMLElement>("[data-hoi-lai]");
      if (e.key === "Escape") {
        // Ô nhập đã sửa tự lo Esc (huỷ riêng ô đó); chỉ khi ô không có gì để huỷ mới xin đóng lớp.
        if ((e.target as Element | null)?.closest?.('[data-o-nhap][data-da-sua="1"]')) return;
        e.preventDefault();
        e.stopPropagation();
        if (hoi) moi.current.khiEscTrongHoi?.();
        else moi.current.khiEsc();
        return;
      }
      if (e.key !== "Tab") return;
      const ds = lietKeTieuDiem(hoi ?? goc);
      if (ds.length === 0) {
        e.preventDefault();
        return;
      }
      const dau = ds[0];
      const cuoi = ds[ds.length - 1];
      const dang = document.activeElement;
      if (!(hoi ?? goc).contains(dang)) {
        e.preventDefault();
        dau.focus();
      } else if (e.shiftKey && dang === dau) {
        e.preventDefault();
        cuoi.focus();
      } else if (!e.shiftKey && dang === cuoi) {
        e.preventDefault();
        dau.focus();
      }
    };
    document.addEventListener("keydown", khiPhim, true);

    return () => {
      document.removeEventListener("keydown", khiPhim, true);
      for (const e of daKhoa) e.removeAttribute("inert");
      if (opener && document.contains(opener)) opener.focus();
    };
  }, [mo, vung]);
}
