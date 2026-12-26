/** Danh sách cần xem lại không được chỉ nhầm người: đúng ngưỡng, đúng thứ tự, không nêu nhóm không có tên. */
import { describe, expect, it } from "vitest";

import { canXemLaiKoc, phuThuocMotKoc } from "@/lib/marketing/koc/can-xem-lai-koc";
import { locVaXepKoc } from "@/lib/marketing/koc/tong-hop-koc";

import { dongKocGia as k, tienKocGia as t } from "./don-gia-koc";

describe("canXemLaiKoc", () => {
  const lyDo = (o: Parameters<typeof k>[0]) => canXemLaiKoc([k(o)], 0.15)[0]?.lyDo ?? null;

  it("đúng ngưỡng 5 đơn, 3 đơn hoàn, lãi dưới 0", () => {
    expect(lyDo({ don: 4, hoan: 3 })).toBeNull();
    expect(lyDo({ don: 4, tien: t({ lai: -1 }) })).toBeNull();
    expect(lyDo({ don: 5, hoan: 3 })).toEqual(["hoan-nhieu"]);
    expect(lyDo({ don: 5, hoan: 2, tien: t({ lai: 0 }) })).toBeNull();
    expect(lyDo({ don: 5, hoan: 2, tien: t({ lai: -1 }) })).toEqual(["lo"]);
    expect(lyDo({ don: 5, hoan: 3, tien: t({ lai: -1 }) })).toEqual(["lo", "hoan-nhieu"]);
  });

  it("lỗ nặng nhất trước, rồi mất vì hoàn giảm dần", () => {
    const ds = [
      k({ koc: "mat-it", don: 9, hoan: 5, tien: t({ lai: 1, matViHoan: 10 }) }),
      k({ koc: "lo-nhe", don: 9, tien: t({ lai: -1, matViHoan: 900 }) }),
      k({ koc: "mat-nhieu", don: 9, hoan: 3, tien: t({ lai: 1, matViHoan: 99 }) }),
      k({ koc: "lo-nang", don: 9, tien: t({ lai: -50 }) }),
    ];
    expect(canXemLaiKoc(ds, 0.15).map((x) => x.koc)).toEqual(["lo-nang", "lo-nhe", "mat-nhieu", "mat-it"]);
  });

  it("bị che tiền: chỉ còn luật hoàn, xếp theo số đơn hoàn", () => {
    const ds = [k({ koc: "x", don: 9, hoan: 3, tien: null }), k({ koc: "y", don: 9, hoan: 6, tien: null }), k({ koc: "z", don: 9, tien: null })];
    const kq = canXemLaiKoc(ds, 0.15);
    expect(kq.map((x) => x.koc)).toEqual(["y", "x"]);
    expect(kq.every((x) => x.lyDo.join() === "hoan-nhieu")).toBe(true);
  });

  it("hàm thuần không biết số quyết toán ⇒ để trống, bộ đọc điền sau", () => {
    expect(canXemLaiKoc([k({ don: 5, hoan: 3 })], 0.15).map((x) => x.tiktokVanTra)).toEqual([null]);
  });

  it("nhóm TikTok không báo tên không vào danh sách", () => {
    expect(canXemLaiKoc([k({ koc: "", don: 50, hoan: 20, tien: t({ lai: -9 }) })], 0.15)).toEqual([]);
  });

  it("so mức chung: chênh dưới 2 điểm phần trăm là ngang", () => {
    const muc = (hoan: number, don: number, chung: number | null) => canXemLaiKoc([k({ don, hoan })], chung)[0].mucHoan;
    expect(muc(22, 100, 0.2)).toBe("cao"); // đúng 2 điểm, không để sai số dấu phẩy động kéo về "ngang"
    expect(muc(21, 100, 0.2)).toBe("ngang");
    expect(muc(19, 100, 0.2)).toBe("ngang");
    expect(muc(18, 100, 0.2)).toBe("thap");
    expect(muc(18, 100, null)).toBe("ngang");
  });
});

describe("phuThuocMotKoc", () => {
  it("cần từ 20 đơn KOC và một người chiếm từ 30%", () => {
    expect(phuThuocMotKoc([k({ koc: "a", don: 19 })])).toBeNull();
    expect(phuThuocMotKoc([k({ koc: "a", don: 6 }), k({ koc: "", don: 14 })])).toEqual({ koc: "a", don: 6, tongDon: 20 });
    expect(phuThuocMotKoc([k({ koc: "a", don: 5 }), k({ koc: "", don: 15 })])).toBeNull();
    expect(phuThuocMotKoc([k({ koc: "", don: 30 })])).toBeNull();
    expect(phuThuocMotKoc([])).toBeNull();
  });
});

describe("locVaXepKoc", () => {
  const ds = [
    k({ koc: "Mai", don: 3, doanhThu: 10, tien: t({ lai: 5, matViHoan: 1 }) }),
    k({ koc: "lan", don: 2, doanhThu: 30, tien: t({ lai: -1, matViHoan: 9 }) }),
    k({ koc: "", don: 9, doanhThu: 20, tien: t({ lai: 2, matViHoan: 4 }) }),
  ];
  const ten = (q: string, xep: Parameters<typeof locVaXepKoc>[2], tu = ds) => locVaXepKoc(tu, q, xep).map((x) => x.koc);

  it("bốn kiểu xếp đều giảm dần và không đổi mảng gốc", () => {
    expect(ten("", "lai")).toEqual(["Mai", "", "lan"]);
    expect(ten("", "doanh-thu")).toEqual(["lan", "", "Mai"]);
    expect(ten("", "so-don")).toEqual(["", "Mai", "lan"]);
    expect(ten("", "mat-vi-hoan")).toEqual(["lan", "", "Mai"]);
    expect(ds.map((x) => x.koc)).toEqual(["Mai", "lan", ""]);
  });

  it("tìm không phân biệt hoa thường, bỏ khoảng trắng thừa", () => {
    expect(ten(" MA ", "lai")).toEqual(["Mai"]);
    expect(ten("khong-co", "lai")).toEqual([]);
  });

  it("bị che tiền mà vẫn xin xếp theo tiền ⇒ xếp theo doanh thu, không lộ thứ tự lãi", () => {
    const che = ds.map((x) => ({ ...x, tien: null }));
    expect(ten("", "lai", che)).toEqual(["lan", "", "Mai"]);
    expect(ten("", "mat-vi-hoan", che)).toEqual(["lan", "", "Mai"]);
  });

  it("bằng nhau ⇒ thứ tự ổn định theo số đơn rồi tên", () => {
    const bang = [k({ koc: "c", don: 1 }), k({ koc: "b", don: 1 }), k({ koc: "a", don: 2 })];
    expect(ten("", "lai", bang)).toEqual(["a", "b", "c"]);
    expect(ten("", "lai", [...bang].reverse())).toEqual(["a", "b", "c"]);
  });
});
