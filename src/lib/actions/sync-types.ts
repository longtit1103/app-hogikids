/**
 * Kiểu chia sẻ cho sync actions. Để NGOÀI file "use server" (`sync.ts`) — theo quy ước
 * codebase (xem `action-result.ts`): file "use server" chỉ export async function.
 */
export type LatestSync = {
  status: "RUNNING" | "OK" | "ERROR";
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
} | null;

/**
 * Câu báo khi lượt "Dựng lại từ kho thô" hỏng — action và vòng hỏi nhật ký của nút dùng CHUNG: `SyncLog.error` có thể
 * mang chi tiết hạ tầng nên không in ra giao diện của nút, chỉ chỉ chỗ xem.
 */
export const LOI_DUNG_LAI_THAT_BAI = "Dựng lại thất bại — xem chi tiết ở nhật ký đồng bộ (/cai-dat).";
