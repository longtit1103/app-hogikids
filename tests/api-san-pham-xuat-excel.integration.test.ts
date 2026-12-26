import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/quyen/nguoi-dung-phien", async (importActual) => {
  const that = await importActual<typeof import("@/lib/quyen/nguoi-dung-phien")>();
  return { ...that, docNguoiDungPhien: vi.fn(async () => null) };
});
vi.mock("@/lib/date-range-cookie-server", () => ({ docLuaChonDaLuu: vi.fn(async () => null) }));
vi.mock("@/lib/gia-von/doc-de-xuat-gia-von", async (goc) => {
  const that = await goc<typeof import("@/lib/gia-von/doc-de-xuat-gia-von")>();
  return { ...that, docDeXuatGiaVon: vi.fn(that.docDeXuatGiaVon) };
});

import { GET as xuat } from "@/app/api/export/san-pham/route";
import { docLuaChonDaLuu } from "@/lib/date-range-cookie-server";
import { docDeXuatGiaVon } from "@/lib/gia-von/doc-de-xuat-gia-von";
import { prisma } from "@/lib/prisma";
import { getLowStockPreview } from "@/lib/queries/variants";
import { docNguoiDungPhien } from "@/lib/quyen/nguoi-dung-phien";
import { HEADER_XUAT_MA_CHUNG, HEADER_XUAT_MA_GIA_VON, TEN_SHEET_MA } from "@/lib/san-pham/xuat-ma-san-pham-xlsx";
import {
  HEADER_XUAT_SAN_PHAM_CHUNG,
  HEADER_XUAT_SAN_PHAM_GIA_VON,
  TEN_SHEET_BANG,
  TEN_SHEET_THONG_TIN,
} from "@/lib/san-pham/xuat-san-pham-xlsx";

import { SHOP_KHO } from "./helpers/shop-ids-fixture";
import { seedReference, truncateBusinessTables } from "./helpers/test-db";
import { ACTOR_API_SAN_PHAM, docXlsx, mocChuoiMoiO, NGUOI_DAY_DU, nguoiThieuGiaVon, req } from "./san-pham/ho-tro-api-san-pham";
import { donSoLieuSanPham, GIA_VON, NOW, seedSoLieuSanPham, type IdBienThe, type IdSanPham } from "./san-pham/seed-so-lieu-san-pham";

/**
 * `GET /api/export/san-pham`: file = đúng tập đang lọc + đúng thứ tự sắp xếp, tính lại ở server; cột theo quyền; ô tiền
 * là số; ô độc là chữ trơn. Số kỳ 01–18/12/2026 của bộ seed tính tay (xem chú thích từng ca).
 *
 * Tay: Áo thun giả A (GA-1 vốn 30.017 + GA-2 vốn 0) bán 9 cái, doanh thu 198.991 + 66.663 = 265.654, có mã giá vốn 0 ⇒
 * lãi chưa đủ. Quần giả B bán 3, doanh thu 60.003, vốn 37.047, lãi 22.956, biên 38,3 %. Mũ giả C bán 8, doanh thu
 * 79.992, vốn 64.984, lãi 15.008. Váy giả D không bán. Tất giả E bán 2, doanh thu 30.034, vốn 0 ⇒ lãi chưa đủ.
 */

let sanPham: IdSanPham;
let bienThe: IdBienThe;
const KY = "tu=2026-12-01&den=2026-12-18";
const goi = (qs = "") => xuat(req(`/api/export/san-pham?${KY}${qs ? `&${qs}` : ""}`));
const DU = () => vi.mocked(docNguoiDungPhien).mockResolvedValue(NGUOI_DAY_DU);
const CHE = () => vi.mocked(docNguoiDungPhien).mockResolvedValue(nguoiThieuGiaVon());
const nhatKyXuat = () => prisma.auditLog.findMany({ where: { actorId: ACTOR_API_SAN_PHAM, hanhDong: "XUAT_FILE" } });

const A = "Áo thun giả A";
const B = "Quần giả B";
const C = "Mũ giả C";
const D = "Váy giả D";
const E = "Tất giả E";

/** SKU theo thứ tự dòng của sheet từng mã trong một lượt xuất. */
async function skuTungMa(qs = ""): Promise<string[]> {
  const res = await goi(qs);
  expect(res.status, qs).toBe(200);
  return docXlsx(await res.arrayBuffer()).bang(TEN_SHEET_MA).dong.map((d) => String(d["SKU"].v));
}

/** Đọc sheet bảng của một lượt xuất: danh sách tên sản phẩm theo thứ tự dòng. */
async function tenSanPham(qs = ""): Promise<string[]> {
  const res = await goi(qs);
  expect(res.status).toBe(200);
  return docXlsx(await res.arrayBuffer()).bang(TEN_SHEET_BANG).dong.map((d) => String(d["Sản phẩm"].v));
}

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
  vi.mocked(docDeXuatGiaVon).mockClear();
  DU();
});
afterAll(async () => {
  vi.useRealTimers();
  await prisma.auditLog.deleteMany({ where: { actorId: ACTOR_API_SAN_PHAM } });
  await prisma.rawPancakeProduct.deleteMany({});
  await truncateBusinessTables();
  await donSoLieuSanPham();
  await prisma.$disconnect();
});

describe("tập dòng và thứ tự", () => {
  it("không lọc: đủ 5 sản phẩm (mọi trang), xếp doanh thu giảm dần", async () => {
    expect(await tenSanPham()).toEqual([A, C, B, E, D]);
  });

  it("tên file + kiểu trả: attachment xlsx, không lưu cache", async () => {
    const res = await goi();
    expect(res.headers.get("Content-Disposition")).toBe('attachment; filename="san-pham-261201-261218-tat-ca.xlsx"');
    expect(res.headers.get("Content-Type")).toContain("spreadsheetml.sheet");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("lọc danh mục / tìm (bỏ dấu, theo SKU, theo tên) ⇒ đúng tập", async () => {
    expect(await tenSanPham(`dm=${encodeURIComponent("Áo")}`)).toEqual([A]);
    expect(await tenSanPham(`dm=${encodeURIComponent("Chưa phân loại")}`)).toEqual([C]);
    expect(await tenSanPham("q=GB-1")).toEqual([B]);
    expect(await tenSanPham("q=ao%20thun")).toEqual([A]);
    expect(await tenSanPham("q=khong-co-san-pham-nay")).toEqual([]);
  });

  it("lọc theo nhóm việc: đúng tập thẻ việc; link cũ ?loc=sap_het cùng nghĩa", async () => {
    // Đã bán trong kỳ mà giá vốn 0: GA-2 (Áo) và GE-1 (Tất).
    expect((await tenSanPham("loc=viec-daBanThieuGiaVon")).sort()).toEqual([A, E].sort());
    const sapHet = await tenSanPham("loc=viec-sapHet");
    expect(await tenSanPham("loc=sap_het")).toEqual(sapHet);
    expect(sapHet).toContain(C); // Mũ giả C: hết hàng mà 30 ngày qua vẫn có bán
  });

  it("sắp xếp: tên tăng dần; lãi giảm dần theo 3 nhóm (đủ số → chưa đủ → không có)", async () => {
    expect(await tenSanPham("xep=ten.tang")).toEqual([...[A, B, C, D, E]].sort((x, y) => x.localeCompare(y, "vi")));
    expect(await tenSanPham("xep=lai.giam")).toEqual([B, C, A, E, D]);
    expect(await tenSanPham("xep=lai.tang")).toEqual([C, B, E, A, D]);
    expect(await tenSanPham("xep=daBan.giam")).toEqual([A, C, B, E, D]);
  });

  it("chỉ tin tham số lọc, KHÔNG tin danh sách id của client", async () => {
    const mac = await tenSanPham();
    expect(await tenSanPham(`ids=${sanPham.p4}&id=${sanPham.p4}&sp=${sanPham.p4}&idTrongViec=${sanPham.p4}&trang=2`)).toEqual(mac);
  });

  it("kỳ: URL thắng cookie; không URL thì theo cookie", async () => {
    vi.mocked(docLuaChonDaLuu).mockResolvedValue({ preset: "custom", range: { from: new Date(2026, 10, 1), to: new Date(2026, 10, 18, 23, 59, 59, 999) } });
    const bang = async (url: string) => docXlsx(await (await xuat(req(url))).arrayBuffer()).bang(TEN_SHEET_BANG).dong.find((d) => d["Sản phẩm"].v === A);
    expect((await bang(`/api/export/san-pham?${KY}`))?.["Đã bán"].v).toBe(9);
    // Cookie 01–18/11: GA-1 6 (SP-T1 4 + SP-T6 2), GA-2 1 (SP-T6).
    expect((await bang("/api/export/san-pham"))?.["Đã bán"].v).toBe(7);
  });

  it("tập rỗng ⇒ vẫn 200, có tiêu đề, không dòng; nhật ký ghi 0 dòng", async () => {
    const res = await goi("q=khong-co-san-pham-nay");
    const bang = docXlsx(await res.arrayBuffer()).bang(TEN_SHEET_BANG);
    expect(bang.tieuDe).toEqual([...HEADER_XUAT_SAN_PHAM_CHUNG, ...HEADER_XUAT_SAN_PHAM_GIA_VON]);
    expect(bang.dong).toHaveLength(0);
    expect((await nhatKyXuat())[0].ghiChu).toMatchObject({ loaiBanGhi: "san-pham", soDong: 0 });
  });
});

describe("kênh", () => {
  it("lọc kênh: số đã bán theo kênh, tồn không đổi; tên file + sheet thông tin ghi kênh và chú thích mọi kênh", async () => {
    const tat = docXlsx(await (await goi()).arrayBuffer()).bang(TEN_SHEET_BANG).dong.find((d) => d["Sản phẩm"].v === A)!;
    const res = await goi("kenh=shopee");
    expect(res.headers.get("Content-Disposition")).toContain("-shopee.xlsx");
    const x = docXlsx(await res.arrayBuffer());
    const a = x.bang(TEN_SHEET_BANG).dong.find((d) => d["Sản phẩm"].v === A)!;
    // Áo trên shopee, kỳ 01–18/12: GA-1 2 (SP-N1) + GA-2 2 (SP-N7).
    expect(a["Đã bán"].v).toBe(4);
    expect(a["Tồn"].v).toBe(tat["Tồn"].v);
    expect(a["Tốc độ bán mỗi ngày"].v).toBe(tat["Tốc độ bán mỗi ngày"].v);
    const tt = x.bang(TEN_SHEET_THONG_TIN).dong.map((d) => `${d["Mục"].v}: ${d["Nội dung"].v}`).join("\n");
    expect(tt).toContain("Kênh: ");
    expect(tt).not.toContain("Kênh: Tất cả kênh");
    expect(tt).toContain("luôn tính trên mọi kênh");
  });

  it("kênh lạ hoặc kênh chỉ có đơn huỷ ⇒ về tất cả kênh, không chú thích kênh", async () => {
    for (const kenh of ["khong-co-kenh", "zalo-test"]) {
      const res = await goi(`kenh=${kenh}`);
      expect(res.headers.get("Content-Disposition")).toContain("-tat-ca.xlsx");
      const tt = docXlsx(await res.arrayBuffer()).bang(TEN_SHEET_THONG_TIN).dong.map((d) => String(d["Nội dung"].v)).join("\n");
      expect(tt).toContain("Tất cả kênh");
      expect(tt).not.toContain("luôn tính trên mọi kênh");
    }
  });
});

describe("đủ quyền — cột, kiểu ô, đánh dấu", () => {
  it("tiêu đề cột đúng chữ trang, không có chữ LN gộp", async () => {
    const x = docXlsx(await (await goi()).arrayBuffer());
    const bang = x.bang(TEN_SHEET_BANG);
    expect(bang.tieuDe).toEqual([...HEADER_XUAT_SAN_PHAM_CHUNG, ...HEADER_XUAT_SAN_PHAM_GIA_VON]);
    expect(bang.tieuDe).toContain("Lãi trước phí sàn và voucher");
    expect(mocChuoiMoiO(await (await goi()).arrayBuffer())).not.toMatch(/LN gộp/);
    expect(x.tenSheet).toEqual([TEN_SHEET_BANG, TEN_SHEET_MA, TEN_SHEET_THONG_TIN]);
  });

  it("ô tiền/số là SỐ nguyên (không chuỗi có dấu chấm); số tính tay khớp", async () => {
    const dong = docXlsx(await (await goi()).arrayBuffer()).bang(TEN_SHEET_BANG).dong;
    const cotSo = ["Số mã", "Đã bán", "Đã bán kỳ so sánh", "Doanh thu", "Doanh thu kỳ so sánh", "Tồn", "Số mã dưới ngưỡng", "Giá vốn kỳ này", "Giá trị tồn"];
    for (const d of dong) {
      for (const cot of cotSo) {
        expect(d[cot].t, `${d["Sản phẩm"].v} · ${cot}`).toBe("n");
        expect(Number.isInteger(d[cot].v)).toBe(true);
      }
    }
    const theoTen = new Map(dong.map((d) => [String(d["Sản phẩm"].v), d]));
    expect(theoTen.get(A)?.["Đã bán"].v).toBe(9);
    expect(theoTen.get(A)?.["Doanh thu"].v).toBe(265_654);
    expect(theoTen.get(A)?.["Giá vốn kỳ này"].v).toBe(6 * GIA_VON.v1);
    expect(theoTen.get(B)?.["Doanh thu"].v).toBe(60_003);
    expect(theoTen.get(B)?.["Giá vốn kỳ này"].v).toBe(3 * GIA_VON.v3);
    expect(theoTen.get(B)?.["Lãi trước phí sàn và voucher"]).toMatchObject({ t: "n", v: 22_956 });
    expect(theoTen.get(B)?.["Biên lãi (%)"]).toMatchObject({ t: "n", v: 38.3 });
    expect(theoTen.get(C)?.["Lãi trước phí sàn và voucher"].v).toBe(15_008);
    expect(theoTen.get(C)?.["Còn bán được (ngày)"].v).toBe(0); // hết tồn mà còn bán
  });

  it("lãi chưa đủ giá vốn: ô lãi + biên TRỐNG và có ghi chú; sản phẩm không bán: lãi/biên trống, 'Không bán 60 ngày'", async () => {
    const dong = docXlsx(await (await goi()).arrayBuffer()).bang(TEN_SHEET_BANG).dong;
    const theoTen = new Map(dong.map((d) => [String(d["Sản phẩm"].v), d]));
    for (const ten of [A, E]) {
      const d = theoTen.get(ten)!;
      expect(d["Lãi trước phí sàn và voucher"], ten).toBeUndefined();
      expect(d["Biên lãi (%)"], ten).toBeUndefined();
      expect(String(d["Ghi chú giá vốn"].v)).toContain("Lãi chưa đủ giá vốn");
      expect(d["Giá vốn kỳ này"].t).toBe("n");
    }
    const sp = theoTen.get(D)!;
    expect(sp["Đã bán"].v).toBe(0);
    expect(sp["Lãi trước phí sàn và voucher"]).toBeUndefined();
    expect(sp["Biên lãi (%)"]).toBeUndefined();
    expect(sp["Không bán"].v).toBe("Không bán 60 ngày");
    expect(sp["Còn bán được (ngày)"]).toBeUndefined(); // còn tồn mà không bán ⇒ ô trống, chữ ở cột "Không bán"
    // Sản phẩm đủ giá vốn không có ghi chú.
    expect(theoTen.get(B)?.["Ghi chú giá vốn"].v).toBe("");
  });

  it("sheet thông tin: kỳ, so sánh, kênh, bộ lọc đang áp, cách sắp, số dòng, chú thích", async () => {
    const res = await goi(`dm=${encodeURIComponent("Áo")}&xep=ton.giam`);
    const tt = new Map(docXlsx(await res.arrayBuffer()).bang(TEN_SHEET_THONG_TIN).dong.map((d) => [String(d["Mục"].v), d["Nội dung"].v]));
    expect(tt.get("Kỳ")).toBe("01/12/2026 – 18/12/2026");
    expect(String(tt.get("So sánh với"))).toContain("01/11/2026 – 18/11/2026");
    expect(tt.get("Kênh")).toBe("Tất cả kênh");
    expect(tt.get("Bộ lọc")).toBe("Danh mục: Áo");
    expect(tt.get("Sắp xếp")).toBe("Tồn, giảm dần");
    expect(tt.get("Số sản phẩm trong file")).toBe(1);
    expect(tt.get("Số mã trong file")).toBe(2);
  });
});

describe("bản che (thiếu quyền giá vốn)", () => {
  const TOKEN_CAM = ["Giá vốn", "Lãi", "Biên", "Giá trị tồn", "Pancake", "costPrice", "Chưa có giá vốn", "Bán lỗ", "vốn"];

  it("bộ cột là danh sách riêng KHÔNG có giá vốn/lãi/biên/giá trị tồn; không token cấm ở BẤT KỲ ô nào; không số giá vốn", async () => {
    CHE();
    const buf = await (await goi()).arrayBuffer();
    const x = docXlsx(buf);
    const bang = x.bang(TEN_SHEET_BANG);
    expect(bang.tieuDe).toEqual([...HEADER_XUAT_SAN_PHAM_CHUNG]);
    expect(bang.dong).toHaveLength(5);
    const moc = mocChuoiMoiO(buf);
    for (const t of TOKEN_CAM) expect(moc, `token "${t}"`).not.toContain(t);
    for (const so of Object.values(GIA_VON).filter((v) => v > 0)) expect(moc).not.toContain(String(so));
    // Tồn kho KHÔNG bị che: ai có san-pham:xem đều thấy.
    expect(bang.dong.find((d) => d["Sản phẩm"].v === B)?.["Tồn"].v).toBe(3);
  });

  it("loc/xep giá vốn bị bỏ như trang: tập + thứ tự y hệt không lọc, không suy được lãi", async () => {
    CHE();
    const mac = await tenSanPham();
    for (const qs of ["loc=viec-daBanThieuGiaVon", "loc=viec-lechPancake", "loc=chua-co-gia-von", "loc=ban-lo", "loc=thieu_gia_von", "loc=da_ban_thieu_gia_von", "xep=lai.giam", "xep=bien.tang"]) {
      expect(await tenSanPham(qs), qs).toEqual(mac);
    }
    const tt = docXlsx(await (await goi("xep=lai.giam")).arrayBuffer()).bang(TEN_SHEET_THONG_TIN).dong.map((d) => String(d["Nội dung"].v));
    expect(tt).toContain("Doanh thu, giảm dần");
    expect(tt.join("\n")).not.toContain("Nhóm việc");
  });

  it("bản che KHÔNG gọi nguồn Pancake dù xin lọc lệch Pancake", async () => {
    CHE();
    await goi("loc=viec-lechPancake");
    expect(docDeXuatGiaVon).not.toHaveBeenCalled();
  });
});

/**
 * Tay (30 ngày 19/11–18/12, mọi kênh): GA-1 bán 17, tồn 12 ⇒ 21 ngày; GA-2 bán 6, tồn 40 ⇒ 200 ngày; GB-1 bán 7, tồn 3 ⇒
 * 12 ngày; GC-1 bán 8, tồn 0 ⇒ 0 ngày; GE-1 bán 7, tồn 50 ⇒ 214 ngày; GD-1 tồn 30, 60 ngày không bán.
 * Giá trị tồn: GD-1 750.030 · GA-1 360.204 · GB-1 37.047 · GC-1 0 · GA-2 và GE-1 chưa có giá vốn.
 */
describe("sheet từng mã", () => {
  const MAC_DINH = ["GC-1", "GB-1", "GA-1", "GA-2", "GE-1", "GD-1"];
  const maDong = async (qs: string) => new Map(docXlsx(await (await goi(qs)).arrayBuffer()).bang(TEN_SHEET_MA).dong.map((d) => [String(d["SKU"].v), d]));

  it("xem theo sản phẩm: mọi mã của các sản phẩm trong file, theo thứ tự sản phẩm; ô tìm khớp một SKU vẫn kèm đủ mã của sản phẩm đó", async () => {
    expect(await skuTungMa()).toEqual(["GA-1", "GA-2", "GC-1", "GB-1", "GE-1", "GD-1"]);
    expect(await skuTungMa("xep=daBan.tang")).toEqual(["GD-1", "GE-1", "GB-1", "GC-1", "GA-1", "GA-2"]);
    expect(await skuTungMa("q=GA-2")).toEqual(["GA-1", "GA-2"]);
    expect(await skuTungMa("q=khong-co-san-pham-nay")).toEqual([]);
  });

  it("xem từng mã: chỉ Tung ma + Thong tin; đủ mã mọi trang, sắp hết trước", async () => {
    const res = await goi("xem=ma&trang=3");
    expect(res.headers.get("Content-Disposition")).toBe('attachment; filename="san-pham-261201-261218-tat-ca.xlsx"');
    expect(docXlsx(await res.arrayBuffer()).tenSheet).toEqual([TEN_SHEET_MA, TEN_SHEET_THONG_TIN]);
    expect(await skuTungMa("xem=ma")).toEqual(MAC_DINH);
  });

  it("xem từng mã: lọc tình trạng, danh mục, ô tìm và cách sắp đúng như màn hình", async () => {
    const duoi = await skuTungMa("xem=ma&loc=duoi-nguong");
    expect(duoi).toEqual(["GC-1", "GB-1"]);
    expect(duoi).toHaveLength((await getLowStockPreview()).total); // cùng con số khối "Sắp hết hàng" ở trang chủ
    expect(await skuTungMa("xem=ma&loc=het-hang")).toEqual(["GC-1"]);
    expect(await skuTungMa(`xem=ma&dm=${encodeURIComponent("Áo")}`)).toEqual(["GA-1", "GA-2"]);
    expect(await skuTungMa("xem=ma&q=ga-2")).toEqual(["GA-2"]); // chỉ đúng mã khớp, không kéo cả sản phẩm
    expect(await skuTungMa("xem=ma&xep=con.giam")).toEqual([...MAC_DINH].reverse());
    expect(await skuTungMa("xem=ma&xep=gt.giam")).toEqual(["GD-1", "GA-1", "GB-1", "GC-1", "GE-1", "GA-2"]);
    expect(await skuTungMa("xem=ma&loc=viec-sapHet")).toEqual(MAC_DINH); // bộ lọc của cách xem kia không áp
  });

  it("đủ quyền: số tính tay khớp, ô số là số, mã chưa có giá vốn để trống hai cột", async () => {
    const x = docXlsx(await (await goi("xem=ma")).arrayBuffer());
    expect(x.bang(TEN_SHEET_MA).tieuDe).toEqual([...HEADER_XUAT_MA_CHUNG, ...HEADER_XUAT_MA_GIA_VON]);
    const d = await maDong("xem=ma");
    const v = (sku: string) => Object.fromEntries(Object.entries(d.get(sku) ?? {}).map(([k, o]) => [k, o.v]));
    expect(v("GB-1")).toEqual({
      SKU: "GB-1", "Sản phẩm": B, "Cỡ/màu": "Cỡ 1", "Danh mục": "Quần", Tồn: 3, Ngưỡng: 4, "Đã bán": 3, "Tốc độ bán mỗi ngày": 0.23,
      "Còn bán được (ngày)": 12, "Tình trạng": "Dưới ngưỡng", "Giá vốn": GIA_VON.v3, "Giá trị tồn": 3 * GIA_VON.v3,
    });
    expect(v("GC-1")).toMatchObject({ "Danh mục": "Chưa phân loại", Tồn: 0, "Đã bán": 8, "Còn bán được (ngày)": 0, "Tình trạng": "Hết hàng", "Giá trị tồn": 0 });
    expect(v("GD-1")).toMatchObject({ "Đã bán": 0, "Không bán": "Không bán 60 ngày", "Giá trị tồn": 750_030 });
    for (const [sku, cot] of [["GA-2", "Giá vốn"], ["GA-2", "Giá trị tồn"], ["GE-1", "Giá vốn"], ["GD-1", "Còn bán được (ngày)"], ["GD-1", "Tình trạng"]]) {
      expect(d.get(sku)?.[cot], `${sku} · ${cot}`).toBeUndefined();
    }
    for (const cot of ["Tồn", "Ngưỡng", "Đã bán", "Giá vốn", "Giá trị tồn"]) expect(d.get("GB-1")?.[cot].t, cot).toBe("n");
  });

  it("lọc kênh: đã bán theo kênh, tồn và còn bán được theo mọi kênh", async () => {
    const d = (await maDong("xem=ma&kenh=shopee")).get("GA-1");
    expect([d?.["Đã bán"].v, d?.["Tồn"].v, d?.["Còn bán được (ngày)"].v]).toEqual([2, 12, 21]);
  });

  it("nhật ký ghi đúng số mã của tập đã lọc; tập rỗng vẫn có tiêu đề", async () => {
    await goi("xem=ma&loc=duoi-nguong");
    expect((await nhatKyXuat())[0].ghiChu).toMatchObject({ loaiBanGhi: "san-pham", soDong: 2 });
    const x = docXlsx(await (await goi("xem=ma&q=khong-co-ma-nay")).arrayBuffer());
    expect(x.bang(TEN_SHEET_MA)).toEqual({ tieuDe: [...HEADER_XUAT_MA_CHUNG, ...HEADER_XUAT_MA_GIA_VON], dong: [] });
  });

  it("chưa đăng nhập ⇒ 401; thiếu quyền xem hoặc quyền xuất ⇒ 403, không file, không nhật ký xuất", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(null);
    expect((await goi("xem=ma")).status).toBe(401);
    for (const q of ["xuat-du-lieu", "san-pham:xem"] as const) {
      vi.mocked(docNguoiDungPhien).mockResolvedValue(nguoiThieuGiaVon([q]));
      expect((await goi("xem=ma")).status, q).toBe(403);
    }
    expect(await nhatKyXuat()).toHaveLength(0);
  });
});

describe("bản che của sheet từng mã", () => {
  /** Mọi lối vào có thể mang dấu vết giá vốn: cách xem, khoá xếp, bộ lọc nói về giá vốn. */
  const LOI_VAO = ["", "xem=ma", "xem=ma&xep=von.giam", "xem=ma&xep=von.tang", "xem=ma&xep=gt.giam", "xem=ma&xep=gt.tang", "xem=ma&loc=chua-co-gia-von", "xep=lai.giam", "loc=chua-co-gia-von"];

  it("chỉ cột chung; xin xếp theo giá vốn / giá trị tồn thì thứ tự và chữ ở Thong tin như mặc định", async () => {
    CHE();
    const x = docXlsx(await (await goi("xem=ma&xep=gt.giam")).arrayBuffer());
    expect(x.tenSheet).toEqual([TEN_SHEET_MA, TEN_SHEET_THONG_TIN]);
    expect(x.bang(TEN_SHEET_MA).tieuDe).toEqual([...HEADER_XUAT_MA_CHUNG]);
    const tt = new Map(x.bang(TEN_SHEET_THONG_TIN).dong.map((d) => [d["Mục"].v, d["Nội dung"].v]));
    expect(tt.get("Sắp xếp")).toBe("Còn bán được (ngày), tăng dần");
    const mac = await skuTungMa("xem=ma");
    for (const qs of LOI_VAO.filter((q) => q.startsWith("xem=ma"))) expect(await skuTungMa(qs), qs).toEqual(mac);
  });

  it("đổi giá vốn trong cơ sở dữ liệu: file của người thiếu quyền không đổi một ô nào, file đủ quyền thì đổi", async () => {
    const chup = async () => {
      const ra: string[] = [];
      for (const qs of LOI_VAO) ra.push(mocChuoiMoiO(await (await goi(qs)).arrayBuffer()));
      return ra;
    };
    CHE();
    const cheTruoc = await chup();
    DU();
    const duTruoc = await chup();
    const cu = await prisma.variant.findMany({ where: { id: { in: Object.values(bienThe) } }, select: { id: true, costPrice: true } });
    try {
      // Đảo hẳn mặt bằng giá vốn: mã từng thiếu nay có, mã từng đắt nay về 0.
      for (const [i, id] of [bienThe.v2, bienThe.v6, bienThe.v3].entries()) await prisma.variant.update({ where: { id }, data: { costPrice: 61_301 + i * 7 } });
      await prisma.variant.update({ where: { id: bienThe.v5 }, data: { costPrice: 0 } });
      CHE();
      expect(await chup()).toEqual(cheTruoc);
      DU();
      const duSau = await chup();
      LOI_VAO.forEach((qs, i) => expect(duSau[i], qs).not.toBe(duTruoc[i]));
    } finally {
      for (const v of cu) await prisma.variant.update({ where: { id: v.id }, data: { costPrice: v.costPrice } });
    }
  });
});

describe("khối lệch Pancake", () => {
  it("không lọc nhóm lệch Pancake ⇒ không đọc Bronze Pancake", async () => {
    for (const qs of ["", "loc=viec-sapHet", "loc=viec-daBanThieuGiaVon", "xep=lai.giam", "dm=Áo", "xem=ma", "xem=ma&loc=viec-lechPancake"]) await goi(qs);
    expect(docDeXuatGiaVon).not.toHaveBeenCalled();
  });

  it("lọc nhóm lệch Pancake ⇒ đọc đúng một lần, tập = các sản phẩm lệch; nguồn hỏng ⇒ 503, không file, không nhật ký xuất", async () => {
    await prisma.rawPancakeProduct.create({
      data: {
        shopId: SHOP_KHO,
        externalId: "SP-P1",
        payloadHash: "xuat-lech-p1",
        payload: {
          id: "SP-P1",
          name: "Hàng SP-P1",
          variations: [{ id: "SP-P1-V0", display_id: "SKU-V0", retail_price: 100_000, remain_quantity: 1, average_imported_price: 35_000, last_imported_price: 0 }],
        },
      },
    });
    const res = await goi("loc=viec-lechPancake");
    expect(res.status).toBe(200);
    expect(docDeXuatGiaVon).toHaveBeenCalledTimes(1);
    expect(docXlsx(await res.arrayBuffer()).bang(TEN_SHEET_BANG).dong.map((d) => d["Sản phẩm"].v)).toEqual([A]);
    expect(await nhatKyXuat()).toHaveLength(1);

    await prisma.auditLog.deleteMany({ where: { actorId: ACTOR_API_SAN_PHAM } });
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(docDeXuatGiaVon).mockRejectedValueOnce(new Error("BRONZE-HONG-NOI-BO"));
    const hong = await goi("loc=viec-lechPancake");
    expect(hong.status).toBe(503);
    expect(hong.headers.get("Cache-Control")).toBe("no-store");
    const thanHong = await hong.text();
    expect(thanHong).not.toContain("BRONZE-HONG-NOI-BO");
    expect(JSON.parse(thanHong)).toMatchObject({ code: "NGUON_CHUA_SAN_SANG" });
    expect(await nhatKyXuat()).toHaveLength(0);
    log.mockRestore();
  });
});

describe("lỗi đọc dữ liệu sau cổng quyền", () => {
  for (const [ten, chon] of [
    ["đủ quyền", DU],
    ["bản che", CHE],
  ] as const) {
    it(`${ten}: lỗi đọc DB ⇒ 500 chung chung LOI_HE_THONG, no-store, chi tiết lỗi chỉ ở log, không file, không nhật ký xuất`, async () => {
      chon();
      const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const hong = vi.spyOn(prisma.product, "findMany").mockRejectedValueOnce(new Error("CHI-TIET-LOI-NOI-BO-456"));
      try {
        const res = await goi();
        expect(res.status).toBe(500);
        expect(res.headers.get("Cache-Control")).toBe("no-store");
        expect(res.headers.get("Content-Type") ?? "").not.toContain("spreadsheet");
        const tho = await res.text();
        expect(tho).not.toContain("CHI-TIET-LOI-NOI-BO-456");
        expect(JSON.parse(tho)).toEqual({ error: expect.any(String), code: "LOI_HE_THONG" });
        expect(log).toHaveBeenCalled();
        expect(hong).toHaveBeenCalled(); // đúng câu đọc đã bị chặn, không phải lỗi khác
        expect(await nhatKyXuat()).toHaveLength(0);
      } finally {
        hong.mockRestore();
        log.mockRestore();
      }
    });
  }
});

describe("nhật ký xuất", () => {
  it("ghi đúng một dòng XUAT_FILE: loại bản ghi, kỳ, số dòng của tập đã lọc", async () => {
    await goi("dm=" + encodeURIComponent("Áo"));
    const ghi = await nhatKyXuat();
    expect(ghi).toHaveLength(1);
    expect(ghi[0]).toMatchObject({ ketQua: "OK", ghiChu: { loaiBanGhi: "san-pham", ky: "2026-12-01..2026-12-18", soDong: 1 } });
    // Nhật ký không mang tên sản phẩm hay giá trị.
    expect(JSON.stringify(ghi[0].ghiChu)).not.toContain("Áo");
  });
});

describe("chống công thức Excel độc", () => {
  const DOC = [
    { ten: "=HYPERLINK(\"http://x.test\",\"a\") ZZDOC1", danhMuc: "=1+1" },
    { ten: "+cmd|' /C calc'!A0 ZZDOC2", danhMuc: "-2+3" },
    { ten: "@SUM(1+1) ZZDOC3", danhMuc: "@x" },
    { ten: "\tZZDOC4 ẩn tab", danhMuc: "\r=khác" },
  ];

  it("ô chữ bắt đầu = + - @ tab CR là chữ trơn có dấu nháy đầu, không phải công thức; ô số vẫn là số", async () => {
    const tao = await Promise.all(
      DOC.map((x, i) =>
        prisma.product.create({
          data: {
            pancakeId: `ZZDOC-${i}`,
            name: x.ten,
            categoryName: x.danhMuc,
            syncedAt: new Date("2026-10-01T00:00:00+07:00"),
            variants: { create: [{ pancakeId: `ZZDOC-${i}-V0`, sku: `=ZZDOC-SKU-${i}`, label: `+Cỡ ${i}`, costPrice: 1_000, stock: 5, sellPrice: 2_000, syncedAt: new Date("2026-10-01T00:00:00+07:00") }] },
          },
        }),
      ),
    );
    try {
      const res = await goi("q=zzdoc");
      const x = docXlsx(await res.arrayBuffer());
      const dong = x.bang(TEN_SHEET_BANG).dong;
      expect(dong).toHaveLength(4);
      for (const d of dong) {
        for (const cot of ["Sản phẩm", "Danh mục"]) {
          const o = d[cot];
          expect(o.t, `${cot}: ${o.v}`).toBe("s");
          expect(o.f, `${cot}: ${o.v}`).toBeUndefined();
          expect(String(o.v)[0], `${cot}: ${o.v}`).toBe("'");
        }
        expect(d["Tồn"]).toMatchObject({ t: "n", v: 5 });
      }
      const ma = x.bang(TEN_SHEET_MA).dong;
      expect(ma).toHaveLength(4);
      for (const o of ma.flatMap((d) => [d["SKU"], d["Sản phẩm"], d["Cỡ/màu"], d["Danh mục"]])) {
        expect(o, String(o.v)).toMatchObject({ t: "s" });
        expect(o.f, String(o.v)).toBeUndefined();
        expect(String(o.v)[0], String(o.v)).toBe("'");
      }
      // Ô thông tin (có ô tìm do người dùng gõ) cũng chỉ là chữ.
      for (const d of x.bang(TEN_SHEET_THONG_TIN).dong) {
        expect(d["Nội dung"].t === "s" || d["Nội dung"].t === "n").toBe(true);
        expect(d["Nội dung"].f).toBeUndefined();
      }
    } finally {
      await prisma.product.deleteMany({ where: { id: { in: tao.map((p) => p.id) } } });
    }
  });
});
