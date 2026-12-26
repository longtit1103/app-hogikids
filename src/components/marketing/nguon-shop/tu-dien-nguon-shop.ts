/** Câu giải thích dấu "?" của bốn số ở ba tab nguồn của shop. Chỉ có hằng. */
export const TU_DIEN_NGUON_SHOP = {
  "doanh-so":
    "Doanh số TikTok tính cho nguồn này.\nGồm cả đơn sau đó bị hủy, hoàn nên không so được với doanh thu đơn thật trong app.",
  don: "Số đơn TikTok tính cho nguồn này, gồm cả đơn sau đó bị hủy, hoàn.",
  "luot-xem": "Lượt xem các video của shop, cộng theo từng ngày trong kỳ.",
  "so-video": "Số video của shop mà TikTok gửi số trong kỳ, gồm cả video đăng từ trước.",
  "so-buoi": "Số buổi live của shop bắt đầu trong kỳ, theo danh sách TikTok gửi về.",
  "khach-mua": "Khách mua cộng theo từng buổi: một người mua ở hai buổi được đếm hai lần.",
  "luot-hien": "Số lần thẻ sản phẩm hiện ra trước khách.",
  "luot-bam": "Số lần khách bấm vào thẻ sản phẩm.",
} as const;

export type KhoaNguonShop = keyof typeof TU_DIEN_NGUON_SHOP;
