/**
 * Loader `/san-pham` trên DB test (dữ liệu hư cấu, `seed-so-lieu-san-pham.ts`). Khoá bằng `computeProductReport` — công
 * thức thứ nhất — vì SQL gộp là công thức thứ hai: số bán, doanh thu, giá vốn, lãi TỪNG sản phẩm và TỪNG biến thể ở
 * từng cửa sổ, từng kênh, phải khớp tuyệt đối (lệch 1 đồng hay 1 cái là đỏ), kể cả đơn sát nửa đêm giờ VN ở hai mép.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import { computeProductReport, UNMATCHED_PRODUCT_ID } from "@/lib/reports/product-report";
import { docDuLieuSanPham } from "@/lib/san-pham/doc/doc-du-lieu-san-pham";
import { docGopBanSanPham, dungCuaSoDoc, type CuaSoDoc } from "@/lib/san-pham/doc/sql-gop-ban-san-pham";
import { TAT_CA_KENH, type DongSanPham, type DuLieuTrangSanPham, type DuLieuTrangSanPhamChe } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { TRANG_THAI_MAC_DINH } from "@/lib/san-pham/tham-so-san-pham";

import { seedReference, truncateBusinessTables } from "../helpers/test-db";
import { boMaNgauNhien, donSoLieuSanPham, GIA_VON, KENH_CHI_DON_HUY, KY_SO_SANH, KY_TINH, NOW, seedSoLieuSanPham, type IdBienThe, type IdSanPham } from "./seed-so-lieu-san-pham";

const NAM_KENH = ["shopee", "tiktok", "direct", "facebook", "website"] as const;
const TAT_CA_VA_NAM = [TAT_CA_KENH, ...NAM_KENH];
const CUA_SO: CuaSoDoc = dungCuaSoDoc(KY_TINH, KY_SO_SANH, NOW);

let bienThe: IdBienThe;
let sanPham: IdSanPham;

beforeAll(async () => {
  await seedReference();
  await truncateBusinessTables();
  ({ bienThe, sanPham } = await seedSoLieuSanPham());
}, 60_000);

afterEach(() => vi.restoreAllMocks());

afterAll(async () => {
  await truncateBusinessTables();
  await donSoLieuSanPham();
  await prisma.$disconnect();
});

const doc = (kenh: string, coQuyenGiaVon: boolean) =>
  docDuLieuSanPham({
    kyTinh: KY_TINH,
    kySoSanh: KY_SO_SANH,
    nhanKySoSanh: "cùng kỳ tháng trước",
    nhanKy: "Tháng này",
    thamSo: { ...TRANG_THAI_MAC_DINH, kenh },
    quyen: { coQuyenGiaVon },
    quyenThaoTac: { coQuyenSua: true, coQuyenXuat: true },
    now: NOW,
  });
const docDayDu = async (kenh: string) => (await doc(kenh, true)) as DuLieuTrangSanPham;
const docChe = async (kenh: string) => (await doc(kenh, false)) as DuLieuTrangSanPhamChe;

const baoCao = (r: { from: Date; to: Date }, channelId?: string) => computeProductReport(r, channelId ? { channelId } : undefined, { coQuyenGiaVon: true });
type HangBaoCao = Extract<Awaited<ReturnType<typeof baoCao>>, { coQuyenGiaVon: true }>["rows"][number];
const theoSanPham = async (r: { from: Date; to: Date }, channelId?: string): Promise<Map<string, HangBaoCao>> => {
  const kq = await baoCao(r, channelId);
  if (!kq.coQuyenGiaVon) throw new Error("cần quyền giá vốn");
  return new Map(kq.rows.map((x) => [x.productId, x]));
};

describe("bộ dữ liệu chạm đủ ca biên (không xanh suông)", () => {
  it("các sản phẩm đều có số khác 0 ở vài cửa sổ, và có đơn sát mép ở cả bốn cửa sổ", async () => {
    const gop = await docGopBanSanPham(CUA_SO);
    const tong = (cs: "nay" | "truoc" | "ngay30" | "ngay60") => gop.dongGop.reduce((a, d) => a + d[cs].soLuong, 0);
    expect(tong("nay")).toBeGreaterThan(0);
    expect(tong("truoc")).toBeGreaterThan(0);
    expect(tong("ngay30")).toBeGreaterThan(tong("nay") - 1);
    expect(tong("ngay60")).toBeGreaterThan(tong("ngay30"));
  });
});

describe("khớp computeProductReport — từng sản phẩm, từng kênh, kỳ tính và kỳ so sánh", () => {
  for (const kenh of TAT_CA_VA_NAM) {
    it(`kênh ${kenh}`, async () => {
      const kenhId = kenh === TAT_CA_KENH ? undefined : kenh;
      const [d, nay, truoc] = await Promise.all([docDayDu(kenh), theoSanPham(KY_TINH, kenhId), theoSanPham(KY_SO_SANH, kenhId)]);
      const dong = new Map(d.dong.map((x) => [x.id, x]));
      // Mọi sản phẩm của báo cáo đều có dòng (trừ nhóm "SKU không khớp").
      for (const id of [...nay.keys(), ...truoc.keys()]) if (id !== UNMATCHED_PRODUCT_ID) expect(dong.has(id), id).toBe(true);
      let coSo = 0;
      for (const x of d.dong) {
        const n = nay.get(x.id);
        const t = truoc.get(x.id);
        expect(x.daBan, `${x.ten} đã bán`).toBe(n?.soldQty ?? 0);
        expect(x.doanhThu, `${x.ten} doanh thu`).toBe(n?.revenue ?? 0);
        expect(x.giaVonKy, `${x.ten} giá vốn kỳ`).toBe(n?.cogs ?? 0);
        expect(x.lai, `${x.ten} lãi`).toBe(n?.grossProfit ?? 0);
        expect(x.daBanTruoc, `${x.ten} đã bán kỳ so sánh`).toBe(t?.soldQty ?? 0);
        expect(x.doanhThuTruoc, `${x.ten} doanh thu kỳ so sánh`).toBe(t?.revenue ?? 0);
        expect(x.laiTruoc, `${x.ten} lãi kỳ so sánh`).toBe(t?.grossProfit ?? 0);
        if (x.daBan > 0 || x.daBanTruoc > 0) coSo++;
        // Tồn mức sản phẩm = Σ tồn mọi biến thể, đúng `currentStock` của báo cáo.
        if (n) expect(x.ton, `${x.ten} tồn`).toBe(n.currentStock);
      }
      expect(coSo).toBeGreaterThan(0);
    });
  }

  it("ví dụ tính tay: sản phẩm A, mọi kênh, kỳ tính và kỳ so sánh", async () => {
    const d = await docDayDu(TAT_CA_KENH);
    const a = d.dong.find((x) => x.id === sanPham.p1) as DongSanPham;
    // Kỳ tính: v1 = 2+1+3 = 6 cái, v2 = 2+1 = 3 cái; 30/11 23:59:59 và 19/12 00:00 nằm NGOÀI.
    expect(a.daBan).toBe(9);
    expect(a.doanhThu).toBe(65_666 + 33_333 + 99_992 + 44_441 + 22_222);
    expect(a.giaVonKy).toBe(6 * GIA_VON.v1);
    expect(a.lai).toBe(a.doanhThu - 6 * GIA_VON.v1);
    expect(a.laiChuaDu).toBe(true);
    // Kỳ so sánh: 01/11 00:00 vào, 31/10 23:59:59 và 19/11 00:00 ra ⇒ v1 = 4+2, v2 = 1.
    expect(a.daBanTruoc).toBe(7);
    expect(a.doanhThuTruoc).toBe(133_332 + 66_666 + 22_222);
    // Tốc độ = 30 ngày gần nhất (19/11 → 18/12) ÷ 30: v1 = 6+5+2+1+3 = 17, v2 = 3+2+1 = 6.
    expect(a.tocDo).toBeCloseTo(23 / 30, 10);
  });
});

describe("khớp computeProductReport — từng biến thể, bốn cửa sổ, từng kênh", () => {
  const cuaSo = [
    ["nay", { from: CUA_SO.nay.tu, to: CUA_SO.nay.den }],
    ["truoc", { from: CUA_SO.truoc.tu, to: CUA_SO.truoc.den }],
    ["ngay30", { from: CUA_SO.ngay30.tu, to: CUA_SO.ngay30.den }],
    ["ngay60", { from: CUA_SO.ngay60.tu, to: CUA_SO.ngay60.den }],
  ] as const;
  for (const [ten, range] of cuaSo) {
    for (const kenh of TAT_CA_VA_NAM) {
      it(`${ten} · ${kenh}`, async () => {
        const kenhId = kenh === TAT_CA_KENH ? undefined : kenh;
        const [gop, kq] = await Promise.all([docGopBanSanPham(CUA_SO), baoCao(range, kenhId)]);
        if (!kq.coQuyenGiaVon) throw new Error("cần quyền giá vốn");
        const mong = new Map<string, { q: number; dt: number }>();
        for (const p of kq.rows) for (const s of p.skus) if (s.variantId) mong.set(s.variantId, { q: s.soldQty, dt: s.revenue });
        const co = new Map<string, { q: number; dt: number }>();
        for (const d of gop.dongGop) {
          if (kenhId && d.kenhId !== kenhId) continue;
          const x = co.get(d.variantId) ?? { q: 0, dt: 0 };
          x.q += d[ten].soLuong;
          x.dt += d[ten].doanhThu;
          co.set(d.variantId, x);
        }
        for (const [id, x] of co) if (x.q === 0 && x.dt === 0) co.delete(id);
        expect(Object.fromEntries(co)).toEqual(Object.fromEntries(mong));
      });
    }
  }
});

describe("Σ kênh = tất cả (5 kênh)", () => {
  it("đã bán, doanh thu, giá vốn kỳ, lãi từng sản phẩm, cả kỳ tính lẫn kỳ so sánh", async () => {
    const [tat, ...tung] = await Promise.all(TAT_CA_VA_NAM.map(docDayDu));
    for (const x of tat.dong) {
      const cua = (d: DuLieuTrangSanPham) => d.dong.find((y) => y.id === x.id) as DongSanPham;
      for (const f of ["daBan", "doanhThu", "giaVonKy", "lai", "daBanTruoc", "doanhThuTruoc", "laiTruoc"] as const) {
        expect(tung.reduce((a, d) => a + cua(d)[f], 0), `${x.ten} ${f}`).toBe(x[f]);
      }
    }
    expect(tat.theSo.daBan.nay).toBe(tung.reduce((a, d) => a + d.theSo.daBan.nay, 0));
    expect(tat.theSo.doanhThu.truoc).toBe(tung.reduce((a, d) => a + d.theSo.doanhThu.truoc, 0));
  });
  it("tổng tất cả == Σ toàn bộ đơn hợp lệ của báo cáo không lọc kênh (bỏ nhóm SKU không khớp)", async () => {
    const [d, nay] = await Promise.all([docDayDu(TAT_CA_KENH), theoSanPham(KY_TINH)]);
    const baoCaoTong = [...nay.values()].filter((p) => p.productId !== UNMATCHED_PRODUCT_ID);
    expect(d.theSo.daBan.nay).toBe(baoCaoTong.reduce((a, p) => a + p.soldQty, 0));
    expect(d.theSo.doanhThu.nay).toBe(baoCaoTong.reduce((a, p) => a + p.revenue, 0));
    expect(d.theSo.lai.nay).toBe(baoCaoTong.reduce((a, p) => a + p.grossProfit, 0));
  });
});

describe("đơn không hợp lệ không lọt", () => {
  it("đơn RETURNED/CANCELLED trong cửa sổ không vào số bán; đơn bù vào như đơn thường", async () => {
    const d = await docDayDu(TAT_CA_KENH);
    const mu = d.dong.find((x) => x.id === sanPham.p3) as DongSanPham;
    // Mũ C: đơn 17/12 (bù, vào doanh thu) 2 + đơn 10/12 6 = 8; đơn RETURNED 10 cái KHÔNG tính.
    expect(mu.daBan).toBe(8);
    const quan = d.dong.find((x) => x.id === sanPham.p2) as DongSanPham;
    // Quần B: 1 (01/12) + 2 (đơn bù 17/12) = 3; đơn CANCELLED 15 cái và đơn huỷ ở kênh khác KHÔNG tính.
    expect(quan.daBan).toBe(3);
    expect(mu.nhan).toContain("het-hang");
  });
  it("kênh chỉ có đơn huỷ không có nút; kênh lạ hoặc kênh không đơn ⇒ về tất cả và loader trả lại trạng thái đã chuẩn hoá", async () => {
    const d = await docDayDu(KENH_CHI_DON_HUY);
    expect(d.kenhLoc.map((k) => k.id)).toEqual(["shopee", "tiktok", "facebook", "website", "direct"]);
    expect(d.thamSo.kenh).toBe(TAT_CA_KENH);
    expect((await docDayDu("khong-ton-tai")).thamSo.kenh).toBe(TAT_CA_KENH);
    expect((await docDayDu("tiktok")).thamSo.kenh).toBe("tiktok");
  });
  it("dòng hàng không khớp biến thể đếm riêng, đúng số của nhóm SKU không khớp ở báo cáo sản phẩm", async () => {
    const [d, nay] = await Promise.all([docDayDu(TAT_CA_KENH), theoSanPham(KY_TINH)]);
    const lạ = nay.get(UNMATCHED_PRODUCT_ID);
    expect(d.dongKhongKhopSku).toEqual({ soDong: 2, soCai: lạ?.soldQty, doanhThu: lạ?.revenue });
    expect(d.dongKhongKhopSku).toEqual({ soDong: 2, soCai: 3, doanhThu: 38_000 + 36_000 });
    // Ghi chú theo kênh đang chọn, như mọi số khác trên trang.
    expect((await docDayDu("shopee")).dongKhongKhopSku).toEqual({ soDong: 1, soCai: 1, doanhThu: 38_000 });
    expect((await docDayDu("direct")).dongKhongKhopSku).toEqual({ soDong: 1, soCai: 2, doanhThu: 36_000 });
    expect((await docDayDu("tiktok")).dongKhongKhopSku).toBeNull();
  });
});

describe("nét 30 ngày và ngày bán đầu", () => {
  it("Σ 30 số của nét == số bán 30 ngày cùng kênh của sản phẩm (đối chiếu computeProductReport)", async () => {
    for (const kenh of TAT_CA_VA_NAM) {
      const [d, ngay30] = await Promise.all([docDayDu(kenh), theoSanPham({ from: CUA_SO.ngay30.tu, to: CUA_SO.ngay30.den }, kenh === TAT_CA_KENH ? undefined : kenh)]);
      for (const x of d.dong) {
        const tong = (x.chuoi30 ?? []).reduce((a, b) => a + b, 0);
        expect(tong, `${kenh} ${x.ten}`).toBe(ngay30.get(x.id)?.soldQty ?? 0);
        if (x.chuoi30) expect(x.chuoi30).toHaveLength(30);
      }
    }
  });
  it("đơn đúng ngày: 19/11 là ô đầu, 30/11 là ô 12, 18/12 là ô cuối; đơn 19/12 không có mặt", async () => {
    const d = await docDayDu(TAT_CA_KENH);
    const a = d.dong.find((x) => x.id === sanPham.p1) as DongSanPham;
    expect(a.chuoi30?.[0]).toBe(6);
    expect(a.chuoi30?.[11]).toBe(5 + 3);
    expect(a.chuoi30?.[29]).toBe(3 + 1);
    const tat = d.dong.find((x) => x.id === sanPham.p5) as DongSanPham;
    expect(tat.chuoi30?.[0]).toBe(5);
  });
  it("ngày bán đầu tính trong 60 ngày: 20/10 vào, 19/10 23:59:59 ra", async () => {
    const gop = await docGopBanSanPham(CUA_SO);
    const ngayDau = (v: string, k: string) => gop.dongGop.find((x) => x.variantId === v && x.kenhId === k)?.ngayBanDau;
    expect(ngayDau(bienThe.v1, "shopee")).toBe("2026-10-20");
    expect(ngayDau(bienThe.v1, "tiktok")).toBe("2026-10-31");
  });
});

describe("bản che", () => {
  it("không đưa giá vốn vào câu SELECT nào; đối chứng đủ quyền thì có", async () => {
    const raw = vi.spyOn(prisma, "$queryRaw");
    const sp = vi.spyOn(prisma.product, "findMany");
    await docChe(TAT_CA_KENH);
    const cauRaw = raw.mock.calls.map((c) => JSON.stringify(c[0])).join("\n");
    expect(cauRaw).not.toMatch(/costPrice/);
    expect(JSON.stringify(sp.mock.calls)).not.toMatch(/costPrice/);
    raw.mockClear();
    sp.mockClear();
    await docDayDu(TAT_CA_KENH);
    expect(JSON.stringify(sp.mock.calls)).toMatch(/costPrice/);
    expect(raw.mock.calls.map((c) => JSON.stringify(c[0])).join("\n")).toMatch(/costPrice/);
  });
  it("kết quả chuỗi hoá không chứa giá vốn, lãi hay số Pancake nào của dữ liệu", async () => {
    const che = await docChe(TAT_CA_KENH);
    const json = boMaNgauNhien(JSON.stringify(che));
    for (const v of Object.values(GIA_VON)) if (v > 0) expect(json).not.toContain(String(v));
    for (const t of ["costPrice", "giaVon", "laiTruoc", "giaTriTon", "vonNam", "pancake", "Pancake"]) expect(json, t).not.toContain(t);
    expect(che.coQuyenGiaVon).toBe(false);
  });
  it("số bán + tồn của bản che == bản đủ quyền (chỉ cắt giá vốn/lãi)", async () => {
    const [che, day] = await Promise.all([docChe("shopee"), docDayDu("shopee")]);
    expect(che.dong.map((x) => [x.id, x.daBan, x.doanhThu, x.ton, x.tocDo, x.conBanDuoc])).toEqual(day.dong.map((x) => [x.id, x.daBan, x.doanhThu, x.ton, x.tocDo, x.conBanDuoc]));
    expect(che.theSo.tongTon).toBe(day.theSo.tongTon);
    expect(che.dong.flatMap((x) => x.nhan)).not.toContain("chua-co-gia-von");
  });
});

describe("giá trị tồn theo giá vốn (tính tay từ bộ dữ liệu)", () => {
  // Tồn × giá vốn của mã ĐÃ có giá vốn; mã giá vốn 0 bị LOẠI khỏi tổng (không coi như tồn miễn phí) và đánh dấu để giao
  // diện ghi "chưa gồm mã thiếu giá vốn". Bộ seed: GA-1 12×30.017, GB-1 3×12.349, GC-1 tồn 0, GD-1 30×25.001; GA-2 (tồn 40)
  // và GE-1 (tồn 50) giá vốn 0.
  const GIA_TRI_TON_MONG_DOI = 12 * 30_017 + 3 * 12_349 + 0 * 8_123 + 30 * 25_001;

  it("tổng thẻ = Σ tồn × giá vốn các mã đã có giá vốn; 2 sản phẩm còn tồn mà thiếu giá vốn được đếm", async () => {
    const d = await docDayDu(TAT_CA_KENH);
    expect(d.theSo.giaTriTon).toBe(GIA_TRI_TON_MONG_DOI);
    expect(d.theSo.soSanPhamThieuGiaVonCoTon).toBe(2);
    expect(d.dong.reduce((a, x) => a + x.giaTriTon, 0)).toBe(GIA_TRI_TON_MONG_DOI);
  });

  it("từng sản phẩm: giá trị tồn đúng, cờ tonThieuGiaVon chỉ bật khi có mã giá vốn 0 CÒN tồn", async () => {
    const d = await docDayDu(TAT_CA_KENH);
    const theoId = new Map(d.dong.map((x) => [x.id, x]));
    expect(theoId.get(sanPham.p1)).toMatchObject({ giaTriTon: 12 * 30_017, tonThieuGiaVon: true }); // GA-2 giá vốn 0, tồn 40
    expect(theoId.get(sanPham.p2)).toMatchObject({ giaTriTon: 3 * 12_349, tonThieuGiaVon: false });
    expect(theoId.get(sanPham.p3)).toMatchObject({ giaTriTon: 0, tonThieuGiaVon: false });
    expect(theoId.get(sanPham.p4)).toMatchObject({ giaTriTon: 30 * 25_001, tonThieuGiaVon: false });
    expect(theoId.get(sanPham.p5)).toMatchObject({ giaTriTon: 0, tonThieuGiaVon: true }); // GE-1 giá vốn 0, tồn 50
  });

  it("không phụ thuộc kênh đang xem (tồn là của kho, không theo kênh)", async () => {
    for (const k of NAM_KENH) expect((await docDayDu(k)).theSo.giaTriTon).toBe(GIA_TRI_TON_MONG_DOI);
  });
});

describe("khối lệch Pancake nạp trễ", () => {
  it("đủ quyền: trả Promise; Bronze trống ⇒ không lệch, không ném", async () => {
    const d = await docDayDu(TAT_CA_KENH);
    const kq = await d.lechPancake;
    expect(kq.ok).toBe(true);
    if (kq.ok) expect(kq.duLieu.nhom.soLuong).toBe(0);
  });
});
