import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/quyen/nguoi-dung-phien", async (importActual) => {
  const that = await importActual<typeof import("@/lib/quyen/nguoi-dung-phien")>();
  return { ...that, docNguoiDungPhien: vi.fn(async () => null) };
});

import { GET } from "@/app/api/moc-du-lieu/route";
import { prisma } from "@/lib/prisma";
import { docNguoiDungPhien } from "@/lib/quyen/nguoi-dung-phien";

import { nguoiDungGia } from "./helpers/nguoi-dung-gia";
import { seedReference, truncateBusinessTables } from "./helpers/test-db";

/** Dấu mốc cho trang đang mở: đổi khi dữ liệu MÁY đổi, đứng yên khi không có gì mới hoặc khi chỉ có khoản nhập tay. */

const NHAN_VIEN = nguoiDungGia({ id: "test-moc-du-lieu", email: "nv@hogikids.test", role: "STAFF", quyen: new Set() });
const docMoc = async () => ((await (await GET()).json()) as { moc: string }).moc;
const GOC = new Date();
const sau = (giay: number) => new Date(GOC.getTime() + giay * 1000);

beforeAll(async () => {
  await seedReference();
});
beforeEach(async () => {
  await truncateBusinessTables();
  await prisma.syncLog.deleteMany();
  await prisma.rawPancakeWebhookEvent.deleteMany();
  vi.mocked(docNguoiDungPhien).mockResolvedValue(NHAN_VIEN);
});
afterAll(async () => {
  await truncateBusinessTables();
  await prisma.syncLog.deleteMany();
  await prisma.rawPancakeWebhookEvent.deleteMany();
  await prisma.$disconnect();
});

const taoDon = () =>
  prisma.order.create({
    data: { pancakeId: "moc-1", code: "MOC1", channelId: "shopee", status: "PENDING", orderedAt: GOC, syncedAt: GOC },
  });

describe("GET /api/moc-du-lieu", () => {
  it("chưa đăng nhập ⇒ 401, không trả mốc", async () => {
    vi.mocked(docNguoiDungPhien).mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect(await res.json()).not.toHaveProperty("moc");
  });

  it("nhân viên không có quyền module nào vẫn đọc được; phản hồi cấm lưu lại và chỉ mang đúng dấu mốc", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const than = await res.json();
    expect(Object.keys(than)).toEqual(["moc"]);
    // Chuỗi băm: không đọc ngược ra giờ đơn gần nhất.
    expect(than.moc).toMatch(/^[\w-]{22}$/);
  });

  it("đơn mới, đơn đổi, tồn đổi qua webhook, lượt đồng bộ xong: mỗi việc đều đổi mốc; hỏi lại thì đứng yên", async () => {
    const cacMoc = [await docMoc()];
    const ghi = async () => {
      const m = await docMoc();
      expect(await docMoc()).toBe(m);
      cacMoc.push(m);
    };
    const don = await taoDon();
    await ghi();
    await prisma.order.update({ where: { id: don.id }, data: { status: "COMPLETED", syncedAt: sau(1) } });
    await ghi();
    const sp = await prisma.product.create({
      data: {
        pancakeId: "moc-sp",
        name: "Áo",
        syncedAt: GOC,
        variants: { create: { pancakeId: "moc-bt", sku: "MOC", label: "M", syncedAt: GOC } },
      },
      include: { variants: true },
    });
    await ghi();
    await prisma.variant.update({ where: { id: sp.variants[0].id }, data: { stock: 3, stockUpdatedAt: sau(2) } });
    await ghi();
    await prisma.syncLog.create({ data: { kind: "META_ADS", status: "OK", startedAt: GOC, finishedAt: sau(3) } });
    await ghi();
    // Tồn của mã khác đổi, nhưng giờ sự kiện bên Pancake lại CŨ hơn mốc lớn nhất đang có.
    await prisma.rawPancakeWebhookEvent.create({ data: { shopId: "k", payload: "{}", payloadHash: "h", processedAs: "ton-kho" } });
    await ghi();
    expect(new Set(cacMoc).size).toBe(cacMoc.length);
  });

  it("sao lưu xong, lượt đang chạy dở và khoản chi nhập tay KHÔNG đổi mốc", async () => {
    const truoc = await docMoc();
    await prisma.syncLog.create({ data: { kind: "BACKUP", status: "OK", finishedAt: sau(5) } });
    await prisma.syncLog.create({ data: { kind: "PANCAKE", status: "RUNNING" } });
    await prisma.expense.create({ data: { categoryId: "other", amount: 1000, date: GOC, description: "tay" } });
    expect(await docMoc()).toBe(truoc);
  });
});
