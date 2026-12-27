import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/quyen/nguoi-dung-phien", async (importActual) => {
  const that = await importActual<typeof import("@/lib/quyen/nguoi-dung-phien")>();
  return { ...that, docNguoiDungPhien: vi.fn(async () => null) };
});
vi.mock("@/lib/date-range-cookie-server", () => ({ docLuaChonDaLuu: vi.fn(async () => null) }));

import type { OrderStatus } from "@/generated/prisma/client";
import { GET } from "@/app/api/san-pham/chua-co-ma/route";
import { parseDateRange } from "@/lib/date-range";
import { prisma } from "@/lib/prisma";
import { docNguoiDungPhien } from "@/lib/quyen/nguoi-dung-phien";
import { docGopBanSanPham, dungCuaSoDoc, tongKhongKhop } from "@/lib/san-pham/doc/sql-gop-ban-san-pham";
import { TAT_CA_KENH } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import type { DongHangChuaCoMa, TrangHangChuaCoMa } from "@/lib/san-pham/kieu-hang-ban-chua-co-ma";

import { seedReference, truncateBusinessTables } from "./helpers/test-db";
import { ACTOR_API_SAN_PHAM, moiKhoaJson, NGUOI_DAY_DU, nguoiThieuGiaVon, req } from "./san-pham/ho-tro-api-san-pham";

/** `GET /api/san-pham/chua-co-ma`: Σ danh sách = ghi chú tổng, đơn hoàn/hủy không lọt, biên ngày giờ VN, quyền. */

const NOW = new Date("2026-12-18T12:00:00+07:00");

type Don = { ma: string; kenh: string; status?: OrderStatus; luc: string; dong: { ten: string; sl: number; gia: number; giam?: number; coMa?: boolean }[] };
const DON: Don[] = [
  { ma: "CCM-DAU", kenh: "shopee", luc: "2026-12-01T00:00:00+07:00", dong: [{ ten: "Mép đầu", sl: 1, gia: 11_111 }] },
  { ma: "CCM-TRUOC", kenh: "shopee", luc: "2026-11-30T23:59:59+07:00", dong: [{ ten: "Trước mép", sl: 4, gia: 10_000 }] },
  { ma: "CCM-2330", kenh: "tiktok", luc: "2026-12-05T23:30:00+07:00", dong: [{ ten: "Tối mùng năm", sl: 2, gia: 30_000, giam: 5_000 }] },
  { ma: "CCM-0030", kenh: "tiktok", luc: "2026-12-06T00:30:00+07:00", dong: [{ ten: "Sáng mùng sáu", sl: 1, gia: 7_000 }, { ten: "Có mã", sl: 9, gia: 1_000, coMa: true }] },
  { ma: "CCM-HOAN", kenh: "shopee", status: "RETURNED", luc: "2026-12-07T10:00:00+07:00", dong: [{ ten: "Đơn hoàn", sl: 5, gia: 99_000 }] },
  { ma: "CCM-HUY", kenh: "shopee", status: "CANCELLED", luc: "2026-12-07T11:00:00+07:00", dong: [{ ten: "Đơn hủy", sl: 5, gia: 99_000 }] },
  // 22 dòng cho phân trang.
  { ma: "CCM-NHIEU", kenh: "direct", luc: "2026-12-10T10:00:00+07:00", dong: Array.from({ length: 22 }, (_, i) => ({ ten: `Hàng ${i}`, sl: 1, gia: 1_000 + i })) },
];

let bienThe = "";
const idDon = new Map<string, string>();

const goi = async (qs: string) => {
  const res = await GET(req(`/api/san-pham/chua-co-ma?${qs}`));
  expect(res.status, qs).toBe(200);
  expect(res.headers.get("Cache-Control")).toBe("no-store");
  return (await res.json()) as TrangHangChuaCoMa;
};
async function moiDong(qs: string): Promise<{ dong: DongHangChuaCoMa[]; tong: TrangHangChuaCoMa["tong"] }> {
  const dau = await goi(qs);
  const dong = [...dau.dong];
  for (let t = 2; t <= dau.tongTrang; t++) dong.push(...(await goi(`${qs}&trang=${t}`)).dong);
  return { dong, tong: dau.tong };
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await seedReference();
  await truncateBusinessTables();
  const sp = await prisma.product.create({
    data: { pancakeId: "CCM-P", name: "SP", syncedAt: NOW, variants: { create: { pancakeId: "CCM-V", label: "M", sku: "CCM-SKU", costPrice: 31_337, syncedAt: NOW } } },
    include: { variants: true },
  });
  bienThe = sp.variants[0].id;
  for (const d of DON) {
    const luc = new Date(d.luc);
    const o = await prisma.order.create({
      data: {
        pancakeId: d.ma, code: d.ma, channelId: d.kenh, status: d.status ?? "COMPLETED", orderedAt: luc, syncedAt: luc,
        itemsTotal: d.dong.reduce((s, x) => s + x.sl * x.gia - (x.giam ?? 0), 0),
        items: { create: d.dong.map((x) => ({ variantId: x.coMa ? bienThe : null, sku: "", productName: x.ten, quantity: x.sl, unitPrice: x.gia, lineDiscount: x.giam ?? 0 })) },
      },
    });
    idDon.set(d.ma, o.id);
  }
}, 60_000);
beforeEach(() => {
  vi.mocked(docNguoiDungPhien).mockResolvedValue(NGUOI_DAY_DU);
});
afterAll(async () => {
  vi.useRealTimers();
  await prisma.auditLog.deleteMany({ where: { actorId: ACTOR_API_SAN_PHAM } });
  await truncateBusinessTables();
  await prisma.$disconnect();
});

describe("số khớp ghi chú tổng", () => {
  const KY = [["2026-12-01", "2026-12-18"], ["2026-11-01", "2026-11-30"], ["2026-12-05", "2026-12-05"], ["2026-12-07", "2026-12-07"]] as const;
  for (const [tu, den] of KY) {
    it.each([TAT_CA_KENH, "shopee", "tiktok", "direct"])(`${tu} → ${den}, kênh %s: Σ danh sách = ghi chú`, async (kenh) => {
      const range = parseDateRange({ tu, den })!;
      const ghiChu = tongKhongKhop((await docGopBanSanPham(dungCuaSoDoc(range, range, NOW))).khongKhopTheoKenh, kenh) ?? { soDong: 0, soCai: 0, doanhThu: 0 };
      const { dong, tong } = await moiDong(`tu=${tu}&den=${den}&kenh=${kenh}`);
      expect(tong).toEqual(ghiChu);
      expect({
        soDong: dong.length,
        soCai: dong.reduce((s, d) => s + d.soLuong, 0),
        doanhThu: dong.reduce((s, d) => s + d.doanhThu, 0),
      }).toEqual(ghiChu);
    });
  }

  it("đơn hoàn/hủy và dòng đã có mã không lọt; 23:30 và 00:30 giờ VN đúng ngày; mép đầu kỳ đúng", async () => {
    const ten = async (qs: string) => (await moiDong(qs)).dong.map((d) => d.tenHang);
    expect(await ten("tu=2026-12-05&den=2026-12-05")).toEqual(["Tối mùng năm"]);
    expect(await ten("tu=2026-12-06&den=2026-12-06")).toEqual(["Sáng mùng sáu"]);
    expect(await ten("tu=2026-12-07&den=2026-12-07")).toEqual([]);
    expect(await ten("tu=2026-12-01&den=2026-12-01")).toEqual(["Mép đầu"]);
    expect(await ten("tu=2026-11-30&den=2026-11-30")).toEqual(["Trước mép"]);
  });

  it("doanh thu dòng = đơn giá × số lượng − giảm giá dòng", async () => {
    const [d] = (await goi("tu=2026-12-05&den=2026-12-05")).dong;
    expect(d).toMatchObject({ soLuong: 2, doanhThu: 55_000, kenh: { ten: expect.any(String) } });
  });

  it("phân trang 20 dòng, không trùng không sót; trang vượt ⇒ trang cuối", async () => {
    const qs = "tu=2026-12-10&den=2026-12-10";
    const [t1, t2, t9] = await Promise.all([goi(qs), goi(`${qs}&trang=2`), goi(`${qs}&trang=9`)]);
    expect([t1.dong.length, t2.dong.length, t1.tongTrang]).toEqual([20, 2, 2]);
    expect(new Set([...t1.dong, ...t2.dong].map((d) => d.tenHang)).size).toBe(22);
    expect(t9).toEqual(t2);
  });

  it("dòng được ghép mã thì tự rời danh sách", async () => {
    const qs = "tu=2026-12-06&den=2026-12-06";
    const dong = await prisma.orderItem.findFirstOrThrow({ where: { productName: "Sáng mùng sáu" } });
    await prisma.orderItem.update({ where: { id: dong.id }, data: { variantId: bienThe } });
    try {
      expect((await goi(qs)).dong).toEqual([]);
    } finally {
      await prisma.orderItem.update({ where: { id: dong.id }, data: { variantId: null } });
    }
  });
});

describe("quyền", () => {
  const QS = "tu=2026-11-30&den=2026-12-18";

  it("chưa đăng nhập ⇒ 401; thiếu san-pham:xem ⇒ 403", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(null);
    expect((await GET(req(`/api/san-pham/chua-co-ma?${QS}`))).status).toBe(401);
    vi.mocked(docNguoiDungPhien).mockResolvedValue(nguoiThieuGiaVon(["don-hang:xem"]));
    expect((await GET(req(`/api/san-pham/chua-co-ma?${QS}`))).status).toBe(403);
  });

  it("có don-hang:xem ⇒ mã đơn + link mở đúng đơn, kèm tháng đặt đơn", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(nguoiThieuGiaVon(["san-pham:xem", "don-hang:xem"]));
    const kq = await goi("tu=2026-11-30&den=2026-11-30");
    expect(kq.coXemDon).toBe(true);
    expect(kq.dong[0].don).toEqual({
      ma: "CCM-TRUOC",
      href: `/don-hang?ngay_tu=2026-11-01&ngay_den=2026-11-30&don=${idDon.get("CCM-TRUOC")}`,
    });
  });

  it("thiếu don-hang:xem ⇒ JSON không chứa mã đơn, id đơn hay link; vẫn đủ dòng", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(nguoiThieuGiaVon(["san-pham:xem"]));
    const kq = await goi(QS);
    expect(kq.coXemDon).toBe(false);
    expect(kq.tong.soDong).toBe(26);
    const json = JSON.stringify(kq);
    expect(json).not.toContain("CCM-");
    expect(json).not.toContain("don-hang");
    for (const id of idDon.values()) expect(json).not.toContain(id);
    expect([...moiKhoaJson(kq.dong)].sort()).toEqual(["doanhThu", "kenh", "luc", "mau", "soLuong", "ten", "tenHang"]);
  });

  it("không trả giá vốn cho ai", async () => {
    expect(JSON.stringify(await goi(QS))).not.toContain("31337");
  });
});
