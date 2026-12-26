// @vitest-environment jsdom
/** Tab KOC khi kỳ chưa có ngày nào dữ liệu KOC phủ tới (thường là "Hôm nay"): không in 0 như một sự thật. */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { donGia, tienGia } from "./don-gia-koc";

import { TabKoc } from "@/components/marketing/koc/tab-koc";
import { formatVnd } from "@/lib/format";
import { duLieuTabKocMau } from "@/lib/marketing/koc/du-lieu-mau-koc";
import type { DonNguon, DuLieuTabKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { tongHopKoc } from "@/lib/marketing/koc/tong-hop-koc";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
afterEach(cleanup);

const HOM_NAY = { tu: "2026-12-24", den: "2026-12-24" };
const CAU_CHUA_VE = "Chưa có dữ liệu KOC cho kỳ này. TikTok gửi vào rạng sáng, bạn xem lại vào ngày mai.";

function duLieuCua(don: DonNguon[]): DuLieuTabKoc {
  // Không ngày nào của kỳ được phủ thì bộ đọc không đưa kỳ trước theo nhóm.
  return { ...duLieuTabKocMau(true), nay: tongHopKoc(don), truocCungSoNgay: null, canXemLai: [], phuThuoc: null, tiLeHoanChung: 0 };
}
const chuaRo = () =>
  donGia({ ngay: "2026-12-24", nhom: "chua-ro", koc: null, doanhThu: 151_000, tien: tienGia({ lai: 70_435 }) });

const ve = (duLieu: DuLieuTabKoc, ky = HOM_NAY) =>
  render(<TabKoc duLieu={duLieu} ky={ky} hrefDuocPhep={["/cai-dat", "/kenh"]} sp={{ range: "today", tab: "koc" }} xep="lai" q="" trang={1} />);
const khoi = (ten: string) => screen.getByRole("region", { name: ten });
const hang = (ma: string) => khoi("KOC so với đơn không qua KOC").querySelector(`tr[data-nhom="${ma}"]`) as HTMLElement;
const oSo = (ma: string) => [...hang(ma).querySelectorAll("td[data-n]")].map((o) => o.textContent);

describe("kỳ chưa có dữ liệu KOC", () => {
  it("bốn nhóm KOC và Không qua KOC hiện —, không huy hiệu; Chưa rõ nguồn giữ số", () => {
    ve(duLieuCua([chuaRo(), chuaRo()]));
    for (const ma of ["koc-video", "koc-live", "koc-gian-hang", "khong-koc"]) {
      expect(oSo(ma), ma).toEqual(["—", "—", "—", "—", "—", "—"]);
      expect(hang(ma).querySelector("[data-tone]"), ma).toBeNull();
    }
    expect(hang("chua-ro").textContent).toContain(formatVnd(302_000));
    expect(hang("tong").textContent).toContain(formatVnd(302_000));
    expect(document.querySelectorAll("[data-the]")).toHaveLength(4);
  });

  it("thẻ số của KOC cũng là —, không in 0 đơn hay 0 ₫", () => {
    ve(duLieuCua([chuaRo()]));
    for (const khoa of ["don", "doanh-thu", "hoan", "lai"]) {
      const the = document.querySelector(`[data-the="${khoa}"]`)!;
      expect(the.querySelectorAll("p")[1].textContent, khoa).toBe("—");
      expect(the.querySelector("[data-tone]"), khoa).toBeNull();
    }
  });

  it("danh sách và bảng KOC nói chưa có dữ liệu, không kết luận là không có ai; không nhắc phụ thuộc", () => {
    const { container } = ve(duLieuCua([chuaRo()]));
    expect(within(khoi("KOC cần xem lại")).getByText(CAU_CHUA_VE)).toBeTruthy();
    expect(within(khoi("Tất cả KOC")).getByText(CAU_CHUA_VE)).toBeTruthy();
    expect(container.textContent).not.toContain("chưa có KOC nào cần xem lại");
    expect(container.textContent).not.toContain("chưa có đơn nào qua KOC");
    expect(container.textContent).not.toContain("Phụ thuộc một KOC");
  });

  it("kỳ quá cũ: câu trơn, không hứa ngày mai", () => {
    const { container } = ve(duLieuCua([chuaRo()]), { tu: "2026-03-01", den: "2026-03-31" });
    expect(container.textContent).toContain("Chưa có dữ liệu KOC cho kỳ này. Dữ liệu KOC chỉ có từ ngày 01/04/2026.");
    expect(container.textContent).not.toContain("ngày mai");
  });

  it("một đơn hôm nay đã có hoa hồng Pancake: nhóm đó hiện số, nhóm 0 đơn vẫn là —, không huy hiệu nào", () => {
    ve(duLieuCua([donGia({ ngay: "2026-12-24", nhom: "koc-khac", koc: "", doanhThu: 90_000 }), chuaRo()]));
    for (const ma of ["koc-video", "koc-live", "koc-gian-hang", "khong-koc"]) {
      expect(oSo(ma), ma).toEqual(["—", "—", "—", "—", "—", "—"]);
      expect(hang(ma).querySelector("[data-tone]"), ma).toBeNull();
    }
    expect(hang("koc-khac").textContent).toContain(formatVnd(90_000));
    expect(hang("koc-khac").querySelector("[data-tone]")).toBeNull();
    expect(document.body.textContent).not.toContain(CAU_CHUA_VE);
  });

  it("kỳ phủ một phần: hiện như thường", () => {
    const { container } = ve(duLieuCua([chuaRo()]), { tu: "2026-11-25", den: "2026-12-24" });
    expect(oSo("khong-koc")[0]).not.toBe("—");
    expect(container.textContent).not.toContain(CAU_CHUA_VE);
  });
});

describe("so kỳ trước theo cùng số ngày đã có dữ liệu", () => {
  const video = (n: number, thang: string) => Array.from({ length: n }, () => donGia({ ngay: `2026-${thang}-01`, nhom: "koc-video", koc: "a" }));
  const RUT = { soNgay: 1, thieuTu: "2026-12-02", thieuDen: "2026-12-02", chiHomNay: true };
  const NGAY_2 = { tu: "2026-12-01", den: "2026-12-02" };
  const CAU = "Nhóm KOC so với 1 ngày đầu của kỳ trước, vì hôm nay chưa có dữ liệu KOC.";
  /** Mùng 2, bán đều 4 đơn KOC mỗi ngày: hôm nay chưa rõ nguồn, kỳ trước đủ 2 ngày. */
  const banDeu = (): DuLieuTabKoc => ({
    ...duLieuCua([...video(4, "12"), ...Array.from({ length: 4 }, () => donGia({ ngay: "2026-12-02", nhom: "chua-ro", koc: null }))]),
    truoc: tongHopKoc(video(8, "11")),
    truocCungSoNgay: tongHopKoc(video(4, "11")),
    rutKySoSanh: RUT,
    khoangPhu: { tu: "2026-04-01", den: "2026-12-01", dongBoLuc: null, dongBoHong: false },
  });

  it("bán đều thì nhóm, thẻ KOC và từng KOC không báo tăng giảm; dòng Tổng vẫn so trọn kỳ", () => {
    ve(banDeu(), NGAY_2);
    expect(hang("koc-video").querySelector("[data-tone]")!.textContent).toBe("—");
    expect(khoi("Tất cả KOC").querySelector('tr[data-koc="a"]')!.textContent).toContain("trước: 4");
    // 8 đơn so với 8 đơn của trọn kỳ trước; so với phần bớt ngày thì đã thành ▲ 100%.
    expect(hang("tong").querySelector("[data-tone]")!.textContent).toBe("—");
    expect(document.querySelector('[data-the="don"] [data-tone]')!.textContent).toBe("—");
  });

  it("nói đúng một lần, ngay trên các thẻ số, là chỉ so mấy ngày đầu", () => {
    const { container } = ve(banDeu(), NGAY_2);
    const [truocThe] = container.textContent!.split("Đơn qua KOC");
    expect(truocThe).toContain(CAU);
    expect(container.textContent!.split("Nhóm KOC so với")).toHaveLength(2);
  });

  it("so trọn kỳ trước, hoặc không so được, thì không có câu đó", () => {
    expect(ve({ ...banDeu(), rutKySoSanh: null }, NGAY_2).container.textContent).not.toContain("Nhóm KOC so với");
    cleanup();
    expect(ve(duLieuCua([chuaRo()])).container.textContent).not.toContain("Nhóm KOC so với");
  });

  it("cả kỳ chưa có dữ liệu KOC: dòng Tổng vẫn so kỳ trước", () => {
    ve(duLieuCua([chuaRo()]));
    expect(hang("tong").querySelector("[data-tone]")).not.toBeNull();
  });
});

describe("kỳ phủ một phần, còn đơn chưa rõ nguồn", () => {
  const PHU_MOT_PHAN = { tu: "2026-12-01", den: "2026-12-24" };

  it("không ai trong danh sách: chỉ kết luận trên các đơn đã có dữ liệu", () => {
    const { container } = ve(duLieuCua([chuaRo(), chuaRo()]), PHU_MOT_PHAN);
    expect(khoi("KOC cần xem lại").textContent).toContain("Trong các đơn đã có dữ liệu, chưa có KOC nào cần xem lại (còn 2 đơn chưa rõ nguồn).");
    expect(khoi("Tất cả KOC").textContent).toContain("Trong các đơn đã có dữ liệu, chưa có đơn nào qua KOC (còn 2 đơn chưa rõ nguồn).");
    expect(container.textContent).not.toContain("Kỳ này chưa có KOC nào cần xem lại.");
    expect(container.textContent).not.toContain("Kỳ này chưa có đơn nào qua KOC.");
  });

  it("đồng bộ hỏng cũng nói số đơn chưa rõ", () => {
    const d = duLieuCua([chuaRo()]);
    d.khoangPhu = { ...d.khoangPhu, dongBoHong: true };
    ve(d, PHU_MOT_PHAN);
    expect(khoi("KOC cần xem lại").textContent).toContain("(còn 1 đơn chưa rõ nguồn)");
  });

  it("chưa từng đồng bộ: bảng KOC không nói là chưa có đơn nào", () => {
    const d = duLieuCua([chuaRo()]);
    d.khoangPhu = { ...d.khoangPhu, den: null };
    const { container } = ve(d, PHU_MOT_PHAN);
    expect(khoi("Tất cả KOC").textContent).toContain("Chưa có dữ liệu KOC cho kỳ này.");
    expect(container.textContent).not.toContain("chưa có đơn nào qua KOC");
  });
});
