/**
 * Rào DUY NHẤT cho mọi script dữ liệu xem thử (Tài chính, Kênh, Sản phẩm) và cho `scripts/preview-san-pham-local.sh`:
 * từ chối mọi URL không trỏ đúng một DB `*_test` / `*_dev_local` Ở MÁY NÀY. Không import gì ngoài thư viện chuẩn —
 * chạy được trước cả `prisma generate`, nên shell gọi được nó TRƯỚC mọi lệnh Prisma.
 */

/** Máy local: tên loopback hoặc đường dẫn socket Unix (bắt đầu bằng `/`). Rỗng = socket mặc định của libpq. */
function laMayLocal(host: string): boolean {
  const h = host.trim().toLowerCase().replace(/^\[|\]$/g, "");
  return h === "" || h === "localhost" || h === "127.0.0.1" || h === "::1" || h.startsWith("/");
}

/**
 * Rút tên DB từ URL Postgres; ném nếu tên không phải DB test/dev local HOẶC máy đích không phải máy local. Không mở kết nối.
 * Tên DB lấy từ `pathname` của URL đã parse (không cắt chuỗi thô) nên `?x=/a_test` hay `#/c_test` không đánh lừa được;
 * máy đích xét cả phần host lẫn tham số `host`/`hostaddr` trong query (libpq cho phép ghi đè host ở đó).
 */
export function kiemDbXemThu(url: string | undefined): string {
  if (!url) throw new Error("Thiếu DATABASE_URL — từ chối seed dữ liệu xem thử.");
  let u: URL;
  let ten: string;
  try {
    u = new URL(url);
    ten = decodeURIComponent(u.pathname.replace(/^\//, ""));
  } catch {
    throw new Error("DATABASE_URL không phải URL hợp lệ — từ chối seed dữ liệu xem thử.");
  }
  if (!/(_test|_dev_local)$/.test(ten)) {
    throw new Error(`DATABASE_URL trỏ DB "${ten}" — không phải *_test / *_dev_local. Từ chối để không đụng dữ liệu thật.`);
  }
  let cacHost: string[];
  try {
    cacHost = [u.hostname, ...["host", "hostaddr"].flatMap((k) => u.searchParams.getAll(k))].flatMap((h) => decodeURIComponent(h).split(","));
  } catch {
    throw new Error("DATABASE_URL có phần máy đích không đọc được — từ chối seed dữ liệu xem thử.");
  }
  const laLa = cacHost.find((h) => !laMayLocal(h));
  if (laLa !== undefined) {
    throw new Error(`DATABASE_URL nối tới máy "${laLa}" — không phải máy local (localhost / 127.0.0.1 / ::1 / socket). Từ chối để không đụng dữ liệu thật.`);
  }
  return ten;
}
