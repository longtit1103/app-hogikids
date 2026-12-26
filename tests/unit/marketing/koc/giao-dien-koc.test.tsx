// @vitest-environment jsdom
/**
 * Giao diện tab KOC, dựng bằng dữ liệu mẫu: số ở thẻ khớp dòng Tổng, danh sách cần xem lại, các ca chú thích
 * (ít đơn, chưa chốt, thiếu giá vốn, đồng bộ hỏng), ngăn chi tiết, và bản che không lộ một chữ nào về tiền lãi.
 */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NganChiTietKoc } from "@/components/marketing/koc/ngan-chi-tiet-koc";
import { TabKoc } from "@/components/marketing/koc/tab-koc";
import { formatVnd } from "@/lib/format";
import { canXemLaiKoc } from "@/lib/marketing/koc/can-xem-lai-koc";
import { chiTietKocMau, duLieuTabKocMau } from "@/lib/marketing/koc/du-lieu-mau-koc";
import type { DuLieuTabKoc, XepKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { hrefMarketing } from "@/lib/marketing/koc/tham-so-marketing";

const router = { replace: vi.fn(), push: vi.fn() };
let thamSoUrl = "range=30d&creator=koc_minhhoa_02";

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/marketing",
  useSearchParams: () => new URLSearchParams(thamSoUrl),
}));

const KY = { tu: "2026-11-25", den: "2026-12-24" };
const CHU_TIEN_LAI = /[Ll]ãi|[Ll]ỗ|Mất vì hoàn/;

beforeEach(() => {
  router.replace.mockClear();
  thamSoUrl = "range=30d&creator=koc_minhhoa_02";
});
afterEach(cleanup);

function veTab(
  duLieu: DuLieuTabKoc,
  them: Partial<{ hrefDuocPhep: string[]; sp: Record<string, string | undefined>; xep: XepKoc; q: string; trang: number }> = {},
) {
  return render(<TabKoc ky={KY} duLieu={duLieu} hrefDuocPhep={["/kenh", "/cai-dat"]} sp={{ range: "30d", tab: "koc" }} xep="lai" q="" trang={1} {...them} />);
}

const khoi = (ten: string) => screen.getByRole("region", { name: ten });
const dongKoc = (ten: string) => khoi("Tất cả KOC").querySelector(`tr[data-koc="${ten}"]`) as HTMLElement;
const theSo = (khoa: string) => document.querySelector(`[data-the="${khoa}"]`) as HTMLElement;

describe("TabKoc — thẻ số của KOC và bảng so với đơn không qua KOC", () => {
  /** Cộng một trường của các nhóm qua KOC. */
  const cuaKoc = (d: DuLieuTabKoc, f: (n: DuLieuTabKoc["nay"]["nhom"][number]) => number) =>
    d.nay.nhom.filter((n) => n.nhom.startsWith("koc-")).reduce((s, n) => s + f(n), 0);

  it("bốn thẻ là số của đơn qua KOC, không phải tổng TikTok", () => {
    const d = duLieuTabKocMau(true);
    veTab(d);
    const don = cuaKoc(d, (n) => n.don);

    expect(don).toBeLessThan(d.nay.tong.don);
    expect(theSo("don").textContent).toContain("Đơn qua KOC");
    expect(theSo("don").textContent).toContain(String(don));
    expect(theSo("doanh-thu").textContent).toContain(formatVnd(cuaKoc(d, (n) => n.doanhThu)));
    expect(theSo("lai").textContent).toContain(formatVnd(cuaKoc(d, (n) => n.tien!.lai)));
    expect(theSo("lai").textContent).toContain("trước quảng cáo");
    expect(theSo("hoan").textContent).toContain("mức chung");
    expect(theSo("hoan").querySelector("[data-tone]")).toBeNull();
  });

  it("thẻ KOC so cùng số ngày đã có dữ liệu, không so trọn kỳ", () => {
    const d = duLieuTabKocMau(true);
    veTab({ ...d, truocCungSoNgay: d.nay });
    expect(theSo("don").querySelector("[data-tone]")!.textContent).toBe("—");
  });

  it("câu phụ thuộc và ngày dữ liệu tới đâu; không kèm dòng quảng cáo", () => {
    const { container } = veTab(duLieuTabKocMau(true));
    expect(container.textContent).not.toContain("Quảng cáo đã chi");
    expect(container.textContent).toContain("Phụ thuộc một KOC");
    expect(container.textContent).toContain("Dữ liệu KOC có tới hết ngày 23/12");
    expect(container.textContent).not.toMatch(/GMV|ROI|SKU|CTR/);
  });

  it("chú thích đơn nhiều KOC, đơn không rõ hoàn hay hủy, đơn chưa rõ nguồn khi có", () => {
    const d = duLieuTabKocMau(true);
    d.nay.tong.khongRo = 2;
    d.nay.nhom.push({ ...d.nay.nhom[0], nhom: "chua-ro", don: 5 });
    const { container } = veTab(d);
    expect(container.textContent).toContain(`${d.nay.donNhieuKoc} đơn có sản phẩm từ nhiều KOC`);
    expect(container.textContent).toContain("2 đơn sàn không báo rõ hoàn hay hủy");
    expect(container.textContent).toContain("5 đơn chưa rõ nguồn");
    expect(khoi("KOC so với đơn không qua KOC").querySelector('tr[data-nhom="chua-ro"]')!.textContent).toContain("Chưa rõ nguồn");
  });
});

describe("TabKoc — cần xem lại", () => {
  it("đủ người, đúng thứ tự, người đang lãi ghi rõ vẫn lãi", () => {
    const d = duLieuTabKocMau(true);
    veTab(d);
    const dong = [...khoi("KOC cần xem lại").querySelectorAll("[data-can-xem]")] as HTMLElement[];

    expect(dong.map((x) => x.dataset.canXem)).toEqual(d.canXemLai.map((k) => k.koc));
    for (const [i, k] of d.canXemLai.entries()) {
      if (k.tien!.lai > 0) expect(dong[i].textContent).toContain(`vẫn lãi ${formatVnd(k.tien!.lai)}`);
      else expect(dong[i].textContent).toContain("Đang lỗ");
    }
    expect(dong[0].textContent).toContain("Đang lỗ");
    expect(khoi("KOC cần xem lại").textContent).toContain("mức chung");
    expect(within(dong[0]).getByRole("link", { name: "Xem đơn hoàn" }).getAttribute("href")).toBe(
      hrefMarketing({ range: "30d", tab: "koc" }, { creator: d.canXemLai[0].koc }),
    );
  });

  it("quá 5 người thì phần còn lại nằm sau Xem tất cả", () => {
    const d = duLieuTabKocMau(true);
    const mau = d.canXemLai[0];
    d.canXemLai = Array.from({ length: 7 }, (_, i) => ({ ...mau, koc: `koc_so_${i}` }));
    veTab(d);
    const gap = khoi("KOC cần xem lại").querySelector("details") as HTMLElement;
    expect(gap.querySelector("summary")!.textContent).toContain("Xem tất cả");
    expect(gap.querySelectorAll("[data-can-xem]")).toHaveLength(2);
    expect(khoi("KOC cần xem lại").querySelectorAll("[data-can-xem]")).toHaveLength(7);
  });

  it("không có ai thì nói rõ", () => {
    const d = duLieuTabKocMau(true);
    d.canXemLai = [];
    veTab(d);
    expect(khoi("KOC cần xem lại").textContent).toContain("chưa có KOC nào cần xem lại");
  });

  it.each([
    ["đồng bộ hỏng", { dongBoHong: true }],
    ["chưa từng đồng bộ được", { den: null }],
  ])("%s: có dải cảnh báo và không kết luận là không có ai", (_, phu) => {
    const d = duLieuTabKocMau(true);
    d.canXemLai = [];
    d.khoangPhu = { ...d.khoangPhu, ...phu };
    const { container } = veTab(d);
    expect(screen.getByRole("link", { name: "Kết nối & Đồng bộ" }).getAttribute("href")).toBe("/cai-dat");
    expect(container.textContent).not.toContain("chưa có KOC nào cần xem lại");
    expect(khoi("KOC cần xem lại").textContent).toContain("chưa kết luận được");
  });
});

describe("TabKoc — bảng mọi KOC", () => {
  it("ít đơn, đơn chưa ghi phí, thiếu giá vốn ghi ở đúng người", () => {
    veTab(duLieuTabKocMau(true));
    expect(dongKoc("koc_minhhoa_07").textContent).toContain("Ít đơn, theo dõi thêm");
    expect(dongKoc("koc_minhhoa_01").textContent).not.toContain("Ít đơn");
    expect(dongKoc("koc_minhhoa_01").textContent).toContain("Chủ yếu qua video");
    expect(dongKoc("koc_minhhoa_01").textContent).toContain("1 đơn chưa ghi phí");
    expect(dongKoc("koc_minhhoa_04").textContent).toContain("thiếu giá vốn");
  });

  it("kỳ so sánh không đủ dữ liệu: bảng và thẻ KOC bỏ so kỳ trước", () => {
    const d = duLieuTabKocMau(true);
    veTab({ ...d, soSanhNhomDuoc: false, truocCungSoNgay: null });
    for (const ten of ["KOC so với đơn không qua KOC", "Tất cả KOC"]) {
      expect(khoi(ten).textContent).not.toContain("trước:");
      expect(khoi(ten).querySelector("[data-tone]")).toBeNull();
    }
    expect(theSo("don").querySelector("[data-tone]")).toBeNull();
  });

  it("20 dòng một trang", () => {
    const d = duLieuTabKocMau(true);
    d.nay.koc = Array.from({ length: 25 }, (_, i) => ({ ...d.nay.koc[0], koc: `koc_so_${String(i).padStart(2, "0")}` }));
    veTab(d, { trang: 2 });
    expect(khoi("Tất cả KOC").querySelectorAll("tr[data-koc]")).toHaveLength(5);
    expect(khoi("Tất cả KOC").textContent).toContain("Trang 2/2");
  });

  it("tên có ký tự lạ đi qua hrefMarketing, tên trống hiện chữ thay", () => {
    const d = duLieuTabKocMau(true);
    d.nay.koc = [{ ...d.nay.koc[0], koc: "a & b 100% 🎀" }, { ...d.nay.koc[0], koc: "" }];
    veTab(d);
    const bang = within(khoi("Tất cả KOC"));
    expect(bang.getByRole("link", { name: "a & b 100% 🎀" }).getAttribute("href")).toBe(
      hrefMarketing({ range: "30d", tab: "koc" }, { creator: "a & b 100% 🎀" }),
    );
    expect(bang.getByRole("link", { name: "(TikTok không báo tên)" }).getAttribute("href")).toBe(
      "/marketing?range=30d&tab=koc&creator=",
    );
  });

  it("nhãn cách xếp đủ ngắn cho điện thoại", () => {
    veTab(duLieuTabKocMau(true));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Xếp theo: Lãi còn lại",
      "Xếp theo: Mất vì hoàn",
      "Xếp theo: Doanh thu",
      "Xếp theo: Số đơn",
    ]);
  });

  it("Mất vì hoàn chiếm cả dòng ở dạng thẻ để số không rơi xuống dưới nhãn", () => {
    veTab(duLieuTabKocMau(true));
    expect(dongKoc("koc_minhhoa_01").querySelector('td[data-n="Mất vì hoàn"]')!.className).toContain("col-span-2");
  });

  it("đổi cách xếp và ô tìm thì về trang đầu", () => {
    veTab(duLieuTabKocMau(true), { sp: { range: "30d", tab: "koc", trang: "2" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Xếp theo" }), { target: { value: "so-don" } });
    expect(router.replace).toHaveBeenLastCalledWith("/marketing?range=30d&tab=koc&xep=so-don", { scroll: false });

    const o = screen.getByRole("searchbox", { name: "Tìm KOC" });
    fireEvent.change(o, { target: { value: "minhhoa_03" } });
    fireEvent.submit(o.closest("form")!);
    expect(router.replace).toHaveBeenLastCalledWith("/marketing?range=30d&tab=koc&q=minhhoa_03", { scroll: false });
  });

  it("gõ dở rồi đổi cách xếp thì không mất chữ đang gõ", () => {
    veTab(duLieuTabKocMau(true));
    fireEvent.change(screen.getByRole("searchbox", { name: "Tìm KOC" }), { target: { value: " minhhoa_03 " } });
    fireEvent.change(screen.getByRole("combobox", { name: "Xếp theo" }), { target: { value: "so-don" } });
    expect(router.replace).toHaveBeenLastCalledWith("/marketing?range=30d&tab=koc&xep=so-don&q=minhhoa_03", { scroll: false });
  });

  it("rời ô tìm thì tìm, trừ khi đang bấm sang một link", () => {
    veTab(duLieuTabKocMau(true));
    const o = screen.getByRole("searchbox", { name: "Tìm KOC" });
    fireEvent.change(o, { target: { value: "minhhoa_03" } });
    fireEvent.blur(o, { relatedTarget: within(khoi("Tất cả KOC")).getByRole("link", { name: "koc_minhhoa_01" }) });
    expect(router.replace).not.toHaveBeenCalled();
    fireEvent.blur(o, { relatedTarget: null });
    expect(router.replace).toHaveBeenCalledWith("/marketing?range=30d&tab=koc&q=minhhoa_03", { scroll: false });
  });

  it("tìm xong vẫn giữ con trỏ trong ô; URL đổi từ ngoài thì ô đổi theo", () => {
    const d = duLieuTabKocMau(true);
    const { rerender } = veTab(d);
    const ve = (q: string) => rerender(<TabKoc ky={KY} duLieu={d} hrefDuocPhep={[]} sp={q ? { range: "30d", tab: "koc", q } : { range: "30d", tab: "koc" }} xep="lai" q={q} trang={1} />);
    const o = () => screen.getByRole("searchbox", { name: "Tìm KOC" }) as HTMLInputElement;
    const goc = o();
    goc.focus();
    fireEvent.change(goc, { target: { value: "minhhoa_0" } });
    fireEvent.submit(goc.closest("form")!);
    // Người dùng gõ tiếp trong lúc trang đang tải: kết quả của lượt tìm trước không được đè mất.
    fireEvent.change(goc, { target: { value: "minhhoa_03" } });
    ve("minhhoa_0");
    expect(o()).toBe(goc);
    expect(document.activeElement).toBe(goc);
    expect(o().value).toBe("minhhoa_03");
    ve("");
    expect(o().value).toBe("");
    ve("koc");
    expect(o().value).toBe("koc");
  });

  it("tìm không ra thì có chữ", () => {
    veTab(duLieuTabKocMau(true), { q: "khong-co-ai" });
    expect(khoi("Tất cả KOC").textContent).toContain("Không có KOC nào khớp");
  });
});

describe("đơn hoàn chưa ghi phí (returnedFee = 0)", () => {
  const veVoi = (matViHoan: number) => {
    const d = duLieuTabKocMau(true);
    const ten = d.canXemLai[0].koc;
    const sua = <T extends (typeof d.nay.koc)[number]>(k: T): T =>
      k.koc === ten ? { ...k, tien: { ...k.tien!, matViHoan, donChuaChotPhi: 2 } } : k;
    d.canXemLai = d.canXemLai.map(sua);
    d.nay.koc = d.nay.koc.map(sua);
    veTab(d);
    const oMat = dongKoc(ten).querySelector('td[data-n="Mất vì hoàn"]')!.textContent;
    const lyDo = khoi("KOC cần xem lại").querySelector(`[data-can-xem="${ten}"]`)!.textContent;
    return { oMat, lyDo };
  };

  it("chưa ghi được đồng phí nào: chỉ nói chưa ghi phí, không in 0 đồng", () => {
    const { oMat, lyDo } = veVoi(0);
    expect(oMat).toBe("chưa ghi phí, 2 đơn");
    expect(lyDo).toContain("Mất vì hoàn: chưa ghi phí, 2 đơn");
    expect(lyDo).not.toContain(`Mất vì hoàn ${formatVnd(0)}`);
    expect(lyDo).not.toContain("đơn chưa ghi phí)");
  });

  it("ghi được một phần: giữ số tiền và ghi số đơn chưa ghi phí", () => {
    const { oMat, lyDo } = veVoi(50_000);
    expect(oMat).toBe(`${formatVnd(50_000)}2 đơn chưa ghi phí`);
    expect(lyDo).toContain(`Mất vì hoàn ${formatVnd(50_000)} (2 đơn chưa ghi phí)`);
  });

  it("\"?\" của Mất vì hoàn giải thích cả hai cách gọi: chưa ghi phí ở bảng, chưa chốt phí ở chi tiết", () => {
    veTab(duLieuTabKocMau(true));
    fireEvent.click(screen.getAllByRole("button", { name: "Giải thích: Mất vì hoàn" })[0]);
    const chu = screen.getByRole("tooltip").textContent!;
    expect(chu).toContain("chưa ghi phí");
    expect(chu).toContain("chưa chốt phí");
    expect(chu).not.toContain("“chưa chốt”");
  });
});

describe("đơn hoàn TikTok vẫn trả tiền", () => {
  const dongCanXem = (koc: string) => khoi("KOC cần xem lại").querySelector(`[data-can-xem="${koc}"]`)!.textContent!;

  it("dòng đang lỗ nêu ngay khoản TikTok vẫn trả", () => {
    const d = duLieuTabKocMau(true);
    const lo = d.canXemLai.find((k) => k.lyDo.includes("lo"))!;
    d.canXemLai = d.canXemLai.map((k) => (k.koc === lo.koc ? { ...k, tiktokVanTra: { don: 2, tien: 310_000 } } : k));
    veTab(d);
    expect(dongCanXem(lo.koc)).toContain(`trước quảng cáo · 2 đơn hoàn TikTok vẫn trả ${formatVnd(310_000)} · Hoàn`);
    expect(dongCanXem(lo.koc).match(/TikTok vẫn trả/g)).toHaveLength(1);
  });

  it("dòng chỉ vì hoàn nhiều nêu cạnh câu hoàn; không có thì không nhắc", () => {
    const d = duLieuTabKocMau(true);
    veTab(d);
    expect(dongCanXem("koc_minhhoa_02")).toMatch(/size 6\) · 1 đơn hoàn TikTok vẫn trả 190\.000 ₫/);
    expect(dongCanXem("koc_minhhoa_01")).not.toContain("TikTok vẫn trả");
  });
});

const veNgan = (coQuyen: boolean, chiTiet = chiTietKocMau(coQuyen), tiLeHoanChung: number | null = 0.152) =>
  render(<NganChiTietKoc chiTiet={chiTiet} nhanKy="30 ngày qua" coQuyenGiaVon={coQuyen} tiLeHoanChung={tiLeHoanChung} />);

/** Mở đơn đầu tiên rồi đọc khối quyết toán: từng dòng cộng và dòng ròng ở cuối, đổi về số. */
function moQuyetToan() {
  const don = donTrongNgan()[0];
  fireEvent.click(within(don).getByRole("button"));
  const dong = [...don.querySelectorAll("[data-quyet-toan] > div")].map((x) => {
    const [nhan, so] = [...x.querySelectorAll("span")].map((y) => y.textContent!);
    return { nhan, so: Number(so.replace("−", "-").replace(/[^0-9-]/g, "")) };
  });
  const rong = dong.pop()!;
  return { dong, rong, tong: dong.reduce((t, x) => t + x.so, 0) };
}
const donTrongNgan = () => [...document.querySelectorAll("[data-don]")] as HTMLElement[];

describe("NganChiTietKoc", () => {
  it("chưa chọn KOC thì không dựng gì", () => {
    render(<NganChiTietKoc chiTiet={null} nhanKy="30 ngày qua" coQuyenGiaVon tiLeHoanChung={null} />);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("mở lọc sẵn đơn hoàn, chuyển sang được mọi đơn", () => {
    const ct = chiTietKocMau(true);
    veNgan(true, ct);
    expect(donTrongNgan()).toHaveLength(ct.nay.hoan);
    expect(donTrongNgan()[0].textContent).toContain(formatVnd(ct.don[0].giaTriDon));
    fireEvent.click(screen.getByRole("button", { name: /^Tất cả đơn/ }));
    expect(donTrongNgan()).toHaveLength(ct.don.length);
  });

  it("gắn nhãn vẫn mất hoa hồng, TikTok vẫn trả; mở đơn thấy khoản trừ cộng khớp", () => {
    veNgan(true);
    const [matHoaHong, vanTra] = donTrongNgan();
    expect(matHoaHong.textContent).toContain("vẫn mất hoa hồng");
    expect(matHoaHong.textContent).not.toContain("TikTok vẫn trả");
    expect(vanTra.textContent).toContain(`TikTok vẫn trả ${formatVnd(190_000)}`);
    expect(vanTra.textContent).not.toContain("vẫn mất hoa hồng");

  });

  it.each([true, false])("thẻ Hoàn ghi mức chung (quyền giá vốn: %s)", (coQuyen) => {
    veNgan(coQuyen);
    expect(screen.getByRole("dialog").textContent).toContain("mức chung 15,2%");
  });

  it("chưa có mức chung thì không ghi gì", () => {
    veNgan(true, chiTietKocMau(true), null);
    expect(screen.getByRole("dialog").textContent).not.toContain("mức chung");
  });

  it("mở đơn: các dòng cộng đúng ra ròng, không có dư thì không có dòng điều chỉnh", () => {
    veNgan(true);
    const { dong, rong, tong } = moQuyetToan();
    expect(donTrongNgan()[0].textContent).toContain("TikTok quyết toán");
    expect(dong).toEqual([
      { nhan: "Hoa hồng", so: -12_000 },
      { nhan: "Phí khác", so: -9_500 },
      { nhan: "Vận chuyển", so: 0 },
    ]);
    expect(rong).toEqual({ nhan: "TikTok quyết toán ròng", so: -21_500 });
    expect(tong).toBe(rong.so);
  });

  it("ròng TikTok có khoản điều chỉnh: thêm dòng Điều chỉnh khác cho đủ", () => {
    const ct = chiTietKocMau(true);
    ct.don[0] = { ...ct.don[0], quyetToan: { doanhThu: 100_000, phi: -21_500, hoaHong: -12_000, ship: -5_000, rong: 77_000 } };
    veNgan(true, ct);
    const { dong, rong, tong } = moQuyetToan();
    expect(dong).toContainEqual({ nhan: "Doanh thu TikTok tính", so: 100_000 });
    expect(dong).toContainEqual({ nhan: "Điều chỉnh khác", so: 3_500 });
    expect(rong.so).toBe(77_000);
    expect(tong).toBe(rong.so);
  });

  it("không gắn nhãn khi chưa đủ điều kiện", () => {
    const ct = chiTietKocMau(true);
    const dat = (i: number, quyetToan: (typeof ct.don)[number]["quyetToan"]) => (ct.don[i] = { ...ct.don[i], quyetToan });
    // TikTok có tính doanh thu nhưng ròng âm, rồi ròng đúng 0.
    dat(0, { doanhThu: 100_000, phi: -120_000, hoaHong: -12_000, ship: 0, rong: -20_000 });
    dat(1, { doanhThu: 60_000, phi: -60_000, hoaHong: -12_000, ship: 0, rong: 0 });
    // Không doanh thu, không hoa hồng, TikTok bù một ít.
    dat(2, { doanhThu: 0, phi: 5_000, hoaHong: 0, ship: 0, rong: 5_000 });
    veNgan(true, ct);
    const [rongAm, rongKhong, khongHoaHong] = donTrongNgan();
    expect(rongAm.textContent).not.toContain("TikTok vẫn trả");
    expect(rongKhong.textContent).not.toContain("TikTok vẫn trả");
    expect(khongHoaHong.textContent).not.toContain("TikTok vẫn trả");
    expect(khongHoaHong.textContent).not.toContain("vẫn mất hoa hồng");
  });

  it("đơn chưa chốt phí không in 0 đồng", () => {
    const ct = chiTietKocMau(true);
    ct.don[0] = { ...ct.don[0], quyetToan: null, tien: { ...ct.don[0].tien!, matViHoan: 0, chuaChotPhi: true } };
    veNgan(true, ct);
    expect(donTrongNgan()[0].textContent).toContain("chưa chốt phí");
    expect(donTrongNgan()[0].textContent).not.toContain(`mất ${formatVnd(0)}`);
  });

  it("app chưa ghi phí mà TikTok đã trừ 21.500 ₫: danh sách và văn bản sao chép cùng nói TikTok trừ", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const ct = chiTietKocMau(true);
    ct.don[0] = {
      ...ct.don[0],
      tien: { ...ct.don[0].tien!, matViHoan: 0, chuaChotPhi: true },
      quyetToan: { doanhThu: 0, phi: -21_500, hoaHong: 0, ship: 0, rong: -21_500 },
    };
    veNgan(true, ct);
    expect(donTrongNgan()[0].textContent).toContain(`TikTok trừ ${formatVnd(21_500)}`);
    expect(donTrongNgan()[0].textContent).not.toContain("mất");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sao chép danh sách đơn hoàn" }));
    });
    expect(writeText.mock.calls[0][0].split("\n")[1]).toMatch(/ · TikTok trừ 21\.500 ₫$/);
  });

  it("đơn hủy không bị giữ phí thì không in mất 0 đồng", () => {
    veNgan(true);
    fireEvent.click(screen.getByRole("button", { name: /^Tất cả đơn/ }));
    expect(donTrongNgan().some((x) => x.textContent!.includes("Hủy"))).toBe(true);
    for (const x of donTrongNgan()) expect(x.textContent).not.toContain(`mất ${formatVnd(0)}`);
  });

  it("đơn nhiều KOC được ghi ra, cả trong văn bản sao chép", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const ct = chiTietKocMau(true);
    ct.don[1] = { ...ct.don[1], nhieuKoc: true };
    veNgan(true, ct);
    expect(donTrongNgan()[1].textContent).toContain("đơn có nhiều KOC");
    expect(donTrongNgan()[0].textContent).not.toContain("nhiều KOC");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sao chép danh sách đơn hoàn" }));
    });
    const dong = writeText.mock.calls[0][0].split("\n");
    expect(dong.filter((x: string) => x.includes("đơn có nhiều KOC"))).toEqual([expect.stringContaining(ct.don[1].maDon)]);
  });

  it("TikTok đã quyết toán đơn hoàn thì không còn là chưa chốt, kể cả chốt 0 đồng", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const ct = chiTietKocMau(true);
    const tien = { ...ct.don[0].tien!, matViHoan: 0, chuaChotPhi: true };
    ct.don[0] = { ...ct.don[0], tien, quyetToan: { doanhThu: 0, phi: 0, hoaHong: 0, ship: 0, rong: 0 } };
    ct.don[1] = { ...ct.don[1], tien, quyetToan: null };
    veNgan(true, ct);
    expect(donTrongNgan()[0].textContent).not.toContain("chưa chốt phí");
    expect(donTrongNgan()[0].textContent).toContain(`mất ${formatVnd(0)}`);
    expect(donTrongNgan()[1].textContent).toContain("chưa chốt phí");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sao chép danh sách đơn hoàn" }));
    });
    const [, dau, hai] = writeText.mock.calls[0][0].split("\n");
    expect(dau).toContain(`mất ${formatVnd(0)}`);
    expect(dau).not.toContain("chưa chốt phí");
    expect(hai).toContain("chưa chốt phí");
  });

  it("Tất cả đơn hiện mỗi lượt 50 dòng", () => {
    const ct = chiTietKocMau(true);
    const hopLe = ct.don.find((x) => x.ketCuc === "hop-le")!;
    ct.don = Array.from({ length: 120 }, (_, i) => ({ ...hopLe, id: `d${i}`, maDon: `MA-${i}` }));
    veNgan(true, ct);
    fireEvent.click(screen.getByRole("button", { name: /^Tất cả đơn/ }));
    expect(donTrongNgan()).toHaveLength(50);
    fireEvent.click(screen.getByRole("button", { name: "Xem thêm (còn 70 đơn)" }));
    expect(donTrongNgan()).toHaveLength(100);
    fireEvent.click(screen.getByRole("button", { name: "Xem thêm (còn 20 đơn)" }));
    expect(donTrongNgan()).toHaveLength(120);
    expect(screen.queryByRole("button", { name: /^Xem thêm/ })).toBeNull();
  });

  it("đóng thì bỏ tham số creator, giữ kỳ và ở lại tab KOC kể cả khi URL cũ không ghi tab", () => {
    veNgan(true);
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
    expect(router.replace).toHaveBeenCalledWith("/marketing?range=30d&tab=koc", { scroll: false });
  });

  it("sao chép danh sách đơn hoàn và báo kết quả", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    veNgan(true);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sao chép danh sách đơn hoàn" }));
    });
    expect(writeText.mock.calls[0][0]).toContain("KOC: koc_minhhoa_02 (30 ngày qua)");
    expect(screen.getByRole("status").textContent).toContain("Đã sao chép");
  });

  it("trình duyệt chặn sao chép thì phải báo", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("chan")) },
      configurable: true,
    });
    document.execCommand = vi.fn().mockReturnValue(false);
    veNgan(true);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sao chép danh sách đơn hoàn" }));
    });
    expect(screen.getByRole("status").textContent).toContain("không cho sao chép");
  });
});

/** Mở lần lượt từng dấu "?" rồi soát cả trang, gồm thuộc tính `title`, `aria-label`, `data-n`. */
function khongLoTienLai() {
  expect(document.body.innerHTML).not.toMatch(CHU_TIEN_LAI);
  for (const nut of screen.queryAllByRole("button", { name: /^Giải thích:/, hidden: true })) {
    fireEvent.click(nut);
    expect(document.body.innerHTML).not.toMatch(CHU_TIEN_LAI);
    fireEvent.click(nut);
  }
}

describe("bản che — người không xem giá vốn", () => {
  it("tab KOC không một chữ nào về lãi, lỗ, mất vì hoàn", () => {
    const d = duLieuTabKocMau(false);
    const { container } = veTab(d);
    expect(container.textContent).not.toMatch(CHU_TIEN_LAI);
    expect(container.querySelector('[data-the="lai"]')).toBeNull();
    expect(screen.getByRole("option", { name: "Xếp theo: Doanh thu" })).toHaveProperty("selected", true);
    expect(screen.getAllByRole("option")).toHaveLength(2);
    khongLoTienLai();
  });

  it("đồng bộ hỏng và danh sách trống cũng không lộ", () => {
    const d = duLieuTabKocMau(false);
    d.canXemLai = canXemLaiKoc([], d.tiLeHoanChung);
    d.khoangPhu = { ...d.khoangPhu, dongBoHong: true };
    veTab(d);
    khongLoTienLai();
  });

  it("ngăn chi tiết không có lãi, mất, số quyết toán", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    veNgan(false);
    fireEvent.click(screen.getByRole("button", { name: /^Tất cả đơn/ }));
    expect(document.body.textContent).not.toMatch(/quyết toán|TikTok vẫn trả|hoa hồng/);
    khongLoTienLai();
  });

  it("cờ không có quyền thắng cả khi dữ liệu còn số tiền", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    veNgan(false, chiTietKocMau(true));
    expect(document.body.textContent).not.toMatch(/quyết toán|TikTok vẫn trả|hoa hồng|chưa chốt|chưa ghi phí/);
    khongLoTienLai();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sao chép danh sách đơn hoàn" }));
    });
    expect(writeText.mock.calls[0][0]).not.toMatch(/₫|TikTok vẫn trả|chưa chốt|chưa ghi phí/);
  });
});
