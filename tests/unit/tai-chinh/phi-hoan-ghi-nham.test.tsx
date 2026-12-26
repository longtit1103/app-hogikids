import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DoiSoatSection } from "@/components/finance/doi-soat-section";
import { OrderReturnedPanel } from "@/components/orders/order-returned-panel";
import { DongPhiHoanGhiNham } from "@/components/tai-chinh/lai-lo/dong-phi-hoan-ghi-nham";

const chu = (el: React.ReactElement) =>
  renderToStaticMarkup(el).replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

describe("cảnh báo phí đơn hoàn ghi nhầm", () => {
  it("tab Lãi/Lỗ: có đơn thì nói số tiền và số đơn; không có hoặc đọc lỗi thì không hiện", () => {
    expect(chu(<DongPhiHoanGhiNham du={null} />)).toBe("");
    expect(chu(<DongPhiHoanGhiNham du={{ soDon: 0, soTien: 0, href: null }} />)).toBe("");
    const c = chu(<DongPhiHoanGhiNham du={{ soDon: 4, soTien: 1_688_240, href: "/x" }} />);
    expect(c).toMatch(/đang trừ thừa 1\.688\.240 ₫ ở 4 đơn TikTok/);
    expect(c).toContain("Xem từng đơn");
    expect(chu(<DongPhiHoanGhiNham du={{ soDon: 4, soTien: 1, href: null }} />)).not.toContain("Xem từng đơn");
  });

  it("đối soát: liệt kê đơn, bỏ dấu ✓ khớp hết, hiện cả khi kỳ không còn gì khác", () => {
    const ds = {
      khop: 0, lech: 0, chuaThay: 0, treoChuaGiao: 0, dangCho: 0, tongDelta: 0, tongLechTuyetDoi: 0, danhSachLech: [],
      hoanConTien: [], tongTienVeDonHoan: 0,
    };
    const phi = [{ id: "a", code: "A1", pancakeId: "57900000123456", phiApp: 352_000, phiThat: 12_000, truThua: 340_000 }];
    const c = chu(<DoiSoatSection tenKenh="TikTok" nguon="thử" gapMacDinh doiSoat={{ ...ds, phiHoanGhiNham: phi }} />);
    expect(c).toContain("1 phí hoàn ghi nhầm");
    expect(c).toMatch(/Lãi\/Lỗ đang trừ thừa 340\.000 ₫/);
    expect(c).toMatch(/#A1 …123456 352\.000 ₫ 12\.000 ₫ 340\.000 ₫/);
    const khop = { ...ds, khop: 3 };
    expect(chu(<DoiSoatSection tenKenh="TikTok" nguon="thử" doiSoat={khop} />)).toContain("3/3 đơn khớp từng đồng");
    expect(chu(<DoiSoatSection tenKenh="TikTok" nguon="thử" doiSoat={{ ...khop, phiHoanGhiNham: phi }} />)).not.toContain("3/3 đơn khớp");
  });

  it("chi tiết đơn: nói phí TikTok giữ thật và số trừ thừa", () => {
    const don = { itemsTotal: 400_000, platformFeeEst: 0, status: "RETURNED" as const, hoanMotPhan: false, quyetToan: null };
    const phi = { show: true, fee: 352_000, provisional: false };
    const c = chu(<OrderReturnedPanel order={{ ...don, phiHoanGhiNham: { phiThat: 12_000, truThua: 340_000 } }} returnedFeeDisplay={phi} />);
    expect(c).toMatch(/TikTok thật ra giữ 12\.000 ₫, nên Lãi\/Lỗ đang trừ thừa 340\.000 ₫/);
    expect(chu(<OrderReturnedPanel order={{ ...don, phiHoanGhiNham: null }} returnedFeeDisplay={phi} />)).not.toContain("ghi nhầm");
  });
});
