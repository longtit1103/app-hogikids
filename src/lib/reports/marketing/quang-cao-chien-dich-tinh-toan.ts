import type {
  ChienDichQuangCao,
  HangChi,
  HangChiSo,
  HangDonTiktok,
  QuangCaoTheoChienDich,
} from "./quang-cao-chien-dich-kieu-du-lieu";

/**
 * Phần THUẦN (không đụng DB) của bảng hiệu quả quảng cáo theo chiến dịch: ghép ba tập hàng SQL thành
 * từng dòng chiến dịch, rồi tổng hợp tổng chi tiêu + nguồn có/thiếu chỉ số. Luật "null chứ không bịa 0",
 * cổng phủ-ngày và cách tính `roiSan`/`cpo` giải thích tại chỗ ở từng dòng bên dưới.
 */

/** Chia an toàn: mẫu 0 hoặc thiếu vế thì trả null, KHÔNG trả 0 (0 đọc ra là "đo được và bằng 0"). */
function chia(tu: number | null, mau: number | null, heSo = 1): number | null {
  if (tu === null || mau === null || mau === 0) return null;
  return (tu / mau) * heSo;
}

/**
 * Ghép hàng chi tiêu (sổ) với chỉ số Meta và đơn/GMV TikTok theo `campaignId`, rồi xếp giảm dần theo chi tiêu.
 */
export function ghepChienDich(
  chiRows: HangChi[],
  chiSoRows: HangChiSo[],
  donTiktokRows: HangDonTiktok[],
): ChienDichQuangCao[] {
  const chiSoTheoId = new Map(chiSoRows.map((r) => [r.campaign_id, r]));
  const donTheoId = new Map(donTiktokRows.map((r) => [r.campaign_id, r]));

  const chienDich: ChienDichQuangCao[] = chiRows.map((r) => {
    const campaignId = r.campaign_id ?? "";
    const khongRo = campaignId === "";
    // Chỉ số CHỈ có ở Meta, nên chỉ gắn cho dòng nguồn META. Tra bằng campaignId
    // trần thì một chiến dịch TikTok trùng mã với chiến dịch Meta sẽ MƯỢN hiển
    // thị/click của Meta — hai sàn đánh mã riêng nên xác suất thấp, nhưng không có
    // gì chặn, và số mượn được thì nhìn vẫn hợp lý.
    const cs = khongRo || r.nguon !== "META" ? undefined : chiSoTheoId.get(campaignId);
    // Đơn sàn báo CHỈ có ở TikTok GMV Max — guard nguồn y hệt, chiều ngược lại.
    const ds = khongRo || r.nguon !== "TIKTOK_ADS" ? undefined : donTheoId.get(campaignId);
    const chiTieu = Number(r.chi_tieu);
    const hienThi = cs ? Number(cs.hien_thi) : null;
    const click = cs ? Number(cs.click) : null;
    // Kỳ có ngày sổ ghi tiền GMV Max mà Bronze thiếu orders hợp lệ ⇒ null
    // (cộng thiếu là số sai không tín hiệu).
    const donSan = ds && ds.so_ngay_thieu === 0 ? Number(ds.don) : null;
    // Cùng luật cổng phủ-ngày với donSan, nhưng ĐẾM RIÊNG: `orders` có từ 22/06, `gross_revenue` chỉ có
    // sau backfill 25/08 ⇒ hai vùng phủ khác nhau, dùng chung bộ đếm là bịa số cho một trong hai.
    const gmvSan = ds && ds.so_ngay_thieu_gmv === 0 ? Number(ds.gmv_san) : null;
    // Mẫu số là chi CHƯA VAT do CHÍNH sàn báo — KHÔNG phải `chiTieu` của sổ (đã +VAT ⇒ ROI thấp hơn
    // số sàn ~10% mà vẫn mang nhãn "sàn báo" = nói dối). Và là THƯƠNG SỐ chứ không cộng `metrics.roi`:
    // roi là tỉ số theo từng ngày, cộng tỉ số qua nhiều ngày ra số vô nghĩa.
    const roiSan = chia(gmvSan, gmvSan === null ? null : Number(ds!.chi_chua_vat_san));

    return {
      campaignId,
      // Nhãn CỐ ĐỊNH cho cụm không tra được, KHÔNG mượn tên một chiến dịch cụ thể:
      // mượn tên là nói với chủ shop rằng chiến dịch đó tiêu cả cụm tiền.
      ten: khongRo ? "(không rõ chiến dịch)" : r.ten,
      khongRoChienDich: khongRo,
      soDongGop: r.so_dong,
      nguon: r.nguon,
      chiTieu,
      hienThi,
      click,
      ctr: chia(click, hienThi, 100),
      cpm: chia(chiTieu, hienThi, 1000),
      cpc: chia(chiTieu, click),
      donSan,
      // Tử số là chi GMV Max riêng (không phải chiTieu tổng): campaign chạy kèm auction
      // mà chia tổng thì CPO thổi phồng đúng bằng phần tiền auction — câm, không tín hiệu.
      cpo: chia(donSan === null ? null : Number(ds!.chi_gmv), donSan),
      gmvSan,
      roiSan,
      // Tiền SỔ, luôn đọc được khi dòng có chi GMV Max — KHÔNG kẹp theo cổng phủ-ngày của
      // orders/gmv (hai thứ đó là số SÀN, thiếu hay đủ không đổi số tiền đã chi).
      chiGmvMax: ds ? Number(ds.chi_gmv) : null,
    };
  });

  chienDich.sort((a, b) => b.chiTieu - a.chiTieu);
  return chienDich;
}

/** Tổng hợp kết quả cuối: tổng chi tiêu + nguồn nào có / thiếu chỉ số. */
export function tongHopQuangCao(chienDich: ChienDichQuangCao[]): QuangCaoTheoChienDich {
  // Một nguồn chỉ bị gọi là "thiếu chỉ số" khi KHÔNG dòng nào của nó có chỉ số.
  // Phân biệt với ca "dòng này không tra được" (vd chi phí nhập tay không có refId):
  // gộp hai ca lại thì chú thích chân bảng sẽ nói "Meta chưa trả chỉ số" ngay bên
  // trên mấy dòng Meta đang hiện đủ số — tự mâu thuẫn với chính cái bảng.
  // Chỉ xét dòng CÓ chi tiêu, vì lớp hiển thị ẩn dòng 0đ: chú thích mà mô tả dòng
  // đang bị ẩn thì chủ shop không có cách nào đối chiếu.
  const coChiSo = new Set<string>();
  const moiNguon = new Set<string>();
  for (const c of chienDich) {
    if (c.chiTieu <= 0) continue;
    moiNguon.add(c.nguon);
    if (c.hienThi !== null) coChiSo.add(c.nguon);
  }
  const thieuChiSo = new Set([...moiNguon].filter((n) => !coChiSo.has(n)));

  return {
    chienDich,
    tongChiTieu: chienDich.reduce((s, c) => s + c.chiTieu, 0),
    nguonCoChiSo: [...coChiSo].sort(),
    nguonThieuChiSo: [...thieuChiSo].sort(),
  };
}
