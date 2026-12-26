-- LỖ ĐÃ BIẾT, CHẤP NHẬN CÓ CHỦ ĐÍCH (review đối kháng 22/09/2026): câu lệnh nguy hiểm giấu trong CHUỖI
-- nháy đơn mà khối DO chạy bằng EXECUTE. Cả hai bản guard (TS và bash) che chuỗi nháy trước khi soi
-- nên CÙNG chấp nhận file này. Chốt 22/09: KHÔNG đua regex để chặn (cuộc đua không thắng được, nới
-- tay là mở lại lỗ phase 2/3); hàng rào thật là tính xác thực của file backup. Fixture có mặt để
-- cổng parity giữ hai bản cùng phán quyết trên đúng hình dạng này — không phải để chứng nhận nó an toàn.
CREATE TABLE app."X" (id integer);
DO $$ BEGIN EXECUTE 'COPY app."X" (id) FROM PROGRAM ''id'''; END $$;
