/**
 * Chi phí HƯ CẤU cho bản xem thử trang Kênh — quảng cáo + chi phí khác gắn kênh tính theo TỈ LỆ doanh thu
 * thật của các đơn vừa sinh (để tỉ lệ "mỗi 100 đ" bám bản mẫu), cộng chi phí chung của cả shop (mặt bằng,
 * lãi vay, khoản không gắn kênh, nhập hàng), tín dụng TikTok tặng và thu nhập tài chính.
 */
import type { Prisma } from "../../src/generated/prisma/client";
import { isoNgay, lamTronNghin, ngayVn } from "../seed-preview-tai-chinh/ngay-xem-thu";

import type { DoanNgay, DonKenhSinh } from "./sinh-don-kenh-xem-thu";
import { CHI_PHI_CHUNG, TIN_DUNG_TIKTOK, TRONG_SO_NGAY, type ThamSoKenhKy } from "./tham-so-kenh-xem-thu";

const TEN_CHI_PHI_KHAC = { shipping: "Phí ship chiều hoàn / giao bù", packaging: "Hộp, túi đóng gói", return_bom: "Phí hoàn đơn bom" } as const;

type ChiPhiGhi = Prisma.ExpenseCreateManyInput;

/** Chia `tong` theo trọng số ngày của bản mẫu, tròn nghìn, ngày cuối nhận phần dư ⇒ Σ đúng từng đồng. */
export function chiaTheoNgay(tong: number, ngay: readonly number[]): number[] {
  if (ngay.length === 0) return [];
  const w = ngay.map((n) => TRONG_SO_NGAY[(n - 1) % TRONG_SO_NGAY.length]);
  const sw = w.reduce((s, x) => s + x, 0);
  const phan = w.map((x) => lamTronNghin((tong * x) / sw));
  phan[phan.length - 1] = tong - phan.slice(0, -1).reduce((s, x) => s + x, 0);
  return phan;
}

/** Doanh thu (= itemsTotal − voucher, đơn hợp lệ) của một tập đơn. */
export const doanhThuCua = (ds: readonly DonKenhSinh[]) =>
  ds.filter((o) => o.status !== "RETURNED" && o.status !== "CANCELLED").reduce((s, o) => s + o.itemsTotal - o.discount, 0);

const cacNgay = (d: DoanNgay) => Array.from({ length: d.denNgay - d.tuNgay + 1 }, (_, i) => d.tuNgay + i);

/** Quảng cáo + chi phí khác gắn MỘT kênh trong một đoạn. Trả cả chi tiêu TikTok theo ngày (để kẹp tín dụng). */
export function chiPhiKenhTrongDoan(
  now: Date,
  kenh: string,
  doan: DoanNgay,
  ts: ThamSoKenhKy,
  don: readonly DonKenhSinh[]
): { chiPhi: ChiPhiGhi[]; adsTiktokTheoNgay: Map<number, number> } {
  const dt = doanhThuCua(don);
  const ngay = cacNgay(doan);
  const chiPhi: ChiPhiGhi[] = [];
  const adsTiktokTheoNgay = new Map<number, number>();
  const ngayLuc = (n: number) => ngayVn(now, { lech: doan.lech, ngay: n });

  const ads = lamTronNghin(dt * ts.tiLeQuangCao);
  if (ads > 0 && kenh === "tiktok") {
    chiaTheoNgay(ads, ngay).forEach((tien, i) => {
      if (tien <= 0) return;
      const iso = isoNgay(now, { lech: doan.lech, ngay: ngay[i] });
      adsTiktokTheoNgay.set(ngay[i], tien);
      chiPhi.push({
        date: ngayLuc(ngay[i]),
        categoryId: "ads",
        adsSource: "TIKTOK_ADS",
        channelId: "tiktok",
        amount: tien,
        source: "ADS_API",
        refId: `TIKTOK_ADS:${iso}:xem-thu-kenh`,
        description: `TikTok Ads ngày ${iso.slice(8, 10)}/${iso.slice(5, 7)} (gồm VAT)`,
      });
    });
  } else if (ads > 0) {
    // Shopee Ads: chủ shop nạp tay vài lần mỗi kỳ.
    const ngayNap = ngay.filter((_, i) => i % 3 === 0);
    chiaTheoNgay(ads, ngayNap).forEach((tien, i) =>
      chiPhi.push({ date: ngayLuc(ngayNap[i]), categoryId: "ads", adsSource: "SHOPEE_ADS", channelId: kenh, amount: tien, source: "MANUAL", description: "Nạp Shopee Ads" })
    );
  }

  // Chi phí khác gắn kênh: hai lần ghi mỗi danh mục (đầu + giữa đoạn).
  for (const [danhMuc, tiLe] of Object.entries(ts.chiPhiKhac)) {
    const tien = lamTronNghin(dt * (tiLe as number));
    if (tien <= 0) continue;
    const ngayGhi = [...new Set([ngay[0], ngay[Math.floor(ngay.length / 2)]])];
    chiaTheoNgay(tien, ngayGhi).forEach((t, i) =>
      chiPhi.push({
        date: ngayLuc(ngayGhi[i]),
        categoryId: danhMuc,
        channelId: kenh,
        amount: t,
        source: "MANUAL",
        description: TEN_CHI_PHI_KHAC[danhMuc as keyof typeof TEN_CHI_PHI_KHAC],
      })
    );
  }
  return { chiPhi, adsTiktokTheoNgay };
}

/** Quảng cáo Facebook (Meta, gắn kênh `facebook`) mỗi ngày của đoạn — kênh chỉ có chi phí. */
export function quangCaoFacebook(now: Date, doan: DoanNgay, moiNgay: number): ChiPhiGhi[] {
  return cacNgay(doan).map((n) => {
    const iso = isoNgay(now, { lech: doan.lech, ngay: n });
    return {
      date: ngayVn(now, { lech: doan.lech, ngay: n }),
      categoryId: "ads",
      adsSource: "META",
      channelId: "facebook",
      amount: moiNgay,
      source: "ADS_API" as const,
      refId: `META:${iso}:xem-thu-kenh`,
      description: `Meta Ads ngày ${iso.slice(8, 10)}/${iso.slice(5, 7)}`,
    };
  });
}

/** Tín dụng TikTok tặng của kỳ này — chỉ các ngày đã qua, mỗi ngày ≤ chi tiêu TikTok ngày đó. */
export function tinDungTiktok(now: Date, homNay: number, adsTiktok: Map<number, number>): Prisma.TiktokAdsTinDungCreateManyInput[] {
  const ngay = TIN_DUNG_TIKTOK.ngay.filter((n) => n <= homNay && (adsTiktok.get(n) ?? 0) > 0);
  if (ngay.length === 0) return [];
  const moiNgay = lamTronNghin(TIN_DUNG_TIKTOK.tong / TIN_DUNG_TIKTOK.ngay.length);
  return ngay.map((n) => {
    const chiTieu = adsTiktok.get(n) as number;
    const grantGomVat = Math.min(moiNgay, chiTieu);
    const grantExVat = Math.round(grantGomVat / 1.1);
    const amountExVat = Math.round(chiTieu / 1.1);
    return {
      advertiserId: "XK-ADV",
      bcId: "XK-BC",
      ngay: ngayVn(now, { lech: 0, ngay: n }),
      grantExVat,
      cashExVat: amountExVat - grantExVat,
      amountExVat,
      grantGomVat,
    };
  });
}

/** Chi phí chung của cả shop cho tháng `lech` (0 = kỳ này, −1 = cùng kỳ tháng trước), ngày kẹp ≤ `homNay`. */
export function chiPhiChung(now: Date, lech: 0 | -1, homNay: number): ChiPhiGhi[] {
  const c = CHI_PHI_CHUNG;
  const ngay = (n: number) => ngayVn(now, { lech, ngay: Math.min(n, homNay) });
  const ky = lech === 0 ? "nay" : "truoc";
  const ra: ChiPhiGhi[] = [
    { date: ngay(c.matBang.ngay), categoryId: "fixed", amount: c.matBang.tien, source: "MANUAL", description: c.matBang.moTa },
    { date: ngay(c.laiVay.ngay), categoryId: "interest", amount: c.laiVay[ky], source: "MANUAL", description: c.laiVay.moTa },
    { date: ngay(c.nhapHang.ngay), categoryId: "purchase", amount: c.nhapHang.tien, source: "MANUAL", description: c.nhapHang.moTa },
    ...c.khongGanKenh[ky].map((x) => ({
      date: ngay(x.ngay),
      categoryId: x.danhMuc,
      amount: x.tien,
      source: "MANUAL" as const,
      description: x.moTa,
    })),
  ];
  return ra;
}

/** Thu nhập tài chính (lãi tiết kiệm) — chỉ kỳ này. */
export function thuNhapTaiChinh(now: Date, homNay: number): Prisma.ThuNhapCreateManyInput {
  const t = CHI_PHI_CHUNG.thuNhapTaiChinh;
  return {
    date: ngayVn(now, { lech: 0, ngay: Math.min(t.ngay, homNay) }),
    kind: "LAI_TIET_KIEM",
    amount: t.nay,
    description: t.moTa,
    refId: "XEM-THU-KENH:lai-tiet-kiem",
  };
}
