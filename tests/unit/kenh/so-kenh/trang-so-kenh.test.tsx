// @vitest-environment jsdom
/**
 * Giao diện trang so các kênh (A1–A5) bằng dữ liệu mẫu bản chủ shop duyệt: số khớp bản mẫu, bản che không lộ
 * giá vốn/lợi nhuận, đổi thẻ số/xếp hạng, luật hiện voucher sàn, ca biên không NaN, khối stream lỗi.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { TrangSoKenh } from "@/components/kenh/so-kenh/trang-so-kenh";
import type { DuLieuSoKenhTheoQuyen } from "@/lib/kenh/kieu-du-lieu-kenh";
import { cheDuLieuSoKenh } from "@/lib/kenh/che-du-lieu-kenh";

import { CA_BIEN_SO_KENH, duLieuSoKenhCheMau, duLieuSoKenhMau } from "../../../fixtures/kenh/du-lieu-trang-kenh-mau";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

const HOM_NAY = new Date("2026-12-16T10:00:00+07:00");

beforeAll(() => {
  // recharts đo khung bằng ResizeObserver — jsdom không có.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(cleanup);

async function dung(du: DuLieuSoKenhTheoQuyen, homNay: Date = HOM_NAY) {
  // Khối chuỗi ngày/cầu nối treo bằng use(promise): phải render trong act bất đồng bộ để React thử lại sau khi promise về.
  let r!: ReturnType<typeof render>;
  await act(async () => {
    r = render(<TrangSoKenh du={du} homNay={homNay} />);
  });
  // Chờ hết khung chờ (kể cả khi khối stream trả lỗi — khi đó hộp lỗi thay chỗ biểu đồ).
  await waitFor(() => expect(screen.queryAllByRole("status")).toHaveLength(0));
  return r;
}

const hangKenh = (r: { container: HTMLElement }) =>
  [...r.container.querySelectorAll<HTMLElement>("[data-hang-kenh]")].map((e) => e.dataset.hangKenh);

describe("TrangSoKenh — bản chủ shop", () => {
  it("bốn thẻ số khớp bản mẫu", async () => {
    await dung(duLieuSoKenhMau());
    const the = (ten: RegExp) => screen.getByRole("button", { name: ten });
    expect(the(/^Doanh thu: 187\.500\.000 ₫/)).toBeTruthy();
    expect(the(/^Lợi nhuận các kênh: 44\.613\.000 ₫/)).toBeTruthy();
    expect(the(/^Quảng cáo: 20\.658\.000 ₫/)).toBeTruthy();
    expect(the(/^Số đơn: 918 đơn/)).toBeTruthy();
  });

  it("mặc định chọn Lợi nhuận; bấm thẻ khác đổi tiêu đề biểu đồ và aria-pressed", async () => {
    await dung(duLieuSoKenhMau());
    const bieuDo = screen.getByRole("region", { name: "Biểu đồ theo ngày" });
    expect(within(bieuDo).getByRole("heading", { name: "Lợi nhuận các kênh theo ngày" })).toBeTruthy();
    const nutLoiNhuan = screen.getByRole("button", { name: /^Lợi nhuận các kênh:/ });
    expect(nutLoiNhuan.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: /^Số đơn:/ }));
    expect(within(bieuDo).getByRole("heading", { name: "Số đơn theo ngày" })).toBeTruthy();
    expect(nutLoiNhuan.getAttribute("aria-pressed")).toBe("false");
  });

  it("chú giải bấm ẩn/hiện kênh; kênh không có số bị khoá với nhãn 'không có'", async () => {
    await dung(duLieuSoKenhMau());
    const nhom = screen.getByRole("group", { name: /Chọn kênh hiển thị/ });
    const shopee = within(nhom).getByRole("button", { name: "Shopee" });
    fireEvent.click(shopee);
    expect(shopee.getAttribute("aria-pressed")).toBe("false");
    // Bán trực tiếp không chạy quảng cáo ⇒ khoá khi chọn thẻ Quảng cáo.
    fireEvent.click(screen.getByRole("button", { name: /^Quảng cáo:/ }));
    const khoa = within(nhom).getByRole("button", { name: /Bán trực tiếp · không có/ });
    expect((khoa as HTMLButtonElement).disabled).toBe(true);
  });

  it("xếp hạng: mặc định theo lợi nhuận; đổi 'Số đơn' sắp lại ở client và cập nhật URL", async () => {
    const replace = vi.spyOn(window.history, "replaceState");
    const r = await dung(duLieuSoKenhMau());
    expect(hangKenh(r)).toEqual(["shopee", "tiktok", "direct", "tong"]);
    fireEvent.click(within(screen.getByRole("group", { name: "Xếp theo" })).getByRole("button", { name: "Số đơn" }));
    expect(hangKenh(r)).toEqual(["tiktok", "shopee", "direct", "tong"]);
    expect(replace).toHaveBeenCalledWith(null, "", expect.stringContaining("xep=so-don"));
    replace.mockRestore();
  });

  it("dòng kênh là link giữ kỳ; số hàng Shopee khớp bản mẫu", async () => {
    await dung(duLieuSoKenhMau());
    const link = screen.getByRole("link", { name: "Xem kênh Shopee" });
    expect(link.getAttribute("href")).toBe("/kenh/shopee?range=this_month");
    const hang = link.closest("[data-hang-kenh]") as HTMLElement;
    expect(within(hang).getByText("29.520.000 ₫")).toBeTruthy();
    expect(within(hang).getByText("98.400.000 ₫")).toBeTruthy();
    expect(hang.textContent).toContain("voucher sàn hỗ trợ 3.940.000 ₫");
  });

  it("chi phí từng kênh: ô tăng mạnh nhất tô nền, voucher sàn '—' khi 0", async () => {
    const r = await dung(duLieuSoKenhMau());
    const shopee = r.container.querySelector('[data-hang-chi-phi="shopee"]') as HTMLElement;
    expect(shopee.querySelector('[data-o-chi-phi="phiSan"]')?.className).toContain("bg-tq-xau-nen");
    expect(shopee.querySelector('[data-o-chi-phi="giaVon"]')?.className).not.toContain("bg-tq-xau-nen");
    const truc = r.container.querySelector('[data-hang-chi-phi="direct"] [data-o-chi-phi="voucherSan"]') as HTMLElement;
    expect(truc.textContent).toContain("—");
  });

  it("cầu nối: dòng cuối là lợi nhuận ròng; chênh lệch bằng 0 thì không có dòng đỏ", async () => {
    await dung(duLieuSoKenhMau());
    expect(await screen.findByText("28.778.000 ₫")).toBeTruthy();
    expect(screen.queryByText("Chênh lệch chưa giải thích")).toBeNull();
    expect(screen.getByRole("link", { name: "Xem bảng Lãi/Lỗ ›" }).getAttribute("href")).toBe("/tai-chinh?tab=loi-lo&range=this_month");
  });

  it("cầu nối: chênh lệch khác 0 hiện dòng đỏ và ghi console.error", async () => {
    const du = duLieuSoKenhMau();
    const goc = await du.cauNoi;
    if (!goc.ok) throw new Error("fixture");
    const loi = vi.spyOn(console, "error").mockImplementation(() => {});
    await dung({ ...du, cauNoi: Promise.resolve({ ok: true, duLieu: { ...goc.duLieu, chenhLechChuaGiaiThich: 12_000 } }) });
    expect(await screen.findByText("Chênh lệch chưa giải thích")).toBeTruthy();
    await waitFor(() => expect(loi).toHaveBeenCalledWith(expect.stringContaining("12000")));
    loi.mockRestore();
  });

  it("nhãn 'Mới' đúng 4 chỗ và tự tắt sau 31/01/2027", async () => {
    const r = await dung(duLieuSoKenhMau());
    expect([...r.container.querySelectorAll("span")].filter((e) => e.textContent === "Mới")).toHaveLength(4);
    cleanup();
    const sau = await dung(duLieuSoKenhMau(), new Date("2027-02-01T00:00:00+07:00"));
    expect([...sau.container.querySelectorAll("span")].filter((e) => e.textContent === "Mới")).toHaveLength(0);
  });

  it("khối stream lỗi ⇒ hộp lỗi riêng, phần còn lại vẫn có", async () => {
    await dung(CA_BIEN_SO_KENH.khoiLoi());
    await waitFor(() => expect(screen.getAllByRole("alert")).toHaveLength(2));
    expect(screen.getByRole("region", { name: "Xếp hạng kênh" })).toBeTruthy();
  });

  it("dòng kỳ máy tính mở đầu bằng tên kỳ đang chọn; Tùy chọn (không tên) thì bắt đầu bằng ngày", async () => {
    const du = duLieuSoKenhMau();
    const r = await dung({ ...du, ky: { ...du.ky, nhanKy: "Tháng này" } });
    expect(r.container.querySelector("p span.md\\:inline")?.textContent).toMatch(/^Tháng này · 01\/12 – 16\/12\/2026 · so /);
    cleanup();
    const r2 = await dung({ ...du, ky: { ...du.ky, nhanKy: null } });
    expect(r2.container.querySelector("p span.md\\:inline")?.textContent).toMatch(/^01\/12 – 16\/12\/2026 · so /);
  });

  it("thẻ Quảng cáo có lối sang Marketing tab Quảng cáo (giữ từ trang cũ)", async () => {
    await dung(duLieuSoKenhMau());
    expect(screen.getByRole("link", { name: "Xem quảng cáo ›" }).getAttribute("href")).toBe("/marketing?tab=quang-cao");
  });

  it("không chữ cấm trên trang", async () => {
    const r = await dung(duLieuSoKenhMau());
    expect(r.container.textContent).not.toMatch(/\b(LN|ROAS|AOV|COGS|GMV|CPO|Ads)\b/);
  });
});

describe("TrangSoKenh — ca biên", () => {
  for (const [ten, tao] of Object.entries(CA_BIEN_SO_KENH)) {
    it(`${ten}: không NaN/undefined/Infinity, bản chủ shop lẫn bản che`, async () => {
      const goc = tao();
      const r1 = await dung(goc);
      expect(r1.container.textContent).not.toMatch(/NaN|undefined|Infinity/);
      cleanup();
      const r2 = await dung(cheDuLieuSoKenh(goc));
      expect(r2.container.textContent).not.toMatch(/NaN|undefined|Infinity/);
    });
  }

  it("kỳ trống: thẻ 0 ₫ không huy hiệu, A3 chỉ dòng mờ, A4/A5 trống", async () => {
    const r = await dung(CA_BIEN_SO_KENH.kyTrong());
    expect(screen.getByRole("button", { name: /^Doanh thu: 0 ₫/ })).toBeTruthy();
    // Thẻ số không huy hiệu (hai kỳ cùng 0); huy hiệu ở hàng cuối cầu nối vẫn có vì chi phí chung khác 0.
    for (const ten of [/^Doanh thu:/, /^Quảng cáo:/, /^Số đơn:/]) {
      expect(screen.getByRole("button", { name: ten }).parentElement?.querySelectorAll("[data-tone]")).toHaveLength(0);
    }
    expect(hangKenh(r)).toEqual([]);
    expect(screen.getAllByText(/chưa có đơn trong kỳ/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Chưa có số liệu trong kỳ này.").length).toBeGreaterThanOrEqual(2);
  });

  it("không có kênh nào đang bật ⇒ link Cài đặt", async () => {
    await dung(CA_BIEN_SO_KENH.khongKenhDangBat());
    expect(screen.getByText("Chưa có kênh nào đang bật")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Cài đặt/ }).getAttribute("href")).toBe("/cai-dat#kenh");
  });

  it("kênh lỗ/đã tắt: nhãn 'đã tắt', ghi 'lỗ', chú thích thanh chỉ có kênh lãi", async () => {
    const r = await dung(CA_BIEN_SO_KENH.coKenhLo());
    expect(r.container.textContent).toContain("đã tắt");
    expect(r.container.textContent).toContain("lỗ 2.720.000 ₫");
    expect(r.container.textContent).toContain("Thanh chỉ gồm kênh có lãi.");
  });

  it("kỳ trước = 0 ⇒ 'mới phát sinh'", async () => {
    const r = await dung(CA_BIEN_SO_KENH.kyTruocBang0());
    expect(r.container.textContent).toContain("mới phát sinh");
  });

  it("voucher sàn = 0 cả hai kỳ ⇒ ẩn dòng ở thẻ + xếp hạng", async () => {
    const r = await dung(CA_BIEN_SO_KENH.voucherSan0());
    expect(screen.getByRole("button", { name: /^Doanh thu:/ }).parentElement?.textContent).not.toContain("voucher sàn hỗ trợ");
    expect((r.container.querySelector('[data-hang-kenh="shopee"]') as HTMLElement).textContent).not.toContain("voucher sàn hỗ trợ");
  });
});

describe("TrangSoKenh — bản che", () => {
  it("không lộ giá vốn, lợi nhuận, chi phí khác, tổng chi phí; không cầu nối", async () => {
    const chu = duLieuSoKenhMau();
    const r = await dung(duLieuSoKenhCheMau());
    const html = r.container.innerHTML;
    // Số lợi nhuận kênh, lợi nhuận tổng, giá vốn, chi phí khác của bản chủ shop không được có mặt.
    for (const d of chu.kenhNay) {
      for (const v of [d.loiNhuan, d.giaVon, d.chiPhiKhac]) {
        const chuoi = new Intl.NumberFormat("vi-VN").format(Math.abs(v));
        expect(html, `${d.id}: ${chuoi}`).not.toContain(chuoi);
      }
    }
    expect(html).not.toContain("44.613.000"); // tổng lợi nhuận các kênh
    expect(html).not.toContain("28.778.000"); // lợi nhuận ròng
    expect(r.container.textContent).not.toMatch(/Lợi nhuận|Giá vốn|Chi phí khác|Tổng chi phí|Chi phí chung/);
    expect(screen.queryByRole("button", { name: /^Lợi nhuận các kênh/ })).toBeNull();
  });

  it("còn 3 thẻ, mặc định Doanh thu, nút xếp chỉ Doanh thu · Số đơn; A4 chỉ 4 cột", async () => {
    const r = await dung(duLieuSoKenhCheMau());
    expect(screen.getByRole("button", { name: /^Doanh thu:/ }).getAttribute("aria-pressed")).toBe("true");
    const nutXep = within(screen.getByRole("group", { name: "Xếp theo" })).getAllByRole("button");
    expect(nutXep.map((b) => b.textContent)).toEqual(["Doanh thu", "Số đơn"]);
    const hangCp = r.container.querySelector('[data-hang-chi-phi="shopee"]') as HTMLElement;
    expect([...hangCp.querySelectorAll("[data-o-chi-phi]")].map((e) => (e as HTMLElement).dataset.oChiPhi)).toEqual(["phiSan", "quangCao", "voucher", "voucherSan"]);
    expect(r.container.querySelector('[data-hang-kenh="shopee"]')).toBeTruthy();
  });
});
