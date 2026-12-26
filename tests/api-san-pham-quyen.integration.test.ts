import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Người gọi GIẢ cho cổng route + cookie kỳ giả (route test không có request thật).
vi.mock("@/lib/quyen/nguoi-dung-phien", async (importActual) => {
  const that = await importActual<typeof import("@/lib/quyen/nguoi-dung-phien")>();
  return { ...that, docNguoiDungPhien: vi.fn(async () => null) };
});
vi.mock("@/lib/date-range-cookie-server", () => ({ docLuaChonDaLuu: vi.fn(async () => null) }));

import { GET as chiTiet } from "@/app/api/san-pham/chi-tiet/route";
import { GET as xuat } from "@/app/api/export/san-pham/route";
import { docLuaChonDaLuu } from "@/lib/date-range-cookie-server";
import { prisma } from "@/lib/prisma";
import { docNguoiDungPhien } from "@/lib/quyen/nguoi-dung-phien";
import { docChiTietSanPham } from "@/lib/san-pham/doc/doc-chi-tiet-san-pham";
import { TAT_CA_KENH, type ChiTietSanPham, type ChiTietSanPhamTheoQuyen } from "@/lib/san-pham/kieu-du-lieu-san-pham";

import { seedReference, truncateBusinessTables } from "./helpers/test-db";
import { ACTOR_API_SAN_PHAM, moiKhoaJson, NGUOI_DAY_DU, nguoiThieuGiaVon, req } from "./san-pham/ho-tro-api-san-pham";
import { boMaNgauNhien, donSoLieuSanPham, GIA_VON, KY_SO_SANH, KY_TINH, NOW, seedSoLieuSanPham, type IdBienThe, type IdSanPham } from "./san-pham/seed-so-lieu-san-pham";

/**
 * `GET /api/san-pham/chi-tiet` (ngăn kéo) + cổng của `GET /api/export/san-pham`. Gọi thẳng handler — không server,
 * không cookie. Đồng hồ cố định 18/12/2026 12:00 để "hôm nay" khớp bộ dữ liệu hư cấu.
 *
 * Giá vốn của bộ seed (30.017 / 12.349 / 8.123 / 25.001) là số lẻ riêng: JSON của bản che không được chứa chúng, cũng
 * không được có khoá giá vốn / lãi nào.
 */

let sanPham: IdSanPham;
let bienThe: IdBienThe;
/** Khoá nào có dạng này trong bản che là rò nghĩa giá vốn / lãi / biên (không phân hoa thường, quét đệ quy). */
const MAU_KHOA_GIA_VON = /gia.?von|cost|lai|bien|margin|profit/i;
/**
 * Khoá TRÙNG mẫu nhưng vô hại — mỗi khoá một lý do, thêm khoá mới phải có lý do ở đây:
 *  - `coQuyenGiaVon`: cờ quyền của chính bản che (luôn `false`, được khẳng định ngay ở ca), không mang số nào.
 */
const KHOA_LANH: ReadonlySet<string> = new Set(["coQuyenGiaVon"]);
const KY_URL = "tu=2026-12-01&den=2026-12-18";
const goi = (qs: string) => chiTiet(req(`/api/san-pham/chi-tiet?${qs}`));
const CHE = () => vi.mocked(docNguoiDungPhien).mockResolvedValue(nguoiThieuGiaVon());
const DU = () => vi.mocked(docNguoiDungPhien).mockResolvedValue(NGUOI_DAY_DU);
const nhatKy = (hanhDong: string) => prisma.auditLog.findMany({ where: { actorId: ACTOR_API_SAN_PHAM, hanhDong } });

/** Số "đã bán kỳ này" của một mã trong JSON ngăn kéo. */
const daBanMa = (ct: ChiTietSanPhamTheoQuyen, variantId: string) => ct.ma.find((m) => m.variantId === variantId)?.daBan;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await seedReference();
  await truncateBusinessTables();
  ({ sanPham, bienThe } = await seedSoLieuSanPham());
}, 60_000);
beforeEach(async () => {
  await prisma.auditLog.deleteMany({ where: { actorId: ACTOR_API_SAN_PHAM } });
  vi.mocked(docLuaChonDaLuu).mockResolvedValue(null);
});
afterAll(async () => {
  vi.useRealTimers();
  await prisma.auditLog.deleteMany({ where: { actorId: ACTOR_API_SAN_PHAM } });
  await truncateBusinessTables();
  await donSoLieuSanPham();
  await prisma.$disconnect();
});

describe("cổng quyền của hai route", () => {
  it("chưa đăng nhập ⇒ 401 ở cả chi tiết lẫn xuất", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(null);
    expect((await goi(`sp=${sanPham.p1}`)).status).toBe(401);
    expect((await xuat(req("/api/export/san-pham"))).status).toBe(401);
  });

  it("thiếu san-pham:xem (chỉ có xuat-du-lieu) ⇒ 403 ở cả hai + nhật ký TU_CHOI_QUYEN, không dữ liệu", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(nguoiThieuGiaVon(["xuat-du-lieu"]));
    const a = await goi(`sp=${sanPham.p1}`);
    expect(a.status).toBe(403);
    expect(await a.json()).toEqual({ error: expect.any(String), code: "KHONG_CO_QUYEN" });
    expect((await xuat(req("/api/export/san-pham"))).status).toBe(403);
    expect(await nhatKy("TU_CHOI_QUYEN")).toHaveLength(2);
    expect(await nhatKy("XUAT_FILE")).toHaveLength(0);
  });

  it("có san-pham:xem nhưng thiếu xuat-du-lieu: chi tiết 200, xuất 403 + nhật ký đúng quyền thiếu", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(nguoiThieuGiaVon(["san-pham:xem"]));
    expect((await goi(`sp=${sanPham.p1}&${KY_URL}`)).status).toBe(200);
    expect((await xuat(req("/api/export/san-pham"))).status).toBe(403);
    const loi = await nhatKy("TU_CHOI_QUYEN");
    expect(loi).toHaveLength(1);
    expect(loi[0].ghiChu).toEqual({ quyenThieu: "xuat-du-lieu" });
    expect(await nhatKy("XUAT_FILE")).toHaveLength(0);
  });
});

describe("chi tiết — nội dung theo quyền", () => {
  /** Route chỉ gửi 30 ngày gần nhất của chuỗi 60 ngày mà loader dựng. */
  const nguon = async (productId: string, quyen: boolean, kenh = TAT_CA_KENH) => {
    const ct = await docChiTietSanPham({ productId, kenh, kyTinh: KY_TINH, kySoSanh: KY_SO_SANH, quyen: { coQuyenGiaVon: quyen }, now: NOW });
    return ct && { ...ct, chuoiNgay: ct.chuoiNgay.slice(-30) };
  };

  it("chuỗi ngày gửi cho ngăn kéo = đúng 30 ngày gần nhất (đuôi của chuỗi 60 ngày), cả bản che", async () => {
    for (const quyen of [true, false]) {
      if (quyen) DU();
      else CHE();
      const json = (await (await goi(`sp=${sanPham.p1}&${KY_URL}`)).json()) as ChiTietSanPhamTheoQuyen;
      const day = await docChiTietSanPham({ productId: sanPham.p1, kenh: TAT_CA_KENH, kyTinh: KY_TINH, kySoSanh: KY_SO_SANH, quyen: { coQuyenGiaVon: quyen }, now: NOW });
      expect(day?.chuoiNgay).toHaveLength(60);
      expect(json.chuoiNgay).toHaveLength(30);
      expect(json.chuoiNgay).toEqual(JSON.parse(JSON.stringify(day!.chuoiNgay.slice(-30))));
    }
  });

  it("đủ quyền: 200, không lưu cache, đúng bản đủ quyền của loader", async () => {
    DU();
    const res = await goi(`sp=${sanPham.p1}&${KY_URL}`);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const json = (await res.json()) as ChiTietSanPham;
    expect(json.coQuyenGiaVon).toBe(true);
    expect(json).toEqual(JSON.parse(JSON.stringify(await nguon(sanPham.p1, true))));
    expect(json.ma.find((m) => m.variantId === bienThe.v1)?.giaVon).toBe(GIA_VON.v1);
  });

  it("thiếu quyền giá vốn: bản che dựng ở server — JSON không có khoá giá vốn/lãi, không có số giá vốn nào", async () => {
    CHE();
    for (const p of [sanPham.p1, sanPham.p2, sanPham.p3, sanPham.p4, sanPham.p5]) {
      const res = await goi(`sp=${p}&${KY_URL}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      const tho = await res.text();
      const json = JSON.parse(tho);
      expect(json.coQuyenGiaVon).toBe(false);
      expect(json).toEqual(JSON.parse(JSON.stringify(await nguon(p, false))));
      // Quét MỌI khoá lồng nhau bằng mẫu không phân hoa/thường — bắt cả khoá đặt tên mới ("laiChuaDu", "bienLoiNhuan",
      // "marginPct"…) mà danh sách tên cụ thể sẽ bỏ lọt.
      const khoaBiCam = [...moiKhoaJson(json)].filter((k) => MAU_KHOA_GIA_VON.test(k) && !KHOA_LANH.has(k));
      expect(khoaBiCam, "khoá mang nghĩa giá vốn/lãi/biên trong bản che").toEqual([]);
      for (const so of Object.values(GIA_VON).filter((x) => x > 0)) expect(boMaNgauNhien(tho)).not.toContain(String(so));
    }
  });

  it("không ghi gì vào DB (số dòng nhật ký không đổi sau nhiều lần đọc)", async () => {
    DU();
    const truoc = await prisma.auditLog.count();
    await goi(`sp=${sanPham.p1}&${KY_URL}`);
    await goi(`sp=${sanPham.p2}&${KY_URL}`);
    expect(await prisma.auditLog.count()).toBe(truoc);
  });
});

describe("chi tiết — sản phẩm không hợp lệ ⇒ 404 gọn", () => {
  const MA_LA = ["", "   ", "khong-co-san-pham-nay", "x".repeat(121), "' OR 1=1 --", "../../etc/passwd", "%00"];

  for (const dang of ["đủ quyền", "bản che"]) {
    it(`${dang}: thiếu/rỗng/lạ/quá dài/tiêm SQL ⇒ 404 cùng một thân, không lộ chi tiết lỗi`, async () => {
      if (dang === "bản che") CHE();
      else DU();
      const thieu = await goi(KY_URL);
      expect(thieu.status).toBe(404);
      const than = await thieu.json();
      expect(than).toEqual({ error: "Không tìm thấy sản phẩm", code: "KHONG_TIM_THAY" });
      expect(thieu.headers.get("Cache-Control")).toBe("no-store");
      for (const ma of MA_LA) {
        const res = await goi(`sp=${encodeURIComponent(ma)}&${KY_URL}`);
        expect(res.status, `sp="${ma}"`).toBe(404);
        expect(await res.json()).toEqual(than);
      }
    });
  }

  it("lỗi đọc DB ⇒ 500 chung chung, thông điệp lỗi chỉ ở log máy chủ", async () => {
    DU();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const hong = vi.spyOn(prisma.channel, "findMany").mockRejectedValueOnce(new Error("CHI-TIET-LOI-NOI-BO-123"));
    const res = await goi(`sp=${sanPham.p1}&${KY_URL}`);
    expect(res.status).toBe(500);
    const tho = await res.text();
    expect(tho).not.toContain("CHI-TIET-LOI-NOI-BO-123");
    expect(JSON.parse(tho)).toEqual({ error: "Không tải được chi tiết sản phẩm", code: "LOI_HE_THONG" });
    expect(log).toHaveBeenCalled();
    hong.mockRestore();
    log.mockRestore();
  });
});

describe("chi tiết — kênh và kỳ chuẩn hoá như trang", () => {
  // GA-2 (v2) kỳ 01–18/12: shopee 2 (SP-N7) + direct 1 (SP-N9, đang giao vẫn tính) = 3.
  it("kênh hợp lệ đổi số đã bán; kênh lạ / lặp tham số chuẩn hoá như trang", async () => {
    DU();
    const so = async (qs: string) => daBanMa((await (await goi(`sp=${sanPham.p1}&${KY_URL}&${qs}`)).json()) as ChiTietSanPham, bienThe.v2);
    expect(await so("")).toBe(3);
    expect(await so(`kenh=${TAT_CA_KENH}`)).toBe(3);
    expect(await so("kenh=shopee")).toBe(2);
    expect(await so("kenh=direct")).toBe(1);
    expect(await so("kenh=khong-co-kenh-nay")).toBe(3);
    expect(await so("kenh=")).toBe(3);
    expect(await so("kenh=shopee&kenh=tiktok")).toBe(2); // lấy giá trị ĐẦU như trang
  });

  it("kỳ: URL tu/den thắng cookie; không có URL thì theo cookie; kẹp như trang", async () => {
    DU();
    const so = async (qs: string) => daBanMa((await (await goi(`sp=${sanPham.p1}${qs}`)).json()) as ChiTietSanPham, bienThe.v2);
    // Cookie: 01–18/11 ⇒ GA-2 chỉ có SP-T6 (1 cái).
    vi.mocked(docLuaChonDaLuu).mockResolvedValue({ preset: "custom", range: { from: new Date(2026, 10, 1), to: new Date(2026, 10, 18, 23, 59, 59, 999) } });
    expect(await so("")).toBe(1);
    expect(await so(`&${KY_URL}`)).toBe(3);
    // `tu`/`den` hỏng ⇒ bỏ qua, rơi về cookie (không đoán kỳ khác).
    expect(await so("&tu=2026-12-99&den=2026-12-18")).toBe(1);
    // Không URL, không cookie ⇒ "Tháng này" (01–18/12 theo đồng hồ giả).
    vi.mocked(docLuaChonDaLuu).mockResolvedValue(null);
    expect(await so("")).toBe(3);
  });
});
