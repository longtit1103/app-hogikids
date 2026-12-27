import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { docNhapXuatKho } from "@/lib/nhap-xuat-kho/doc-nhap-xuat-kho";
import { giaiThamSoNhapXuatKho } from "@/lib/nhap-xuat-kho/tham-so-nhap-xuat-kho";
import { prisma } from "@/lib/prisma";

import { dongKhoThoGia, type SuKienKhoGia } from "../scripts/seed-preview-nhap-xuat-kho/dong-kho-tho-gia";
import { SHOP_KHO, SHOP_SHOPEE } from "./helpers/shop-ids-fixture";

/** Đọc lịch sử kho từ kho thô trên Postgres thật. Kỳ xem = tháng 11/2026 giờ VN. */
const vn = (s: string) => new Date(`${s}+07:00`);
const KY = { from: vn("2026-11-01T00:00:00.000"), to: vn("2026-11-30T23:59:59.999") };
const DAU = "NXK-TEST";
const A = { id: `${DAU}-va`, sku: `${DAU}-A`, ten: "tên lúc xảy ra" };
const LA = { id: `${DAU}-khong-co`, sku: `${DAU}-LA`, ten: `${DAU} hàng đã xoá` };

let stt = 0;
const sk = (them: Partial<SuKienKhoGia> & Pick<SuKienKhoGia, "luc" | "noteType" | "soLuong">): SuKienKhoGia => ({
  shopId: SHOP_KHO, ma: String(BigInt("461168615117802872") + BigInt(stt++)), moTa: "Nhập kho", bienThe: A, ton: 10, ...them,
});
const doc = (sp: Parameters<typeof giaiThamSoNhapXuatKho>[0] = {}, coQuyenGiaVon = true) =>
  docNhapXuatKho({ ky: KY, loc: giaiThamSoNhapXuatKho(sp), coQuyenGiaVon });

const nhap = sk({ luc: vn("2026-11-10T09:00:00"), noteType: 5, soLuong: 30, ton: 40, avgPrice: 45_678.4, chungTu: "PN_100%" });

beforeAll(async () => {
  await prisma.rawPancakeInventoryHistory.deleteMany();
  await prisma.product.create({
    data: {
      id: `${DAU}-p`, pancakeId: `${DAU}-p`, name: `${DAU} Áo thun`, syncedAt: new Date(),
      variants: { create: { id: A.id, pancakeId: A.id, sku: A.sku, label: "Cỡ S", syncedAt: new Date() } },
    },
  });
  const ds = [
    nhap,
    // Bản cũ hơn của cùng sự kiện, số sai có chủ ý: bản land mới nhất phải thắng.
    { ...nhap, phienBan: 0, soLuong: 999, fetchedAt: new Date(nhap.luc.getTime() + 1000) },
    sk({ luc: vn("2026-11-01T00:00:00"), noteType: 6, soLuong: -2, ton: 38, moTa: "đầu kỳ" }),
    sk({ luc: vn("2026-11-30T23:59:59"), noteType: 10, soLuong: 1, ton: 39, moTa: "cuối kỳ" }),
    sk({ luc: vn("2026-10-31T23:59:59"), noteType: 6, soLuong: -50, moTa: "trước kỳ" }),
    sk({ luc: vn("2026-12-01T00:00:00"), noteType: 6, soLuong: -60, moTa: "sau kỳ" }),
    sk({ luc: vn("2026-11-12T09:00:00"), noteType: 6, soLuong: -70, moTa: "shop bán", shopId: SHOP_SHOPEE }),
    sk({ luc: vn("2026-11-13T09:00:00"), noteType: 77, soLuong: -3, moTa: "loại lạ", bienThe: LA }),
    sk({ luc: vn("2026-11-14T09:00:00"), noteType: 5, soLuong: 4, avgPrice: 0, moTa: "nhập 0 đồng" }),
  ];
  await prisma.rawPancakeInventoryHistory.createMany({ data: ds.map(dongKhoThoGia) });
  // Payload hỏng không được làm sập cả trang.
  await prisma.rawPancakeInventoryHistory.create({
    data: { shopId: SHOP_KHO, externalId: "1", payloadHash: "hong", payload: { inserted_at: "hỏng", quantity: "x" }, fetchedAt: vn("2026-11-15T03:00:00") },
  });
}, 60_000);

afterAll(async () => {
  await prisma.rawPancakeInventoryHistory.deleteMany();
  await prisma.product.deleteMany({ where: { id: `${DAU}-p` } });
});

describe("docNhapXuatKho", () => {
  it("chỉ shop kho, đúng biên ngày giờ VN, mỗi sự kiện một dòng theo bản mới nhất, mới nhất trước", async () => {
    const kq = await doc();
    expect(kq.dong.map((d) => [d.moTa, d.soLuong])).toEqual([
      ["cuối kỳ", 1], ["nhập 0 đồng", 4], ["loại lạ", -3], ["Nhập kho", 30], ["đầu kỳ", -2],
    ]);
    expect([kq.tong, kq.vao, kq.ra]).toEqual([5, 35, 5]);
    const n = kq.dong[3];
    expect(n).toMatchObject({ ma: nhap.ma, loai: "nhap", conBanDuoc: 40, sku: A.sku, phanLoai: "Cỡ S", tenSanPham: `${DAU} Áo thun`, giaNhap: 45_678 });
    expect(new Date(n.luc).getTime()).toBe(nhap.luc.getTime());
  });

  it("mã không còn trong app vẫn hiện bằng tên Pancake; loại lạ là 'khac'; giá nhập 0 đồng coi như không có", async () => {
    const { dong } = await doc();
    expect(dong[2]).toMatchObject({ loai: "khac", sku: LA.sku, tenSanPham: LA.ten, phanLoai: null });
    expect(dong[1].giaNhap).toBeNull();
    expect(dong[4].giaNhap).toBeNull();
  });

  it("thiếu quyền giá vốn: không dòng nào có khoá giá nhập", async () => {
    const { dong } = await doc({}, false);
    expect(dong).toHaveLength(5);
    for (const d of dong) expect(Object.keys(d)).not.toContain("giaNhap");
    expect(JSON.stringify(dong)).not.toContain("45678");
  });

  it("lọc loại chỉ thu hẹp danh sách và tổng, số trên nút giữ nguyên", async () => {
    const kq = await doc({ loai: "nhap" });
    expect([kq.tong, kq.vao, kq.ra]).toEqual([2, 34, 0]);
    expect(kq.theoLoai).toEqual([
      { loai: "nhap", soLan: 2, vao: 34, ra: 0 },
      { loai: "ban", soLan: 1, vao: 0, ra: 2 },
      { loai: "hoan", soLan: 1, vao: 1, ra: 0 },
      { loai: "khac", soLan: 1, vao: 0, ra: 3 },
    ]);
  });

  it("tổng của ngày là tổng CẢ ngày theo bộ lọc, giống nhau ở hai trang khi ngày bị cắt đôi", async () => {
    const goc = vn("2026-11-21T08:00:00").getTime();
    const ds = Array.from({ length: 25 }, (_, i) => sk({ luc: new Date(goc + i * 60_000), noteType: i % 5 ? 6 : 5, soLuong: i % 5 ? -1 : 10, bienThe: { ...LA, sku: "CATNGAY" } }));
    // Ngày trước đó cũng có hàng vào và hàng ra: tổng cộng lẫn hai ngày là sai ngay.
    ds.push(
      sk({ luc: vn("2026-11-20T09:00:00"), noteType: 5, soLuong: 7, bienThe: { ...LA, sku: "CATNGAY" } }),
      sk({ luc: vn("2026-11-20T10:00:00"), noteType: 6, soLuong: -3, bienThe: { ...LA, sku: "CATNGAY" } }),
    );
    await prisma.rawPancakeInventoryHistory.createMany({ data: ds.map(dongKhoThoGia) });
    const tong = (kq: Awaited<ReturnType<typeof doc>>) => [...new Set(kq.dong.map((d) => `${d.ngay} ${d.ngayVao} ${d.ngayRa}`))];
    expect(tong(await doc({ q: "CATNGAY" }))).toEqual(["2026-11-21 50 20"]);
    expect(tong(await doc({ q: "CATNGAY", trang: "2" }))).toEqual(["2026-11-21 50 20", "2026-11-20 7 3"]);
    expect(tong(await doc({ q: "CATNGAY", loai: "nhap" }))).toEqual(["2026-11-21 50 0", "2026-11-20 7 0"]);
    expect(tong(await doc({ q: "CATNGAY", chieu: "ra" }))).toEqual(["2026-11-21 0 20"]);
    await prisma.rawPancakeInventoryHistory.deleteMany({ where: { externalId: { in: ds.map((s) => s.ma) } } });
  });

  it("ngày tính theo giờ VN: 00:00 ngày 1 và 23:59 ngày 30 giờ VN không rơi sang ngày khác", async () => {
    const { dong } = await doc();
    expect([dong.at(-1)!.ngay, dong[0].ngay]).toEqual(["2026-11-01", "2026-11-30"]);
  });

  it("lọc chiều thu hẹp cả danh sách, tổng lẫn số lần của từng loại", async () => {
    const vao = await doc({ chieu: "vao" });
    expect(vao.dong.every((d) => d.soLuong > 0)).toBe(true);
    expect([vao.tong, vao.vao, vao.ra]).toEqual([3, 35, 0]);
    expect(vao.theoLoai.map((t) => t.loai)).toEqual(["nhap", "hoan"]);
    expect((await doc({ chieu: "ra" })).dong.map((d) => d.soLuong)).toEqual([-3, -2]);
  });

  it("xem riêng một mã hoặc một sản phẩm khớp chính xác, không lẫn hàng có tên chứa nhau", async () => {
    const B = { id: `${DAU}-vb`, sku: `${DAU}-B`, ten: "x" };
    await prisma.product.create({
      data: { id: `${DAU}-p2`, pancakeId: `${DAU}-p2`, name: `${DAU} Áo thun dài tay`, syncedAt: new Date(), variants: { create: { id: B.id, pancakeId: B.id, sku: B.sku, label: "Cỡ M", syncedAt: new Date() } } },
    });
    const cuaB = sk({ luc: vn("2026-11-11T09:00:00"), noteType: 6, soLuong: -1, bienThe: B });
    await prisma.rawPancakeInventoryHistory.create({ data: dongKhoThoGia(cuaB) });
    expect((await doc({ q: `${DAU} Áo thun` })).tong).toBe(5);
    const riengA = await doc({ ma: A.id });
    expect(riengA.tong).toBe(4);
    expect(riengA.xemRieng).toEqual({ kieu: "ma", ten: `${DAU} Áo thun`, phu: `Cỡ S · ${A.sku}` });
    expect((await doc({ sp: `${DAU}-p` })).tong).toBe(4);
    expect(await doc({ sp: `${DAU}-p2` })).toMatchObject({ tong: 1, xemRieng: { kieu: "sp", ten: `${DAU} Áo thun dài tay` } });
    // Mã không còn trong app: tên lấy từ lịch sử. Mã bịa: không có dòng, không có tên.
    expect((await doc({ ma: LA.id })).xemRieng).toEqual({ kieu: "ma", ten: LA.ten, phu: LA.sku });
    expect(await doc({ ma: "bịa" })).toMatchObject({ tong: 0, xemRieng: { ten: null } });
    await prisma.rawPancakeInventoryHistory.deleteMany({ where: { externalId: cuaB.ma } });
    await prisma.product.delete({ where: { id: `${DAU}-p2` } });
  });

  it("tìm theo mã, tên hiện tại, mã phiếu; ký tự đại diện của LIKE là chữ thường", async () => {
    expect((await doc({ q: A.sku.toLowerCase() })).tong).toBe(4);
    expect((await doc({ q: "áo thun" })).tong).toBe(4);
    expect((await doc({ q: "pn_100%" })).dong.map((d) => d.ma)).toEqual([nhap.ma]);
    expect((await doc({ q: "%" })).tong).toBe(1);
    expect((await doc({ q: "' OR 1=1 --" })).tong).toBe(0);
  });

  it("phân trang 20 dòng, trang quá cuối về trang cuối, không lặp không sót khi trùng giờ", async () => {
    const luc = vn("2026-11-20T10:00:00");
    const them = Array.from({ length: 43 }, () => sk({ luc, noteType: 2, soLuong: -1, bienThe: { ...LA, sku: "TRANG" } }));
    await prisma.rawPancakeInventoryHistory.createMany({ data: them.map(dongKhoThoGia) });
    const t1 = await doc({ q: "TRANG" });
    const t2 = await doc({ q: "TRANG", trang: "2" });
    const cuoi = await doc({ q: "TRANG", trang: "9" });
    expect([t1.tong, t1.tongTrang, t1.dong.length, t2.dong.length, cuoi.trang, cuoi.dong.length]).toEqual([43, 3, 20, 20, 3, 3]);
    const ma = [...t1.dong, ...t2.dong, ...cuoi.dong].map((d) => d.ma);
    expect(ma).toEqual(them.map((s) => s.ma).reverse());
  });
});
