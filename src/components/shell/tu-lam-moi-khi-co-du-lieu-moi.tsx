"use client";

import { useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";

/** Nhịp hỏi dấu mốc khi trang đang hiện. */
export const NHIP_HOI_MS = 5_000;
/** Hai lần dựng lại cách nhau ít nhất ngần này — lượt đồng bộ dài đổi mốc liên tục, mỗi trang kéo một lần. */
export const GIAN_CACH_LAM_MOI_MS = 15_000;
/**
 * Mốc phải đứng yên qua hai lần hỏi mới dựng lại: đang ghi dở một lô mà đọc thì số các khối trên trang dễ lệch nhau (tự kiểm
 * Sổ quỹ ném lỗi đúng ca này). Lượt ghi kéo dài thì chờ tối đa ngần này.
 */
export const CHO_YEN_TOI_DA_MS = 30_000;
/**
 * Vừa gõ trong khoảng này thì coi là đang nhập dở. Chỉ tính lúc GÕ, không tính con trỏ đang nằm trong ô: bấm vào ô tìm rồi
 * ngồi xem là ca rất thường, chặn theo tiêu điểm là màn hình đứng số mãi. Chữ đã gõ không mất vì làm mới giữ state.
 */
export const NGHI_SAU_KHI_GO_MS = 10_000;
/** Hỏi hỏng liên tiếp thì giãn nhịp gấp đôi, tối đa tới đây. */
export const NHIP_TOI_DA_MS = 60_000;

const DANG_MO_HOP = '[role="dialog"],[role="alertdialog"],[role="menu"],[role="listbox"]';
/** Một lần hỏi treo quá lâu (mạng rơi gói) thì bỏ, tính như hỏng: không được để cả vòng hỏi đứng theo nó. */
export const HAN_MOT_LAN_HOI_MS = 15_000;

/**
 * Tự dựng lại trang đang mở khi máy chủ có dữ liệu mới (đơn, tồn, quảng cáo…). Không vẽ gì.
 *
 * Hỏi `/api/moc-du-lieu` đều đặn; dấu khác lần dựng gần nhất thì `router.refresh()` — giữ nguyên vị trí cuộn và state
 * của form, đồng thời bỏ bản tải sẵn của các tab. Đang mở hộp thoại, menu hay đang gõ thì GIỮ NỢ, xong mới làm mới.
 * Tab ẩn thì ngừng hỏi, hiện lại thì hỏi ngay (điện thoại mở lại app sau vài giờ là ca chính). Mất phiên thì ngừng tới
 * lần hiện lại kế tiếp. Lỗi không bao giờ bật thông báo: đây là tiện ích chạy nền, số trên màn vẫn là số lần tải trước.
 */
export function TuLamMoiKhiCoDuLieuMoi({
  mocLucDung = null,
}: {
  /** Dấu mốc server đọc lúc dựng khung — trang mở ở tab nền rồi vài phút sau mới xem vẫn biết số đã cũ. */
  mocLucDung?: string | null;
}) {
  const router = useRouter();
  const mocDauRef = useRef(mocLucDung);
  const [dangLamMoi, startTransition] = useTransition();
  const dangLamMoiRef = useRef(false);
  useEffect(() => {
    dangLamMoiRef.current = dangLamMoi;
  }, [dangLamMoi]);

  useEffect(() => {
    let song = true;
    let hen: ReturnType<typeof setTimeout> | null = null;
    let huy: AbortController | null = null;
    let nhip = NHIP_HOI_MS;
    /** Dấu mốc mà màn hình hiện tại đã phản ánh. */
    let daDung: string | null = mocDauRef.current;
    /** Mốc mới đang chờ đứng yên, và lúc bắt đầu thấy khác. */
    let mocCho: string | null = null;
    let choTu = 0;
    let lamMoiLuc = Number.NEGATIVE_INFINITY;
    let goLuc = Number.NEGATIVE_INFINITY;

    const datHen = (ms: number) => {
      if (hen) clearTimeout(hen);
      hen = song ? setTimeout(hoi, ms) : null;
    };

    async function hoi() {
      hen = null;
      if (document.hidden) return;
      const luotNay = new AbortController();
      huy = luotNay;
      let quaHan = false;
      const hanGio = setTimeout(() => {
        quaHan = true;
        luotNay.abort();
      }, HAN_MOT_LAN_HOI_MS);
      try {
        // `redirect: "manual"`: phiên Cloudflare Access hết hạn trả chuyển hướng sang domain khác — coi như mất phiên.
        const res = await fetch("/api/moc-du-lieu", { cache: "no-store", redirect: "manual", signal: luotNay.signal });
        if (luotNay.signal.aborted) return;
        if (res.type === "opaqueredirect" || res.status === 401 || res.status === 403) return;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const { moc } = (await res.json()) as { moc: string };
        if (luotNay.signal.aborted) return;
        nhip = NHIP_HOI_MS;
        xetMoc(moc);
      } catch {
        // Quá hạn giờ thì vẫn hẹn hỏi lại; bị huỷ vì đổi hiện/ẩn hay gỡ trang thì nơi huỷ đã lo.
        if (luotNay.signal.aborted && !quaHan) return;
        nhip = Math.min(nhip * 2, NHIP_TOI_DA_MS);
      } finally {
        clearTimeout(hanGio);
      }
      datHen(nhip);
    }

    function xetMoc(moc: string) {
      if (daDung === null) {
        daDung = moc;
        return;
      }
      const luc = Date.now();
      if (moc === daDung) {
        mocCho = null;
        return;
      }
      if (mocCho === null) choTu = luc;
      const dungYen = moc === mocCho;
      mocCho = moc;
      if (!dungYen && luc - choTu < CHO_YEN_TOI_DA_MS) return;
      if (dangLamMoiRef.current || document.querySelector(DANG_MO_HOP)) return;
      if (luc - goLuc < NGHI_SAU_KHI_GO_MS || luc - lamMoiLuc < GIAN_CACH_LAM_MOI_MS) return;
      // Ghi mốc TRƯỚC khi dựng: dữ liệu tới giữa chừng mang mốc mới hơn nên lượt hỏi sau vẫn thấy khác.
      daDung = moc;
      mocCho = null;
      lamMoiLuc = luc;
      startTransition(() => router.refresh());
    }

    const khiDoiHien = () => {
      huy?.abort();
      if (document.hidden) {
        if (hen) clearTimeout(hen);
        hen = null;
        return;
      }
      nhip = NHIP_HOI_MS;
      datHen(0);
    };
    const khiGo = () => {
      goLuc = Date.now();
    };

    document.addEventListener("visibilitychange", khiDoiHien);
    document.addEventListener("input", khiGo, true);
    datHen(0);
    return () => {
      song = false;
      huy?.abort();
      if (hen) clearTimeout(hen);
      document.removeEventListener("visibilitychange", khiDoiHien);
      document.removeEventListener("input", khiGo, true);
    };
  }, [router]);

  return null;
}
