/**
 * Cuộn tới phần tử `id` rồi GIỮ nó ở đầu khung nhìn trong lúc trang còn đang dựng dần.
 *
 * Vì sao không cuộn một lần là đủ: tab Tiền & quỹ có khối "Lịch tiền 60 ngày" (Suspense, stream về sau) nằm TRÊN
 * Sổ quỹ — cuộn xong thì khối đó về, cao hơn khung chờ, đẩy Sổ quỹ ra khỏi màn; còn khi vừa chuyển link cũ
 * (`#ghi-tay` ⇒ `#so-quy`) thì lúc effect chạy có thể khối đích chưa có trong DOM. Nên: mỗi lần chiều cao trang
 * đổi thì cuộn lại.
 *
 * Dừng giữ ngay khi người dùng tự thao tác (cuộn chuột, chạm, bấm, gõ phím) — không giành quyền cuộn của họ —
 * hoặc sau `thoiHanMs`. Trả về hàm dừng (dùng làm cleanup của effect).
 */
const SU_KIEN_NGUOI_DUNG = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

export function cuonVaGiuNeo(id: string, thoiHanMs = 5_000): () => void {
  const cuon = () => {
    const el = document.getElementById(id);
    if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "start" });
  };
  cuon();
  if (typeof ResizeObserver === "undefined") return () => {};

  let daDung = false;
  const quanSat = new ResizeObserver(() => {
    if (!daDung) cuon();
  });
  const dung = () => {
    if (daDung) return;
    daDung = true;
    quanSat.disconnect();
    window.clearTimeout(hen);
    for (const ev of SU_KIEN_NGUOI_DUNG) window.removeEventListener(ev, dung, true);
  };
  const hen = window.setTimeout(dung, thoiHanMs);
  for (const ev of SU_KIEN_NGUOI_DUNG) window.addEventListener(ev, dung, { capture: true, passive: true });
  quanSat.observe(document.body);
  return dung;
}
