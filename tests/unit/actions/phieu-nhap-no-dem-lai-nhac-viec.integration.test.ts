import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { refIdChoPhieu } from "@/lib/nhap-hang/doi-chieu-phieu-nhap";
import { KEY_SO_PHIEU_NHAP_CHUA_GHI, KEY_SO_VIEC_HAU_KIEM_PHIEU_NHAP } from "@/lib/nhap-hang/trang-thai-phieu-nhap";
import { prisma } from "@/lib/prisma";

import { datMocM, donFixtureNoPhaiTra, seedBronze, taoPhieuNo, vn } from "../../helpers/phieu-nhap-no-fixture";
import { seedReference, truncateBusinessTables } from "../../helpers/test-db";

/**
 * Sau MỖI lượt ghi sổ nợ, số của dải nhắc việc (hai ô `Setting`) phải được đếm lại ngay — không đợi lượt
 * đêm. Đếm lại hỏng thì lượt ghi vẫn báo thành công. DB thật; chỉ bọc `capNhatSoPhieuNhapChuaGhi` để đếm số
 * lần gọi và ép hỏng.
 */
vi.mock("@/lib/quyen/nguoi-dung-phien", async (goc) => {
  const { nguoiDungGia: gia } = await import("../../helpers/nguoi-dung-gia");
  return {
    ...(await goc<typeof import("@/lib/quyen/nguoi-dung-phien")>()),
    docNguoiDungPhien: vi.fn(async () => gia()),
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/nhap-hang/cap-nhat-so-phieu-nhap", async (goc) => {
  const that = await goc<typeof import("@/lib/nhap-hang/cap-nhat-so-phieu-nhap")>();
  return { ...that, capNhatSoPhieuNhapChuaGhi: vi.fn(that.capNhatSoPhieuNhapChuaGhi) };
});

const { capNhatSoPhieuNhapChuaGhi } = await import("@/lib/nhap-hang/cap-nhat-so-phieu-nhap");
const {
  ghiNhanPhieuVaoSoNo,
  capNhatTongPhieu,
  danhDauHuyPhieu,
  capNhatDaTraTruoc,
  boQuaLechDaGiaiThich,
  xoaPhieu,
} = await import("@/lib/actions/phieu-nhap-no");

const demLai = vi.mocked(capNhatSoPhieuNhapChuaGhi);

const TR = 1_000_000;
const A = { uuid: "dl-a", displayId: 301, insertedAt: "2026-10-20T03:00:00", tongTien: 10 * TR };
const B = { uuid: "dl-b", displayId: 302, insertedAt: "2026-10-21T03:00:00", tongTien: 20 * TR };

/** Hai số dải nhắc đang đọc: [chờ ghi nhận, cần kiểm lại]. */
async function soDangNhac(): Promise<[string | undefined, string | undefined]> {
  const rows = await prisma.setting.findMany({
    where: { key: { in: [KEY_SO_PHIEU_NHAP_CHUA_GHI, KEY_SO_VIEC_HAU_KIEM_PHIEU_NHAP] } },
  });
  const gia = (k: string) => rows.find((r) => r.key === k)?.value;
  return [gia(KEY_SO_PHIEU_NHAP_CHUA_GHI), gia(KEY_SO_VIEC_HAU_KIEM_PHIEU_NHAP)];
}

const ghiChiPhi = (uuid: string, amount: number) =>
  prisma.expense.create({
    data: {
      date: vn("2026-10-10T00:00:00"),
      categoryId: "purchase",
      amount,
      description: "Phiếu nhập",
      refId: refIdChoPhieu(uuid),
    },
  });

beforeAll(async () => {
  await seedReference();
}, 60_000);

beforeEach(async () => {
  await truncateBusinessTables();
  await donFixtureNoPhaiTra();
  await datMocM("2026-10-15");
  await prisma.cashMovement.create({
    data: { date: vn("2026-09-15T00:00:00"), kind: "CAPITAL_IN", amount: 500 * TR, description: "Mở sổ" },
  });
  for (const p of [A, B]) await seedBronze(p, vn("2026-10-22T12:00:00"));
  await capNhatSoPhieuNhapChuaGhi();
  demLai.mockClear();
});

afterAll(async () => {
  await truncateBusinessTables();
  await donFixtureNoPhaiTra();
  await prisma.$disconnect();
});

describe("đếm lại ngay sau từng lượt ghi", () => {
  it("ghi nhận từng phiếu ⇒ số chờ giảm theo, phiếu cuối ⇒ 0", async () => {
    expect(await soDangNhac()).toEqual(["2", "0"]);
    expect((await ghiNhanPhieuVaoSoNo({ uuid: A.uuid })).ok).toBe(true);
    expect(await soDangNhac()).toEqual(["1", "0"]);
    expect((await ghiNhanPhieuVaoSoNo({ uuid: B.uuid })).ok).toBe(true);
    expect(await soDangNhac()).toEqual(["0", "0"]);
  });

  it("ghi nhiều phiếu một lượt (`conPhieuSau`) ⇒ quét kho thô MỘT lần ở phiếu cuối", async () => {
    await ghiNhanPhieuVaoSoNo({ uuid: A.uuid, conPhieuSau: true });
    expect(demLai).not.toHaveBeenCalled();
    await ghiNhanPhieuVaoSoNo({ uuid: B.uuid, conPhieuSau: false });
    expect(demLai).toHaveBeenCalledTimes(1);
    expect(await soDangNhac()).toEqual(["0", "0"]);
  });

  it("phiếu CUỐI của lượt bị từ chối ⇒ vẫn đếm lại, các phiếu trước đã ghi không bị bỏ sót", async () => {
    await ghiNhanPhieuVaoSoNo({ uuid: A.uuid, conPhieuSau: true });
    expect(await ghiNhanPhieuVaoSoNo({ uuid: "khong-co" })).toMatchObject({ ok: false });
    expect(await soDangNhac()).toEqual(["1", "0"]);
  });

  it("cập nhật tổng ⇒ hết việc kiểm lại", async () => {
    const id = await taoPhieuNo({ uuid: A.uuid, tongTien: 9 * TR });
    await capNhatSoPhieuNhapChuaGhi();
    expect(await soDangNhac()).toEqual(["1", "1"]);
    expect((await capNhatTongPhieu({ phieuNhapId: id, tongTienMoi: A.tongTien })).ok).toBe(true);
    expect(await soDangNhac()).toEqual(["1", "0"]);
  });

  it("cập nhật đã trả trước ⇒ hết việc kiểm lại", async () => {
    await ghiChiPhi(A.uuid, 4 * TR);
    const id = await taoPhieuNo({ uuid: A.uuid, tongTien: A.tongTien });
    await capNhatSoPhieuNhapChuaGhi();
    expect(await soDangNhac()).toEqual(["1", "1"]);
    expect((await capNhatDaTraTruoc({ phieuNhapId: id, daTraTruoc: 4 * TR })).ok).toBe(true);
    expect(await soDangNhac()).toEqual(["1", "0"]);
  });

  it("bỏ qua lệch đã giải thích ⇒ hết việc kiểm lại", async () => {
    await ghiChiPhi(A.uuid, 4 * TR);
    const id = await taoPhieuNo({ uuid: A.uuid, tongTien: A.tongTien });
    await capNhatSoPhieuNhapChuaGhi();
    expect((await boQuaLechDaGiaiThich({ phieuNhapId: id, note: "NCC giảm giá" })).ok).toBe(true);
    expect(await soDangNhac()).toEqual(["1", "0"]);
  });

  it("đánh dấu huỷ phiếu vừa huỷ vừa đổi tổng ⇒ hết việc kiểm lại", async () => {
    const id = await taoPhieuNo({ uuid: A.uuid, tongTien: A.tongTien });
    await seedBronze({ ...A, tongTien: 12 * TR, status: 2 }, vn("2026-10-25T12:00:00"));
    await capNhatSoPhieuNhapChuaGhi();
    expect(await soDangNhac()).toEqual(["1", "1"]);
    expect((await danhDauHuyPhieu({ phieuNhapId: id })).ok).toBe(true);
    expect(await soDangNhac()).toEqual(["1", "0"]);
  });

  it("xoá hồ sơ ⇒ phiếu quay lại hàng chờ", async () => {
    const id = await taoPhieuNo({ uuid: A.uuid, tongTien: A.tongTien });
    await capNhatSoPhieuNhapChuaGhi();
    expect(await soDangNhac()).toEqual(["1", "0"]);
    expect((await xoaPhieu({ phieuNhapId: id })).ok).toBe(true);
    expect(await soDangNhac()).toEqual(["2", "0"]);
  });
});

describe("đếm lại HỎNG không làm hỏng lượt ghi đã thành công", () => {
  it("cả sáu action vẫn báo thành công và dữ liệu đã lưu", async () => {
    const loiLog = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await ghiChiPhi(B.uuid, 4 * TR);
    const idB = await taoPhieuNo({ uuid: B.uuid, tongTien: 19 * TR });
    demLai.mockRejectedValue(new Error("Kho thô không đọc được"));
    try {
      const ghi = await ghiNhanPhieuVaoSoNo({ uuid: A.uuid });
      if (!ghi.ok) throw new Error(ghi.error);
      expect((await capNhatTongPhieu({ phieuNhapId: idB, tongTienMoi: B.tongTien })).ok).toBe(true);
      expect((await boQuaLechDaGiaiThich({ phieuNhapId: idB, note: "Đã rõ" })).ok).toBe(true);
      expect((await capNhatDaTraTruoc({ phieuNhapId: idB, daTraTruoc: 4 * TR })).ok).toBe(true);
      expect((await danhDauHuyPhieu({ phieuNhapId: idB })).ok).toBe(true);
      expect((await xoaPhieu({ phieuNhapId: ghi.data.phieuNhapId })).ok).toBe(true);

      expect(demLai).toHaveBeenCalledTimes(6);
      expect(loiLog).toHaveBeenCalledTimes(6);
      expect(await prisma.phieuNhapNo.findMany({ select: { id: true, tongTien: true, daTraTruoc: true, daHuy: true } })).toEqual(
        [{ id: idB, tongTien: B.tongTien, daTraTruoc: 4 * TR, daHuy: true }],
      );
    } finally {
      const that = await vi.importActual<typeof import("@/lib/nhap-hang/cap-nhat-so-phieu-nhap")>(
        "@/lib/nhap-hang/cap-nhat-so-phieu-nhap",
      );
      demLai.mockImplementation(that.capNhatSoPhieuNhapChuaGhi);
      loiLog.mockRestore();
    }
  });
});
