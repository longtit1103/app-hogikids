/** Mỗi đơn vào ĐÚNG MỘT nhóm nguồn; ngoài khoảng dữ liệu KOC đã phủ thì nói "chưa rõ", không nói "không qua KOC". */
import { describe, expect, it } from "vitest";

import { ganNhomDon } from "@/lib/marketing/koc/gan-nhom-don";

const phu = { tu: "2026-04-01", den: "2026-12-23", dongBoLuc: null, dongBoHong: false };
const don = (o = {}) => ({ maDon: "1", ngay: "2026-12-20", hoaHong: 0, ...o });
const dong = (o = {}) => ({ donId: "1", koc: "a", loaiNoiDung: "VIDEO" as string | null, giaTri: 100 as number | null, ...o });

describe("ganNhomDon", () => {
  it("có dòng KOC: chia theo loại nội dung, loại lạ hoặc trống là koc-khac", () => {
    expect(ganNhomDon(don(), [dong()], phu)).toEqual({ nhom: "koc-video", koc: "a", nhieuKoc: false });
    expect(ganNhomDon(don(), [dong({ loaiNoiDung: "LIVE" })], phu).nhom).toBe("koc-live");
    expect(ganNhomDon(don(), [dong({ loaiNoiDung: "SHOP" })], phu).nhom).toBe("koc-gian-hang");
    expect(ganNhomDon(don(), [dong({ loaiNoiDung: "LINKSHARE" })], phu).nhom).toBe("koc-link");
    expect(ganNhomDon(don(), [dong({ loaiNoiDung: "LA" })], phu).nhom).toBe("koc-khac");
    expect(ganNhomDon(don(), [dong({ loaiNoiDung: null })], phu).nhom).toBe("koc-khac");
    // Tên thuộc tính có sẵn của object không được lọt thành nhóm.
    expect(ganNhomDon(don(), [dong({ loaiNoiDung: "constructor" })], phu).nhom).toBe("koc-khac");
  });

  it("không có dòng KOC, trong khoảng đã phủ: không qua KOC, trừ khi Pancake ghi hoa hồng", () => {
    expect(ganNhomDon(don(), [], phu)).toEqual({ nhom: "khong-koc", koc: null, nhieuKoc: false });
    expect(ganNhomDon(don({ hoaHong: 500 }), [], phu)).toEqual({ nhom: "koc-khac", koc: "", nhieuKoc: false });
  });

  it("ngoài khoảng đã phủ: chưa rõ nguồn; hai đầu khoảng tính là đã phủ", () => {
    expect(ganNhomDon(don({ ngay: "2026-12-24" }), [], phu).nhom).toBe("chua-ro");
    expect(ganNhomDon(don({ ngay: "2026-03-31" }), [], phu).nhom).toBe("chua-ro");
    expect(ganNhomDon(don(), [], { ...phu, den: null }).nhom).toBe("chua-ro");
    expect(ganNhomDon(don({ ngay: "2026-04-01" }), [], phu).nhom).toBe("khong-koc");
    expect(ganNhomDon(don({ ngay: "2026-12-23" }), [], phu).nhom).toBe("khong-koc");
  });

  it("có bằng chứng qua KOC thì tin bằng chứng, kể cả ngoài khoảng đã phủ", () => {
    expect(ganNhomDon(don({ ngay: "2026-12-24" }), [dong()], phu).nhom).toBe("koc-video");
    expect(ganNhomDon(don({ ngay: "2026-12-24", hoaHong: 500 }), [], phu)).toEqual({ nhom: "koc-khac", koc: "", nhieuKoc: false });
  });

  it("nhiều KOC: lấy dòng giá trị lớn nhất, bằng nhau lấy tên nhỏ hơn, thiếu giá trị đứng sau", () => {
    expect(ganNhomDon(don(), [dong({ koc: "b", giaTri: 100 }), dong({ koc: "a", giaTri: 100 })], phu)).toMatchObject({ koc: "a", nhieuKoc: true });
    expect(ganNhomDon(don(), [dong({ koc: "a", giaTri: 100 }), dong({ koc: "b", giaTri: 200, loaiNoiDung: "LIVE" })], phu)).toEqual({
      nhom: "koc-live",
      koc: "b",
      nhieuKoc: true,
    });
    expect(ganNhomDon(don(), [dong({ koc: "a", giaTri: null }), dong({ koc: "b", giaTri: 1 })], phu).koc).toBe("b");
    expect(ganNhomDon(don(), [dong({ koc: "a", giaTri: null }), dong({ koc: "b", giaTri: 0 })], phu).koc).toBe("b");
  });

  it("bằng giá trị: KOC có tên thắng tên trống; giá trị lớn hơn vẫn thắng dù không có tên", () => {
    for (const giaTri of [100, null]) {
      const hai = [dong({ koc: "", giaTri }), dong({ koc: "b", giaTri })];
      expect(ganNhomDon(don(), hai, phu)).toMatchObject({ koc: "b", nhieuKoc: true });
      expect(ganNhomDon(don(), [...hai].reverse(), phu)).toMatchObject({ koc: "b", nhieuKoc: true });
    }
    expect(ganNhomDon(don(), [dong({ koc: "", giaTri: 2 }), dong({ koc: "b", giaTri: 1 })], phu).koc).toBe("");
  });

  it("nhiều dòng của CÙNG một KOC không phải đơn nhiều KOC, và kết quả không phụ thuộc thứ tự dòng", () => {
    const hai = [dong({ loaiNoiDung: "VIDEO" }), dong({ loaiNoiDung: "LIVE" })];
    const xuoi = ganNhomDon(don(), hai, phu);
    expect(xuoi.nhieuKoc).toBe(false);
    expect(ganNhomDon(don(), [...hai].reverse(), phu)).toEqual(xuoi);
  });

  it("bỏ qua dòng của đơn khác", () => {
    expect(ganNhomDon(don(), [dong({ donId: "2" })], phu).nhom).toBe("khong-koc");
    expect(ganNhomDon(don(), [dong({ donId: "2", koc: "b", giaTri: 999 }), dong()], phu)).toEqual({ nhom: "koc-video", koc: "a", nhieuKoc: false });
  });
});
