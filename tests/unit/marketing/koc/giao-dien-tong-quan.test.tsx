// @vitest-environment jsdom
/**
 * Các khối của tab Tổng quan: số tổng và dòng quảng cáo, sáu ô nguồn (chưa biết là "—", chồng nhau thì không chia phần
 * trăm), hai dòng KOC so với không qua KOC, và bản che không lộ một chữ nào về tiền lãi.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DoanhSoTheoNguon } from "@/components/marketing/tong-quan/doanh-so-theo-nguon";
import { KocSoVoiKhongKoc } from "@/components/marketing/tong-quan/koc-so-voi-khong-koc";
import { QuangCaoGopSuc } from "@/components/marketing/tong-quan/quang-cao-gop-suc";
import { SoTongTiktok } from "@/components/marketing/tong-quan/so-tong-tiktok";
import { formatVnd } from "@/lib/format";
import { duLieuTabKocMau } from "@/lib/marketing/koc/du-lieu-mau-koc";
import type { NguonDonTiktok, SoNguonDon } from "@/lib/reports/marketing/nguon-don/doc-nguon-don";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
afterEach(cleanup);

const so = (doanhSo: number | null, don: number | null = null): SoNguonDon => ({ doanhSo, don, hienThi: 0, click: 0 });
function nguon(them: Partial<NguonDonTiktok> = {}, khac: Partial<NguonDonTiktok["nguon"]> = {}): NguonDonTiktok {
  return {
    nguon: {
      "shop-video": so(1_000_000, 4), "shop-live": so(2_000_000, 8), "shop-the": so(3_000_000, 12),
      "koc-video": so(2_500_000), "koc-live": so(1_000_000), "koc-khac": so(500_000),
      ...khac,
    },
    koc: so(4_000_000, 16), tong: so(10_000_000, 40), chuaRo: 0, chongNhau: false, tabCuaHang: 700_000,
    soNgayThieu: 0, soNgayChuaSanSang: 0, mocSanSang: "2026-12-23",
    ...them,
  };
}
const veNguon = (p: Partial<React.ComponentProps<typeof DoanhSoTheoNguon>> = {}) =>
  render(
    <DoanhSoTheoNguon nguon={nguon()} truoc={null} chuaCoSo={false} nhanSoSanh="So với 30 ngày trước đó." chuThich={{ cau1: null, cau2: null }} sp={{ range: "30d" }} {...p} />,
  );
const o = (ma: string) => document.querySelector(`[data-nguon="${ma}"]`) as HTMLElement;
const MA = ["shop-video", "shop-live", "shop-the", "koc-video", "koc-live", "koc-khac"];

describe("doanh số theo nguồn", () => {
  it("sáu ô theo thứ tự, mỗi ô mở đúng tab, giữ kỳ", () => {
    veNguon();
    const ds = [...document.querySelectorAll<HTMLAnchorElement>("[data-nguon]")];
    expect(ds.map((a) => a.dataset.nguon)).toEqual(MA);
    expect(ds.map((a) => a.getAttribute("href"))).toEqual([
      "/marketing?range=30d&tab=video-shop",
      "/marketing?range=30d&tab=live-shop",
      "/marketing?range=30d&tab=the-san-pham",
      "/marketing?range=30d&tab=koc&xem=video",
      "/marketing?range=30d&tab=koc&xem=live",
      "/marketing?range=30d&tab=koc",
    ]);
  });

  it("phần trăm trên tổng TikTok báo, có thanh; số đơn chỉ khi TikTok báo", () => {
    const { container } = veNguon();
    expect(o("shop-video").textContent).toContain(formatVnd(1_000_000));
    expect(o("shop-video").textContent).toContain("10% doanh số · 4 đơn");
    expect(o("koc-video").textContent).toContain("25% doanh số");
    expect(o("koc-video").textContent).not.toContain("đơn");
    expect((o("shop-video").querySelector("[data-thanh]") as HTMLElement).style.width).toBe("10%");
    expect(container.textContent).toContain("Shop tự bán · 60%");
    expect(container.textContent).toContain("KOC bán giúp · 40%");
    expect(container.textContent).toContain("16 đơn, số do TikTok báo");
    expect(container.textContent).toContain(`Tab Cửa hàng ${formatVnd(700_000)}`);
    expect(container.textContent).toContain(`Tổng TikTok báo ${formatVnd(10_000_000)}`);
    expect(container.textContent).not.toContain("Chưa rõ nguồn");
    expect(container.textContent).not.toMatch(/GMV|ROI|SKU|CTR/);
  });

  it("so kỳ trước từng ô khi có", () => {
    veNguon({ truoc: nguon({}, { "shop-video": so(500_000, 2) }) });
    expect(o("shop-video").querySelector("[data-tone]")!.textContent).toBe("▲ 100%");
    expect(o("shop-live").querySelector("[data-tone]")!.textContent).toBe("—");
  });

  it("Chưa rõ nguồn chỉ hiện khi khác 0", () => {
    const { container } = veNguon({ nguon: nguon({ chuaRo: 1_500_000 }) });
    expect(container.textContent).toContain(`Chưa rõ nguồn: ${formatVnd(1_500_000)} (15% doanh số)`);
  });

  it("null hiện —, không 0 ₫, không huy hiệu, không thanh", () => {
    const trong = so(null);
    veNguon({
      nguon: nguon({ koc: trong, tong: trong, chuaRo: null, tabCuaHang: null, soNgayThieu: 2 }, Object.fromEntries(MA.map((m) => [m, trong]))),
      truoc: nguon(),
      chuThich: { cau1: null, cau2: "2 ngày trong kỳ chưa kéo được số." },
    });
    for (const ma of MA) {
      expect(o(ma).querySelector("b")!.textContent, ma).toBe("—");
      expect(o(ma).querySelector("[data-tone]"), ma).toBeNull();
      expect(o(ma).querySelector("[data-thanh]"), ma).toBeNull();
    }
    expect(document.body.textContent).not.toContain(formatVnd(0));
    expect(document.body.textContent).not.toContain("Tổng TikTok báo");
    expect(document.body.textContent).toContain("2 ngày trong kỳ chưa kéo được số.");
  });

  it("các nguồn chồng nhau: bỏ phần trăm và thanh, không hiện số âm", () => {
    const { container } = veNguon({ nguon: nguon({ chongNhau: true, chuaRo: null }, { "koc-khac": so(null) }) });
    expect(container.textContent).toContain("TikTok báo các nguồn chồng nhau");
    expect(container.textContent).not.toContain("% doanh số");
    expect(container.textContent).not.toContain("Shop tự bán ·");
    expect(container.querySelector("[data-thanh]")).toBeNull();
    expect(o("koc-khac").querySelector("b")!.textContent).toBe("—");
    expect(o("shop-video").textContent).toContain(formatVnd(1_000_000));
  });

  it("chưa ngày nào có số: mọi ô là —, nói TikTok chưa có số, không báo giảm 100%", () => {
    const khong = so(0, 0);
    const { container } = veNguon({
      nguon: nguon({ koc: khong, tong: khong, tabCuaHang: 0, soNgayChuaSanSang: 1 }, Object.fromEntries(MA.map((m) => [m, khong]))),
      truoc: nguon(),
      chuaCoSo: true,
    });
    for (const ma of MA) expect(o(ma).textContent, ma).toContain("—");
    expect(container.textContent).toContain("TikTok chưa có số cho kỳ này");
    expect(container.querySelector("[data-tone]")).toBeNull();
    expect(container.textContent).not.toContain(formatVnd(0));
    expect(container.textContent).not.toContain("100%");
  });

  it("chưa kết nối TikTok Shop Analytics thì nói vậy, không dựng ô toàn 0", () => {
    const { container } = veNguon({ nguon: nguon({ mocSanSang: null }) });
    expect(container.textContent).toContain("Chưa kết nối TikTok Shop Analytics");
    expect(document.querySelector("[data-nguon]")).toBeNull();
  });
});

const dl = () => duLieuTabKocMau(true);
const theSo = (khoa: string) => document.querySelector(`[data-the="${khoa}"]`) as HTMLElement;

describe("số tổng TikTok và quảng cáo", () => {
  it("bốn thẻ là số của mọi đơn TikTok; tỉ lệ hoàn tăng là xấu", () => {
    const d = dl();
    render(<SoTongTiktok duLieu={d} sp={{ range: "30d" }} hrefDuocPhep={["/kenh"]} />);
    expect(theSo("don").textContent).toContain(String(d.nay.tong.don));
    expect(theSo("doanh-thu").textContent).toContain(formatVnd(d.nay.tong.doanhThu));
    expect(theSo("lai").textContent).toContain(formatVnd(d.nay.tong.tien!.lai));
    const hoan = theSo("hoan").querySelector("[data-tone]") as HTMLElement;
    expect(hoan.textContent).toContain("▲");
    expect(hoan.dataset.tone).toBe("xau");
    expect(screen.getByRole("link", { name: /ở mục Kênh/ }).getAttribute("href")).toBe("/kenh/tiktok?range=30d");
  });

  it("quảng cáo đã chi chú thích phần tín dụng đã trừ, không có thì thôi", () => {
    const d = dl();
    const { container } = render(<SoTongTiktok duLieu={d} sp={{}} hrefDuocPhep={[]} />);
    expect(container.textContent).toContain(`Quảng cáo đã chi ${formatVnd(d.chiQuangCao)} (đã trừ tín dụng TikTok tặng ${formatVnd(d.tinDungTang)}).`);
    cleanup();
    const khong = render(<SoTongTiktok duLieu={{ ...d, tinDungTang: 0 }} sp={{}} hrefDuocPhep={[]} />);
    expect(khong.container.textContent).not.toContain("tín dụng TikTok tặng");
  });

  it("tỷ trọng GMV Max: có số thì nói, chưa có thì bỏ câu; link sang tab Quảng cáo giữ kỳ", () => {
    const { container, rerender } = render(<QuangCaoGopSuc chi={9_400_000} tiTrong={0.791} sp={{ range: "7d" }} />);
    expect(container.textContent).toContain("79,1% doanh thu TikTok có quảng cáo GMV Max.");
    expect(screen.getByRole("link", { name: "Xem quảng cáo" }).getAttribute("href")).toBe("/marketing?range=7d&tab=quang-cao");
    rerender(<QuangCaoGopSuc chi={9_400_000} tiTrong={null} sp={{}} />);
    expect(container.textContent).toContain(`Đã chi ${formatVnd(9_400_000)}.`);
    expect(container.textContent).not.toContain("GMV Max");
  });
});

const khoi = () => screen.getByRole("region", { name: "KOC so với đơn không qua KOC" });
const hang = (ma: string) => khoi().querySelector(`tr[data-nhom="${ma}"]`) as HTMLElement;

describe("KOC so với đơn không qua KOC", () => {
  it("hai dòng gộp đúng từ các nhóm", () => {
    const d = dl();
    render(<KocSoVoiKhongKoc duLieu={d} chuaCo={false} hrefDuocPhep={[]} />);
    const koc = d.nay.nhom.filter((n) => n.nhom.startsWith("koc-"));
    const lai = koc.reduce((s, n) => s + n.tien!.lai, 0);
    const don = koc.reduce((s, n) => s + n.don, 0);
    expect(khoi().querySelectorAll("tbody tr")).toHaveLength(2);
    expect(hang("qua-koc").textContent).toContain(String(don));
    expect(hang("qua-koc").textContent).toContain(formatVnd(lai));
    expect(hang("qua-koc").textContent).toContain(formatVnd(lai / don));
    expect(hang("khong-koc").textContent).toContain(formatVnd(d.nay.nhom.find((n) => n.nhom === "khong-koc")!.tien!.lai));
  });

  it("chưa có dữ liệu KOC cho kỳ: dòng 0 đơn là —; đơn chưa rõ nguồn được nói ra", () => {
    const d = dl();
    d.nay.nhom = d.nay.nhom.map((n) => ({ ...n, don: 0, hoan: 0 }));
    d.nay.nhom.push({ ...d.nay.nhom[0], nhom: "chua-ro", don: 3 });
    render(<KocSoVoiKhongKoc duLieu={d} chuaCo hrefDuocPhep={[]} />);
    for (const ma of ["qua-koc", "khong-koc"]) {
      expect([...hang(ma).querySelectorAll("td[data-n]")].map((x) => x.textContent), ma).toEqual(["—", "—", "—", "—"]);
    }
    expect(khoi().textContent).toContain("3 đơn chưa rõ nguồn");
  });

  it("đồng bộ hỏng thì có dải cảnh báo", () => {
    const d = dl();
    d.khoangPhu = { ...d.khoangPhu, dongBoHong: true };
    render(<KocSoVoiKhongKoc duLieu={d} chuaCo={false} hrefDuocPhep={["/cai-dat"]} />);
    expect(within(khoi()).getByRole("link", { name: "Kết nối & Đồng bộ" }).getAttribute("href")).toBe("/cai-dat");
  });
});

describe("bản che — người không xem giá vốn", () => {
  it("số tổng và bảng KOC không một chữ hay số nào về lãi", () => {
    const lai = formatVnd(dl().nay.tong.tien!.lai);
    const d = duLieuTabKocMau(false);
    const { container } = render(
      <>
        <SoTongTiktok duLieu={d} sp={{}} hrefDuocPhep={["/kenh"]} />
        <KocSoVoiKhongKoc duLieu={d} chuaCo={false} hrefDuocPhep={[]} />
      </>,
    );
    expect(theSo("lai")).toBeNull();
    expect(container.innerHTML).not.toMatch(/[Ll]ãi|[Ll]ỗ|[Mm]ất vì hoàn/);
    expect(container.innerHTML).not.toContain(lai);
    expect(hang("qua-koc").querySelectorAll("td[data-n]")).toHaveLength(2);
  });
});
