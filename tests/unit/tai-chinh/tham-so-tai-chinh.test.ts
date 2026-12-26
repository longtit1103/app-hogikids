/**
 * Đọc URL trang Tài chính: bí danh link cũ giải TRƯỚC rồi mới kiểm quyền; href đổi tab giữ kỳ, bỏ bộ lọc
 * Sổ chi phí; tháng chứa `range.to` theo giờ VN.
 */
import { describe, expect, it } from "vitest";

import {
  docThamSoTaiChinh,
  hrefTaiChinh,
  khoangThangChua,
  THU_TU_TAB,
  type TabTaiChinh,
} from "@/lib/tai-chinh/tham-so-tai-chinh";

const DU: readonly TabTaiChinh[] = THU_TU_TAB;

describe("docThamSoTaiChinh", () => {
  it("bí danh cũ: so-chi-phi ⇒ chi-phi, dong-tien ⇒ tien, so-quy ⇒ tien + neo so-quy", () => {
    expect(docThamSoTaiChinh({ tab: "so-chi-phi", danh_muc: "ads,an-cu" }, DU)).toEqual({
      tab: "chi-phi",
      neoMacDinh: null,
      tabKhongDuQuyen: false,
    });
    expect(docThamSoTaiChinh({ tab: "dong-tien" }, DU)).toEqual({ tab: "tien", neoMacDinh: null, tabKhongDuQuyen: false });
    expect(docThamSoTaiChinh({ tab: "so-quy" }, DU)).toEqual({ tab: "tien", neoMacDinh: "so-quy", tabKhongDuQuyen: false });
  });

  it("tên tab mới đi thẳng; tham số lặp lấy giá trị đầu", () => {
    expect(docThamSoTaiChinh({ tab: "vay-no" }, DU).tab).toBe("vay-no");
    expect(docThamSoTaiChinh({ tab: ["loi-lo", "tien"] }, DU).tab).toBe("loi-lo");
  });

  it("thiếu/lạ tab ⇒ tab đầu được xem, không bật cờ thiếu quyền", () => {
    expect(docThamSoTaiChinh({}, ["tien", "vay-no"])).toEqual({ tab: "tien", neoMacDinh: null, tabKhongDuQuyen: false });
    expect(docThamSoTaiChinh({ tab: "bao-cao" }, ["chi-phi"])).toEqual({
      tab: "chi-phi",
      neoMacDinh: null,
      tabKhongDuQuyen: false,
    });
  });

  it("xin rõ tab không được xem ⇒ cờ thiếu quyền, tab rơi về tab đầu được xem (không render nhầm khối)", () => {
    expect(docThamSoTaiChinh({ tab: "loi-lo" }, ["tong-quan", "tien", "vay-no"])).toEqual({
      tab: "tong-quan",
      neoMacDinh: null,
      tabKhongDuQuyen: true,
    });
    expect(docThamSoTaiChinh({ tab: "so-quy" }, ["chi-phi"]).tabKhongDuQuyen).toBe(true);
    expect(docThamSoTaiChinh({ tab: "dong-tien" }, ["chi-phi"]).tabKhongDuQuyen).toBe(true);
  });

  it("người chỉ thấy tab Tiền nhờ quyền dòng tiền vẫn vào được link cũ ?tab=so-quy", () => {
    expect(docThamSoTaiChinh({ tab: "so-quy" }, ["tien"])).toEqual({ tab: "tien", neoMacDinh: "so-quy", tabKhongDuQuyen: false });
  });

  it("danh sách tab rỗng (lỗi cổng) ⇒ luôn bật cờ thiếu quyền", () => {
    expect(docThamSoTaiChinh({}, []).tabKhongDuQuyen).toBe(true);
  });
});

describe("hrefTaiChinh", () => {
  it("đổi tab giữ tu/den, bỏ bộ lọc Sổ chi phí + trang", () => {
    expect(
      hrefTaiChinh(
        { tab: "chi-phi", danh_muc: "ads", tu: "2026-11-01", den: "2026-11-30", trang: "2" },
        { tab: "loi-lo" },
      ),
    ).toBe("/tai-chinh?tab=loi-lo&tu=2026-11-01&den=2026-11-30");
  });

  it("đổi tab giữ preset range khi không đủ cặp tu/den; tab LUÔN ghi ra", () => {
    expect(hrefTaiChinh({ tab: "loi-lo", range: "last_month", tu: "2026-11-01" }, { tab: "tong-quan" })).toBe(
      "/tai-chinh?tab=tong-quan&range=last_month",
    );
    expect(hrefTaiChinh({}, { tab: "tong-quan" })).toBe("/tai-chinh?tab=tong-quan");
  });

  it("bí danh cũ coi như cùng tab ⇒ giữ nguyên mọi tham số; neo thêm #", () => {
    expect(hrefTaiChinh({ tab: "so-chi-phi", danh_muc: "ads" }, { tab: "chi-phi" })).toBe(
      "/tai-chinh?tab=chi-phi&danh_muc=ads",
    );
    expect(hrefTaiChinh({ tab: "tien", range: "this_month" }, { neo: "so-quy" })).toBe(
      "/tai-chinh?tab=tien&range=this_month#so-quy",
    );
    expect(hrefTaiChinh({ tab: "tien" }, { tab: "vay-no", neo: "khoan-vay" })).toBe("/tai-chinh?tab=vay-no#khoan-vay");
  });
});

describe("khoangThangChua", () => {
  it("trọn tháng VN chứa range.to", () => {
    const r = khoangThangChua({
      from: new Date("2026-12-03T00:00:00+07:00"),
      to: new Date("2026-12-09T23:59:59.999+07:00"),
    });
    expect(r.from.getTime()).toBe(new Date("2026-12-01T00:00:00+07:00").getTime());
    expect(r.to.getTime()).toBe(new Date("2026-12-31T23:59:59.999+07:00").getTime());
  });

  it("kỳ vắt hai tháng ⇒ tháng của ngày cuối", () => {
    const r = khoangThangChua({
      from: new Date("2026-11-20T00:00:00+07:00"),
      to: new Date("2026-12-05T23:59:59.999+07:00"),
    });
    expect(r.from.getTime()).toBe(new Date("2026-12-01T00:00:00+07:00").getTime());
  });
});
