import { format } from "date-fns";
import * as XLSX from "xlsx";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Người gọi GIẢ cho cổng route — mỗi ca tự đặt quyền bằng `datNguoiDung`.
vi.mock("@/lib/quyen/nguoi-dung-phien", async (importActual) => {
  const that = await importActual<typeof import("@/lib/quyen/nguoi-dung-phien")>();
  const { nguoiDungGia } = await import("./helpers/nguoi-dung-gia");
  return { ...that, docNguoiDungPhien: vi.fn(async () => nguoiDungGia()) };
});

import { GET as xuatBaoCao } from "@/app/api/export/bao-cao/route";
import { GET as xuatGiaVon } from "@/app/api/export/gia-von/route";
import { GET as xuatSoQuy } from "@/app/api/export/so-quy/route";
import { prisma } from "@/lib/prisma";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import { docNguoiDungPhien } from "@/lib/quyen/nguoi-dung-phien";

import { nguoiDungGia } from "./helpers/nguoi-dung-gia";
import { seedReference, truncateBusinessTables } from "./helpers/test-db";

/**
 * XUẤT FILE 100 % QUA ROUTE SERVER (spec phân quyền §4.3, §8.3 tầng 3): mỗi route mở bằng cổng module,
 * rồi đòi ĐỦ `xuat-du-lieu` (+ quyền trường); thiếu giá vốn ⇒ file không cột giá vốn (hoặc 403 khi file
 * vô nghĩa không có nó). Gọi thẳng handler `GET` — không server, không cookie.
 *
 * Giá vốn "độc" 7331117 chỉ nằm ở `Variant.costPrice` — file che không được chứa chuỗi đó ở đâu cả.
 */

const ACTOR = "test-xuat-file";
const GIA_VON_DOC = 7331117;
const NGAY = format(new Date(), "yyyy-MM-dd");
const KY = format(new Date(), "yyyy-MM");

function datNguoiDung(p: { role?: "OWNER" | "STAFF"; quyen?: readonly Quyen[] } | null) {
  vi.mocked(docNguoiDungPhien).mockResolvedValue(
    p === null
      ? null
      : nguoiDungGia({ id: ACTOR, email: "xuat@hogikids.test", role: p.role ?? "STAFF", quyen: new Set(p.quyen ?? []) }),
  );
}

const req = (duongDan: string) => new Request(`http://localhost${duongDan}`);

function docXlsx(buf: ArrayBuffer): { tenSheet: string[]; dong: (s: string) => Record<string, unknown>[] } {
  const wb = XLSX.read(Buffer.from(buf));
  return { tenSheet: wb.SheetNames, dong: (s) => XLSX.utils.sheet_to_json(wb.Sheets[s]) };
}

async function nhatKy(hanhDong: string) {
  return prisma.auditLog.findMany({ where: { actorId: ACTOR, hanhDong }, orderBy: { thoiDiem: "asc" } });
}

beforeAll(async () => {
  await seedReference();
  await truncateBusinessTables();
  const now = new Date();
  const product = await prisma.product.create({
    data: { pancakeId: "XF-P1", name: "Áo dò giá vốn", imageUrl: null, syncedAt: now },
  });
  const variant = await prisma.variant.create({
    data: {
      pancakeId: "XF-V1",
      productId: product.id,
      sku: "SKU-DO-GIA-VON",
      label: "90/Đỏ",
      sellPrice: 250_000,
      stock: 3,
      costPrice: GIA_VON_DOC,
      syncedAt: now,
    },
  });
  const order = await prisma.order.create({
    data: {
      pancakeId: "XF-ORD-1",
      code: "XF1",
      channelId: "shopee",
      status: "COMPLETED",
      orderedAt: now,
      itemsTotal: 500_000,
      platformFeeEst: 50_000,
      syncedAt: now,
    },
  });
  await prisma.orderItem.create({
    data: { orderId: order.id, variantId: variant.id, sku: "SKU-DO-GIA-VON", productName: "Áo dò giá vốn", quantity: 2, unitPrice: 250_000 },
  });
  // Mở sổ quỹ trong tháng hiện tại (D0 = ngày của dòng tiền đầu tiên).
  await prisma.cashMovement.create({ data: { date: now, kind: "CAPITAL_IN", amount: 1_000_000, description: "Mở sổ" } });
}, 60_000);

beforeEach(async () => {
  await prisma.auditLog.deleteMany({ where: { actorId: ACTOR } });
});

afterAll(async () => {
  await prisma.auditLog.deleteMany({ where: { actorId: ACTOR } });
  await truncateBusinessTables();
  await prisma.$disconnect();
});

describe("/api/export/gia-von", () => {
  it("(iv) san-pham:xem + xuat-du-lieu nhưng thiếu giá vốn ⇒ 403 (file vô nghĩa khi che)", async () => {
    datNguoiDung({ quyen: ["san-pham:xem", "xuat-du-lieu"] });
    expect((await xuatGiaVon()).status).toBe(403);
    expect(await nhatKy("XUAT_FILE")).toHaveLength(0);
  });

  it("giá vốn nhưng thiếu xuat-du-lieu ⇒ 403", async () => {
    datNguoiDung({ quyen: ["san-pham:xem", "gia-von-loi-nhuan:xem"] });
    expect((await xuatGiaVon()).status).toBe(403);
  });

  it("đủ 3 quyền ⇒ 200 xlsx có cột Giá vốn", async () => {
    datNguoiDung({ quyen: ["san-pham:xem", "gia-von-loi-nhuan:xem", "xuat-du-lieu"] });
    const res = await xuatGiaVon();
    expect(res.status).toBe(200);
    const { dong } = docXlsx(await res.arrayBuffer());
    expect(dong("Gia von")[0]).toMatchObject({ SKU: "SKU-DO-GIA-VON", "Giá vốn": GIA_VON_DOC });
  });
});

describe("/api/export/bao-cao", () => {
  const coLoiLo: Quyen[] = ["tai-chinh-loi-lo:xem", "gia-von-loi-nhuan:xem", "xuat-du-lieu"];

  it("đủ tai-chinh-loi-lo:xem + giá vốn + xuất ⇒ pnl 200, có nhật ký xuất", async () => {
    datNguoiDung({ quyen: coLoiLo });
    const res = await xuatBaoCao(req(`/api/export/bao-cao?tab=pnl&ky=${KY}`));
    expect(res.status).toBe(200);
    expect(docXlsx(await res.arrayBuffer()).tenSheet).toEqual(["P&L"]);
    expect(await nhatKy("XUAT_FILE")).toHaveLength(1);
  });

  it("thiếu tai-chinh-loi-lo:xem ⇒ 403 ở cổng, trước khi đọc tab (kể cả còn mã bao-cao:xem cũ)", async () => {
    datNguoiDung({ quyen: ["bao-cao:xem" as Quyen, "san-pham:xem", "gia-von-loi-nhuan:xem", "xuat-du-lieu"] });
    expect((await xuatBaoCao(req(`/api/export/bao-cao?tab=pnl&ky=${KY}`))).status).toBe(403);
    expect((await xuatBaoCao(req("/api/export/bao-cao?tab=khac"))).status).toBe(403);
    expect((await nhatKy("TU_CHOI_QUYEN")).map((d) => d.ghiChu)).toEqual([
      { quyenThieu: "tai-chinh-loi-lo:xem" },
      { quyenThieu: "tai-chinh-loi-lo:xem" },
    ]);
  });

  it("tab=pnl thiếu giá vốn ⇒ 403; thiếu xuat-du-lieu ⇒ 403", async () => {
    datNguoiDung({ quyen: ["tai-chinh-loi-lo:xem", "xuat-du-lieu"] });
    expect((await xuatBaoCao(req(`/api/export/bao-cao?tab=pnl&ky=${KY}`))).status).toBe(403);
    datNguoiDung({ quyen: ["tai-chinh-loi-lo:xem", "gia-von-loi-nhuan:xem"] });
    expect((await xuatBaoCao(req(`/api/export/bao-cao?tab=pnl&ky=${KY}`))).status).toBe(403);
  });

  it("OWNER tab=pnl ⇒ 200 sheet P&L, đúng tên file; ky sai khuôn ⇒ 400", async () => {
    datNguoiDung({ role: "OWNER" });
    const res = await xuatBaoCao(req(`/api/export/bao-cao?tab=pnl&ky=${KY}`));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Disposition")).toContain(`hogikids-pnl-${KY}.xlsx`);
    expect(docXlsx(await res.arrayBuffer()).tenSheet).toEqual(["P&L"]);
    expect((await xuatBaoCao(req("/api/export/bao-cao?tab=pnl&ky=2026-13"))).status).toBe(400);
  });

  it("hai tab đã bỏ (san-pham, xu-huong), tab lạ và thiếu tab ⇒ 400, không ghi nhật ký xuất", async () => {
    datNguoiDung({ role: "OWNER" });
    for (const q of [`tab=san-pham&tu=${NGAY}&den=${NGAY}`, "tab=xu-huong", "tab=khac", ""]) {
      expect((await xuatBaoCao(req(`/api/export/bao-cao?${q}`))).status, q).toBe(400);
    }
    expect(await nhatKy("XUAT_FILE")).toHaveLength(0);
  });
});

describe("/api/export/so-quy", () => {
  it("thiếu xuat-du-lieu ⇒ 403; thiếu module ⇒ 403", async () => {
    datNguoiDung({ quyen: ["tai-chinh-so-quy:xem"] });
    expect((await xuatSoQuy(req(`/api/export/so-quy?ky=${KY}`))).status).toBe(403);
    datNguoiDung({ quyen: ["xuat-du-lieu", "tai-chinh-dong-tien:xem"] });
    expect((await xuatSoQuy(req(`/api/export/so-quy?ky=${KY}`))).status).toBe(403);
  });

  it("(vi) tai-chinh-so-quy:xem + xuat-du-lieu ⇒ 200 có sheet Sổ quỹ; kỳ trước mở sổ ⇒ 404; ky sai ⇒ 400", async () => {
    datNguoiDung({ quyen: ["tai-chinh-so-quy:xem", "xuat-du-lieu"] });
    const res = await xuatSoQuy(req(`/api/export/so-quy?ky=${KY}`));
    expect(res.status).toBe(200);
    const { tenSheet, dong } = docXlsx(await res.arrayBuffer());
    expect(tenSheet).toEqual(["Sổ quỹ"]);
    expect(dong("Sổ quỹ").length).toBeGreaterThan(0);
    expect(await nhatKy("XUAT_FILE")).toHaveLength(1);

    expect((await xuatSoQuy(req("/api/export/so-quy?ky=2001-01"))).status).toBe(404);
    expect((await xuatSoQuy(req("/api/export/so-quy?ky=abc"))).status).toBe(400);
  });
});
