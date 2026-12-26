// @vitest-environment jsdom
/** Tab Tổng quan: bốn thẻ hai nhóm theo quyền, thẻ là link phủ, Việc cần làm, Tiền 60 ngày (kể cả lịch lỗi). */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(""),
  usePathname: () => "/tai-chinh",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

import { NguCanhGhiNhanh } from "@/components/tai-chinh/ghi-nhanh-ngu-canh";
import { TabTongQuan } from "@/components/tai-chinh/tong-quan/tab-tong-quan";
import type { LichTien60Ngay } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";
import { duLieuTongQuanMau, HOM_NAY, VIEC_MAU } from "./du-lieu-mau-lai-lo";

const QUYEN_DAY_DU: QuyenTaiChinh = {
  xemLaiLo: true,
  xemGiaVon: true,
  xemDongTien: true,
  suaDongTien: true,
  xemSoQuy: true,
  suaSoQuy: true,
  xemChiPhi: true,
  suaChiPhi: true,
  suaCaiDat: true,
  xuatDuLieu: true,
  laChuShop: true,
};
const CHI_SO_QUY: QuyenTaiChinh = { ...QUYEN_DAY_DU, xemLaiLo: false, laChuShop: false };

const KHOI_LICH = vi.fn((_: LichTien60Ngay) => <div data-testid="khoi-lich-60-ngay">lịch</div>);

async function dungCho(el: React.ReactElement) {
  let kq!: ReturnType<typeof render>;
  await act(async () => {
    kq = render(el);
  });
  return kq;
}

const tab = (du = duLieuTongQuanMau(), quyen = QUYEN_DAY_DU) => (
  <TabTongQuan du={du} quyen={quyen} khoiTien60Ngay={KHOI_LICH} homNay={HOM_NAY} />
);

const the = (ten: RegExp | string) => {
  const nhan = screen.getByText(ten, { selector: "span" });
  return within(nhan.closest("[data-the-tong-quan]") as HTMLElement);
};

beforeEach(() => KHOI_LICH.mockClear());
afterEach(() => cleanup());

describe("TabTongQuan — bốn thẻ", () => {
  it("đủ quyền: lợi nhuận ròng + huy hiệu + dòng phụ + sparkline; quỹ, nợ, sau khi trả hết nợ đúng số", async () => {
    await dungCho(tab());
    const ln = the("Lợi nhuận ròng");
    expect(ln.getByText("19.190.000 ₫")).toBeTruthy();
    expect(ln.getByText("▲ 9%")).toBeTruthy();
    expect(ln.getByText("tạm tính tới 15/12 · so 1–15/11")).toBeTruthy();
    expect(ln.getByRole("img", { name: "Lợi nhuận ròng T7 đến T12" })).toBeTruthy();
    expect(the("Quỹ hôm nay").getByText("185.600.000 ₫")).toBeTruthy();
    expect(screen.getByText("đầu tháng 162.300.000 ₫ · ▲ 23.300.000 ₫")).toBeTruthy();
    expect(the("Nợ cần trả").getByText("71.795.000 ₫")).toBeTruthy();
    expect(screen.getByText("Thẻ 46.995.000 ₫ · NCC 24.800.000 ₫ · Thấu chi 0 ₫")).toBeTruthy();
    expect(the("Sau khi trả hết nợ").getByText("113.805.000 ₫")).toBeTruthy();
    expect(screen.getByTestId("so-quy-sau-khi-tra-het-no").textContent).toContain("113.805.000 ₫");
  });

  it("khối quỹ đọc lỗi ⇒ hộp lỗi nêu đúng khối, thẻ Lợi nhuận ròng vẫn hiện (không sập tab)", async () => {
    await dungCho(tab(duLieuTongQuanMau({ quy: null, khoiLoi: ["quy"] })));
    expect(screen.getByTestId("tong-quan-khoi-loi").textContent).toContain("Không đọc được số quỹ và nợ");
    expect(the("Lợi nhuận ròng").getByText("19.190.000 ₫")).toBeTruthy();
  });

  it("khối lỗi mà người xem không có quyền khối đó ⇒ không nhắc tới", async () => {
    await dungCho(tab(duLieuTongQuanMau({ laiLo: null, khoiLoi: ["lai-lo"] }), CHI_SO_QUY));
    expect(screen.queryByTestId("tong-quan-khoi-loi")).toBeNull();
  });

  it("chỉ có quyền Sổ quỹ: không thẻ Lợi nhuận ròng, ba thẻ tiền vẫn đủ", async () => {
    await dungCho(tab(duLieuTongQuanMau({ laiLo: null }), CHI_SO_QUY));
    expect(screen.queryByText("Lợi nhuận ròng")).toBeNull();
    expect(document.querySelectorAll("[data-the-tong-quan]")).toHaveLength(3);
    expect(the("Quỹ hôm nay").getByText("185.600.000 ₫")).toBeTruthy();
  });

  it("dữ liệu lãi/lỗ vẫn bị ẩn khi người xem thiếu quyền (hai lớp cùng cổng)", async () => {
    await dungCho(tab(duLieuTongQuanMau(), CHI_SO_QUY));
    expect(screen.queryByText("Lợi nhuận ròng")).toBeNull();
  });

  it("'?' của Nợ cần trả nói rõ số vay theo lịch", async () => {
    await dungCho(tab());
    fireEvent.click(screen.getByRole("button", { name: "Giải thích: Nợ cần trả" }));
    expect(screen.getByRole("tooltip").textContent).toContain("Chưa gồm vay theo lịch (200.000.000 ₫)");
  });

  it("chưa bật nợ phải trả (sauTraNo = null): hai thẻ nợ hiện '—', không testid sau-khi-trả-hết-nợ", async () => {
    const du = duLieuTongQuanMau();
    await dungCho(tab({ ...du, quy: { ...du.quy!, sauTraNo: null } }));
    expect(the("Nợ cần trả").getByText("—")).toBeTruthy();
    expect(the("Sau khi trả hết nợ").getByText("—")).toBeTruthy();
    expect(screen.queryByTestId("so-quy-sau-khi-tra-het-no")).toBeNull();
  });

  it("chưa mở sổ quỹ: thẻ quỹ hiện '—' + chú thích, không số 0 giả", async () => {
    const du = duLieuTongQuanMau();
    await dungCho(tab({ ...du, quy: { ...du.quy!, soQuy: { ...du.quy!.soQuy, d0: null } } }));
    expect(the("Quỹ hôm nay").getByText("—")).toBeTruthy();
    expect(screen.getByText("chưa mở sổ quỹ")).toBeTruthy();
  });

  it("thẻ là link phủ tới đúng tab; '?' là nút anh em, không nằm trong <a>", async () => {
    await dungCho(tab());
    const ln = document.querySelector('[data-the-tong-quan="loi-lo"]') as HTMLElement;
    const lienKet = within(ln).getByRole("link", { name: /mở tab Lãi\/Lỗ/ });
    expect(lienKet.getAttribute("href")).toBe("/tai-chinh?tab=loi-lo");
    expect(lienKet.className).toContain("absolute inset-0");
    expect(lienKet.querySelector("button")).toBeNull();
    for (const nut of screen.getAllByRole("button", { name: /^Giải thích:/ })) expect(nut.closest("a")).toBeNull();
    expect(document.querySelector('[data-the-tong-quan="vay-no"] a')?.getAttribute("href")).toBe("/tai-chinh?tab=vay-no");
    expect(document.querySelectorAll('[data-the-tong-quan="tien"] a')).toHaveLength(2);
  });

  it("bấm '?' mở giải thích và không điều hướng", async () => {
    await dungCho(tab());
    const diChuyen = vi.fn();
    const khiBam = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest("a")) diChuyen();
    };
    document.addEventListener("click", khiBam);
    try {
      fireEvent.click(screen.getByRole("button", { name: "Giải thích: Quỹ hôm nay" }));
      expect(screen.getByRole("tooltip")).toBeTruthy();
      expect(diChuyen).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener("click", khiBam);
    }
  });

  it("≥ 9 dấu '?' trên tab (nhãn nhóm, bốn thẻ, Tiền 60 ngày)", async () => {
    await dungCho(tab());
    expect(screen.getAllByRole("button", { name: /^Giải thích:/ }).length).toBeGreaterThanOrEqual(9);
  });

  it("không hiện chữ cấm LN/COGS/GMV/biên", async () => {
    const { container } = await dungCho(tab());
    expect(container.textContent).not.toMatch(/\bLN\b|COGS|GMV|biên/);
  });
});

describe("TabTongQuan — Việc cần làm", () => {
  it("4 mục: đỏ trước cam, huy hiệu đếm 4", async () => {
    await dungCho(tab());
    const khung = within(screen.getByRole("region", { name: "Việc cần làm" }));
    const chams = khung.getAllByRole("img").map((c) => c.getAttribute("data-muc"));
    expect(chams).toEqual(["do", "cam", "cam", "cam"]);
    expect(khung.getAllByRole("listitem")[0].textContent).toContain("Kỳ trả nợ VPBank tới hạn hôm nay");
    expect(khung.getByText("4")).toBeTruthy();
    expect(khung.getByRole("link", { name: "Duyệt" }).getAttribute("href")).toBe("/tai-chinh?tab=vay-no");
  });

  it("mục mở form gọi moForm(yeuCau) khi form có mặt", async () => {
    const moForm = vi.fn();
    await dungCho(
      <NguCanhGhiNhanh.Provider value={{ moForm, duocMo: () => true }}>{tab()}</NguCanhGhiNhanh.Provider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Trả thẻ" }));
    expect(moForm).toHaveBeenCalledWith({ loai: "tien", chieu: "RA", kind: "CARD_PAY", soTien: 24_000_000 });
    fireEvent.click(screen.getByRole("button", { name: "Chốt" }));
    expect(moForm).toHaveBeenLastCalledWith({ loai: "chot-so-du" });
  });

  it("không có form (không provider) ⇒ nút mở form tự ẩn, việc vẫn hiện", async () => {
    await dungCho(tab());
    expect(screen.queryByRole("button", { name: "Trả thẻ" })).toBeNull();
    expect(screen.getByText("Thẻ MB ···5678 đến hạn 20/12")).toBeTruthy();
  });

  it("rỗng ⇒ 'Không có việc tài chính nào cần làm.'", async () => {
    await dungCho(tab(duLieuTongQuanMau({ viec: Promise.resolve([]) })));
    expect(screen.getByText("Không có việc tài chính nào cần làm.")).toBeTruthy();
  });

  it("giữ nguyên thứ tự gốc trong cùng mức", async () => {
    await dungCho(tab(duLieuTongQuanMau({ viec: Promise.resolve([...VIEC_MAU].reverse()) })));
    const ten = within(screen.getByRole("region", { name: "Việc cần làm" }))
      .getAllByRole("listitem")
      .map((li) => li.textContent ?? "");
    expect(ten[0]).toContain("VPBank");
    expect(ten[1]).toContain("2 phiếu nhập");
  });
});

describe("TabTongQuan — Tiền 60 ngày tới", () => {
  it("lịch có sổ ⇒ gọi khối của tab Tiền & quỹ, tiêu đề + nhãn Mới + '?'", async () => {
    const lich = { trangThai: "CO_SO" } as unknown as LichTien60Ngay;
    const du = duLieuTongQuanMau();
    await dungCho(tab({ ...du, quy: { ...du.quy!, lich: Promise.resolve(lich) } }));
    expect(screen.getByTestId("khoi-lich-60-ngay")).toBeTruthy();
    expect(KHOI_LICH).toHaveBeenCalledWith(lich);
    const khung = within(screen.getByRole("region", { name: "Tiền 60 ngày tới" }));
    expect(khung.getByText("Mới")).toBeTruthy();
    expect(khung.getByRole("button", { name: "Giải thích: Tiền 60 ngày tới" })).toBeTruthy();
  });

  it("lịch LOI ⇒ hộp so-quy-du-bao-loi, không ném, các khối khác vẫn hiện", async () => {
    const du = duLieuTongQuanMau();
    await dungCho(tab({ ...du, quy: { ...du.quy!, lich: Promise.resolve({ trangThai: "LOI" }) } }));
    expect(screen.getByTestId("so-quy-du-bao-loi")).toBeTruthy();
    expect(KHOI_LICH).not.toHaveBeenCalled();
    expect(the("Quỹ hôm nay").getByText("185.600.000 ₫")).toBeTruthy();
    expect(screen.getByText("Kỳ trả nợ VPBank tới hạn hôm nay")).toBeTruthy();
  });

  it("chưa mở sổ quỹ ⇒ hộp chú thích thay cho lịch", async () => {
    await dungCho(tab());
    expect(screen.getByTestId("lich-tien-chua-mo-so")).toBeTruthy();
  });

  it("thiếu quyền Sổ quỹ ⇒ không có khối Tiền 60 ngày", async () => {
    await dungCho(tab(duLieuTongQuanMau({ quy: null }), { ...QUYEN_DAY_DU, xemSoQuy: false }));
    expect(screen.queryByRole("region", { name: "Tiền 60 ngày tới" })).toBeNull();
    expect(screen.getByText("19.190.000 ₫")).toBeTruthy();
  });
});
