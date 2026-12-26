import type { ChuThichDoTuoi } from "@/lib/reports/marketing/cau-do-tuoi-du-lieu";

/**
 * Chú thích ĐỘ TƯƠI dữ liệu, dùng chung cho mọi khối đọc số sàn (Video, Phiên live, Sản phẩm, Phễu TikTok).
 *
 * CHỈ RENDER hai câu server đã tính sẵn (`tinhChuThichDoTuoi`). Không tự gọi hàm đó ở đây: nó đọc lịch của môi trường
 * đang chạy, nên nếu component này lọt vào một khối "use client" thì trình duyệt tính lại theo múi giờ của máy người xem
 * và ra câu khác với server. Vì vậy chỉ lấy TYPE từ `cau-do-tuoi-du-lieu.ts`.
 */
export function ChuThichDoTuoiVaThieu({ cau1, cau2 }: ChuThichDoTuoi) {
  if (cau1 === null && cau2 === null) return null;
  return (
    <div className="mt-2 flex flex-col gap-1 text-xs text-muted-foreground">
      {cau1 && <p>{cau1}</p>}
      {cau2 && <p>{cau2}</p>}
    </div>
  );
}
