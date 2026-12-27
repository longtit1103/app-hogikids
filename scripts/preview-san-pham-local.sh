#!/usr/bin/env bash
#
# XEM THỬ trang Sản phẩm trên máy dev — app chạy ở cổng 3101, nối DB LOCAL (`*_dev_local` / `*_test`), dữ liệu
# HƯ CẤU của `scripts/seed-preview-san-pham.ts`. Hoàn toàn tách khỏi DB thật: bấm/sửa giá vốn, ngưỡng, Điền nhanh
# thoải mái, không ảnh hưởng app.example.com.
#
# AN TOÀN: URL DB lấy ở biến RIÊNG `XEM_THU_DATABASE_URL` (KHÔNG đọc `DATABASE_URL` trong `.env` — nơi đó có thể
# là DB thật). Tên DB không kết thúc `_dev_local` / `_test`, hoặc máy đích không phải máy local ⇒ từ chối (cùng hàm rào với seed).
#
# Dùng (Mac, trong repo):
#   XEM_THU_DATABASE_URL="postgresql://…/hogikids_dev_local?schema=app" bash scripts/preview-san-pham-local.sh
# Biến tuỳ chọn:
#   XEM_THU_PORT   cổng (mặc định 3101)
#   XEM_THU_HOST   địa chỉ nghe (mặc định 127.0.0.1 = chỉ máy này). Xem trên iPhone cùng Wi-Fi: đặt 0.0.0.0 rồi mở
#                  http://<IP-LAN-của-Mac>:3101 — chỉ mở trong mạng nhà, KHÔNG mở cổng ra Internet; xem xong Ctrl+C.
#   XEM_THU_EMAIL_DAY_DU / XEM_THU_MAT_KHAU_DAY_DU, XEM_THU_EMAIL_THIEU_GIA_VON / XEM_THU_MAT_KHAU_THIEU_GIA_VON
#                  hai tài khoản nhân viên xem thử (đủ quyền giá vốn / thiếu quyền giá vốn) — đặt cả email lẫn mật khẩu.
# Tài khoản chủ shop = tài khoản OWNER đã có trong DB local (tạo bởi `npx prisma db seed`).

set -euo pipefail
cd "$(dirname "$0")/.."

URL="${XEM_THU_DATABASE_URL:-}"
if [ -z "$URL" ]; then
  echo "❌ Thiếu XEM_THU_DATABASE_URL (URL DB local *_dev_local / *_test)." >&2
  exit 1
fi

# Rào lấy tên DB bằng CHÍNH hàm `kiemDbXemThu` của các script seed (một nguồn): parse URL thật, không cắt chuỗi thô nên
# `?x=/a_test`, `#/c_test`, `?host=/tmp/x_test` không đánh lừa được; đồng thời từ chối máy đích không phải máy local.
# Chạy TRƯỚC prisma generate / migrate / seed — module rào không import gì nặng.
DB_NAME=$(XEM_THU_DATABASE_URL="$URL" npx tsx scripts/kiem-db-xem-thu.ts) || {
  echo "   (XEM_THU_DATABASE_URL phải trỏ DB *_dev_local / *_test ở máy này.)" >&2
  exit 1
}

PORT="${XEM_THU_PORT:-3101}"
HOST="${XEM_THU_HOST:-127.0.0.1}"
export DATABASE_URL="$URL"
echo "🔒 Xem thử trang Sản phẩm trỏ DB local an toàn: $DB_NAME (không đụng prod)"

npx prisma generate > /dev/null
npx prisma migrate deploy > /dev/null
npx prisma db seed > /dev/null 2>&1 || true   # kênh + danh mục + tài khoản chủ shop (idempotent)
npx tsx scripts/seed-preview-san-pham.ts
npx tsx scripts/seed-preview-nhap-xuat-kho.ts   # lịch sử kho cho /san-pham/nhap-xuat, dựa trên các mã vừa sinh

echo "▶️  Mở http://${HOST}:${PORT}/san-pham  (Ctrl+C để dừng)."
exec npx next dev -p "$PORT" -H "$HOST"
