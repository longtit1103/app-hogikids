/**
 * Số tiền rút gọn cho điện thoại (spec §7 — <768: "185,6 tr"). Chỉ dùng nơi bản mẫu rút gọn; số đầy đủ vẫn
 * đi qua `formatVnd`. Dưới 1 triệu thì rút gọn mất nghĩa ⇒ trả nguyên `formatVnd`.
 */
import { formatVnd } from "@/lib/format";

const MINUS_SIGN = "−";

export function rutTrieu(vnd: number): string {
  if (!Number.isFinite(vnd)) throw new RangeError(`rutTrieu: expected a finite number of đồng, got ${vnd}`);
  const tuyetDoi = Math.abs(Math.round(vnd));
  if (tuyetDoi < 1_000_000) return formatVnd(vnd);
  // Làm tròn trên SỐ NGUYÊN trăm nghìn (không `toFixed` trên số thực: 2,05 → "2,0" vì sai số nhị phân).
  const tramNghin = Math.round(tuyetDoi / 100_000);
  const nguyen = Math.floor(tramNghin / 10);
  const le = tramNghin % 10;
  const so = le === 0 ? `${nguyen.toLocaleString("vi-VN")}` : `${nguyen.toLocaleString("vi-VN")},${le}`;
  return `${vnd < 0 ? MINUS_SIGN : ""}${so} tr`;
}
