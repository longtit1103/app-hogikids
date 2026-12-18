/**
 * Từ điển "?" riêng của trang Sản phẩm — CHÉP NGUYÊN VĂN `noiDung` của `TU_DIEN` bản mẫu (test
 * `tu-dien-san-pham-khop-ban-mau.test.ts` so từng khoá bằng cách chạy chính tệp bản mẫu). Chuỗi trơn: tiêu đề đã là
 * nhãn hiển thị cạnh dấu "?" (prop `nhan` của `DauHoiThuatNgu`), nên chỉ giữ nội dung.
 *
 * Luật khoá: khoá trùng với từ điển Tài chính mà khác chữ ⇒ tiền tố `sp-` (hiện chỉ `so-cung-ky` ⇒ `sp-so-cung-ky`).
 * Hai tập khoá KHÔNG giao nhau với `TU_DIEN` Tài chính lẫn `TU_DIEN_KENH`; tệp từ điển Tài chính không bị sửa.
 *
 * Chỗ khác bản mẫu có chủ đích:
 *  - `sp-so-cung-ky`: khoảng "1–18/11" ghi cứng thành chỗ trống `{cungKy}` — dùng `cauSoCungKySanPham`;
 *  - `doanh-thu-san-pham`: giữ chữ đã sửa ở bản mẫu — nói thẳng là CHƯA trừ voucher shop áp cho cả đơn nên tổng
 *    có thể cao hơn Doanh thu ở Lãi/Lỗ và trang Kênh.
 */
const TU_DIEN_SAN_PHAM_GOC = {
  "lai-truoc-phi-san": "Bằng doanh thu của sản phẩm trừ giá vốn. Chưa trừ phí sàn, voucher cả đơn và quảng cáo.\nKhác với lợi nhuận ở trang Tài chính (đã trừ đủ các khoản đó) và không phải số tiền đã cầm về.\nKhi sắp xếp: sản phẩm không bán trong kỳ (dấu gạch) luôn nằm cuối; sản phẩm “chưa đủ giá vốn” nằm ngay trên nhóm đó, dưới mọi dòng có số đủ, ở cả hai chiều.",
  "bien-lai": "Lãi trước phí sàn và voucher chia cho doanh thu của chính sản phẩm đó. Biên lãi âm nghĩa là bán ra thấp hơn giá vốn.\nKhi sắp xếp: dòng không có số (dấu gạch) luôn nằm cuối; dòng “chưa đủ giá vốn” nằm ngay trên nhóm đó ở cả hai chiều.",
  "con-ban-duoc": "Tồn hiện tại chia cho tốc độ bán 30 ngày gần nhất, làm tròn xuống. Dùng số bán của mọi kênh, không đổi theo kỳ hay kênh đang chọn. Còn hàng mà không bán được cái nào thì không tính được: hiện “Không bán 30 ngày” (hoặc “Không bán 60 ngày” khi 60 ngày qua không có đơn nào).\nKhi sắp xếp: loại “Không bán…” tính là lâu nhất, hết hàng tính là 0 ngày, không còn hàng và không bán thì hiện dấu gạch và luôn nằm cuối.",
  "toc-do-ban": "Số cái bán trong 30 ngày gần nhất chia cho 30, tính trên mọi kênh.",
  "sap-het": "Còn hàng, có bán trong 30 ngày qua, và còn bán được từ 14 ngày trở xuống hoặc có ít nhất một mã tồn bằng hoặc dưới ngưỡng cảnh báo.\nSản phẩm đã hết hàng mà 30 ngày qua vẫn có bán cũng nằm ở đây vì đang mất doanh thu mỗi ngày. Nút lọc “Sắp hết” chỉ đếm nhóm đầu, “Hết hàng” đếm nhóm sau. Tính trên mọi kênh.",
  "ton-dong": "Còn hàng trong kho nhưng 60 ngày qua không bán được cái nào.",
  "gia-tri-ton": "Tổng của tồn nhân giá vốn từng mã. Mã chưa có giá vốn chưa được tính vào nên số thật có thể cao hơn. Không đổi theo kênh đang chọn.",
  "gia-von-hien-hanh": "App tính giá vốn theo số đang ghi tại thời điểm xem. Sửa giá vốn hôm nay là lãi của mọi kỳ, kể cả kỳ cũ, được tính lại theo số mới.\nHiện chưa lưu lịch sử thay đổi giá vốn.",
  "da-ban-thieu-gia-von": "Mã có bán trong kỳ nhưng chưa ghi giá vốn, nên app đang tính giá vốn bằng 0 và lãi các kỳ có mã này bị tính thiếu giá vốn, tức là cao hơn thật. Điền giá vốn để lãi đúng hơn. Tính trên mọi kênh.",
  "lech-pancake": "Giá vốn bạn nhập trong app khác giá vốn bình quân Pancake đang có cho cùng mã. App giữ số bạn đã nhập; bấm “Dùng số này” nếu muốn theo Pancake.",
  "sp-so-cung-ky": "Cùng kỳ là cùng số ngày ở tháng trước, ở đây là {cungKy}. Mũi tên xanh là tốt lên, mũi tên đỏ là xấu đi.",
  "doanh-thu-san-pham": "Tiền hàng của các sản phẩm bán ra, sau khi trừ giảm giá trên từng sản phẩm. Chưa trừ voucher shop áp cho cả đơn và chưa trừ phí sàn, nên tổng ở đây có thể cao hơn Doanh thu ở Lãi/Lỗ và trang Kênh. Voucher sàn hỗ trợ không bị trừ vì sàn trả thay khách.",
  "da-ban": "Số cái bán ra trong kỳ, không tính đơn hoàn và đơn huỷ.",
  "nguong": "Số cái tồn mà từ đó mã được coi là sắp hết. Để trống thì dùng mức mặc định 5 cái.",
  "ban-lo": "Giá bán của ít nhất một mã đang thấp hơn giá vốn đã ghi.",
  "loc-kenh": "Chọn một kênh thì số đã bán, doanh thu và lãi (cả các câu nhận xét về bán hàng) chỉ tính kênh đó.\nTồn, còn bán được, giá trị tồn, nhãn tình trạng và việc cần làm luôn tính chung cho mọi kênh vì hàng dùng chung một kho.",
  "loc-kenh-nv": "Chọn một kênh thì số đã bán và doanh thu (cả các câu nhận xét về bán hàng) chỉ tính kênh đó.\nTồn, còn bán được, nhãn tình trạng và việc cần làm luôn tính chung cho mọi kênh vì hàng dùng chung một kho.",
  "goi-y-nhap": "Tính từ tốc độ bán 30 ngày gần nhất để đủ bán thêm 30 ngày. Chỉ là gợi ý, việc nhập hàng thực hiện ở Pancake.",
  "ban-chay": "Nằm trong nhóm một phần năm số sản phẩm bán được nhiều cái nhất trong kỳ, tính trên mọi kênh. Đây là nhãn tình trạng nên không đổi khi bạn chọn một kênh.",
  "viec-can-lam": "Bốn nhóm hàng cần xử lý hôm nay. Tính trên mọi kênh, không đổi theo bộ lọc kênh vì hàng dùng chung một kho. Bấm một nhóm để lọc bảng.",
} as const;

export type KhoaTuDienSanPham = keyof typeof TU_DIEN_SAN_PHAM_GOC;

export const TU_DIEN_SAN_PHAM: Readonly<Record<KhoaTuDienSanPham, string>> = Object.freeze(TU_DIEN_SAN_PHAM_GOC);

/**
 * "?" của thẻ "So với cùng kỳ". Kỳ gốc là "Tháng này" (so cùng kỳ tháng trước) ⇒ đúng câu bản mẫu với khoảng ngày;
 * kỳ khác (hôm qua, 7 ngày trước đó…) ⇒ cùng câu nhưng nêu đúng kỳ đang so, không nói "tháng trước".
 */
export function cauSoCungKySanPham(nhanKySoSanh: string, khoang: string): string {
  const mau = TU_DIEN_SAN_PHAM["sp-so-cung-ky"];
  if (nhanKySoSanh === "cùng kỳ tháng trước") return mau.replace("{cungKy}", khoang);
  return mau.replace(/^Cùng kỳ là cùng số ngày ở tháng trước, ở đây là \{cungKy\}/, `So với ${nhanKySoSanh} (${khoang})`);
}
