/**
 * Phép so bản chốt số dư ↔ sổ quỹ và câu diễn giải chênh lệch — THUẦN (không Prisma): form chốt số dư là client
 * component nên chỉ được import từ đây; `doi-chieu-so-du-chot.ts` (đọc DB) re-export lại cho phía server.
 * Hợp đồng chênh lệch + lý do KHÔNG cộng dư nợ thấu chi: xem đầu `doi-chieu-so-du-chot.ts`.
 */
import { formatVnd } from "@/lib/format";
import { CAU_TRU_NHAM_THAU_CHI, laTruNhamThauChi } from "@/lib/so-quy/canh-bao-tru-nham-thau-chi";
import {
  CAU_VI_ADS_TRA_TRUOC,
  NGU_CANH_CHOT_CU,
  type NguCanhChot,
} from "@/lib/so-quy/ngu-canh-chot-no-phai-tra";

/**
 * Hai số chủ shop gõ. `soDuBank` = số dư thật trên tài khoản thanh toán — được phép ÂM (tài khoản có thể
 * âm thật), `tienMat` thì không (CHECK trong DB).
 */
export type BanChot = { soDuBank: number; tienMat: number };

export type KhoanCauTruc = {
  /** Σ dư nợ thấu chi còn hiệu lực — CHỈ để hiển thị / vân tay, KHÔNG vào chênh lệch (xem đầu `doi-chieu-so-du-chot.ts`). */
  duNoThauChi: number;
  /** Σ tiền đang gửi (sổ tiết kiệm sinh lãi + tiền gửi bắt buộc) — đã trừ khỏi quỹ, KHÔNG được cộng vào số dư. */
  tienDangGui: number;
};

export const CAU_TRUC_RONG: KhoanCauTruc = { duNoThauChi: 0, tienDangGui: 0 };

/**
 * `chenhLech = (bank + tiền mặt) − cuoiKy` — số ĐỂ KẾT LUẬN, KHÔNG cộng dư nợ thấu chi. Quy ước dấu:
 * DƯƠNG là tiền thật NHIỀU HƠN sổ (thu chưa ghi / chi ghi thừa); ÂM là sổ nhiều hơn tiền thật (chi chưa
 * ghi / thu ghi thừa). Thẻ phải in CHỮ theo quy ước này, không chỉ in số.
 */
export function tinhChenhLechChot(chot: BanChot, cuoiKy: number): { soChot: number; chenhLech: number } {
  const soChot = chot.soDuBank + chot.tienMat;
  return { soChot, chenhLech: soChot - cuoiKy };
}

export type CauChenhLech = {
  nhan: string;
  giaiThich: string;
  tone: "khop" | "duong" | "am";
};

/**
 * Câu diễn giải chênh lệch. Mỗi nhánh chỉ ĐÚNG hướng đi tìm; nhánh dương còn phải
 * loại trừ ca "cộng nhầm tiền đang gửi" trước khi kết luận sai sổ — đây là lỗi thật dễ mắc nhất.
 */
/**
 * Sổ quỹ đã trừ ads chạy bằng thẻ tín dụng ngay ngày chạy, còn tiền chỉ rời ngân hàng lúc trả sao kê ⇒
 * số dư đem so phải TRỪ dư nợ thẻ chưa thanh toán. Đứng ĐẦU danh sách nguyên nhân "tiền thật nhiều hơn
 * sổ" vì đây là nguyên nhân THƯỜNG TRỰC (có mặt mọi tháng còn nợ thẻ), không phải sai sót.
 */
export const CAU_NO_THE_TIN_DUNG =
  "Kiểm trước: quảng cáo trả bằng thẻ tín dụng đã trừ vào sổ ngay ngày chạy — dư nợ thẻ CHƯA thanh toán phải trừ khỏi số dư ngân hàng khi chốt.";

export function cauChenhLech(
  chenhLech: number,
  cauTruc: KhoanCauTruc = CAU_TRUC_RONG,
  nguCanh: NguCanhChot = NGU_CANH_CHOT_CU
): CauChenhLech {
  const { tienDangGui } = cauTruc;
  if (chenhLech === 0) {
    return { nhan: "Khớp sổ", giaiThich: "Tiền thật bằng đúng số cuối kỳ của sổ quỹ.", tone: "khop" };
  }
  if (chenhLech > 0) {
    const nhan = `Tiền thật NHIỀU HƠN sổ ${formatVnd(chenhLech)}`;
    if (tienDangGui > 0 && chenhLech === tienDangGui) {
      return {
        nhan,
        giaiThich: `Đúng bằng ${formatVnd(tienDangGui)} đang gửi tiết kiệm / tiền gửi bắt buộc — bạn đã cộng số đó vào số dư ngân hàng. Trừ ra là khớp, KHÔNG phải sai sổ.`,
        tone: "duong",
      };
    }
    return {
      nhan,
      giaiThich:
        "Có khoản thu chưa ghi vào sổ, hoặc khoản chi ghi thừa / ghi trùng." +
        // Quảng cáo trả bằng THẺ TÍN DỤNG (chủ shop chốt 24/09): sổ trừ chi phí ads ngay ngày chạy, còn tiền
        // chỉ rời ngân hàng lúc thanh toán sao kê ⇒ chưa trả thẻ thì tiền thật "thừa" đúng bằng dư nợ thẻ.
        // SAU mốc bật nợ phải trả thì không còn đúng: nợ thẻ nằm ngoài quỹ, sổ chỉ trừ khi trả thẻ thật.
        (nguCanh.sauBatNoPhaiTra ? "" : ` ${CAU_NO_THE_TIN_DUNG}`) +
        (tienDangGui > 0
          ? ` Kiểm trước: số dư bạn gõ có cộng nhầm ${formatVnd(tienDangGui)} đang gửi tiết kiệm / tiền gửi bắt buộc không.`
          : ""),
      tone: "duong",
    };
  }
  const nhanAm = `Sổ NHIỀU HƠN tiền thật ${formatVnd(-chenhLech)}`;
  if (laTruNhamThauChi(chenhLech, cauTruc.duNoThauChi)) {
    return { nhan: nhanAm, giaiThich: CAU_TRU_NHAM_THAU_CHI, tone: "am" };
  }
  return {
    nhan: nhanAm,
    giaiThich:
      "Có khoản chi chưa ghi vào sổ, hoặc khoản thu ghi thừa / ghi trùng." +
      (nguCanh.coHoSoViAds ? ` ${CAU_VI_ADS_TRA_TRUOC}` : ""),
    tone: "am",
  };
}
