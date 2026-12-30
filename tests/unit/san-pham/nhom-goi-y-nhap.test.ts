import { describe, expect, it } from "vitest";

import { nhomGoiYNhap } from "@/lib/san-pham/nhom-goi-y-nhap";
import { goiYNhap, lapChiMucBan } from "@/lib/san-pham/tinh-chi-so-san-pham";

const ma = (nhan: string, canThem: number, ton = 0) => ({ variantId: nhan, nhan, ton, tocDo: (canThem + ton) / 30, canThem });

describe("nhomGoiYNhap", () => {
  it("giữ đủ mọi mã cần thêm (không cắt 5 mã), bỏ mã còn đủ, gom theo màu, cỡ tăng dần theo số", () => {
    const co = ["140", "90", "100", "110", "120", "130"];
    const nhom = nhomGoiYNhap([...co.map((c) => ma(`Xanh / ${c}`, 1)), ...co.map((c) => ma(`Đỏ / ${c}`, 10, 4)), ma("Đỏ / 150", 0, 99)]);
    expect(nhom.map((n) => [n.ten, n.tong])).toEqual([["Đỏ", 60], ["Xanh", 6]]);
    expect(nhom[0].dong.map((d) => d.nhan)).toEqual(["90", "100", "110", "120", "130", "140"]);
    expect(nhom[0].dong[0]).toMatchObject({ ban30: 14, ton: 4, canThem: 10 });
  });

  it("nhãn viết ngược 'cỡ / màu' vẫn gom theo màu", () => {
    const nhom = nhomGoiYNhap(["1", "2", "3"].flatMap((c) => [ma(`${c} / Đỏ`, 2), ma(`${c} / Be`, 1)]));
    expect(nhom.map((n) => n.ten)).toEqual(["Đỏ", "Be"]);
    expect(nhom[0].dong.map((d) => d.nhan)).toEqual(["1", "2", "3"]);
  });

  it("cách gom không đổi theo mã đang thiếu: 5 màu × 3 cỡ, chỉ thiếu một cỡ vẫn gom theo màu", () => {
    const mau = ["Be", "Đỏ", "Hồng", "Xanh", "Vàng"];
    const nhom = nhomGoiYNhap(mau.flatMap((t) => ["90", "100", "110"].map((c) => ma(`${t} / ${c}`, c === "90" ? 5 : 0, 1))));
    expect(nhom.map((n) => n.ten).sort()).toEqual([...mau].sort());
    expect(nhom.every((n) => n.dong.length === 1 && n.dong[0].nhan === "90")).toBe(true);
  });

  it("cỡ chữ và 'Mẹ freesize.' được nhận là cỡ; nhãn 3 phần tách ở dấu đầu", () => {
    expect(nhomGoiYNhap([ma("S / Đỏ", 1), ma("S / Be", 1), ma("S / Hồng", 1)]).map((n) => n.ten).sort()).toEqual(["Be", "Hồng", "Đỏ"].sort());
    expect(nhomGoiYNhap([ma("Hoa Nhài / Mẹ freesize.", 1), ma("Hoa Nhài / 100", 1)]).map((n) => [n.ten, n.dong.map((d) => d.nhan)])).toEqual([["Hoa Nhài", ["100", "Mẹ freesize."]]]);
    expect(nhomGoiYNhap([ma("Đỏ / 90 / Dài tay", 1)])[0]).toMatchObject({ ten: "Đỏ", dong: [{ nhan: "90 / Dài tay" }] });
  });

  const xepCo = (co: readonly string[]) => nhomGoiYNhap(co.map((c) => ma(`Đỏ / ${c}`, 1))).flatMap((n) => n.dong.map((d) => d.nhan));
  const TANG_DAN: [string, string[]][] = [
    ["chữ", ["XXS", "XS", "S", "M", "L", "XL", "2XL", "XXXL", "4XL"]],
    ["XXL viết hai kiểu", ["XL", "XXL", "3XL"]],
    ["có chữ Size", ["size s", "Size M", "Size L"]],
    ["tháng trước tuổi, 'M' có số là tháng", ["0-3M", "3 tháng", "6M", "6-12M", "12 tháng", "2 tuổi", "2–5T", "3T", "3-4T", "10-11T"]],
    ["số kèm cân nặng", ["80", "90 (8-11kg)", "100", "110 (13-16kg)", "140"]],
    ["mẹ sau con, freesize cuối", ["90", "XL", "Mẹ Size S", "Mẹ Size M", "Mẹ L", "Freesize", "Mẹ freesize."]],
    ["trộn mọi dạng, nhãn lạ sau cỡ đọc được", ["6M", "2T", "90", "S", "M", "Mẹ S", "Freesize", "Dáng dài", "Dáng ngắn"]],
    ["nhãn nhiều phần", ["90 / Dài tay", "90 / Ngắn tay", "100 / Dài tay"]],
  ];
  it.each(TANG_DAN)("cỡ tăng dần: %s", (_, co) => {
    expect(xepCo([...co].reverse())).toEqual(co);
    expect(xepCo([...co].sort())).toEqual(co);
  });

  it("không gom được: nhãn 'màu / cỡ' vẫn đứng theo màu rồi tới cỡ", () => {
    const nhom = nhomGoiYNhap(["Đỏ / L", "Be / M", "Đỏ / S", "Đỏ / M", "Tặng kèm"].map((n) => ma(n, 1)));
    expect(nhom[0].dong.map((d) => d.nhan)).toEqual(["Be / M", "Đỏ / S", "Đỏ / M", "Đỏ / L", "Tặng kèm"]);
  });

  it("cỡ 'Mẹ Size S' được nhận là cỡ khi chọn phần để gom", () => {
    const nhom = nhomGoiYNhap(["Mẹ Size S", "Mẹ Size M", "Mẹ Size L"].flatMap((c) => [ma(`${c} / Đỏ`, 1), ma(`${c} / Be`, 1)]));
    expect(nhom.map((n) => n.ten).sort()).toEqual(["Be", "Đỏ"].sort());
  });

  it("tồn âm: ghi số cái bù ở từng mã và cộng theo nhóm, không đổi số cần thêm", () => {
    const [nhom] = nhomGoiYNhap([ma("Đỏ / 90", 5, -2), ma("Đỏ / 100", 3, 1), ma("Đỏ / 110", 1, -1)]);
    expect(nhom.dong.map((d) => [d.canThem, d.buTonAm])).toEqual([[5, 2], [3, 0], [1, 1]]);
    expect(nhom).toMatchObject({ tong: 9, buTonAm: 3 });
  });

  it("có mã không tách được hai phần ⇒ một nhóm không tên, giữ nguyên nhãn", () => {
    const nhom = nhomGoiYNhap([ma("Đỏ / 100", 1), ma("Freesize", 2)]);
    expect(nhom).toHaveLength(1);
    expect(nhom[0].ten).toBeNull();
    expect(nhom[0].dong.map((d) => d.nhan).sort()).toEqual(["Freesize", "Đỏ / 100"].sort());
  });

  it("không mã nào cần thêm ⇒ rỗng", () => expect(nhomGoiYNhap([ma("Đỏ / 100", 0, 5)])).toEqual([]));
});

describe("goiYNhap: cần thêm = bán 30 ngày − tồn, không dư 1 cái do số thực", () => {
  it.each([31, 62, 124, 250])("bán %i cái trong 30 ngày, tồn 0 ⇒ cần thêm đúng bấy nhiêu", (ban) => {
    const so = { soLuong: ban, doanhThu: 0 };
    const chiMuc = lapChiMucBan([{ variantId: "v", kenhId: "k", nay: so, truoc: so, ngay30: so, ngay60: so, ngayBanDau: null }]);
    const sp = { id: "sp", ten: "Áo", danhMuc: null, ma: [{ variantId: "v", sku: "V", nhan: "Đỏ / 100", giaBan: 1, ton: 0, nguong: null }] };
    expect(goiYNhap(sp, chiMuc).tong).toBe(ban);
  });
});
