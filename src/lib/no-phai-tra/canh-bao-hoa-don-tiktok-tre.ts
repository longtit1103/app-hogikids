import type { Prisma } from "@/generated/prisma/client";
import { docNguCanhLoc } from "@/lib/no-phai-tra/doc-ngu-canh-loc";
import { dauNgayVn, type DbDocThe } from "@/lib/no-phai-tra/du-no-the";
import { mocCatNenTang, theCuaNenTang, type NguCanhLoc } from "@/lib/no-phai-tra/the-cua-dong-chi";
import { prisma } from "@/lib/prisma";
import { khoaNgayVn } from "@/lib/so-quy/dong-chay-so-quy";

/**
 * Cảnh báo ĐỘ TƯƠI của nguồn nợ thẻ TikTok: từ khi TIKTOK_ADS gắn thẻ, dư nợ thẻ phần TikTok đọc HOÁ ĐƠN thật
 * (`TiktokAdsHoaDon`), không đọc `Expense` ads. Hoá đơn ngừng về (BC mất quyền finance, n8n bỏ qua BC, lượt dựng
 * Silver hoá đơn chưa chạy sau deploy, mapping trôi…) thì dư nợ ước tính đứng yên — THẤP hơn ngân hàng — mà chi
 * tiêu ads vẫn về đều. Hàm này bắt đúng ca đó để khối Thẻ tín dụng nói ra, thay vì để ô "Sau khi trả hết nợ" phồng
 * lên trong im lặng. THUẦN ĐỌC.
 *
 * Luật: nền tảng TIKTOK_ADS đang gắn thẻ (sau M) VÀ có `Expense` ads TikTok (`cardId` null, > 0) ngày D ≥ max(M, mốc
 * gắn) trong 3 ngày trước hôm nay VÀ không có hoá đơn trừ thẻ nào (`BILL_PAYMENT`/`ADD_BALANCE`, CASH, POSITIVE)
 * `createTime` ≥ D − 2 ngày ⇒ cảnh báo, kèm mốc D − 2. D = ngày chi tiêu MUỘN NHẤT (điều kiện chặt nhất: hoá đơn
 * ≥ D_max − 2 thì cũng ≥ D − 2 với mọi D sớm hơn). Lề 2 ngày phủ độ trễ API hoá đơn 6–11h + lượt kéo đêm.
 *
 * Chặn báo động giả: phần chi tiêu TikTok PHẢI TRẢ BẰNG TIỀN từ D − 2 tới D (= Σ `Expense` − Σ tín dụng tặng
 * `TiktokAdsTinDung.grantGomVat` cùng khoảng) phải ≥ ngưỡng `nguongChiTraTienTuHoaDon` (suy từ hoá đơn trừ thẻ thật
 * gần nhất, sàn 300.000đ). Tín dụng tặng trả trọn chi tiêu vài ngày thì không có hoá đơn trừ thẻ là ĐÚNG — so cả
 * `Expense` gộp là báo giả.
 */

const SO_NGAY_GAN_NHAT = 3;
const LE_TRE_HOA_DON_NGAY = 2;

/**
 * SÀN ngưỡng phần chi tiêu trả bằng tiền (gồm VAT) trong 3 ngày [D − 2, D] mà KHÔNG có hoá đơn trừ thẻ thì mới đáng
 * báo. TikTok chỉ xuất hoá đơn khi số nợ ads chạm NGƯỠNG THANH TOÁN của tài khoản (lúc viết: dưới 150.000đ một lần)
 * ⇒ chi dưới ngưỡng chưa có hoá đơn là bình thường. 300.000đ ≈ 2 lần ngưỡng đó: chắc chắn đã phải có ít nhất một lần
 * trừ. Dùng khi chưa có hoá đơn nào, hoặc hoá đơn gần đây nhỏ hơn mức đó.
 */
const SAN_NGUONG_CHI_TRA_TIEN = 300_000;
/** Số hoá đơn trừ thẻ gần nhất lấy làm mẫu đo ngưỡng thanh toán hiện hành. */
const SO_HOA_DON_MAU_NGUONG = 20;
const MOT_NGAY_MS = 24 * 3600 * 1000;

/**
 * Ngưỡng chi trả tiền phải có hoá đơn = max(sàn 300.000đ, 2 × TRUNG VỊ số tiền các hoá đơn `BILL_PAYMENT` gần nhất).
 *
 * Vì sao suy từ dữ liệu: TikTok NÂNG ngưỡng thanh toán theo lịch sử tài khoản (500k, 1tr…) — hằng cố định thì từ hôm
 * đó cảnh báo báo giả đều đặn (chi 700k/3 ngày chưa chạm 2 lần ngưỡng mới vẫn bị coi là "phải có bill"). Mỗi bill
 * ngưỡng mang số tiền ≈ ngưỡng đang áp ⇒ đo lại từ chính Silver hoá đơn, không cần chủ shop khai thêm gì.
 * Vì sao TRUNG VỊ, không phải max/trung bình: cùng loại `BILL_PAYMENT` có bill lệch xa ngưỡng — bill gộp nợ dồn
 * (tới vài triệu) hay bill lẻ chốt cuối kỳ (vài nghìn). Max để một bill gộp nâng ngưỡng lên vài triệu ⇒
 * che mất lần hoá đơn ngừng về thật; trung bình bị cả hai kéo lệch. Trung vị 20 bill gần nhất bám ngưỡng hiện hành
 * và tự đổi theo sau khoảng 10 bill khi TikTok nâng ngưỡng (trong lúc chuyển có thể báo giả vài ngày — chấp nhận).
 * Mẫu chỉ là bill NGƯỠNG: không `ADD_BALANCE` (nạp tay, số tuỳ ý), không `CREDIT` (tín dụng tặng), không `NEGATIVE`.
 */
export function nguongChiTraTienTuHoaDon(soTienHoaDon: readonly number[]): number {
  if (soTienHoaDon.length === 0) return SAN_NGUONG_CHI_TRA_TIEN;
  const xep = [...soTienHoaDon].sort((a, b) => a - b);
  const giua = Math.floor(xep.length / 2);
  const trungVi = xep.length % 2 === 1 ? xep[giua] : Math.round((xep[giua - 1] + xep[giua]) / 2);
  return Math.max(SAN_NGUONG_CHI_TRA_TIEN, 2 * trungVi);
}

export type CanhBaoHoaDonTiktok = {
  /** Khoá ngày VN `yyyy-MM-dd` — mốc từ đó lẽ ra phải có hoá đơn TikTok trừ thẻ. */
  tuNgay: string;
};

/** Client đọc được bảng nợ thẻ + Silver tín dụng tặng (để trừ phần tín dụng khỏi chi tiêu). */
type DbCanhBao = DbDocThe & Pick<Prisma.TransactionClient, "tiktokAdsTinDung">;

export async function docCanhBaoHoaDonTiktok(
  bayGio: Date = new Date(),
  db: DbCanhBao = prisma,
  ctx?: NguCanhLoc
): Promise<CanhBaoHoaDonTiktok | null> {
  const c = ctx ?? (await docNguCanhLoc(db));
  // Nền tảng đang gắn thẻ ngay lúc này (M null ⇒ null luôn) — không gắn thì nợ thẻ không đọc hoá đơn TikTok.
  if (theCuaNenTang(c, "TIKTOK_ADS", bayGio) === null) return null;
  const mocGan = mocCatNenTang(c, "TIKTOK_ADS");
  if (mocGan === null) return null;

  const dauHomNay = dauNgayVn(bayGio);
  const tuCuaSo = new Date(dauHomNay.getTime() - SO_NGAY_GAN_NHAT * MOT_NGAY_MS);
  const tu = tuCuaSo > mocGan ? tuCuaSo : mocGan;
  // KHÔNG xét hôm nay: chi tiêu hôm nay về trong ngày, còn hoá đơn và tín dụng tặng của nó tới lượt đêm mới có.
  const truoc = dauHomNay;
  const dieuKienAds = { categoryId: "ads", adsSource: "TIKTOK_ADS", cardId: null, amount: { gt: 0 } } as const;

  const muonNhat = await db.expense.findFirst({
    where: { ...dieuKienAds, date: { gte: tu, lt: truoc } },
    orderBy: { date: "desc" },
    select: { date: true },
  });
  if (muonNhat === null) return null;

  const tuHoaDon = new Date(dauNgayVn(muonNhat.date).getTime() - LE_TRE_HOA_DON_NGAY * MOT_NGAY_MS);
  const tuChi = tuHoaDon > mocGan ? tuHoaDon : mocGan;
  const [tongChi, tinDung, hoaDon] = await Promise.all([
    db.expense.aggregate({
      where: { ...dieuKienAds, date: { gte: tuChi, lt: truoc } },
      _sum: { amount: true },
    }),
    // Cùng khoảng ngày, cùng neo 00:00 VN với `Expense.date` của dòng ads (`TiktokAdsTinDung.ngay`).
    db.tiktokAdsTinDung.aggregate({
      where: { ngay: { gte: tuChi, lt: truoc } },
      _sum: { grantGomVat: true },
    }),
    db.tiktokAdsHoaDon.findFirst({
      where: {
        createTime: { gte: tuHoaDon },
        transactionType: { in: ["BILL_PAYMENT", "ADD_BALANCE"] },
        billingType: "CASH",
        amountType: "POSITIVE",
      },
      select: { createTime: true },
    }),
  ]);
  if (hoaDon !== null) return null;
  const chiTraTien = (tongChi._sum.amount ?? 0) - (tinDung._sum.grantGomVat ?? 0);
  // Dưới SÀN thì ngưỡng đo được (luôn ≥ sàn) cũng không vượt ⇒ khỏi đọc mẫu hoá đơn.
  if (chiTraTien < SAN_NGUONG_CHI_TRA_TIEN) return null;
  const mau = await db.tiktokAdsHoaDon.findMany({
    where: { transactionType: "BILL_PAYMENT", billingType: "CASH", amountType: "POSITIVE", createTime: { lt: truoc } },
    orderBy: { createTime: "desc" },
    take: SO_HOA_DON_MAU_NGUONG,
    select: { amount: true },
  });
  if (chiTraTien < nguongChiTraTienTuHoaDon(mau.map((h) => h.amount))) return null;
  return { tuNgay: khoaNgayVn(tuHoaDon) };
}
