/**
 * Hồ sơ nghĩa vụ + tiết kiệm HƯ CẤU (§11.7–§11.10): 2 khoản vay + thấu chi, 2 thẻ tín dụng (kỳ sao kê,
 * gắn nền tảng, hoá đơn TikTok), ví ads trả trước nạp bằng thẻ, phiếu nhập nợ, 2 sổ tiết kiệm. Mọi dòng
 * tiền ĐI KÈM các hồ sơ này (trả gốc, tiền gửi, trả thẻ, trả NCC, gửi/tất toán sổ) ghi ở đây luôn để hồ sơ
 * và dòng tiền không lệch nhau; chi phí lãi vay trả về cho bộ sinh chi phí.
 */
import type { PrismaClient } from "../../src/generated/prisma/client";
import { refLaiKy } from "../../src/lib/so-quy/cap-lai-nhap-goc";
import { REF_LAI_PREFIX } from "../../src/lib/actions/so-tiet-kiem-chung";

import type { NgayTuongDoi } from "./bo-so-xem-thu";
import { MOC_M } from "./bo-so-xem-thu";
import { ngayVn, nhanNgay } from "./ngay-xem-thu";

/** Một dòng lãi kỳ vay đã duyệt — bộ sinh chi phí ghi thành `Expense` danh mục `interest`. */
export type LaiKyVay = { ngay: NgayTuongDoi; tien: number; moTa: string; refId: string };

const MOT_NGAY = 86_400_000;
const soNgayGiua = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / MOT_NGAY);
const dinhDangNgay = (d: Date) =>
  new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(d);

export async function ghiKhoanVay(db: PrismaClient, now: Date): Promise<LaiKyVay[]> {
  const lai: LaiKyVay[] = [];
  // Danh sách khoản vay xếp `createdAt` mới trước ⇒ đặt tay để thứ tự giống bản mẫu: VPBank, BIDV, Thấu chi.
  const taoLuc = (phutTruoc: number) => new Date(now.getTime() - phutTruoc * 60_000);

  // 1) Vay kỳ hạn VPBank — mang sang (giải ngân trước ngày mở sổ): 160tr / 32 kỳ, ngày 15, đã trả 8 kỳ.
  const vp = await db.loan.create({
    data: {
      name: "Vay VPBank mở rộng kho",
      lender: "VPBank",
      kind: "TERM",
      duNoMoSo: 160_000_000,
      startDate: ngayVn(now, { lech: -9, ngay: 15 }),
      firstDueDate: ngayVn(now, { lech: -8, ngay: 15 }),
      termMonths: 32,
      annualRateBp: 1100,
      lastDueHandled: ngayVn(now, { lech: -1, ngay: 15 }),
      createdAt: taoLuc(1),
    },
  });
  for (let k = 1; k <= 8; k++) {
    const truoc = ngayVn(now, { lech: -9 + k - 1, ngay: 15 });
    const ngay: NgayTuongDoi = { lech: -9 + k, ngay: 15 };
    const den = ngayVn(now, ngay);
    const duNo = 160_000_000 - 5_000_000 * (k - 1);
    const tien = Math.round((duNo * 1100 * soNgayGiua(truoc, den)) / (10_000 * 365));
    lai.push({ ngay, tien, moTa: `Lãi vay ${vp.name} — kỳ ${dinhDangNgay(den)}`, refId: refLaiKy(vp.id, den) });
    await db.cashMovement.create({
      data: { date: den, kind: "LOAN_REPAY", amount: 5_000_000, loanId: vp.id, description: `Trả gốc ${vp.name} — kỳ ${dinhDangNgay(den)}` },
    });
  }

  // 2) Vay BIDV trả gốc cuối kỳ — giải ngân SAU ngày mở sổ ⇒ một dòng LOAN_IN đúng ngày bắt đầu.
  const bidvBatDau = ngayVn(now, { lech: -6, ngay: 5 });
  const bidv = await db.loan.create({
    data: {
      name: "Vay BIDV trả gốc cuối kỳ",
      lender: "BIDV",
      kind: "BULLET",
      startDate: bidvBatDau,
      firstDueDate: ngayVn(now, { lech: -5, ngay: 5 }),
      termMonths: 12,
      annualRateBp: 975,
      laiCoDinhMoiKy: 650_000,
      tienGuiBatBuocMoiKy: 1_000_000,
      lastDueHandled: ngayVn(now, { lech: 0, ngay: 5 }),
      createdAt: taoLuc(2),
    },
  });
  await db.cashMovement.create({
    data: { date: bidvBatDau, kind: "LOAN_IN", amount: 80_000_000, loanId: bidv.id, description: `Giải ngân ${bidv.name}` },
  });
  for (let k = 1; k <= 6; k++) {
    const ngay: NgayTuongDoi = { lech: -6 + k, ngay: 5 };
    const den = ngayVn(now, ngay);
    lai.push({ ngay, tien: 650_000, moTa: `Lãi vay ${bidv.name} — kỳ ${dinhDangNgay(den)}`, refId: refLaiKy(bidv.id, den) });
    await db.cashMovement.create({
      data: { date: den, kind: "DEPOSIT_OUT", amount: 1_000_000, loanId: bidv.id, description: `Gửi tiết kiệm bắt buộc ${bidv.name} — kỳ ${dinhDangNgay(den)}` },
    });
  }

  // 3) Thấu chi Techcombank — đang không dùng (dư nợ 0).
  await db.loan.create({
    data: {
      name: "Thấu chi Techcombank",
      lender: "Techcombank",
      kind: "OVERDRAFT",
      startDate: ngayVn(now, { lech: -4, ngay: 1 }),
      annualRateBp: 1300,
      createdAt: taoLuc(3),
    },
  });
  return lai;
}

/** Các hoá đơn TikTok trừ thẻ Techcom (gồm VAT): kỳ 20 tháng −2 = 3,12tr · kỳ 20 tháng −1 = 15,92tr · sau đó 14,6tr. */
const HOA_DON_TIKTOK: readonly { ngay: NgayTuongDoi; tien: number }[] = [
  { ngay: { lech: -2, ngay: 17 }, tien: 1_500_000 },
  { ngay: { lech: -2, ngay: 19 }, tien: 1_620_000 },
  ...[23, 26, 29].map((ngay) => ({ ngay: { lech: -2, ngay }, tien: 1_592_000 })),
  ...[1, 4, 7, 10, 13, 16, 19].map((ngay) => ({ ngay: { lech: -1, ngay }, tien: 1_592_000 })),
  ...[22, 25, 28].map((ngay) => ({ ngay: { lech: -1, ngay }, tien: 1_825_000 })),
  ...[1, 4, 7, 9, 11].map((ngay) => ({ ngay: { lech: 0, ngay }, tien: 1_825_000 })),
];

export type TheTao = { techcomId: string; mbId: string };

/** Hai thẻ + gắn nền tảng từ M + hoá đơn TikTok + kỳ sao kê Techcom + ví Shopee Ads nạp bằng thẻ MB. */
export async function ghiTheTinDung(db: PrismaClient, now: Date): Promise<TheTao> {
  const m = ngayVn(now, MOC_M);
  const techcom = await db.theTinDung.create({
    data: { ten: "Techcom Visa ···1234", nganHang: "Techcombank", ngayChotSaoKe: 20, ngayHanTra: 5 },
  });
  const mb = await db.theTinDung.create({ data: { ten: "MB Visa ···5678", nganHang: "MB", ngayChotSaoKe: 5, ngayHanTra: 20 } });
  await db.ganNenTangThe.createMany({
    data: [
      { cardId: techcom.id, nenTang: "TIKTOK_ADS", tuNgay: m },
      { cardId: mb.id, nenTang: "META", tuNgay: m },
    ],
  });

  for (const [i, h] of HOA_DON_TIKTOK.entries()) {
    await db.tiktokAdsHoaDon.create({
      data: {
        transactionId: `XT-HD-${i}`,
        bcId: "XT-BC",
        advertiserId: "XT-ADV",
        createTime: ngayVn(now, h.ngay, 14, 0),
        amount: h.tien,
        subtotal: Math.round(h.tien / 1.1),
        taxAmount: h.tien - Math.round(h.tien / 1.1),
        transactionType: "BILL_PAYMENT",
        billingType: "CASH",
        amountType: "POSITIVE",
      },
    });
  }

  // Kỳ sao kê Techcom (chốt 20, hạn 05) + lần trả đủ.
  const kyTechcom = [
    { chot: { lech: -2, ngay: 20 }, han: { lech: -1, ngay: 5 }, soDu: 3_120_000, tra: { lech: -1, ngay: 5 } },
    { chot: { lech: -1, ngay: 20 }, han: { lech: 0, ngay: 5 }, soDu: 15_920_000, tra: { lech: 0, ngay: 3 } },
  ];
  for (const k of kyTechcom) {
    await db.kySaoKeThe.create({
      data: { cardId: techcom.id, ngayChot: ngayVn(now, k.chot), soDu: k.soDu, hanTra: ngayVn(now, k.han) },
    });
    await db.cashMovement.create({
      data: {
        date: ngayVn(now, k.tra),
        kind: "CARD_PAY",
        amount: k.soDu,
        cardId: techcom.id,
        description: `Techcom ···1234 (sao kê ${nhanNgay(now, k.chot)})`,
      },
    });
  }

  // Ví Shopee Ads trả trước, nạp BẰNG THẺ MB (không chạm quỹ — nợ thẻ tăng).
  const vi = await db.viAdsTraTruoc.create({ data: { nenTang: "SHOPEE_ADS", soDuNeo: 0, ngayNeo: m, nguonNap: "CARD" } });
  await db.cashMovement.create({
    data: {
      date: ngayVn(now, { lech: -2, ngay: 28 }),
      kind: "ADS_TOPUP",
      amount: 2_000_000,
      cardId: mb.id,
      viAdsId: vi.id,
      description: "Nạp ví Shopee Ads bằng thẻ MB",
    },
  });
  return { techcomId: techcom.id, mbId: mb.id };
}

/** Kỳ sao kê thẻ MB (chốt 05, hạn 20) — số dư = Σ Meta trong kỳ (+ lần nạp ví bằng thẻ), đọc từ chi phí đã ghi. */
export async function ghiKySaoKeMb(db: PrismaClient, now: Date, mbId: string): Promise<void> {
  const m = ngayVn(now, MOC_M);
  const ky = [
    { tu: m, chot: { lech: -1, ngay: 5 }, han: { lech: -1, ngay: 20 }, tra: true },
    { tu: ngayVn(now, { lech: -1, ngay: 6 }), chot: { lech: 0, ngay: 5 }, han: { lech: 0, ngay: 20 }, tra: false },
  ];
  for (const k of ky) {
    const chot = ngayVn(now, k.chot);
    const sauChot = new Date(chot.getTime() + MOT_NGAY);
    const [meta, nap] = await Promise.all([
      db.expense.aggregate({ where: { categoryId: "ads", adsSource: "META", date: { gte: k.tu, lt: sauChot } }, _sum: { amount: true } }),
      db.cashMovement.aggregate({ where: { cardId: mbId, kind: "ADS_TOPUP", date: { gte: k.tu, lt: sauChot } }, _sum: { amount: true } }),
    ]);
    const soDu = (meta._sum.amount ?? 0) + (nap._sum.amount ?? 0);
    await db.kySaoKeThe.create({ data: { cardId: mbId, ngayChot: chot, soDu, hanTra: ngayVn(now, k.han) } });
    if (k.tra) {
      await db.cashMovement.create({
        data: {
          date: ngayVn(now, k.han),
          kind: "CARD_PAY",
          amount: soDu,
          cardId: mbId,
          description: `MB ···5678 (sao kê ${nhanNgay(now, k.chot)})`,
        },
      });
    }
  }
}

/** Phiếu nhập nợ NCC (từ M) + các lần trả. Hai phiếu còn nợ: #1187 (đã trả 5tr) và #1203. */
export async function ghiPhieuNhapNo(db: PrismaClient, now: Date, shopKho: string): Promise<void> {
  const phieu: readonly { ma: string; ncc: string; ngay: NgayTuongDoi; tong: number; tra?: { ngay: NgayTuongDoi; tien: number; moTa: string } }[] = [
    { ma: "#1105", ncc: "Minh Anh", ngay: { lech: -2, ngay: 16 }, tong: 62_000_000, tra: { ngay: { lech: -2, ngay: 21 }, tien: 62_000_000, moTa: "trả đủ" } },
    { ma: "#1118", ncc: "Hoa Mai", ngay: { lech: -2, ngay: 25 }, tong: 58_000_000, tra: { ngay: { lech: -1, ngay: 1 }, tien: 58_000_000, moTa: "trả đủ" } },
    { ma: "#1131", ncc: "Thảo Vy", ngay: { lech: -1, ngay: 5 }, tong: 64_000_000, tra: { ngay: { lech: -1, ngay: 10 }, tien: 64_000_000, moTa: "trả đủ" } },
    { ma: "#1146", ncc: "Minh Anh", ngay: { lech: -1, ngay: 14 }, tong: 55_000_000, tra: { ngay: { lech: -1, ngay: 19 }, tien: 55_000_000, moTa: "trả đủ" } },
    { ma: "#1162", ncc: "Hoa Mai", ngay: { lech: -1, ngay: 20 }, tong: 29_300_000, tra: { ngay: { lech: 0, ngay: 2 }, tien: 29_300_000, moTa: "trả đủ" } },
    { ma: "#1187", ncc: "Minh Anh", ngay: { lech: -1, ngay: 28 }, tong: 18_500_000, tra: { ngay: { lech: 0, ngay: 10 }, tien: 5_000_000, moTa: "" } },
    { ma: "#1203", ncc: "Thảo Vy", ngay: { lech: 0, ngay: 6 }, tong: 11_300_000 },
  ];
  for (const p of phieu) {
    const r = await db.phieuNhapNo.create({
      data: {
        refId: `PANCAKE_PURCHASE:xem-thu-${p.ma.slice(1)}`,
        shopId: shopKho,
        maPhieu: p.ma,
        ngayPhieu: ngayVn(now, p.ngay),
        tongTien: p.tong,
        note: `NCC ${p.ncc}`,
      },
    });
    if (p.tra) {
      await db.cashMovement.create({
        data: {
          date: ngayVn(now, p.tra.ngay),
          kind: "SUPPLIER_PAY",
          amount: p.tra.tien,
          phieuNhapId: r.id,
          description: `NCC ${p.ncc} (phiếu ${p.ma}${p.tra.moTa ? `, ${p.tra.moTa}` : ""})`,
        },
      });
    }
  }
}

/** Sổ ACB 3 tháng đang gửi (đáo hạn tháng hiện tại ngày 28) + sổ VCB 1 tháng đã tất toán (lãi 98.000). */
export async function ghiSoTietKiem(db: PrismaClient, now: Date): Promise<void> {
  const acbGui = ngayVn(now, { lech: -3, ngay: 28 });
  const acb = await db.soTietKiem.create({
    data: {
      name: "ACB 3 tháng",
      bank: "ACB",
      principal: 50_000_000,
      startDate: acbGui,
      termMonths: 3,
      maturityDate: ngayVn(now, { lech: 0, ngay: 28 }),
      annualRateBp: 620,
    },
  });
  await db.cashMovement.create({
    data: { date: acbGui, kind: "SAVINGS_OUT", amount: 50_000_000, savingsId: acb.id, description: "Gửi sổ tiết kiệm ACB 3 tháng" },
  });

  const vcbGui = ngayVn(now, MOC_M);
  // Đáo hạn 15, rút ngày 16 — lãi rơi NGOÀI "cùng kỳ 1–15" của tháng trước (bản mẫu so cùng kỳ không có lãi).
  const vcbDaoHan = ngayVn(now, { lech: -1, ngay: 15 });
  const vcbTatToan = ngayVn(now, { lech: -1, ngay: 16 });
  const vcb = await db.soTietKiem.create({
    data: {
      name: "VCB 1 tháng",
      bank: "Vietcombank",
      principal: 30_000_000,
      startDate: vcbGui,
      termMonths: 1,
      maturityDate: vcbDaoHan,
      annualRateBp: 385,
    },
  });
  await db.cashMovement.create({
    data: { date: vcbGui, kind: "SAVINGS_OUT", amount: 30_000_000, savingsId: vcb.id, description: "Gửi sổ tiết kiệm VCB 1 tháng" },
  });
  const nhanGoc = await db.cashMovement.create({
    data: { date: vcbTatToan, kind: "SAVINGS_IN", amount: 30_000_000, savingsId: vcb.id, description: "Nhận gốc sổ tiết kiệm VCB 1 tháng — tất toán" },
  });
  await db.thuNhap.create({
    data: {
      date: vcbTatToan,
      kind: "LAI_TIET_KIEM",
      amount: 98_000,
      savingsId: vcb.id,
      refId: `${REF_LAI_PREFIX}${vcb.id}`,
      description: `Lãi sổ tiết kiệm ${vcb.name} — tất toán ${dinhDangNgay(vcbTatToan)}`,
    },
  });
  // Đóng sổ là câu CUỐI (cùng thứ tự với lượt tất toán thật).
  await db.soTietKiem.update({ where: { id: vcb.id }, data: { closedAt: vcbTatToan, dongNhanGocTatToanId: nhanGoc.id } });
}
