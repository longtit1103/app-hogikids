/**
 * Dựng các "đoạn" đơn hàng và toàn bộ dòng Sổ chi phí HƯ CẤU sao cho Lãi/Lỗ từng tháng = chuỗi 12 tháng
 * của bản mẫu (§11.3) và tháng 11/12 đúng từng dòng (§11.1, §11.2, §11.11). Phần thuần (`dungBoSo`) tách
 * khỏi phần ghi DB để kiểm được bằng mắt/test.
 */
import type { PrismaClient } from "../../src/generated/prisma/client";

import { CHI_PHI_THUONG_T12, CHUOI_THANG_CU, DINH_KY, MOC_M, NGAY_MO_SO, THANG_11, THANG_12, TI_LE, type NgayTuongDoi } from "./bo-so-xem-thu";
import { chiaTheoTrongSo, isoNgay, khoaThang, lamTronNghin, ngayVn, nhanNgay, soNgayTrongThang, soSanhNgay, thangLech } from "./ngay-xem-thu";
import type { DoanDon } from "./sinh-don-hang-xem-thu";
import type { LaiKyVay } from "./sinh-vay-the-tiet-kiem-xem-thu";

export type DongChiPhi = {
  ngay: NgayTuongDoi;
  danhMuc: string;
  moTa: string;
  tien: number;
  kenh?: string;
  adsSource?: "META" | "TIKTOK_ADS";
  source: "MANUAL" | "RECURRING" | "ADS_API";
  refId?: string;
  dinhKy?: string;
};

export type TinDungNgay = { ngay: NgayTuongDoi; tien: number };

export type BoSo = { doan: DoanDon[]; chiPhi: DongChiPhi[]; tinDung: TinDungNgay[]; itemsTheoThang: Map<number, number> };

const tong = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

/** Ads theo ngày của một khoảng ngày [tu, den] trong tháng `lech`. */
function adsTheoNgay(now: Date, lech: number, tu: number, den: number, tienMeta: number, tienTiktok: number): DongChiPhi[] {
  const ngay = Array.from({ length: den - tu + 1 }, (_, i) => tu + i);
  return adsTuDanhSach(now, lech, ngay, chiaTheoTrongSo(tienMeta, ngay.length, 2), chiaTheoTrongSo(tienTiktok, ngay.length, 3));
}

function adsTuDanhSach(now: Date, lech: number, ngay: number[], meta: number[], tiktok: number[]): DongChiPhi[] {
  const ra: DongChiPhi[] = [];
  ngay.forEach((n, i) => {
    const d = { lech, ngay: n };
    const iso = isoNgay(now, d);
    if (meta[i] > 0) {
      ra.push({ ngay: d, danhMuc: "ads", adsSource: "META", source: "ADS_API", tien: meta[i], moTa: `Meta Ads ngày ${nhanNgay(now, d)}`, refId: `META:${iso}:xem-thu` });
    }
    if (tiktok[i] > 0) {
      ra.push({
        ngay: d,
        danhMuc: "ads",
        adsSource: "TIKTOK_ADS",
        source: "ADS_API",
        kenh: "tiktok",
        tien: tiktok[i],
        moTa: `TikTok Ads ngày ${nhanNgay(now, d)} (gồm VAT)`,
        refId: `TIKTOK_ADS:${iso}:xem-thu`,
      });
    }
  });
  return ra;
}

/** Hai dòng cùng danh mục chia theo ngày `ngay`. */
function chiaDong(lech: number, ngay: number[], danhMuc: string, moTa: string, tien: number, kenh?: string): DongChiPhi[] {
  return chiaTheoTrongSo(tien, ngay.length, 5).map((t, i) => ({ ngay: { lech, ngay: ngay[i] }, danhMuc, moTa: `${moTa} (${i + 1})`, tien: t, source: "MANUAL" as const, ...(kenh ? { kenh } : {}) }));
}

function coDinhKy(ma: string, lech: number): boolean {
  const k = DINH_KY.find((x) => x.ma === ma);
  return !!k && lech >= k.tuLech && lech <= k.denLech;
}

export function dungBoSo(now: Date, laiKy: readonly LaiKyVay[]): BoSo {
  const doan: DoanDon[] = [];
  const chiPhi: DongChiPhi[] = [];
  const tinDung: TinDungNgay[] = [];
  const itemsTheoThang = new Map<number, number>();
  const laiTrong = (lech: number, tu: number, den: number) =>
    tong(laiKy.filter((l) => l.ngay.lech === lech && l.ngay.ngay >= tu && l.ngay.ngay <= den).map((l) => l.tien));

  // ---- Các tháng chỉ có tổng (§11.3) ----
  for (const t of CHUOI_THANG_CU) {
    const L = t.lech;
    const D = t.doanhThu;
    const voucher = lamTronNghin(D * TI_LE.voucher);
    const phiSan = lamTronNghin(D * TI_LE.phiSan);
    const laiGop = t.laiRong + t.chiPhiVanHanh;
    const phiHoanHuy = lamTronNghin(D * TI_LE.phiHoanHuy);
    const { nam, thang } = thangLech(now, L);
    doan.push({
      ma: `T${L}`,
      lech: L,
      tuNgay: 1,
      denNgay: soNgayTrongThang(nam, thang),
      itemsTotal: D + voucher,
      voucher,
      giamGiaSp: lamTronNghin(D * TI_LE.giamGiaSp),
      sanTroGia: lamTronNghin(D * TI_LE.sanTroGia),
      phiSan,
      giaVon: D - phiSan - laiGop,
      phiHoanHuy,
      soDon: 40,
    });
    itemsTheoThang.set(L, D + voucher);

    const ship = lamTronNghin(D * TI_LE.vanChuyen);
    const pack = lamTronNghin(D * TI_LE.dongGoi);
    const bom = lamTronNghin(D * TI_LE.hoanBom);
    const vpp = 600_000;
    const coDinh = coDinhKy("mat-bang", L) ? 12_000_000 : 0;
    const internet = coDinhKy("internet", L) ? 1_200_000 : 0;
    const ads = t.chiPhiVanHanh - (ship + pack + bom + phiHoanHuy + coDinh + internet + vpp + laiTrong(L, 1, 31));
    const meta = lamTronNghin(ads * TI_LE.metaTrongAds);
    chiPhi.push(
      ...chiaDong(L, [6, 20], "shipping", "Ship GHN", ship),
      ...chiaDong(L, [8, 22], "packaging", "Hộp, túi đóng gói", pack),
      { ngay: { lech: L, ngay: 12 }, danhMuc: "return_bom", moTa: "Phí hoàn đơn bom", tien: bom, kenh: "tiktok", source: "MANUAL" },
      { ngay: { lech: L, ngay: 3 }, danhMuc: "other", moTa: "Văn phòng phẩm", tien: vpp, source: "MANUAL" },
      ...adsTheoNgay(now, L, 1, soNgayTrongThang(nam, thang), meta, ads - meta),
    );
  }

  // ---- Tháng 11 (§11.2) — hai nửa để có "cùng kỳ 1–15" của tháng 12 ----
  const n11 = THANG_11;
  const s = n11.nua1.doanhThu / n11.doanhThu;
  const nua = (x: number, laNua1: boolean) => (laNua1 ? lamTronNghin(x * s) : x - lamTronNghin(x * s));
  const { nam: nam11, thang: thang11 } = thangLech(now, -1);
  const cuoi11 = soNgayTrongThang(nam11, thang11);
  for (const laNua1 of [true, false]) {
    const muc = laNua1 ? n11.nua1 : n11.nua2;
    const voucher = nua(n11.voucher, laNua1);
    const phiSan = nua(n11.phiSan, laNua1);
    const cp = laNua1 ? n11.nua1ChiPhi : n11.nua2ChiPhi;
    doan.push({
      ma: laNua1 ? "T-1a" : "T-1b",
      lech: -1,
      tuNgay: laNua1 ? 1 : 16,
      denNgay: laNua1 ? 15 : cuoi11,
      itemsTotal: muc.doanhThu + voucher,
      voucher,
      giamGiaSp: nua(n11.giamGiaSp, laNua1),
      sanTroGia: nua(n11.sanTroGia, laNua1),
      phiSan,
      giaVon: muc.doanhThu - phiSan - muc.laiGop,
      phiHoanHuy: cp.phiHoanHuy,
      soDon: 30,
    });
    const tu = laNua1 ? 1 : 16;
    const den = laNua1 ? 15 : cuoi11;
    // Văn phòng phẩm ở nửa đầu ⇒ dòng "Khác" cùng kỳ 1–15 bằng tháng hiện tại (Internet + VPP).
    const khac = laNua1 ? 600_000 + (coDinhKy("internet", -1) ? 1_200_000 : 0) : coDinhKy("mat-bang", -1) ? 12_000_000 : 0;
    const nonAds = cp.vanChuyen + cp.dongGoi + cp.hoanBom + cp.phiHoanHuy + khac + laiTrong(-1, tu, den);
    const adsGop = muc.chiPhiVanHanh - nonAds + cp.tinDung;
    const metaNua = laNua1 ? n11.meta.dau5Ngay + n11.meta.ngay6Den15 : n11.meta.nua2;
    const tiktok = chiaTheoTrongSo(adsGop - metaNua, den - tu + 1, 3);
    const meta = laNua1
      ? [...chiaTheoTrongSo(n11.meta.dau5Ngay, 5, 2), ...chiaTheoTrongSo(n11.meta.ngay6Den15, 10, 2)]
      : chiaTheoTrongSo(n11.meta.nua2, den - tu + 1, 2);
    chiPhi.push(
      ...chiaDong(-1, laNua1 ? [4, 11] : [18, 25], "shipping", "Ship GHN", cp.vanChuyen),
      ...chiaDong(-1, laNua1 ? [6, 13] : [20, 27], "packaging", "Hộp, túi đóng gói", cp.dongGoi),
      { ngay: { lech: -1, ngay: laNua1 ? 8 : 22 }, danhMuc: "return_bom", moTa: "Phí hoàn đơn bom", tien: cp.hoanBom, kenh: "tiktok", source: "MANUAL" },
      ...adsTuDanhSach(now, -1, Array.from({ length: den - tu + 1 }, (_, i) => tu + i), meta, tiktok),
    );
    if (laNua1) chiPhi.push({ ngay: { lech: -1, ngay: 2 }, danhMuc: "other", moTa: "Văn phòng phẩm", tien: 600_000, source: "MANUAL" });
    // Tín dụng TikTok tặng rải đều vài ngày trong nửa tháng (mỗi ngày ≤ chi tiêu TikTok ngày đó).
    const ngayTd = laNua1 ? [3, 6, 9, 12] : [18, 22, 26];
    chiaTheoTrongSo(cp.tinDung, ngayTd.length, 1).forEach((t, i) => tinDung.push({ ngay: { lech: -1, ngay: ngayTd[i] }, tien: t }));
  }
  itemsTheoThang.set(-1, n11.doanhThu + n11.voucher);

  // ---- Tháng 12 (§11.1, §11.11) — đúng từng dòng ----
  const t12 = THANG_12;
  doan.push({
    ma: "T0",
    lech: 0,
    tuNgay: 1,
    denNgay: 15,
    itemsTotal: t12.itemsTotal,
    voucher: t12.voucher,
    giamGiaSp: t12.giamGiaSp,
    sanTroGia: t12.sanTroGia,
    phiSan: t12.phiSan,
    giaVon: t12.giaVon,
    phiHoanHuy: t12.phiHoanHuy,
    soDon: 60,
    banTaiShop: t12.banTaiShop,
  });
  for (const c of CHI_PHI_THUONG_T12) {
    chiPhi.push({ ngay: { lech: 0, ngay: c.ngay }, danhMuc: c.danhMuc, moTa: c.moTa, tien: c.tien, source: "MANUAL", ...(c.kenh ? { kenh: c.kenh } : {}) });
  }
  const ngay12 = Array.from({ length: 14 }, (_, i) => i + 1);
  chiPhi.push(...adsTuDanhSach(now, 0, ngay12, t12.metaNghin.map((x) => x * 1000), t12.tiktokNghin.map((x) => x * 1000)));
  [3, 6, 9, 12].forEach((n) => tinDung.push({ ngay: { lech: 0, ngay: n }, tien: t12.tinDung / 4 }));

  // ---- Lãi kỳ vay đã duyệt ----
  for (const l of laiKy) chiPhi.push({ ngay: l.ngay, danhMuc: "interest", moTa: l.moTa, tien: l.tien, source: "MANUAL", refId: l.refId });

  // ---- Định kỳ: mỗi tháng trong khoảng sống của mẫu một dòng ----
  for (const k of DINH_KY) {
    for (let L = k.tuLech; L <= k.denLech; L++) {
      chiPhi.push({ ngay: { lech: L, ngay: k.ngay }, danhMuc: k.danhMuc, moTa: k.moTa, tien: k.tien, source: "RECURRING", dinhKy: k.ma });
    }
  }

  // ---- Nhập hàng ghi tay TRƯỚC mốc M (từ M tiền hàng đi sổ nợ phiếu nhập) — chỉ ảnh hưởng quỹ ----
  for (const d of doan.filter((x) => x.lech >= NGAY_MO_SO.lech && x.lech <= MOC_M.lech)) {
    const ngay = [2, 12, 22].filter((n) => soSanhNgay({ lech: d.lech, ngay: n }, MOC_M) < 0);
    const tienThang = Math.max(0, d.giaVon - 15_000_000);
    const tien = lamTronNghin((tienThang * ngay.length) / 3);
    chiPhi.push(...chiaDong(d.lech, ngay, "purchase", "Nhập hàng NCC Minh Anh", tien));
  }
  return { doan, chiPhi, tinDung, itemsTheoThang };
}

/** Ghi mẫu định kỳ + mọi dòng chi phí + tín dụng TikTok tặng. */
export async function ghiChiPhi(db: PrismaClient, now: Date, bo: BoSo): Promise<void> {
  const idMau = new Map<string, string>();
  for (const k of DINH_KY) {
    const r = await db.recurringExpense.create({
      data: {
        categoryId: k.danhMuc,
        amount: k.tien,
        dayOfMonth: k.ngay,
        description: k.moTa,
        active: k.active,
        activeFrom: ngayVn(now, { lech: k.tuLech, ngay: 1 }),
      },
    });
    idMau.set(k.ma, r.id);
  }
  await db.expense.createMany({
    data: bo.chiPhi.map((c) => ({
      date: ngayVn(now, c.ngay),
      categoryId: c.danhMuc,
      adsSource: c.adsSource ?? null,
      description: c.moTa,
      channelId: c.kenh ?? null,
      amount: c.tien,
      source: c.source,
      refId: c.refId ?? null,
      recurringId: c.dinhKy ? (idMau.get(c.dinhKy) ?? null) : null,
      recurringMonth: c.dinhKy ? khoaThang(now, c.ngay.lech) : null,
    })),
  });
  await db.tiktokAdsTinDung.createMany({
    data: bo.tinDung.map((t) => {
      const grantExVat = Math.round(t.tien / 1.1);
      return {
        advertiserId: "XT-ADV",
        ngay: ngayVn(now, t.ngay),
        bcId: "XT-BC",
        grantExVat,
        cashExVat: 0,
        amountExVat: grantExVat,
        grantGomVat: t.tien,
      };
    }),
  });
}
