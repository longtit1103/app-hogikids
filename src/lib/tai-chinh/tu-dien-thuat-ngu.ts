/**
 * Từ điển thuật ngữ trang Tài chính — nguồn DUY NHẤT của mọi chú thích "?" cố định (spec §5).
 *
 * `TU_DIEN` chép NGUYÊN VĂN 61 khoá của bản mẫu chủ shop đã duyệt (`ban-mau-tai-chinh.html`, khối
 * `const TU_DIEN`) — test `tu-dien-thuat-ngu.test.ts` tách khối đó từ bản mẫu và so từng khoá, nên sửa câu
 * ở đây mà không sửa bản mẫu là test đỏ. Hai chỗ khác bản mẫu có chủ đích:
 *  - `so-cung-ky`: khoảng "(1–15/11)" của bản mẫu thành chỗ trống `{cungKy}` — điền bằng `dienTuDien`;
 *  - `du-no-the-uoc-tinh`: khoá THÊM cho thẻ tín dụng chưa có sao kê làm mốc (`cauDuNoThe`).
 * Câu có số tính động nằm ở các hàm `cau*` cuối file (cùng module để mọi chữ "?" ở một chỗ).
 *
 * Thuần: không import Prisma/Next — dùng được ở cả server lẫn client.
 */
import { format } from "date-fns";

import { formatVnd } from "@/lib/format";
import type { TheKemTrangThai } from "@/lib/no-phai-tra/the-tin-dung-queries";

const TU_DIEN_GOC = {
  "truc-lai-lo": "Lãi/Lỗ tính theo ĐƠN BÁN: đơn bán trong kỳ trừ phí sàn, giá vốn và chi phí của kỳ — kể cả tiền sàn chưa trả về. Vì vậy lãi tháng này không bằng số tiền tăng thêm trong tài khoản.",
  "truc-tien-that": "Tiền thật tính theo SỔ QUỸ: chỉ những lần tiền thật sự vào/ra tài khoản ngân hàng và tiền mặt. Tiền sàn chưa về, quảng cáo còn nợ trên thẻ chưa tính.",
  "lai-lo": "Bảng tính shop lời hay lỗ trong kỳ: Doanh thu − Phí sàn − Giá vốn − Chi phí vận hành (+ Thu nhập tài chính) = Lợi nhuận ròng. Tính theo đơn bán, không theo tiền đã về.",
  "doanh-thu": "Tiền hàng của các đơn hợp lệ trong kỳ (bỏ đơn hủy/hoàn), sau khi trừ giảm giá và voucher shop tự chịu. Phần sàn trợ giá cho khách không bị trừ.",
  "gia-niem-yet": "Tổng giá bán gốc của hàng trong các đơn hợp lệ, trước mọi giảm giá.",
  "giam-gia-nguoi-ban": "Phần giảm giá shop tự bỏ tiền: giảm giá trên sản phẩm + voucher shop tạo.",
  "giam-gia-sp": "Giảm giá shop đặt trên từng sản phẩm, đã nhân số lượng.",
  "voucher-shop": "Voucher do shop tạo và tự chịu tiền.",
  "san-tro-gia": "Giảm giá do sàn trả thay khách (voucher sàn). Shop vẫn nhận đủ tiền nên không trừ vào doanh thu — chỉ ghi để biết.",
  "phi-san": "Phí sàn thu trên các đơn hợp lệ (hoa hồng, phí thanh toán, phí dịch vụ…), lấy đúng số Pancake trả về.",
  "thuc-nhan": "Doanh thu − Phí sàn: tiền hàng shop thực nhận từ sàn cho các đơn này (có thể chưa về tài khoản).",
  "gia-von": "Tiền vốn của hàng đã bán = số lượng × giá vốn hiện tại của từng mẫu. Tiền nhập hàng không trừ ở đây (đó là dòng tiền).",
  "ln-gop": "Lợi nhuận gộp là tiền lời trên hàng hoá: tiền hàng thực nhận từ sàn trừ tiền vốn của số hàng đã bán — CHƯA trừ quảng cáo, ship, mặt bằng… Ví dụ: một đơn thực nhận 100.000 ₫, hàng vốn 55.000 ₫ ⇒ lợi nhuận gộp 45.000 ₫. Số % đi kèm: cứ 100.000 ₫ doanh thu thì lời gộp bao nhiêu (40% = 40.000 ₫).",
  "thu-nhap-tc": "Lãi sổ tiết kiệm sinh lãi, ghi trọn vào tháng tất toán sổ.",
  "cp-van-hanh": "Chi phí chạy shop trong kỳ: quảng cáo (đã trừ tín dụng TikTok tặng), ship, đóng gói, hoàn/bom, phí sàn đơn hoàn/hủy, mặt bằng, lãi vay, khác. Không gồm tiền nhập hàng.",
  "quang-cao": "Chi tiêu quảng cáo theo ngày chạy (Meta, TikTok…), tự về mỗi đêm; ở Lãi/Lỗ đã trừ phần TikTok tặng.",
  "meta-ads": "Chi tiêu quảng cáo Facebook/Instagram theo ngày chạy.",
  "tiktok-ads": "Chi tiêu quảng cáo TikTok theo ngày chạy, gồm VAT.",
  "tin-dung-tiktok": "Tiền quảng cáo TikTok tặng (trả thay) — không phải tiền shop bỏ ra nên được cộng lại.",
  "van-chuyen": "Phí ship shop tự chịu, ghi tay theo kỳ.",
  "dong-goi": "Túi, hộp, thùng, băng keo, tem nhãn…",
  "hoan-bom": "Chi phí shop chịu cho đơn bị hoàn hoặc khách bom (phí ship chiều về…).",
  "phi-san-hoan-huy": "Phí sàn vẫn giữ lại trên đơn bị hoàn hoặc hủy.",
  "mat-bang": "Chi phí cố định hằng tháng: thuê mặt bằng…",
  "lai-vay": "Tiền lãi các kỳ vay đã duyệt. Tiền gốc vay không nằm ở đây (gốc là dòng tiền).",
  "khac": "Chi phí khác: internet, phần mềm, văn phòng phẩm…",
  "ln-rong": "Lợi nhuận ròng là phần lời cuối cùng của việc buôn bán trong kỳ: lấy lợi nhuận gộp, cộng lãi tiết kiệm (nếu có), rồi trừ quảng cáo, ship, đóng gói, mặt bằng, lãi vay… Con số này cho biết shop đang lời hay lỗ — số âm là lỗ. Ví dụ: lợi nhuận gộp 45.000 ₫, các chi phí khác 35.000 ₫ ⇒ lợi nhuận ròng 10.000 ₫. Số % đi kèm: cứ 100.000 ₫ doanh thu thì lãi ròng bao nhiêu (10% = 10.000 ₫).\nLưu ý: đây KHÔNG phải tiền đã cầm về. Lãi tính theo ngày khách đặt đơn, còn tiền sàn về tài khoản sau vài ngày tới vài tuần. Nhập hàng chỉ trừ vốn của phần hàng đã bán, không trừ cả lô; vay, trả gốc vay, rút vốn không làm lãi tăng hay giảm. Tiền thật đang có xem ô Quỹ hôm nay.",
  "tam-tinh": "Tháng chưa hết: số còn thay đổi khi có thêm đơn, đơn hoàn và chi phí mới.",
  "pct-dt": "Mỗi dòng bằng bao nhiêu phần trăm doanh thu. Ví dụ quảng cáo 18,9% = cứ 100.000 ₫ doanh thu thì 18.900 ₫ là tiền quảng cáo.",
  "so-cung-ky": "So với cùng số ngày của tháng trước ({cungKy}) cho công bằng khi tháng này chưa hết. Màu xanh là tốt, màu đỏ là xấu (ví dụ chi phí tăng).",
  "so-thang-truoc": "So với cả tháng trước. Màu xanh là tốt, màu đỏ là xấu (ví dụ chi phí tăng).",
  "quy": "Tiền thật shop đang có theo sổ quỹ (tài khoản ngân hàng + tiền mặt). Không gồm tiền còn ở ví sàn, tiền gửi tiết kiệm và tiền ngân hàng giữ theo hợp đồng vay.",
  "quy-dau-thang": "Số quỹ lúc bắt đầu ngày 01 của tháng.",
  "quy-thu": "Tiền thật VÀO tài khoản trong tháng: tiền sàn về bank, khách trả tại shop, góp vốn, vay… Không phải doanh thu.\nTháng đang chạy: chỉ tính tới hôm nay — khoản ghi trước cho ngày sau nằm trong số cuối tháng dự kiến.",
  "quy-chi": "Tiền thật RA khỏi tài khoản trong tháng: chi phí trả ngay, trả thẻ, trả tiền hàng, trả nợ… Quảng cáo quẹt thẻ chỉ trừ quỹ khi trả thẻ.\nTháng đang chạy: chỉ tính tới hôm nay — khoản ghi trước cho ngày sau nằm trong số cuối tháng dự kiến.",
  "cuoi-thang-du-kien": "Quỹ hôm nay trừ các khoản đã ghi trước cho những ngày còn lại của tháng.",
  "quy-toi-thieu": "Mức tiền muốn luôn giữ lại. Lịch tiền báo khi quỹ dự kiến xuống dưới mức này.",
  "so-quy": "Sổ ghi mọi lần tiền thật vào/ra theo ngày, kèm số dư sau mỗi dòng — cộng lại ra đúng quỹ hôm nay.",
  "nguon-quy": "Ghi tay: khoản tự ghi (góp vốn, trả thẻ, trả tiền hàng…). Chi phí: khoản chi trả thẳng từ quỹ. TikTok về bank: tiền TikTok chuyển về tài khoản. Shopee rút ví: lần rút ví Shopee về tài khoản. Bán tại shop: khách trả tiền tại shop.",
  "du-kien-thu": "Tiền sàn sẽ trả (sau phí) cho các đơn đã giao trong tháng — ước tính, chưa chắc đã về tài khoản.",
  "tien-chi-that": "Tổng các khoản trong Sổ chi phí của tháng.",
  "dang-cho": "Tiền của các đơn chưa giao xong — sàn chưa tính trả.",
  "quyet-toan-tiktok": "Tiền TikTok chốt trả cho các đơn trong tháng, đã trừ phí. Tiền về bank theo đợt nên có thể lệch tháng.",
  "net-vi-shopee": "Tiền Shopee đã cộng vào ví shop trong tháng (đã trừ phí và hoàn), theo file ví đã nhập. Chỉ vào quỹ khi rút ví về bank.",
  "doi-soat": "So từng đơn: số app tính shop sẽ nhận với số sàn thật sự trả. Khớp = đúng từng đồng; Lệch = sàn trả khác.",
  "sau-tra-no": "Quỹ hôm nay − Nợ cần trả: tiền còn lại nếu hôm nay trả hết thẻ, tiền hàng nhà cung cấp và thấu chi. Chưa trừ vay trả dần theo kỳ.",
  "vay-theo-lich": "Tổng gốc còn nợ của các khoản vay trả dần theo kỳ. Trả theo lịch nên không tính vào Nợ cần trả.",
  "tiet-kiem-dang-gui": "Tiền đang gửi sổ tiết kiệm sinh lãi — đã trừ khỏi quỹ lúc gửi, về lại quỹ khi tất toán.",
  "du-no-goc": "Tiền gốc còn phải trả ngân hàng.",
  "ky-han": "Vay kỳ hạn: mỗi kỳ trả một phần gốc + lãi tính trên dư nợ còn lại.",
  "tra-goc-cuoi-ky": "Mỗi kỳ chỉ trả lãi cố định (kèm tiền gửi bắt buộc nếu có); gốc trả một lần ở kỳ cuối.",
  "thau-chi": "Ngân hàng cho tiêu quá số dư tài khoản tới hạn mức; lãi tính theo ngày trên số đang dùng.",
  "tien-gui-bat-buoc": "Tiền ngân hàng bắt gửi mỗi kỳ theo hợp đồng vay. Vẫn là tiền của shop, không sinh lãi, được cấn trừ vào gốc khi tất toán. Không phải chi phí.",
  "duyet-ky": "Bấm khi đã chuyển tiền cho ngân hàng: lãi vào Lãi/Lỗ (dòng Lãi vay), gốc trừ quỹ và giảm dư nợ.",
  "chot-han": "Ngày chốt: ngân hàng tổng hợp sao kê. Ngày hạn: hạn chót trả số tiền trên sao kê để khỏi bị tính lãi phạt.",
  "gan-nen-tang": "Quảng cáo của nền tảng này trả bằng thẻ: tự cộng vào dư nợ thẻ, không trừ quỹ ngay — quỹ giảm khi trả thẻ.",
  "no-ncc": "Tiền hàng đã nhận mà chưa trả hết cho nhà cung cấp, theo từng phiếu nhập.",
  "tuoi-no": "Số ngày từ ngày phiếu nhập tới hôm nay.",
  "tong-chi-phi": "Tổng các khoản ghi trong Sổ chi phí của tháng. Khác Chi phí vận hành ở Lãi/Lỗ vì quảng cáo ở đây chưa trừ tín dụng TikTok tặng, và phí sàn đơn hoàn/hủy không nằm trong sổ.",
  "nguon-cp": "Ads API: tự về mỗi đêm từ Meta/TikTok. Định kỳ: app tự ghi theo mẫu hằng tháng. Nhập tay: tự ghi. Kỳ vay: sinh ra khi duyệt kỳ trả nợ.",
  "kenh": "Kênh bán mà khoản chi thuộc về (Shopee, TikTok, bán tại shop). Dấu — là chi chung, không chia kênh.",
  "du-no-the-uoc-tinh": "Dư nợ ước tính = chi gắn thẻ − đã trả, cộng dồn từ lúc bắt đầu theo dõi thẻ. Thẻ chưa có sao kê nào làm mốc nên số có thể lệch ngân hàng — chốt sao kê để app tính lại từ đúng số ngân hàng.",
} as const;

export type KhoaTuDien = keyof typeof TU_DIEN_GOC;

export const TU_DIEN: Readonly<Record<KhoaTuDien, string>> = Object.freeze(TU_DIEN_GOC);

/**
 * Câu của một khoá, điền các chỗ trống `{ten}` bằng `thay`. Chỗ trống không có giá trị ⇒ bỏ cả cặp ngoặc
 * bao nó (nếu có) — câu vẫn đọc được thay vì lộ "{cungKy}" ra màn hình.
 */
export function dienTuDien(khoa: KhoaTuDien, thay: Record<string, string> = {}): string {
  return TU_DIEN[khoa]
    .replace(/ ?\(\{(\w+)\}\)/g, (khop, ten: string) => (ten in thay ? ` (${thay[ten]})` : ""))
    .replace(/\{(\w+)\}/g, (khop, ten: string) => (ten in thay ? thay[ten] : ""));
}

/** "?" của Nợ cần trả — số vay theo lịch tính động (Tổng quan + Vay & nợ dùng chung). */
export function cauNoCanTra(vayTheoLich: number): string {
  return `Nợ phải trả sớm: dư nợ thẻ tín dụng (ước tính) + còn nợ tiền hàng nhà cung cấp + dư nợ thấu chi. Chưa gồm vay theo lịch (${formatVnd(vayTheoLich)}) — trả dần theo kỳ, xem tab Vay & nợ.`;
}

export const CAU_DU_BAO_THAN_TRONG =
  "Dự báo thận trọng: chỉ tính khoản đã biết — kỳ trả nợ, chi phí định kỳ, phần sao kê thẻ còn phải trả, khoản đã ghi trước. Chưa tính tiền sàn sẽ về; tiền sổ tiết kiệm đáo hạn chỉ ghi để biết.";

/** "?" cạnh dòng Quảng cáo của Sổ chi phí: sổ ghi đủ chi tiêu, tín dụng TikTok tặng chỉ trừ ở Lãi/Lỗ. */
export function cauQuangCaoChuaTruTinDung(tinDung: number): string {
  return `Số ads tự về mỗi đêm từ Meta/TikTok, chưa trừ tín dụng TikTok tặng ${formatVnd(tinDung)} (đã trừ ở Lãi/Lỗ).`;
}

/** "?" của ô Chênh lệch dự kiến (khối Dự kiến tháng). */
export function cauChenhLechDuKien(vaoKhac: number, raKhac: number): string {
  return `= thu dự kiến + vào khác (${formatVnd(vaoKhac)}) − chi thật − ra khác (${formatVnd(raKhac)}) · theo đơn đã giao, chưa chắc đã về`;
}

/**
 * "?" của các chip dưới số Quỹ (bản mẫu `:1589-1592`) — khoản tiền của shop nằm NGOÀI quỹ, hoặc chỉ là dòng
 * tham khảo. Nhãn chip (kèm số) do component tự in; câu ở đây giải thích vì sao khoản đó không cộng vào quỹ.
 * `soTien` chỉ đổi câu thấu chi: dư nợ 0 ⇒ "hiện không dùng" (như bản mẫu).
 */
export type LoaiChipQuy = "tiet-kiem" | "tien-gui-vay" | "vi-tiktok" | "thau-chi";

export function cauChipQuy(loai: LoaiChipQuy, soTien: number): string {
  switch (loai) {
    case "tiet-kiem":
      return "đã trừ khỏi quỹ lúc gửi, không mất — về lại khi tất toán";
    case "tien-gui-vay":
      return "Ngân hàng giữ hộ theo hợp đồng vay; đã trừ khỏi quỹ lúc gửi, cấn trừ một lần khi tất toán khoản vay.";
    case "vi-tiktok":
      return "chưa rút về, không cộng vào quỹ";
    case "thau-chi":
      return `${soTien === 0 ? "Thấu chi hiện không dùng. " : ""}Dư nợ thấu chi chỉ là dòng tham khảo, không trừ khỏi quỹ.`;
  }
}

export const CAU_VI_ADS = "Tiền đã nạp ví nằm ngoài quỹ: quỹ giảm lúc nạp, chi phí vào Lãi/Lỗ theo ngày chạy.";

export const CAU_LAI_TIET_KIEM = "Lãi ghi trọn vào Lãi/Lỗ tháng tất toán; số dồn tới nay chỉ để biết.";

const CAU_HOA_DON_TIKTOK =
  "Phần TikTok Ads tính theo các lần TikTok trừ thẻ thật (hoá đơn, gồm VAT) — lệch ngân hàng ± khoảng 1 ngày hoá đơn.";

/**
 * "?" của dư nợ một thẻ: tách số thành phần neo (sao kê / dư nợ mở sổ gần nhất) + phát sinh sau ngày chốt
 * (`Y = duNo − kyGanNhat.soDu`, tức chi gắn thẻ − đã trả kể từ mốc). Thiếu mốc hoặc chưa tính được dư nợ
 * ⇒ câu chung `du-no-the-uoc-tinh`. Thẻ gắn TikTok Ads (`coHoaDonTiktok`) thêm câu hoá đơn.
 */
export function cauDuNoThe(the: TheKemTrangThai, coHoaDonTiktok: boolean): string {
  const ky = the.kyGanNhat;
  if (ky === null || the.duNo === null) return TU_DIEN["du-no-the-uoc-tinh"];
  const neo = ky.laNeoMoSo ? "dư nợ mở sổ" : "sao kê";
  const phatSinh = the.duNo - ky.soDu;
  const cau = `= ${neo} ${format(ky.ngayChot, "dd/MM")} ${formatVnd(ky.soDu)} + phát sinh sau ngày chốt ${formatVnd(phatSinh)} (chi gắn thẻ − đã trả).`;
  return coHoaDonTiktok ? `${cau} ${CAU_HOA_DON_TIKTOK}` : cau;
}

/**
 * Chữ cấm trên `/tai-chinh` (spec §6): "LN", "COGS", "GMV", "biên" — đổi lúc HIỂN THỊ cho chữ lấy từ nguồn
 * dùng chung (hint/note của `pnl-line-items.ts`, vốn còn phục vụ Báo cáo/Excel nên giữ nguyên nhãn cũ).
 * Thứ tự thay là hợp đồng: cụm dài trước ("LN gộp", "biên ròng") rồi mới tới từ đơn ("LN", "biên").
 */
const THAY_CHU_CAM: readonly [RegExp, string][] = [
  [/(?<!\p{L})LN gộp(?!\p{L})/gu, "Lợi nhuận gộp"],
  [/(?<!\p{L})LN ròng(?!\p{L})/gu, "Lợi nhuận ròng"],
  [/(?<!\p{L})LN(?!\p{L})/gu, "Lợi nhuận"],
  [/(?<!\p{L})COGS(?!\p{L})/gu, "giá vốn hàng bán"],
  [/(?<!\p{L})GMV(?!\p{L})/gu, "doanh số đặt hàng"],
  [/(?<!\p{L})Biên ròng(?!\p{L})/gu, "Tỉ lệ lợi nhuận ròng trên doanh thu"],
  [/(?<!\p{L})biên ròng(?!\p{L})/gu, "tỉ lệ lợi nhuận ròng trên doanh thu"],
  [/(?<!\p{L})Biên(?!\p{L})/gu, "Tỉ lệ"],
  [/(?<!\p{L})biên(?!\p{L})/gu, "tỉ lệ"],
];

export function thayChuCam(s: string): string {
  return THAY_CHU_CAM.reduce((kq, [mau, thay]) => kq.replace(mau, thay), s);
}
