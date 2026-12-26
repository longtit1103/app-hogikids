/**
 * Cầu nối cho shell: đọc URL DB ở biến môi trường `XEM_THU_DATABASE_URL`, qua rào `kiemDbXemThu` (CÙNG một nguồn với các
 * script seed xem thử), in TÊN DB ra stdout nếu hợp lệ; ngược lại in lý do ra stderr và thoát mã 1. URL đi bằng biến môi
 * trường (không phải đối số dòng lệnh) để mật khẩu không hiện trong danh sách tiến trình.
 */
import { kiemDbXemThu } from "./seed-preview-tai-chinh/kiem-db-xem-thu";

try {
  process.stdout.write(`${kiemDbXemThu(process.env.XEM_THU_DATABASE_URL)}\n`);
} catch (e) {
  console.error(`❌ ${(e as Error).message}`);
  process.exit(1);
}
