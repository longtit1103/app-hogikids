import { describe, expect, it } from "vitest";

import { cauCanhBaoTiktokTreGoc } from "./cau-canh-bao-goc";
import { ITEMS_T12 } from "./du-lieu-mau-lai-lo";
import { ID_DONG_TIN_DUNG_TIKTOK } from "@/lib/reports/pnl-line-items";
import { cauCanhBaoTinDung, cauTiLeQuangCao, nhanHienThi } from "@/lib/tai-chinh/nhan-dong-lai-lo";
import { TU_DIEN } from "@/lib/tai-chinh/tu-dien-thuat-ngu";

const CHU_CAM = /\bLN\b|COGS|GMV|biên/i;

describe("nhanHienThi", () => {
  it("mọi dòng của cây thật có khoá '?' tồn tại trong từ điển", () => {
    expect(ITEMS_T12.length).toBeGreaterThan(20);
    for (const item of ITEMS_T12) {
      const { khoa } = nhanHienThi(item);
      expect(TU_DIEN[khoa], `dòng ${item.id}`).toBeTruthy();
    }
  });

  it("cây có đủ ba dòng con phí sàn, dòng tín dụng TikTok và con của chi phí vận hành", () => {
    const ids = ITEMS_T12.map((i) => i.id);
    expect(ids.filter((id) => id.startsWith("platformFee:"))).toHaveLength(3);
    expect(ids).toContain(ID_DONG_TIN_DUNG_TIKTOK);
    expect(ITEMS_T12.filter((i) => i.parentId === "opex").length).toBeGreaterThanOrEqual(8);
  });

  it("không nhãn nào chứa LN/COGS/GMV/biên", () => {
    for (const item of ITEMS_T12) expect(nhanHienThi(item).nhan, `dòng ${item.id}`).not.toMatch(CHU_CAM);
  });

  it("COGS ⇒ 'Giá vốn hàng bán'; lợi nhuận đổi đúng chữ", () => {
    const nhan = (id: string) => nhanHienThi(ITEMS_T12.find((i) => i.id === id)!).nhan;
    expect(nhan("cogs")).toBe("Giá vốn hàng bán");
    expect(nhan("grossProfit")).toBe("Lợi nhuận gộp");
    expect(nhan("netProfit")).toBe("Lợi nhuận ròng");
  });

  it("id lạ đi theo tiền tố: platformFee:* → phi-san, ads:* → quang-cao, còn lại → cp-van-hanh", () => {
    expect(nhanHienThi({ id: "platformFee:moi", label: "Phí mới", parentId: "platformFee" }).khoa).toBe("phi-san");
    expect(nhanHienThi({ id: "ads:SHOPEE_ADS", label: "Shopee Ads", parentId: "ads" }).khoa).toBe("quang-cao");
    expect(nhanHienThi({ id: "mon-la", label: "Món lạ", parentId: "opex" }).khoa).toBe("cp-van-hanh");
  });

  it("chiều tốt/xấu: nhóm giảm giá trung tính, chi phí xấu khi tăng, tín dụng và lợi nhuận tốt khi tăng", () => {
    const chieu = (id: string) => nhanHienThi(ITEMS_T12.find((i) => i.id === id)!).tangLaTot;
    expect(chieu("sellerDiscount")).toBeNull();
    expect(chieu("sellerDiscount:voucher-shop")).toBeNull();
    expect(chieu("platformFunded")).toBeNull();
    expect(chieu("opex")).toBe(false);
    expect(chieu("platformFee:co-dinh")).toBe(false);
    expect(chieu(ID_DONG_TIN_DUNG_TIKTOK)).toBe(true);
    expect(chieu("netProfit")).toBe(true);
  });
});

describe("cauCanhBaoTinDung", () => {
  it.each([
    [{ tuNgay: null }],
    [{ tuNgay: "2026-12-10" }],
    [{ tuNgay: "2026-12-10", bcIds: ["bc1", "bc2"] }],
  ])("khớp từng chữ với câu của lib nợ phải trả: %j", (c) => {
    expect(cauCanhBaoTinDung(c)).toBe(cauCanhBaoTiktokTreGoc(c));
  });
});

describe("cauTiLeQuangCao", () => {
  it("tỉ lệ quảng cáo trên doanh thu, doanh thu ≤ 0 ⇒ null", () => {
    expect(cauTiLeQuangCao(31_400_000, 166_250_000)).toBe("quảng cáo 18,9% doanh thu");
    expect(cauTiLeQuangCao(1, 0)).toBeNull();
  });
});
