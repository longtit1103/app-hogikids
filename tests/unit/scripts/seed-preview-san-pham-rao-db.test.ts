/**
 * Script dữ liệu xem thử trang Sản phẩm: (1) rào tên DB chạy TRƯỚC mọi lời gọi Prisma — URL DB thật bị từ chối mà không
 * mở kết nối; (2) bộ số ghi ra đủ ca và đọc lại đúng bằng CHÍNH câu SQL gộp bán + màn lệch Pancake của trang;
 * (3) chạy lại ra y hệt (xoá sạch rồi ghi lại, không cộng dồn).
 */
import { spawnSync } from "node:child_process";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { docDeXuatGiaVon } from "@/lib/gia-von/doc-de-xuat-gia-von";
import { layCauHinhShop } from "@/lib/ket-noi/cau-hinh-shop";
import { prisma } from "@/lib/prisma";
import { docGopBanSanPham, dungCuaSoDoc } from "@/lib/san-pham/doc/sql-gop-ban-san-pham";

import { chaySeedXemThuSanPham, kiemEmailXemThu, seedPreviewSanPham, taoNhanVien, thoiDiemDon } from "../../../scripts/seed-preview-san-pham";
import { kiemDbXemThu } from "../../../scripts/seed-preview-tai-chinh/kiem-db-xem-thu";
import { seedReference, truncateBusinessTables } from "../../helpers/test-db";

const KHOA_SETTING_SEED = ["pancakeShopIdKho", "pancakeShopIdShopee", "pancakeShopIdTiktok", "tiktokShopShopId"];
/** Ngày bản mẫu giả định: 18/12/2026, ban ngày giờ VN. */
const HOM_NAY = new Date("2026-12-18T12:00:00+07:00");

async function xoaSach() {
  await truncateBusinessTables();
  await prisma.rawPancakeProduct.deleteMany({ where: { externalId: { startsWith: "xs-" } } });
  await prisma.setting.deleteMany({ where: { key: { in: KHOA_SETTING_SEED } } });
}

describe("rào DB của script dữ liệu xem thử trang Sản phẩm", () => {
  it("từ chối DB thật trước khi tạo Prisma client", async () => {
    const taoClient = vi.fn();
    await expect(chaySeedXemThuSanPham("postgresql://u:p@127.0.0.1:5432/hogikids?schema=app", taoClient)).rejects.toThrow(/không phải \*_test/);
    await expect(chaySeedXemThuSanPham(undefined, taoClient)).rejects.toThrow(/Thiếu DATABASE_URL/);
    await expect(chaySeedXemThuSanPham("khong-phai-url", taoClient)).rejects.toThrow(/không phải URL/);
    expect(taoClient).not.toHaveBeenCalled();
  });
});

describe("script chạy xem thử trang Sản phẩm", () => {
  const SCRIPT = path.join(process.cwd(), "scripts/preview-san-pham-local.sh");
  const chay = (url: string | undefined) =>
    spawnSync("bash", [SCRIPT], { env: { PATH: process.env.PATH, ...(url === undefined ? {} : { XEM_THU_DATABASE_URL: url }) } as unknown as NodeJS.ProcessEnv, encoding: "utf8", timeout: 50_000 });

  it("từ chối khi thiếu URL hoặc DB không phải *_dev_local / *_test — trước mọi lệnh npx", () => {
    const thieu = chay(undefined);
    expect(thieu.status).toBe(1);
    expect(thieu.stderr).toMatch(/Thiếu XEM_THU_DATABASE_URL/);
    for (const url of ["postgresql://u:p@h:5432/hogikids?schema=app", "postgresql://u:p@h:5432/hogikids_test_ban_sao", "postgresql://u:p@h:5432/postgres"]) {
      const r = chay(url);
      expect(r.status).toBe(1);
      expect(r.stderr).toMatch(/không phải \*_test \/ \*_dev_local/);
      expect(r.stdout).not.toMatch(/Xem thử trang Sản phẩm trỏ DB local/);
    }
  }, 60_000);

  it("không bị lách bằng dấu `/` đặt trong query hoặc fragment, và từ chối máy đích không phải máy local", () => {
    // Cổng 1 không ai nghe: nếu rào thủng thì lệnh Prisma kế tiếp chỉ hỏng kết nối chứ không chạm DB nào.
    const luot = [
      "postgresql://u:p@127.0.0.1:1/postgres?schema=app&x=/a_test",
      "postgresql://u:p@127.0.0.1:1/postgres?options=-c%20x=1&y=/b_dev_local",
      "postgresql://u:p@127.0.0.1:1/postgres#/c_test",
      "postgresql://u:p@127.0.0.1:1/postgres?host=/tmp/x_test",
      // Tên DB hợp lệ nhưng máy đích là máy khác (kể cả đặt máy ở tham số query).
      "postgresql://u:p@prod.example.com:5432/hogikids_test?schema=app",
      "postgresql://u:p@127.0.0.1:5432/hogikids_test?host=prod.example.com",
      "postgresql://u:p@127.0.0.1,prod.example.com:5432/hogikids_dev_local",
    ];
    for (const url of luot) {
      const r = chay(url);
      expect(r.status, url).toBe(1);
      expect(r.stderr, url).toMatch(/Từ chối/);
      expect(r.stdout, url).not.toMatch(/Xem thử trang Sản phẩm trỏ DB local/);
    }
  }, 120_000);
});

describe("tài khoản nhân viên xem thử không đụng tài khoản thật", () => {
  const QUYEN: Parameters<typeof taoNhanVien>[3] = ["san-pham:xem"];
  const EMAIL_CHU = "chu-shop-that@gmail.com";
  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [EMAIL_CHU, "nv-xem-thu@example.com", "chu-shop-xem-thu@example.com"] } } });
    await prisma.user.deleteMany({ where: { role: "OWNER" } });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [EMAIL_CHU, "nv-xem-thu@example.com", "chu-shop-xem-thu@example.com"] } } });
  });

  it("chỉ nhận email đuôi @example.com", async () => {
    expect(kiemEmailXemThu("  Nv-Xem-Thu@Example.com ")).toBe("nv-xem-thu@example.com");
    for (const e of [EMAIL_CHU, "@example.com", "x@example.com.vn", "x@evil-example.com"]) expect(() => kiemEmailXemThu(e), e).toThrow(/đuôi @example.com/);
    await expect(taoNhanVien(prisma, EMAIL_CHU, "Mat-khau-1218", QUYEN, "x")).rejects.toThrow(/đuôi @example.com/);
    expect(await prisma.user.count({ where: { email: EMAIL_CHU } })).toBe(0);
  });

  it("email trùng tài khoản chủ shop ⇒ dừng có báo lỗi, chủ shop giữ nguyên vai + mật khẩu; tạo lại nhân viên thì thay đúng một dòng", async () => {
    await prisma.user.create({ data: { email: "chu-shop-xem-thu@example.com", passwordHash: "băm-chủ-shop", role: "OWNER", tenHienThi: "Chủ shop" } });
    await expect(taoNhanVien(prisma, "chu-shop-xem-thu@example.com", "Mat-khau-1218", QUYEN, "x")).rejects.toThrow(/đang là tài khoản OWNER/);
    const chu = await prisma.user.findUniqueOrThrow({ where: { email: "chu-shop-xem-thu@example.com" } });
    expect(chu.role).toBe("OWNER");
    expect(chu.passwordHash).toBe("băm-chủ-shop");

    await taoNhanVien(prisma, "nv-xem-thu@example.com", "Mat-khau-1218", QUYEN, "NV xem thử");
    await taoNhanVien(prisma, "nv-xem-thu@example.com", "Mat-khau-1218", QUYEN, "NV xem thử");
    expect(await prisma.user.count({ where: { email: "nv-xem-thu@example.com", role: "STAFF" } })).toBe(1);
  });
});

describe("hàm rào kiemDbXemThu dùng chung", () => {
  it("lấy tên DB theo pathname của URL đã parse; nhận máy local, từ chối máy khác", () => {
    expect(kiemDbXemThu("postgresql://u:p@127.0.0.1:5432/hogikids_dev_local?schema=app")).toBe("hogikids_dev_local");
    expect(kiemDbXemThu("postgresql://u:p@localhost:5432/hogikids_test")).toBe("hogikids_test");
    expect(kiemDbXemThu("postgresql://u:p@[::1]:5432/hogikids_test")).toBe("hogikids_test");
    expect(kiemDbXemThu("postgresql:///hogikids_test?host=/var/run/postgresql")).toBe("hogikids_test");
    for (const url of [
      "postgresql://u:p@127.0.0.1/postgres?schema=app&x=/a_test",
      "postgresql://u:p@127.0.0.1/postgres#/c_test",
      "postgresql://u:p@127.0.0.1/postgres?host=/tmp/x_test",
    ]) expect(() => kiemDbXemThu(url), url).toThrow(/không phải \*_test/);
    for (const url of [
      "postgresql://u:p@db.example.com/hogikids_test",
      "postgresql://u:p@10.0.0.5:5432/hogikids_dev_local",
      "postgresql://u:p@127.0.0.1/hogikids_test?host=db.example.com",
      "postgresql://u:p@127.0.0.1/hogikids_test?hostaddr=10.0.0.5",
    ]) expect(() => kiemDbXemThu(url), url).toThrow(/không phải máy local/);
  });
});

describe("thời điểm đơn", () => {
  it("ngày 59 là hôm nay (kẹp về trước lúc chạy), ngày 0 cách đúng 59 ngày", () => {
    const sang = new Date("2026-12-18T08:00:00+07:00");
    expect(thoiDiemDon(sang, 59).getTime()).toBe(sang.getTime() - 60_000);
    expect(thoiDiemDon(HOM_NAY, 59).toISOString()).toBe("2026-12-18T03:00:00.000Z");
    expect(thoiDiemDon(HOM_NAY, 0).toISOString()).toBe("2026-10-20T03:00:00.000Z");
  });
});

describe("bộ số xem thử đọc lại bằng câu SQL của trang", () => {
  beforeAll(async () => {
    await seedReference();
    await xoaSach();
    await seedPreviewSanPham(prisma, HOM_NAY);
  });
  afterAll(xoaSach);

  it("26 sản phẩm, 104 mã, 5410 đơn một dòng hàng, tổng tiền hàng cố định", async () => {
    const [sp, bienThe, don, dong, tong] = await Promise.all([
      prisma.product.count(),
      prisma.variant.count(),
      prisma.order.count(),
      prisma.orderItem.count(),
      prisma.order.aggregate({ _sum: { itemsTotal: true } }),
    ]);
    expect([sp, bienThe, don, dong]).toEqual([26, 104, 5410, 5410]);
    expect(tong._sum.itemsTotal).toBe(1_002_172_000);
  });

  it("đủ ca: 6 mã chưa có giá vốn, Facebook/Website không có đơn, mọi dòng khớp mã", async () => {
    expect(await prisma.variant.count({ where: { costPrice: 0 } })).toBe(6);
    const cuaSo = dungCuaSoDoc({ from: new Date("2026-12-01T00:00:00+07:00"), to: new Date("2026-12-18T00:00:00+07:00") }, { from: new Date("2026-11-01T00:00:00+07:00"), to: new Date("2026-11-18T00:00:00+07:00") }, HOM_NAY);
    const gop = await docGopBanSanPham(cuaSo);
    expect([...gop.kenhCoDon].sort()).toEqual(["direct", "shopee", "tiktok"]);
    expect(gop.khongKhopTheoKenh.size).toBe(0);
    expect(await prisma.channel.count({ where: { id: { in: ["facebook", "website"] }, isActive: true } })).toBe(2);
  });

  it("màn lệch Pancake thấy đúng 6 mã (lệch giá hoặc app đang trống mà Pancake có số)", async () => {
    const { deXuat } = await docDeXuatGiaVon("theo-pancake");
    expect(deXuat.map((d) => d.sku).sort()).toEqual(["AKH09-02", "AKH09-04", "BMN07-02", "BMN07-03", "BMN07-05", "VAY10-02"]);
  });

  it("không đè mã shop kho đã khai: kho thô ghi theo đúng mã đó", async () => {
    await prisma.setting.update({ where: { key: "pancakeShopIdKho" }, data: { value: "777000777" } });
    await seedPreviewSanPham(prisma, HOM_NAY);
    expect((await prisma.setting.findUniqueOrThrow({ where: { key: "pancakeShopIdKho" } })).value).toBe("777000777");
    expect(await prisma.rawPancakeProduct.count({ where: { externalId: { startsWith: "xs-" }, shopId: "777000777" } })).toBe(26);
    await layCauHinhShop({ boQuaCache: true }); // bỏ bản nhớ 5 phút của mã shop cũ
    const { deXuat } = await docDeXuatGiaVon("theo-pancake");
    expect(deXuat).toHaveLength(6);
  });

  it("chạy lại ra y hệt: không cộng dồn đơn, sản phẩm, kho thô", async () => {
    await seedPreviewSanPham(prisma, HOM_NAY);
    expect([await prisma.product.count(), await prisma.order.count(), await prisma.rawPancakeProduct.count({ where: { externalId: { startsWith: "xs-" } } })]).toEqual([26, 5410, 26]);
  });
});
