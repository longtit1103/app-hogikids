/** Kỳ trước để so từng nhóm và từng KOC phải có CÙNG số ngày với phần kỳ này đã có dữ liệu KOC. */
import { describe, expect, it } from "vitest";

import { cauRutKySoSanh, kySoSanhNhom } from "@/lib/marketing/koc/so-sanh-nhom-koc";

const ky = (tu: string, den: string) => ({ tu, den });
const phu = (den: string | null) => ({ tu: "2026-04-01", den });
const HOM_NAY = "2026-12-24";

describe("kySoSanhNhom", () => {
  it("cả kỳ đã phủ: so trọn kỳ trước, kể cả khi hai kỳ dài khác nhau", () => {
    expect(kySoSanhNhom(ky("2026-12-01", "2026-12-20"), ky("2026-11-11", "2026-11-30"), phu("2026-12-20"), HOM_NAY)).toEqual({ den: "2026-11-30", rutKy: null });
    expect(kySoSanhNhom(ky("2026-11-01", "2026-11-30"), ky("2026-10-01", "2026-10-31"), phu("2026-12-23"), HOM_NAY)).toEqual({ den: "2026-10-31", rutKy: null });
  });

  it("thiếu hôm nay: bớt đúng một ngày cuối của kỳ trước", () => {
    expect(kySoSanhNhom(ky("2026-12-01", "2026-12-24"), ky("2026-11-01", "2026-11-24"), phu("2026-12-23"), HOM_NAY)).toEqual({
      den: "2026-11-23",
      rutKy: { soNgay: 23, thieuTu: "2026-12-24", thieuDen: "2026-12-24", chiHomNay: true },
    });
  });

  it("đồng bộ trễ 5 ngày ở kỳ 7 ngày: chỉ so 2 ngày đầu", () => {
    expect(kySoSanhNhom(ky("2026-12-18", "2026-12-24"), ky("2026-12-11", "2026-12-17"), phu("2026-12-19"), HOM_NAY)).toEqual({
      den: "2026-12-12",
      rutKy: { soNgay: 2, thieuTu: "2026-12-20", thieuDen: "2026-12-24", chiHomNay: false },
    });
  });

  it("đếm ngày đúng khi vắt qua cuối tháng và cuối năm", () => {
    const kq = kySoSanhNhom(ky("2026-12-28", "2027-01-10"), ky("2026-12-14", "2026-12-27"), phu("2027-01-09"), "2027-01-10");
    expect(kq).toMatchObject({ den: "2026-12-26", rutKy: { soNgay: 13 } });
    expect(kySoSanhNhom(ky("2027-03-01", "2027-03-05"), ky("2027-02-26", "2027-03-02"), phu("2027-03-04"), "2027-03-05")).toMatchObject({ den: "2027-03-01" });
  });

  it("kỳ trước ngắn hơn số ngày đã phủ: dùng trọn kỳ trước, không báo là đã bớt", () => {
    expect(kySoSanhNhom(ky("2027-03-01", "2027-03-31"), ky("2027-02-01", "2027-02-28"), phu("2027-03-30"), "2027-03-31")).toEqual({ den: "2027-02-28", rutKy: null });
  });

  it("không ngày nào của kỳ này được phủ, hoặc chưa từng đồng bộ ⇒ không so", () => {
    expect(kySoSanhNhom(ky("2026-12-24", "2026-12-24"), ky("2026-12-23", "2026-12-23"), phu("2026-12-23"), HOM_NAY)).toBeNull();
    expect(kySoSanhNhom(ky("2026-12-01", "2026-12-24"), ky("2026-11-01", "2026-11-24"), phu(null), HOM_NAY)).toBeNull();
  });

  it("kỳ trước chạm trước ngày đầu có dữ liệu KOC ⇒ không so; chạm đúng ngày đầu thì so", () => {
    expect(kySoSanhNhom(ky("2026-04-01", "2026-04-30"), ky("2026-03-01", "2026-03-31"), phu("2026-12-23"), HOM_NAY)).toBeNull();
    expect(kySoSanhNhom(ky("2026-03-20", "2026-04-10"), ky("2026-02-26", "2026-03-19"), phu("2026-12-23"), HOM_NAY)).toBeNull();
    expect(kySoSanhNhom(ky("2026-05-01", "2026-05-31"), ky("2026-04-01", "2026-04-30"), phu("2026-12-23"), HOM_NAY)).toEqual({ den: "2026-04-30", rutKy: null });
  });
});

describe("cauRutKySoSanh", () => {
  const cau = (o: Partial<Parameters<typeof cauRutKySoSanh>[0]>) =>
    cauRutKySoSanh({ soNgay: 23, thieuTu: "2026-12-24", thieuDen: "2026-12-24", chiHomNay: true, ...o });

  it("nói số ngày và ngày nào thiếu", () => {
    expect(cau({})).toBe("Nhóm KOC so với 23 ngày đầu của kỳ trước, vì hôm nay chưa có dữ liệu KOC.");
    expect(cau({ thieuTu: "2026-12-20", chiHomNay: false })).toBe("Nhóm KOC so với 23 ngày đầu của kỳ trước, vì từ 20/12 tới 24/12 chưa có dữ liệu KOC.");
    expect(cau({ chiHomNay: false })).toBe("Nhóm KOC so với 23 ngày đầu của kỳ trước, vì ngày 24/12 chưa có dữ liệu KOC.");
  });
});
