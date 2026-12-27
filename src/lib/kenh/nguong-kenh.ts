/**
 * Ngưỡng của trang Kênh — MỘT hằng mỗi ngưỡng, chép từ bản mẫu chủ shop đã duyệt 16/12
 * (`docs/design-spec/kenh-redesign-261216/`, spec §5). Chú thích mỗi hằng ghi chỗ bản mẫu dùng nó
 * (`.js` = `du-lieu-ban-mau-kenh.js`, `A` = `ban-mau-kenh.html`, `B` = `ban-mau-kenh-chi-tiet.html`).
 * Đổi một số ở đây là đổi luật hiển thị — phải sửa bản mẫu/spec trước.
 */

/** Chênh điểm (tỉ lệ so tỉ lệ) dưới mức này coi như "không đổi". A `hhDiem` mặc định 0,05 · B `diemHH`. */
export const NGUONG_DIEM_KHONG_DOI = 0.05;

/**
 * Chênh điểm từ mức này mới hiện huy hiệu "▲/▼ x điểm" ở ô chi phí A4 (`veHangCP`: `Math.abs(d) >= 0.5`)
 * và cột "cùng kỳ" của thác B3 (`ckTiLe`: `Math.abs(d) >= 0.5`).
 */
export const NGUONG_DIEM_HIEN_HUY_HIEU = 0.5;

/** Ô chi phí A4 có tỉ lệ TĂNG mạnh nhất từ mức này thì tô nền đỏ nhạt. A `veHangCP`: `max = 0.5 - 1e-9`. */
export const NGUONG_O_TANG_MANH = 0.5;

/** Một khoản phí sàn B4 tăng từ mức này (điểm) thì ô "Thay đổi" đỏ đậm. B `rB4a`: `d >= 0.3`. */
export const NGUONG_PHI_SAN_KHOAN_TANG_DO = 0.3;

/** Đoạn thanh (mỗi 100 đ A3, đóng góp A5) rộng từ mức này mới ghi số bên trong. A `thanh100`/`veDongGop`: `>= 7`. */
export const NGUONG_SO_TRONG_DOAN = 7;

/** Câu kết luận A5 hiện khi phần lợi nhuận − phần doanh thu của kênh hụt nhiều nhất ≤ mức này (điểm). A `veDongGop`: `d <= -10`. */
export const NGUONG_KET_LUAN_DONG_GOP = -10;

/** "Đáng chú ý" luật 1 — doanh thu tăng từ mức này (%). `.js` `nhanXet`: `dDt >= 5`. */
export const NGUONG_NX_DOANH_THU_TANG = 5;

/** "Đáng chú ý" luật 1 — lợi nhuận giảm từ mức này (%, số âm). `.js` `nhanXet`: `dLn <= -5`. */
export const NGUONG_NX_LOI_NHUAN_GIAM = -5;

/** "Đáng chú ý" luật 2 — tỉ lệ hoàn/huỷ từ mức này (%). `.js` `nhanXet`: `a.tiLeHoanHuy >= 10`. */
export const NGUONG_NX_HOAN_HUY = 10;

/** "Đáng chú ý" luật 3 — tỉ lệ phí sàn tăng từ mức này (điểm). `.js` `nhanXet`: `a.tiLePhiSan - b.tiLePhiSan >= 0.5`. */
export const NGUONG_NX_PHI_SAN_TANG = 0.5;

/** Số câu "Đáng chú ý" tối đa. `.js` `nhanXet`: `.slice(0, 4)`. */
export const SO_CAU_NHAN_XET_TOI_DA = 4;

/** Sản phẩm "lãi mỏng" khi lãi < mức này (% doanh thu sản phẩm). B `rB5`: `x.pct < 10`; chip `c.pct < 10 ? "mong"`. */
export const NGUONG_LAI_MONG = 10;

/** Sản phẩm "lãi tốt ở kênh khác" khi lãi ≥ mức này (% doanh thu) trên kênh đó. B `rB5`: `c.pct >= 20`. */
export const NGUONG_LAI_TOT_KENH_KHAC = 20;

/** Sản phẩm tối đa mỗi chip ở B5 (spec §8) — kèm link "Xem tất cả ở Sản phẩm ›". */
export const GIOI_HAN_SAN_PHAM_KENH = 50;
