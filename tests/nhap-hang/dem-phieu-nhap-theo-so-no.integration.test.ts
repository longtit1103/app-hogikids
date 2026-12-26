import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { capNhatSoPhieuNhapChuaGhi } from "@/lib/nhap-hang/cap-nhat-so-phieu-nhap";
import { demPhieuNhapChuaGhi } from "@/lib/nhap-hang/dem-phieu-nhap-chua-ghi";
import { docTrangThaiPhieuNhap } from "@/lib/nhap-hang/doc-trang-thai-phieu-nhap";
import { cauNhacPhieuNhap } from "@/lib/nhap-hang/trang-thai-phieu-nhap";
import { docPhieuChoGhiNo } from "@/lib/no-phai-tra/doc-phieu-cho-ghi-no";
import { hauKiemPhieu } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import { prisma } from "@/lib/prisma";

import { datMocM, donFixtureNoPhaiTra, seedBronze, taoPhieuNo, vn } from "../helpers/phieu-nhap-no-fixture";
import { seedReference, truncateBusinessTables } from "../helpers/test-db";

/**
 * Số của dải nhắc việc phiếu nhập phải CÙNG NGUỒN với màn `/tai-chinh/chi-phi-nhap-hang`. Bật theo dõi nợ
 * rồi thì màn đọc sổ nợ `PhieuNhapNo`; đếm tiếp theo "chưa có dòng Sổ chi phí" là con số tăng mãi trong khi
 * bấm vào không có gì để duyệt.
 */
const TR = 1_000_000;
const M = "2026-10-15";
/** Hai phiếu từ ngày mở sổ (15/09) trở đi, một phiếu trước đó. */
const A = { uuid: "dem-a", displayId: 201, insertedAt: "2026-10-20T03:00:00", tongTien: 10 * TR };
const B = { uuid: "dem-b", displayId: 202, insertedAt: "2026-10-21T03:00:00", tongTien: 20 * TR };
const CU = { uuid: "dem-cu", displayId: 3, insertedAt: "2026-08-10T03:00:00", tongTien: 5 * TR };

beforeAll(async () => {
  await seedReference();
}, 60_000);

beforeEach(async () => {
  await truncateBusinessTables();
  await donFixtureNoPhaiTra();
  await prisma.cashMovement.create({
    data: { date: vn("2026-09-15T00:00:00"), kind: "CAPITAL_IN", amount: 500 * TR, description: "Mở sổ" },
  });
  for (const p of [A, B, CU]) await seedBronze(p, vn("2026-10-22T12:00:00"));
});

afterAll(async () => {
  await truncateBusinessTables();
  await donFixtureNoPhaiTra();
  await prisma.$disconnect();
});

describe("đã bật theo dõi nợ phải trả", () => {
  beforeEach(() => datMocM(M));

  it("mọi phiếu từ ngày mở sổ đã vào sổ nợ, KHÔNG có dòng Sổ chi phí ⇒ chờ duyệt 0 (phiếu trước ngày mở sổ không nhắc)", async () => {
    await taoPhieuNo({ uuid: A.uuid, tongTien: A.tongTien });
    await taoPhieuNo({ uuid: B.uuid, tongTien: B.tongTien });

    expect(await prisma.expense.count()).toBe(0);
    expect(await demPhieuNhapChuaGhi()).toEqual({ choDuyet: 0, hauKiem: 0 });
    // Phiếu cũ vẫn nằm trong danh sách của màn (ẩn mặc định) — chỉ là không nhắc.
    expect((await docPhieuChoGhiNo()).map((p) => [p.uuid, p.truocD0])).toEqual([[CU.uuid, true]]);
  });

  it("còn phiếu chưa vào sổ nợ ⇒ đếm đúng số phiếu đó, kể cả phiếu ĐÃ có dòng Sổ chi phí", async () => {
    await taoPhieuNo({ uuid: A.uuid, tongTien: A.tongTien });
    expect(await demPhieuNhapChuaGhi()).toEqual({ choDuyet: 1, hauKiem: 0 });

    await prisma.phieuNhapNo.deleteMany();
    await prisma.expense.create({
      data: {
        date: vn("2026-10-20T00:00:00"),
        categoryId: "purchase",
        amount: A.tongTien,
        description: "Phiếu nhập #201",
        refId: `PANCAKE_PURCHASE:${A.uuid}`,
      },
    });
    expect(await demPhieuNhapChuaGhi()).toEqual({ choDuyet: 2, hauKiem: 0 });
  });

  it("phiếu vừa huỷ vừa đổi tổng bên Pancake ⇒ một cảnh báo HUỶ, đếm 1; đánh dấu huỷ xong ⇒ đếm 0", async () => {
    const id = await taoPhieuNo({ uuid: A.uuid, tongTien: A.tongTien });
    await taoPhieuNo({ uuid: B.uuid, tongTien: B.tongTien });
    await seedBronze({ ...A, tongTien: 12 * TR, status: 2 }, vn("2026-10-25T12:00:00"));

    expect((await hauKiemPhieu()).map((c) => c.loai)).toEqual(["DA_HUY_PANCAKE"]);
    expect(await demPhieuNhapChuaGhi()).toEqual({ choDuyet: 0, hauKiem: 1 });

    await prisma.phieuNhapNo.update({ where: { id }, data: { daHuy: true } });
    expect(await demPhieuNhapChuaGhi()).toEqual({ choDuyet: 0, hauKiem: 0 });
  });

  it("một phiếu mang HAI cảnh báo ⇒ đếm một PHIẾU, không đếm hai", async () => {
    await taoPhieuNo({ uuid: A.uuid, tongTien: 8 * TR, daTraTruoc: 3 * TR });
    await taoPhieuNo({ uuid: B.uuid, tongTien: B.tongTien });

    expect((await hauKiemPhieu()).map((c) => c.loai)).toEqual(["DOI_TONG", "LECH_DA_TRA_TRUOC"]);
    expect(await demPhieuNhapChuaGhi()).toEqual({ choDuyet: 0, hauKiem: 1 });
  });

  it("chốt vào Setting rồi đọc lại ⇒ câu nói về sổ nợ, không nói về quỹ", async () => {
    await taoPhieuNo({ uuid: A.uuid, tongTien: A.tongTien });
    await capNhatSoPhieuNhapChuaGhi();

    const t = await docTrangThaiPhieuNhap();
    expect(t).toMatchObject({ soChoDuyet: 1, soViecHauKiem: 0, muc: "co-lech", ghiVaoSoNo: true });
    expect(cauNhacPhieuNhap(t)).toContain("chưa ghi vào sổ nợ");
  });
});

describe("chưa bật theo dõi nợ phải trả ⇒ đếm theo Sổ chi phí như cũ", () => {
  it("phiếu chưa có dòng Sổ chi phí ⇒ chờ duyệt, dù đã có hồ sơ sổ nợ (giai đoạn chuẩn bị)", async () => {
    await taoPhieuNo({ uuid: A.uuid, tongTien: A.tongTien });
    expect(await demPhieuNhapChuaGhi()).toEqual({ choDuyet: 2, hauKiem: 0 });
  });

  it("phiếu đã ghi chi phí nay bị huỷ bên Pancake ⇒ hậu kiểm 1; câu nhắc vẫn nói Sổ chi phí", async () => {
    await prisma.expense.create({
      data: {
        date: vn("2026-10-20T00:00:00"),
        categoryId: "purchase",
        amount: A.tongTien,
        description: "Phiếu nhập #201",
        refId: `PANCAKE_PURCHASE:${A.uuid}`,
      },
    });
    await seedBronze({ ...A, status: 2 }, vn("2026-10-25T12:00:00"));
    expect(await capNhatSoPhieuNhapChuaGhi()).toEqual({ choDuyet: 1, hauKiem: 1 });

    const t = await docTrangThaiPhieuNhap();
    expect(t.ghiVaoSoNo).toBe(false);
    expect(cauNhacPhieuNhap(t)).toContain("Sổ chi phí");
  });
});
