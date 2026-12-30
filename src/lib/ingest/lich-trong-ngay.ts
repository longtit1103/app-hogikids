/**
 * Dấu của lượt kéo quảng cáo TRONG NGÀY (`meta-ads-trong-ngay`, `tiktok-ads-trong-ngay`), phân biệt với lượt ĐÊM chốt số.
 *
 * Nằm ở khoá riêng `stats.lich` của `SyncLog`, gắn từ lúc RUNNING (`dauNhanDien`) nên còn nguyên ở mọi kết cục: OK, ERROR,
 * 500 và cả dòng bị dọn vì app khởi động lại. KHÔNG dùng `stats.mode`: khoá đó bị ghi đè theo bước hỏng.
 *
 * Lượt trong ngày chạy khoảng 130 lần mỗi ngày và lượt sau tự bù lượt trước, nên một lần sàn nghẽn không được bật băng đỏ
 * 48 giờ. Người đọc nhật ký LỌC DƯƠNG theo dấu rồi trừ theo id: phủ định trên JSON ra NULL ở dòng `stats` rỗng, tức là làm
 * rơi đúng dòng lỗi 500 của lượt đêm.
 */
export const LICH_TRONG_NGAY = "trong-ngay";

/** Dấu thêm của dòng GHI SỔ (`/api/ingest/ads`) — phân biệt với dòng lưu bản thô của cùng lượt. */
export const BUOC_GHI_SO_ADS = "ghi-so-ads";

/** Điều kiện Prisma: đúng các dòng của lượt trong ngày. */
export const LA_LUOT_TRONG_NGAY = { stats: { path: ["lich"], equals: LICH_TRONG_NGAY } };
