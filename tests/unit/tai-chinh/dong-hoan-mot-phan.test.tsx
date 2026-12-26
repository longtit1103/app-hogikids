import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DoiSoatSection } from "@/components/finance/doi-soat-section";
import { VienThuocTrangThai } from "@/components/don-hang/manh-hien-thi-don-hang";
import { OrderReturnedPanel } from "@/components/orders/order-returned-panel";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { DongHoanMotPhan } from "@/components/tai-chinh/lai-lo/dong-hoan-mot-phan";

const chu = (el: React.ReactElement) =>
  renderToStaticMarkup(el).replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "").replace(/ /g, " ").replace(/\s+/g, " ").trim();

describe("dòng đơn hoàn một phần ở tab Lãi/Lỗ", () => {
  const du = { soDon: 4, soTien: 804_260, soDonThieuGiaVon: 0, href: "/tai-chinh?tab=tien#tien-san" };
  it("không có đơn hoặc đọc lỗi ⇒ không hiện gì", () => {
    expect(chu(<DongHoanMotPhan du={null} />)).toBe("");
    expect(chu(<DongHoanMotPhan du={{ ...du, soDon: 0, soTien: 0 }} />)).toBe("");
  });
  it("nói rõ số tiền, số đơn, là ước tính", () => {
    const c = chu(<DongHoanMotPhan du={du} />);
    expect(c).toMatch(/chưa gồm khoảng 804\.260 ?₫ lãi từ 4 đơn TikTok khách chỉ trả một phần/);
    expect(c).toContain("ước tính");
    expect(c).toContain("Xem từng đơn");
  });
  it("số âm đọc là lỗ, không in hai dấu trừ; thiếu giá vốn thì nói; không quyền Dòng tiền thì không có link", () => {
    const c = chu(<DongHoanMotPhan du={{ ...du, soTien: -50_000, soDonThieuGiaVon: 2, href: null }} />);
    expect(c).toMatch(/khoảng 50\.000 ?₫ lỗ/);
    expect(c).toContain("2 đơn chưa có giá vốn");
    expect(c).not.toContain("Xem từng đơn");
  });
});

describe("nhãn Hoàn một phần", () => {
  it("chỉ đổi chữ khi đơn đang ở trạng thái hoàn", () => {
    expect(chu(<VienThuocTrangThai status="RETURNED" hoanMotPhan />)).toBe("Hoàn một phần");
    expect(chu(<VienThuocTrangThai status="RETURNED" hoanMotPhan={false} />)).toBe("Hoàn");
    expect(chu(<OrderStatusBadge status="RETURNED" hoanMotPhan />)).toBe("Hoàn một phần");
    expect(chu(<OrderStatusBadge status="COMPLETED" hoanMotPhan />)).toBe("Hoàn thành");
  });

  it("khối đơn hoàn trong chi tiết đơn giải thích phần khách giữ", () => {
    const quyetToan = {
      soGiaoDich: 2, settlement: 170_000, doanhThu: 200_000, phiVaThue: -30_000, shipNet: 0, dieuChinh: 0,
      ve: { phiThucTe: 0, sanChietKhau: 0, phiShipHoan: 0, sanBuShipHoan: 0, khachTra: 0 },
    };
    const don = { itemsTotal: 400_000, platformFeeEst: 0, status: "RETURNED" as const, quyetToan, phiHoanGhiNham: null };
    const phi = { show: false, fee: 0, provisional: false };
    const c = chu(<OrderReturnedPanel order={{ ...don, hoanMotPhan: true }} returnedFeeDisplay={phi} />);
    expect(c).toMatch(/Khách chỉ trả một phần.*200\.000.*170\.000.*Lãi\/Lỗ chưa gồm/);
    expect(chu(<OrderReturnedPanel order={{ ...don, hoanMotPhan: false }} returnedFeeDisplay={phi} />)).not.toContain("Khách chỉ trả một phần");
  });

  it("đối soát: không tính vào việc cần kiểm tra", () => {
    const dong = { id: "a", code: "A", pancakeId: "123456", status: "RETURNED" as const, doanhThuSan: 200_000, sanTra: 170_000, soGiaoDich: 2, choGiaoDichDao: false };
    const c = chu(
      <DoiSoatSection
        tenKenh="TikTok"
        nguon="thử"
        doiSoat={{
          khop: 1, lech: 0, chuaThay: 0, treoChuaGiao: 0, dangCho: 0, tongDelta: 0, tongLechTuyetDoi: 0, danhSachLech: [],
          hoanConTien: [{ ...dong, hoanMotPhan: true }], tongTienVeDonHoan: 170_000,
        }}
      />,
    );
    expect(c).toContain("+1 hoàn một phần");
    expect(c).toContain("Không cần — khách giữ một phần");
    expect(c).not.toContain("Cần kiểm tra trạng thái");
    expect(c).toContain("1/1 đơn khớp từng đồng");
  });
});
