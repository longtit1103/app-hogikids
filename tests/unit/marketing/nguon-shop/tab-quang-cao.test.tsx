// @vitest-environment jsdom
/** Câu tỷ trọng GMV Max ở tab Quảng cáo: có số thì hiện, không có hoặc đọc hỏng thì bỏ câu, không kéo theo tab. */
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ quangCaoTheoChienDich: vi.fn(), gmvMaxTheoSanPham: vi.fn(), pheuTiktok: vi.fn() }));

vi.mock("@/lib/reports/marketing/quang-cao-chien-dich", () => ({ quangCaoTheoChienDich: m.quangCaoTheoChienDich }));
vi.mock("@/lib/reports/marketing/gmv-max-theo-san-pham", () => ({ gmvMaxTheoSanPham: m.gmvMaxTheoSanPham }));
vi.mock("@/lib/reports/marketing/pheu-tiktok", () => ({ pheuTiktok: m.pheuTiktok }));

import { dungTabQuangCao } from "@/app/(app)/marketing/dung-tab-quang-cao";

const KY = { from: new Date("2026-12-01T00:00:00+07:00"), to: new Date("2026-12-10T23:59:59.999+07:00") };
const CAU = "doanh thu TikTok có quảng cáo GMV Max. Phần này gồm cả đơn của KOC và đơn tự nhiên của sản phẩm đang chạy.";

beforeEach(() => {
  m.quangCaoTheoChienDich.mockResolvedValue({ chienDich: [], tongChiTieu: 0, nguonCoChiSo: [], nguonThieuChiSo: [] });
  m.gmvMaxTheoSanPham.mockResolvedValue({});
  m.pheuTiktok.mockResolvedValue({ tiTrongGmvMax: 0.791 });
});
afterEach(cleanup);

const ve = async () =>
  render(<>{await dungTabQuangCao({ hrefDuocPhep: ["/kenh"], rangeGoc: KY, range: KY, now: new Date("2026-12-24T10:00:00+07:00") })}</>).container;

describe("tỷ trọng GMV Max", () => {
  it("có số thì hiện thành câu", async () => {
    expect((await ve()).textContent).toContain(`79,1% ${CAU}`);
    expect(m.pheuTiktok).toHaveBeenCalledWith(KY);
  });

  it("chưa có số thì bỏ cả câu", async () => {
    m.pheuTiktok.mockResolvedValue({ tiTrongGmvMax: null });
    expect((await ve()).textContent).not.toContain("GMV Max. Phần này");
  });

  it("đọc hỏng thì bỏ câu, hàng số vẫn hiện", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    m.pheuTiktok.mockRejectedValue(new Error("hỏng"));
    const c = await ve();
    expect(c.textContent).not.toContain("GMV Max. Phần này");
    expect(c.querySelector('[data-chi-so="chi"]')).not.toBeNull();
    log.mockRestore();
  });
});

describe("chi quảng cáo hôm nay chưa về Sổ", () => {
  const NOW = new Date("2026-12-24T10:00:00+07:00");
  const ngay = (d: string, cuoi = false) => new Date(`${d}T${cuoi ? "23:59:59.999" : "00:00:00.000"}+07:00`);
  const khoa = (r: { from: Date; to: Date }) => [r.from, r.to].map((d) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(5, 10)).join("→");
  /** Mỗi ngày chi 100.000 ₫; `coHomNay` = tiền hôm nay đã về sổ. */
  const chiDeu = (coHomNay: boolean) =>
    m.quangCaoTheoChienDich.mockImplementation(async (r: { from: Date; to: Date }) => {
      let tongChiTieu = 0;
      for (let t = r.from.getTime(); t <= r.to.getTime(); t += 86_400_000) if (coHomNay || t < ngay("2026-12-24").getTime()) tongChiTieu += 100_000;
      return { chienDich: [], tongChiTieu, nguonCoChiSo: [], nguonThieuChiSo: [] };
    });
  const veKy = async (tu: string) => {
    const ky = { from: ngay(tu), to: ngay("2026-12-24", true) };
    const c = render(<>{await dungTabQuangCao({ hrefDuocPhep: [], rangeGoc: ky, range: ky, now: NOW })}</>).container;
    const the = c.querySelector('[data-chi-so="chi"]')!;
    return { chu: c.textContent, so: the.querySelector("[data-so]")!.textContent, huyHieu: the.querySelector("[data-tone]")?.textContent ?? null };
  };

  it("kỳ chỉ có hôm nay: —, không giảm 100%, nói vì sao", async () => {
    chiDeu(false);
    const k = await veKy("2026-12-24");
    expect([k.so, k.huyHieu]).toEqual(["—", null]);
    expect(k.chu).toContain("Chi quảng cáo hôm nay về Sổ chi phí vào ban đêm nên chưa có số để so.");
  });

  it("kỳ mười ngày chi đều: kỳ trước cũng bớt một ngày nên không báo giảm", async () => {
    chiDeu(false);
    const k = await veKy("2026-12-15");
    expect([k.so, k.huyHieu]).toEqual(["900.000 ₫", "—"]);
    expect(k.chu).toContain("So với 9 ngày đầu của kỳ trước, vì chi quảng cáo hôm nay chưa về.");
    expect(m.quangCaoTheoChienDich.mock.calls.map(([r]) => khoa(r))).toContain("12-05→12-13");
  });

  it("tiền hôm nay đã về: so trọn kỳ trước", async () => {
    chiDeu(true);
    const k = await veKy("2026-12-15");
    expect([k.so, k.huyHieu]).toEqual(["1.000.000 ₫", "—"]);
    expect(k.chu).not.toContain("ngày đầu của kỳ trước");
  });
});
