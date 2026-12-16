"use client";

/**
 * Cầu nối stream: nhận Promise của lịch 60 ngày từ server, chờ trong `<Suspense>` rồi vẽ `KhoiLichTien`.
 * Promise đã được loader `.catch` về `{ trangThai: "LOI" }` nên không bao giờ reject (tab không 500).
 */
import { use } from "react";

import type { LichTien60Ngay } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";

import { KhoiLichTien } from "./khoi-lich-tien";

export function KhoiLichTienCho({
  lich,
  homNay,
  choPhepSuaNguong,
}: {
  lich: Promise<LichTien60Ngay>;
  homNay: Date;
  choPhepSuaNguong: boolean;
}) {
  return <KhoiLichTien lich={use(lich)} homNay={homNay} choPhepSuaNguong={choPhepSuaNguong} />;
}

/** Khung chờ giữ chỗ để trang không nhảy khi lịch về. */
export function KhungChoLichTien() {
  return (
    <div className="h-[420px] animate-pulse rounded-xl border border-hairline bg-white" aria-busy="true" data-testid="lich-tien-khung-cho" />
  );
}
