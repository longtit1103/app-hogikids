import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Lịch tiền 60 ngày = dự báo quỹ 60 ngày + sổ tiết kiệm đáo hạn ĐỨNG RIÊNG (không cộng vào đường dự báo). Số
 * "nhận lại" = gốc đang gửi + lãi dự kiến — cùng số bảng Tiết kiệm. Lỗi dựng dự báo ⇒ trạng thái LOI, không ném.
 */
const docDuBaoQuy = vi.hoisted(() => vi.fn());
const listSoTietKiem = vi.hoisted(() => vi.fn());
vi.mock("@/lib/so-quy/du-bao-quy-queries", () => ({ docDuBaoQuy }));
vi.mock("@/lib/tiet-kiem/so-tiet-kiem-queries", () => ({ listSoTietKiem }));

import { docLichTien60Ngay, khoanTietKiemDaoHan } from "@/lib/tai-chinh/lich-tien-60-ngay";

const vn = (k: string) => new Date(`${k}T00:00:00+07:00`);
const HOM_NAY = "2026-12-15";
const DEN = "2027-02-13";

const so = (sua: Partial<Parameters<typeof khoanTietKiemDaoHan>[0][number]> = {}) => ({
  id: "acb",
  name: "ACB 3 tháng",
  bank: "ACB",
  dangGui: 50_000_000,
  laiDuKien: 773_000,
  maturityDate: vn("2026-12-28"),
  closedAt: null,
  ...sua,
});

afterEach(() => {
  vi.restoreAllMocks();
  docDuBaoQuy.mockReset();
  listSoTietKiem.mockReset();
});

describe("khoanTietKiemDaoHan", () => {
  it("sổ ACB đáo hạn 28/12 ⇒ một khoản 50.773.000 ngày 28/12", () => {
    expect(khoanTietKiemDaoHan([so()], HOM_NAY, DEN)).toEqual([
      { ngay: "2026-12-28", soTien: 50_773_000, moTa: expect.stringContaining("ACB 3 tháng"), savingsId: "acb" },
    ]);
  });

  it("sổ đã tất toán ⇒ bỏ; đáo hạn sau cửa sổ (20/02) ⇒ bỏ", () => {
    expect(khoanTietKiemDaoHan([so({ closedAt: vn("2026-12-01") })], HOM_NAY, DEN)).toEqual([]);
    expect(khoanTietKiemDaoHan([so({ maturityDate: vn("2027-02-20") })], HOM_NAY, DEN)).toEqual([]);
  });

  it("đã đáo hạn 01/12 mà chưa tất toán ⇒ đặt HÔM NAY, mô tả nói rõ", () => {
    const [k] = khoanTietKiemDaoHan([so({ maturityDate: vn("2026-12-01") })], HOM_NAY, DEN);
    expect(k.ngay).toBe(HOM_NAY);
    expect(k.moTa).toContain("đã đáo hạn, chưa tất toán");
  });

  it("sổ không còn tiền gửi ⇒ bỏ (không có gì để nhận lại); sắp theo ngày", () => {
    expect(khoanTietKiemDaoHan([so({ dangGui: 0, laiDuKien: 0 })], HOM_NAY, DEN)).toEqual([]);
    const kq = khoanTietKiemDaoHan(
      [so({ id: "b", maturityDate: vn("2027-01-20") }), so({ id: "a", maturityDate: vn("2026-12-20") })],
      HOM_NAY,
      DEN,
    );
    expect(kq.map((k) => k.savingsId)).toEqual(["a", "b"]);
  });
});

describe("docLichTien60Ngay", () => {
  it("dự báo ném ⇒ { trangThai: LOI } + console.error đúng 1 lần (tab không 500)", async () => {
    const loi = vi.spyOn(console, "error").mockImplementation(() => {});
    docDuBaoQuy.mockRejectedValue(new Error("hai lượt đọc lệch"));
    listSoTietKiem.mockResolvedValue([]);
    await expect(docLichTien60Ngay()).resolves.toEqual({ trangThai: "LOI" });
    expect(loi).toHaveBeenCalledTimes(1);
  });

  it("đọc dự báo 60 ngày; sổ đáo hạn đứng riêng, KHÔNG đổi đường dự báo", async () => {
    const duBao = Array.from({ length: 60 }, (_, i) => ({
      ngay: new Date(Date.UTC(2026, 11, 16 + i)).toISOString().slice(0, 10),
      soDu: 100,
      duBao: true,
    }));
    docDuBaoQuy.mockResolvedValue({
      trangThai: "CO_SO",
      homNay: HOM_NAY,
      quyHomNay: 100,
      nguong: 0,
      nguongDaDat: false,
      lichSu: [],
      duBao,
      khoanDuKien: [],
      cham: null,
      thapNhat: { ngay: duBao[0].ngay, soDu: 100 },
    });
    listSoTietKiem.mockResolvedValue([so()]);
    const kq = await docLichTien60Ngay();
    expect(docDuBaoQuy).toHaveBeenCalledWith({ soNgayToi: 60 });
    if (kq.trangThai !== "CO_SO") throw new Error("phải CO_SO");
    expect(kq.duBao).toBe(duBao);
    expect(kq.tietKiemDaoHan).toHaveLength(1);
    expect(kq.tietKiemDaoHan[0].soTien).toBe(50_773_000);
  });

  it("chưa mở sổ ⇒ CHUA_MO_SO", async () => {
    docDuBaoQuy.mockResolvedValue({ trangThai: "CHUA_MO_SO" });
    listSoTietKiem.mockResolvedValue([so()]);
    await expect(docLichTien60Ngay()).resolves.toEqual({ trangThai: "CHUA_MO_SO" });
  });
});
