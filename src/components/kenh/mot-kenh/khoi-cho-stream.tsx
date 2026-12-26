/**
 * Khung một khối nặng đọc qua Promise (stream): `<Suspense>` hiện khung chờ, `use()` mở kết quả. Loader luôn
 * resolve `KetQuaKhoi` (không reject) nên một khối lỗi chỉ hiện hộp lỗi của khối đó — trang vẫn dựng đủ.
 */
import { Suspense, use, type ReactNode } from "react";

import type { KetQuaKhoi } from "@/lib/kenh/kieu-du-lieu-kenh";

/** Thẻ trắng của mọi khối trang một kênh (cùng khuôn thẻ Tài chính). */
export const THE_KHOI = "rounded-xl bg-tq-the shadow-tq-the";

export function HopLoiKhoi({ ten }: { ten: string }) {
  return (
    <section role="alert" className={`${THE_KHOI} px-4 py-6 text-center text-sm text-tq-chu-phu`}>
      <b className="block text-[15px] font-semibold text-tq-chu-dam">Không đọc được khối “{ten}”</b>
      Các khối khác vẫn đúng. Tải lại trang để thử lại.
    </section>
  );
}

function DocKhoi<T>({ p, ten, ve }: { p: Promise<KetQuaKhoi<T>>; ten: string; ve: (duLieu: T) => ReactNode }) {
  const kq = use(p);
  return kq.ok ? <>{ve(kq.duLieu)}</> : <HopLoiKhoi ten={ten} />;
}

export function KhoiStream<T>({
  p,
  ten,
  caoCho,
  ve,
}: {
  p: Promise<KetQuaKhoi<T>>;
  /** Tên khối cho hộp lỗi. */
  ten: string;
  /** Chiều cao khung chờ (class Tailwind), tránh nhảy bố cục khi dữ liệu về. */
  caoCho: string;
  ve: (duLieu: T) => ReactNode;
}) {
  return (
    <Suspense fallback={<div aria-hidden className={`${THE_KHOI} ${caoCho} animate-pulse`} />}>
      <DocKhoi p={p} ten={ten} ve={ve} />
    </Suspense>
  );
}
