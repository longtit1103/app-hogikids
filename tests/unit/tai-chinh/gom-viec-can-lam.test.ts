import { describe, expect, it } from "vitest";

import { formatVnd } from "@/lib/format";
import { cauDaiVang, type TinHieuNhacViec } from "@/lib/nhac-viec/cau-nhac-viec";
import type { DeXuatKy } from "@/lib/so-quy/lich-tra-no";
import { gomViecCanLam, loaiNhacCoTrongViecCanLam, type DauVaoViecCanLam } from "@/lib/tai-chinh/gom-viec-can-lam";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

/** "Việc cần làm" (Tổng quan) — hôm nay 15/12/2026, bộ số bản mẫu. */
const HOM_NAY = "2026-12-15";
const vn = (k: string) => new Date(`${k}T00:00:00+07:00`);

const CHU_SHOP: QuyenTaiChinh = {
  xemLaiLo: true,
  xemGiaVon: true,
  xemDongTien: true,
  suaDongTien: true,
  xemSoQuy: true,
  suaSoQuy: true,
  xemChiPhi: true,
  suaChiPhi: true,
  suaCaiDat: true,
  xuatDuLieu: true,
  laChuShop: true,
};
const KHONG_QUYEN: QuyenTaiChinh = Object.fromEntries(Object.keys(CHU_SHOP).map((k) => [k, false])) as QuyenTaiChinh;

const TIN_HIEU_RONG: TinHieuNhacViec = {
  lechGiaVon: { soLech: 0, mocLuc: null, gioTruoc: null, muc: "khop" },
  soKhoanVayCoKyCho: 0,
  phieuNhapChuaGhi: { soChoDuyet: 0, soViecHauKiem: 0, mocLuc: null, muc: "khop", ghiVaoSoNo: false },
  canhBaoSapCanQuy: null,
};

const ky = (lai: number, goc: number, tienGui: number): DeXuatKy => ({
  ky: 6,
  tuNgay: vn("2026-11-15"),
  denNgay: vn("2026-12-15"),
  soNgay: 30,
  duNoDauKy: 120_000_000,
  lai,
  goc,
  tienGui,
});

/** Khoản vay kỳ hạn thường (không tiền gửi, không lãi nhập gốc), dư nợ đủ lớn để gốc không bị kẹp. */
type KhoanVao = DauVaoViecCanLam["loans"][number];
const khoan = (k: Pick<KhoanVao, "id" | "name" | "kyCho" | "closedAt"> & Partial<KhoanVao>): KhoanVao => ({
  kind: "TERM",
  laiNhapGoc: false,
  termMonths: 24,
  duNo: 120_000_000,
  tienGuiDangGiu: 0,
  ...k,
});

function dau(sua: Partial<DauVaoViecCanLam> = {}): DauVaoViecCanLam {
  return {
    tinHieu: TIN_HIEU_RONG,
    duyetGiaVon: true,
    quyen: CHU_SHOP,
    loans: [],
    the: [],
    thangTruocChuaChot: null,
    ...sua,
  };
}

const the = (han: string, soTien = 24_000_000) => ({
  id: "the-mb",
  ten: "MB ···5678",
  phaiTra: { nghiaVuKy: soTien, phanTruoc: null, phanMoi: { soTien, hanTra: vn(han), quaHan: han < HOM_NAY, denHanHomNay: han === HOM_NAY } },
});

describe("gomViecCanLam", () => {
  it("kỳ vay chờ duyệt ⇒ đỏ, câu ngắn + dòng phụ lãi · gốc · phải chuyển, link khối khoản vay", () => {
    const [v] = gomViecCanLam(
      dau({ loans: [khoan({ id: "vp", name: "VPBank", kyCho: ky(1_084_932, 5_000_000, 0), closedAt: null })] }),
      HOM_NAY,
    );
    expect(v).toEqual({
      khoa: "ky-vay:vp",
      muc: "do",
      cauChinh: "Kỳ trả nợ VPBank — 15/12 chưa ghi",
      dongPhu: `Lãi ${formatVnd(1_084_932)} · gốc ${formatVnd(5_000_000)} · phải chuyển ${formatVnd(6_084_932)} — chưa duyệt nên lãi/lỗ và quỹ đang lạc quan hơn thực tế`,
      hanhDong: { kieu: "link", nhan: "Duyệt", href: "/tai-chinh?tab=vay-no#khoan-vay" },
    });
  });

  it("kỳ thường của khoản có tiền gửi bắt buộc: phải chuyển = lãi + gốc + tiền gửi", () => {
    const [v] = gomViecCanLam(
      dau({ loans: [khoan({ id: "vp", name: "VPBank", kyCho: ky(1_084_932, 5_000_000, 2_000_000), closedAt: null, kind: "BULLET", tienGuiDangGiu: 10_000_000 })] }),
      HOM_NAY,
    );
    expect(v.dongPhu).toContain(`phải chuyển ${formatVnd(8_084_932)}`);
    expect(v.dongPhu).toContain(`tiền gửi ${formatVnd(2_000_000)}`);
    expect(v.dongPhu).not.toContain("cấn");
  });

  it("kỳ CUỐI khoản có tiền gửi: trừ phần ngân hàng cấn — cùng số 'Tiền thật chuyển' của thẻ duyệt kỳ", () => {
    // Kỳ 6/6, ngân hàng đang giữ 55tr + kỳ này gửi 5tr ⇒ cấn 60tr vào số phải nộp.
    const [v] = gomViecCanLam(
      dau({
        loans: [
          khoan({ id: "vp", name: "VPBank", kyCho: ky(1_000_000, 100_000_000, 5_000_000), closedAt: null, kind: "BULLET", termMonths: 6, tienGuiDangGiu: 55_000_000 }),
        ],
      }),
      HOM_NAY,
    );
    expect(v.dongPhu).toContain(`ngân hàng cấn tiền gửi ${formatVnd(60_000_000)}`);
    expect(v.dongPhu).toContain(`phải chuyển ${formatVnd(46_000_000)}`);
    expect(v.dongPhu).not.toContain(formatVnd(106_000_000));
  });

  it("kỳ cuối mà tiền gửi cấn lớn hơn lãi + gốc ⇒ ngân hàng trả về phần dư", () => {
    const [v] = gomViecCanLam(
      dau({
        loans: [
          khoan({ id: "vp", name: "VPBank", kyCho: ky(1_000_000, 0, 5_000_000), closedAt: null, kind: "BULLET", termMonths: 6, tienGuiDangGiu: 55_000_000, duNo: 0 }),
        ],
      }),
      HOM_NAY,
    );
    expect(v.dongPhu).toContain(`ngân hàng trả về ${formatVnd(54_000_000)}`);
    // Quỹ đang thấp hơn thực tế (tiền sẽ về), không lạc quan ⇒ chỉ nói phần lãi/lỗ.
    expect(v.dongPhu).toContain("chưa duyệt nên lãi/lỗ đang lạc quan hơn thực tế");
  });

  it("gốc đề xuất lớn hơn dư nợ thật (đã trả tay giữa kỳ) ⇒ kẹp về dư nợ", () => {
    const [v] = gomViecCanLam(
      dau({ loans: [khoan({ id: "vp", name: "VPBank", kyCho: ky(1_000_000, 200_000_000, 0), closedAt: null, duNo: 150_000_000 })] }),
      HOM_NAY,
    );
    expect(v.dongPhu).toContain(`gốc ${formatVnd(150_000_000)}`);
    expect(v.dongPhu).toContain(`phải chuyển ${formatVnd(151_000_000)}`);
  });

  it("thấu chi lãi nhập gốc: không có tiền phải chuyển, chỉ lãi/lỗ lạc quan (quỹ net 0)", () => {
    const [v] = gomViecCanLam(
      dau({
        loans: [
          khoan({ id: "tc", name: "Thấu chi", kyCho: ky(812_000, 0, 0), closedAt: null, kind: "OVERDRAFT", laiNhapGoc: true, termMonths: null, duNo: 90_000_000 }),
        ],
      }),
      HOM_NAY,
    );
    expect(v.dongPhu).toBe(
      `Lãi ${formatVnd(812_000)} cộng vào dư nợ · gốc ${formatVnd(0)} · phải chuyển ${formatVnd(0)} — chưa duyệt nên lãi/lỗ đang lạc quan hơn thực tế`,
    );
  });

  it("khoản đã tất toán hoặc không có kỳ chờ ⇒ không mục", () => {
    const kq = gomViecCanLam(
      dau({
        loans: [
          khoan({ id: "a", name: "A", kyCho: ky(1, 1, 0), closedAt: vn("2026-12-01") }),
          khoan({ id: "b", name: "B", kyCho: null, closedAt: null }),
        ],
      }),
      HOM_NAY,
    );
    expect(kq).toEqual([]);
  });

  it("thẻ hạn 20/12 ⇒ cam + form trả thẻ điền sẵn; hạn hôm nay ⇒ đỏ; hạn 23/12 (ngoài 7 ngày) ⇒ không", () => {
    const [cam] = gomViecCanLam(dau({ the: [the("2026-12-20")] }), HOM_NAY);
    expect(cam.muc).toBe("cam");
    expect(cam.cauChinh).toContain("MB ···5678");
    expect(cam.dongPhu).toBe(`Phải trả ${formatVnd(24_000_000)} theo sao kê`);
    expect(cam.hanhDong).toEqual({
      kieu: "form",
      nhan: "Trả thẻ",
      yeuCau: { loai: "tien", chieu: "RA", kind: "CARD_PAY", cardId: "the-mb", soTien: 24_000_000 },
    });
    expect(gomViecCanLam(dau({ the: [the("2026-12-15")] }), HOM_NAY)[0].muc).toBe("do");
    expect(gomViecCanLam(dau({ the: [the("2026-12-23")] }), HOM_NAY)).toEqual([]);
  });

  it("thẻ: thiếu quyền sửa Sổ quỹ ⇒ link xem khối thẻ thay cho form", () => {
    const [v] = gomViecCanLam(dau({ the: [the("2026-12-20")], quyen: { ...CHU_SHOP, suaSoQuy: false } }), HOM_NAY);
    expect(v.hanhDong).toEqual({ kieu: "link", nhan: "Xem", href: "/tai-chinh?tab=vay-no#the-tin-dung" });
  });

  it("phiếu nhập + 3 mức giá vốn lệch: câu chính = ĐÚNG câu dải vàng", () => {
    const phieu: TinHieuNhacViec = {
      ...TIN_HIEU_RONG,
      phieuNhapChuaGhi: { soChoDuyet: 2, soViecHauKiem: 0, mocLuc: new Date(), muc: "co-lech", ghiVaoSoNo: false },
    };
    const vp = gomViecCanLam(dau({ tinHieu: phieu }), HOM_NAY).find((v) => v.khoa === "phieu-nhap");
    expect(vp?.cauChinh).toBe(cauDaiVang("phieu-nhap", phieu));
    expect(vp?.cauChinh).toBeTruthy();

    for (const muc of ["co-lech", "tre", "chua-kiem"] as const) {
      const t: TinHieuNhacViec = { ...TIN_HIEU_RONG, lechGiaVon: { soLech: 3, mocLuc: null, gioTruoc: null, muc } };
      const v = gomViecCanLam(dau({ tinHieu: t }), HOM_NAY).find((x) => x.khoa === "gia-von");
      expect(v?.cauChinh, muc).toBe(cauDaiVang("gia-von", t));
      expect(v?.cauChinh).toBeTruthy();
    }
  });

  it("quỹ chạm ngưỡng 20/12 ⇒ đỏ; 05/01 ⇒ cam; tín hiệu 30 ngày không chạm ⇒ không mục (lịch 60 ngày không xét)", () => {
    const quy = (ngay: string): TinHieuNhacViec => ({
      ...TIN_HIEU_RONG,
      canhBaoSapCanQuy: { ngay, soDu: 45_000_000, nguong: 50_000_000, nguongDaDat: true },
    });
    const [do_] = gomViecCanLam(dau({ tinHieu: quy("2026-12-20") }), HOM_NAY);
    expect(do_).toMatchObject({ khoa: "quy", muc: "do" });
    expect(do_.hanhDong).toEqual({ kieu: "link", nhan: "Xem lịch tiền", href: "/tai-chinh?tab=tien#lich-tien" });
    expect(gomViecCanLam(dau({ tinHieu: quy("2027-01-05") }), HOM_NAY)[0]).toMatchObject({ khoa: "quy", muc: "cam" });
    // Đầu vào DUY NHẤT của mục quỹ là tín hiệu 30 ngày (null = không chạm) — không có đường nào đưa lịch 60 ngày vào.
    expect(gomViecCanLam(dau(), HOM_NAY)).toEqual([]);
  });

  it("chốt số dư tháng trước: cam + form Chốt; thiếu dong-tien:xem ⇒ không mục", () => {
    const [v] = gomViecCanLam(dau({ thangTruocChuaChot: { thangNhan: "11/2026" } }), HOM_NAY);
    expect(v).toMatchObject({ khoa: "chot-so-du", muc: "cam", cauChinh: "Chốt số dư cuối tháng 11/2026" });
    expect(v.hanhDong).toEqual({ kieu: "form", nhan: "Chốt", yeuCau: { loai: "chot-so-du" } });
    const khongDongTien = { ...CHU_SHOP, xemDongTien: false, suaDongTien: false };
    expect(gomViecCanLam(dau({ thangTruocChuaChot: { thangNhan: "11/2026" }, quyen: khongDongTien }), HOM_NAY)).toEqual([]);
  });

  it("đỏ đứng trước cam", () => {
    const kq = gomViecCanLam(
      dau({
        the: [the("2026-12-20")],
        thangTruocChuaChot: { thangNhan: "11/2026" },
        loans: [khoan({ id: "vp", name: "VPBank", kyCho: ky(1, 1, 0), closedAt: null })],
      }),
      HOM_NAY,
    );
    expect(kq.map((v) => v.muc)).toEqual(["do", "cam", "cam"]);
    expect(kq[0].khoa).toBe("ky-vay:vp");
  });

  it("thiếu so-quy:xem ⇒ không mục kỳ vay / quỹ / thẻ / chốt (vẫn có giá vốn khi thấy Lãi/Lỗ)", () => {
    const t: TinHieuNhacViec = {
      ...TIN_HIEU_RONG,
      lechGiaVon: { soLech: 3, mocLuc: null, gioTruoc: null, muc: "co-lech" },
      canhBaoSapCanQuy: { ngay: "2026-12-20", soDu: 1, nguong: 2, nguongDaDat: true },
    };
    const kq = gomViecCanLam(
      dau({
        tinHieu: t,
        quyen: { ...CHU_SHOP, xemSoQuy: false, suaSoQuy: false },
        loans: [khoan({ id: "vp", name: "VPBank", kyCho: ky(1, 1, 0), closedAt: null })],
        the: [the("2026-12-15")],
        thangTruocChuaChot: { thangNhan: "11/2026" },
      }),
      HOM_NAY,
    );
    expect(kq.map((v) => v.khoa)).toEqual(["gia-von"]);
  });

  it("người không thấy Tổng quan ⇒ danh sách rỗng", () => {
    const t: TinHieuNhacViec = {
      ...TIN_HIEU_RONG,
      phieuNhapChuaGhi: { soChoDuyet: 2, soViecHauKiem: 0, mocLuc: new Date(), muc: "co-lech", ghiVaoSoNo: false },
    };
    expect(gomViecCanLam(dau({ tinHieu: t, quyen: { ...KHONG_QUYEN, xemChiPhi: true } }), HOM_NAY)).toEqual([]);
  });
});

describe("loaiNhacCoTrongViecCanLam", () => {
  it("chỉ chi-phi:xem ⇒ rỗng; so-quy:xem ⇒ có ky-vay, quy", () => {
    expect(loaiNhacCoTrongViecCanLam({ ...KHONG_QUYEN, xemChiPhi: true }).size).toBe(0);
    const coQuy = loaiNhacCoTrongViecCanLam({ ...KHONG_QUYEN, xemSoQuy: true });
    expect(coQuy.has("ky-vay")).toBe(true);
    expect(coQuy.has("quy")).toBe(true);
    const chiLaiLo = loaiNhacCoTrongViecCanLam({ ...KHONG_QUYEN, xemLaiLo: true });
    expect(chiLaiLo.has("ky-vay")).toBe(false);
    expect(chiLaiLo.has("quy")).toBe(false);
  });

  it("ca đối chiếu: loại trong tập ⇔ gomViecCanLam sinh được mục loại đó (đủ 4 tín hiệu bật, cùng quyền)", () => {
    const tinHieu: TinHieuNhacViec = {
      lechGiaVon: { soLech: 3, mocLuc: null, gioTruoc: null, muc: "co-lech" },
      soKhoanVayCoKyCho: 1,
      phieuNhapChuaGhi: { soChoDuyet: 2, soViecHauKiem: 0, mocLuc: new Date(), muc: "co-lech", ghiVaoSoNo: false },
      canhBaoSapCanQuy: { ngay: "2026-12-20", soDu: 1, nguong: 2, nguongDaDat: true },
    };
    const loans = [khoan({ id: "vp", name: "VPBank", kyCho: ky(1, 1, 0), closedAt: null })];
    const cacVai: QuyenTaiChinh[] = [
      CHU_SHOP,
      { ...KHONG_QUYEN, xemChiPhi: true },
      { ...KHONG_QUYEN, xemSoQuy: true },
      { ...KHONG_QUYEN, xemLaiLo: true },
      { ...KHONG_QUYEN, xemDongTien: true },
    ];
    for (const quyen of cacVai) {
      const tap = loaiNhacCoTrongViecCanLam(quyen);
      const sinh = new Set(gomViecCanLam(dau({ tinHieu, quyen, loans }), HOM_NAY).map((v) => v.khoa.split(":")[0]));
      for (const loai of ["gia-von", "ky-vay", "phieu-nhap", "quy"] as const) {
        expect(sinh.has(loai), `${JSON.stringify(quyen)} ${loai}`).toBe(tap.has(loai));
      }
    }
  });
});
