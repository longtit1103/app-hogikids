/**
 * Cầu nối A5 phải: từ Σ lợi nhuận các kênh ra lợi nhuận ròng của shop (spec §3). Thuần: không Prisma/Next.
 *
 * Mọi số đến từ CÙNG một lần đọc (`docSoLieuKenh`) nên đẳng thức đóng từng đồng:
 *   t.netProfit = Σ_k b_k.netProfit − C + t.financialIncome,  C = Σ_k b_k.netProfit + t.financialIncome − t.netProfit
 * và C tách được trọn thành bốn dòng con:
 *   - Mặt bằng - cố định  = t.fixed     (lăng kính kênh không bao giờ phân bổ `fixed`)
 *   - Lãi vay             = t.interest  (cùng luật)
 *   - Không gắn kênh nào  = Σ Expense channelId trống, danh mục ∉ {purchase, fixed, interest} (gồm cả ads)
 *   - Điều chỉnh tín dụng = Σ_k b_k.adsTinDungTang − t.adsTinDungTang: cả shop kẹp tín dụng TikTok theo chi tiêu
 *     TikTok MỌI kênh (cả dòng không gắn kênh), lăng kính kênh chỉ theo chi tiêu của chính kênh đó.
 * Phần dư "Chênh lệch chưa giải thích" PHẢI = 0. ≠ 0 nghĩa là luật phân bổ kênh trong `calcPnlCore` đã đổi mà ở đây
 * chưa theo ⇒ vẫn trả về (dòng đỏ trên giao diện) + `console.error`, không giấu.
 */
import type {
  CauNoiLoiNhuanRong,
  DongChiPhiChung,
  DongTienTheoNhan,
  ThongTinKenh,
} from "@/lib/kenh/kieu-du-lieu-kenh";
import type { PnlBreakdown } from "@/lib/reports/pnl";

export type DauVaoCauNoi = {
  /** Cả shop, kỳ tính. */
  t: PnlBreakdown;
  /** `t0.netProfit` kỳ so sánh. */
  loiNhuanRongTruoc: number;
  /** MỌI kênh có phát sinh kỳ tính (kể cả đã tắt), cùng lần đọc với `t`. */
  kenh: readonly { thongTin: ThongTinKenh; b: PnlBreakdown }[];
  /** Chi phí không gắn kênh theo danh mục, cùng lần đọc với `t`. */
  chiPhiKhongGanKenh: readonly DongTienTheoNhan[];
};

const tong = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);

export function cauNoiLoiNhuanRong(dv: DauVaoCauNoi): CauNoiLoiNhuanRong {
  const { t } = dv;
  const tongLoiNhuanCacKenh = tong(dv.kenh.map((k) => k.b.netProfit));
  const chiPhiChung = tongLoiNhuanCacKenh + t.financialIncome - t.netProfit;

  const con = dv.chiPhiKhongGanKenh.map((d) => ({ nhan: d.nhan, soTien: d.soTien }));
  const dong: DongChiPhiChung[] = [
    { khoa: "co-dinh", nhan: "Mặt bằng - cố định", soTien: t.fixed, con: [] },
    { khoa: "lai-vay", nhan: "Lãi vay", soTien: t.interest, con: [] },
    { khoa: "khong-gan-kenh", nhan: "Chi phí không gắn kênh nào", soTien: tong(con.map((c) => c.soTien)), con },
  ];
  const dieuChinhTinDung = tong(dv.kenh.map((k) => k.b.adsTinDungTang)) - t.adsTinDungTang;
  if (dieuChinhTinDung !== 0) {
    dong.push({ khoa: "dieu-chinh-tin-dung", nhan: "Điều chỉnh tín dụng TikTok", soTien: dieuChinhTinDung, con: [] });
  }

  const chenhLechChuaGiaiThich = chiPhiChung - tong(dong.map((d) => d.soTien));
  if (chenhLechChuaGiaiThich !== 0) {
    console.error(
      `[kenh] cầu nối lợi nhuận ròng lệch ${chenhLechChuaGiaiThich} đ — chi phí chung ${chiPhiChung} ≠ Σ dòng con; ` +
        "luật phân bổ kênh của Lãi/Lỗ có thể đã đổi"
    );
  }

  return {
    kenh: dv.kenh.map((k) => ({
      id: k.thongTin.id,
      ten: k.thongTin.ten,
      mau: k.thongTin.mau,
      daTat: !k.thongTin.dangBat,
      loiNhuan: k.b.netProfit,
    })),
    tongLoiNhuanCacKenh,
    chiPhiChung,
    dongChiPhiChung: dong,
    chenhLechChuaGiaiThich,
    thuNhapTaiChinh: t.financialIncome,
    loiNhuanRong: t.netProfit,
    loiNhuanRongTruoc: dv.loiNhuanRongTruoc,
  };
}
