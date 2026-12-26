/**
 * Từ điển "?" riêng của trang Marketing. Mọi khoá có tiền tố `koc-` nên không giẫm lên từ điển Tài chính, Kênh, Sản phẩm (có test).
 * Chuỗi trơn: tiêu đề đã là nhãn hiện cạnh dấu "?".
 *
 * Người thiếu quyền giá vốn chỉ được đưa các khoá không nói về lãi: khối "Cần xem lại" dùng `koc-can-xem-lai-nv`.
 */
const TU_DIEN_KOC_GOC = {
  "koc-don": "Mọi đơn TikTok đặt trong kỳ, gồm cả đơn hoàn và đơn hủy.\nKhác mục Kênh: Kênh chỉ đếm đơn hợp lệ nên số ở đó nhỏ hơn.",
  "koc-doanh-thu": "Tiền hàng của các đơn hợp lệ sau giảm giá của shop. Đơn hoàn và đơn hủy không tính. Số lấy từ Pancake, khớp doanh thu TikTok ở mục Kênh.",
  "koc-ti-le-hoan": "Số đơn hoàn chia cho mọi đơn trong kỳ, không gồm đơn hủy.\nKhác mục Kênh: Kênh gộp cả đơn hoàn và đơn hủy vào một tỉ lệ nên số ở đó cao hơn.",
  "koc-lai-con-lai": "Lãi còn lại (trước quảng cáo) = Doanh thu − Phí sàn − Giá vốn − Mất vì hoàn. Hoa hồng KOC đã nằm trong phí sàn.\nChưa trừ quảng cáo và chi phí khác; xem số sau quảng cáo ở mục Kênh.",
  "koc-lai-moi-don": "Lãi còn lại (trước quảng cáo) chia cho mọi đơn của nhóm, gồm cả đơn hoàn và đơn hủy.",
  "koc-don-tu-dau": "Mỗi đơn chỉ nằm ở một nhóm nên cộng lại đúng bằng tổng. TikTok cho biết đơn đến từ KOC nào, còn mọi số tiền lấy từ Pancake.",
  "koc-nhom-khac": "Đơn có hoa hồng KOC nhưng TikTok không báo đến từ video, live, gian hàng hay link chia sẻ, hoặc không báo tên KOC.",
  "koc-chua-ro-nguon": "Đơn đặt vào ngày chưa có dữ liệu KOC, thường là đơn hôm nay. TikTok gửi dữ liệu của ngày hôm trước vào rạng sáng, khi đó đơn sẽ tự về đúng nhóm.",
  "koc-can-xem-lai": "KOC có từ 5 đơn trong kỳ và đang lỗ (tính trước quảng cáo) hoặc có từ 3 đơn hoàn trở lên. KOC dưới 5 đơn chưa đủ để kết luận nên không nằm ở đây.\nĐây là gợi ý để xem lại, không phải danh sách phải gỡ: có người hoàn nhiều mà vẫn lãi.",
  "koc-can-xem-lai-nv": "KOC có từ 5 đơn trong kỳ và từ 3 đơn hoàn trở lên. KOC dưới 5 đơn chưa đủ để kết luận nên không nằm ở đây.\nĐây là gợi ý để xem lại, không phải danh sách phải gỡ.",
  "koc-phu-thuoc": "Hiện khi kỳ có từ 20 đơn KOC và một người mang về từ 30% số đơn đó.",
  "koc-hoa-hong": "Hoa hồng trả cho KOC ở các đơn hợp lệ. Khoản này đã nằm trong phí sàn, ghi ra chỉ để xem.",
  "koc-hoan": "Đơn khách đã nhận rồi trả lại shop. Phần trăm là số đơn hoàn chia cho mọi đơn của KOC đó.",
  "koc-huy": "Đơn dừng trước khi tới tay khách: khách hủy hoặc không nhận hàng. Đơn mà sàn không báo rõ là hoàn hay hủy cũng tính vào đây.",
  "koc-mat-vi-hoan": "Phí sàn vẫn giữ lại ở các đơn hoàn và hủy, có thể gồm cả hoa hồng KOC.\nĐơn hoàn chưa ghi phí (app chưa có số phí sàn giữ lại) thì đếm riêng, chưa cộng vào số tiền này.\nTrong chi tiết KOC, đơn đó ghi “chưa chốt phí” khi TikTok cũng chưa quyết toán; TikTok đã quyết toán thì ghi “TikTok trừ” kèm số tiền, hoặc “mất 0 ₫” nếu TikTok không trừ đồng nào.",
  "koc-thieu-gia-von": "Có sản phẩm chưa nhập giá vốn nên lãi đang hiện (trước quảng cáo) cao hơn thật. Nhập giá vốn ở mục Sản phẩm để số đúng.",
  "koc-nhieu-koc": "Vài đơn có sản phẩm đến từ nhiều KOC. Cả đơn được tính cho người có phần tiền hàng lớn nhất để không đếm một đơn hai lần.",
  "koc-tiktok-quyet-toan": "Số TikTok đã chốt trả cho đơn: hoa hồng, phí, vận chuyển. Chỉ để đối chiếu, không cộng vào lãi trước quảng cáo.\nĐơn hoàn mà TikTok vẫn trả tiền thì đừng lấy làm bằng chứng.",
  "koc-don-qua-koc": "Đơn TikTok đến từ KOC, gồm cả đơn hoàn và đơn hủy.",
  "koc-doanh-thu-qua-koc": "Tiền hàng của các đơn hợp lệ đến từ KOC, sau giảm giá của shop. Số lấy từ Pancake.",
  "koc-nguon-shop": "Doanh số do video, live và trang sản phẩm của chính shop mang về. Số TikTok báo, gồm cả đơn sau đó bị hủy, hoàn.",
  "koc-nguon-koc": "Doanh số do KOC mang về. Số TikTok báo, gồm cả đơn sau đó bị hủy, hoàn. TikTok chỉ cho biết số đơn của cả khối, không chia theo video hay live.",
  "koc-gop-suc-quang-cao": "Phần doanh thu TikTok có quảng cáo tự động đi kèm, tính theo số TikTok báo. Gồm cả đơn của KOC và đơn tự nhiên của sản phẩm đang chạy nên không phải một nguồn riêng.",
} as const;

export type KhoaTuDienKoc = keyof typeof TU_DIEN_KOC_GOC;

export const TU_DIEN_KOC: Readonly<Record<KhoaTuDienKoc, string>> = Object.freeze(TU_DIEN_KOC_GOC);
