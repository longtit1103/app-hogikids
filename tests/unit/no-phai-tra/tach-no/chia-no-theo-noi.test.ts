import { describe, expect, it } from "vitest";

import {
  cauChiaThua,
  coNoDeTra,
  conNoCuaNoi,
  conNoDong,
  conNoSauTra,
  gomTheoNoi,
  kiemChiaPhieu,
  phanAmChuaTen,
  phanBoTraTien,
  phanChuaTach,
  phieuChiaThua,
  raiNoCu,
  soCanChia,
  tongChuaTach,
  tongConNoPhieu,
  tongGiaoDuoc,
  tranKhongGhiTen,
  viTriLonNhat,
  type DongTach,
  type PhieuDeChia,
  type ThemPhan,
} from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";

type D = { n: string; t: number; tra?: number; hoan?: number };
function phieu(id: string, tong: number, dong: D[], o: { huy?: boolean; traChuaTach?: number } = {}): PhieuDeChia {
  const daHuy = o.huy ?? false;
  const ds: DongTach[] = dong.map((d) => {
    const x = { soTien: d.t, daTra: d.tra ?? 0, daHoan: d.hoan ?? 0 };
    return { nhaCungCapId: d.n, ...x, conNo: conNoDong({ ...x, daHuy }) };
  });
  const conNo =
    (daHuy ? 0 : tong) - (o.traChuaTach ?? 0) - ds.reduce((s, d) => s + d.daTra, 0) + ds.reduce((s, d) => s + d.daHoan, 0);
  return { id, maPhieu: `#${id}`, ngayPhieu: new Date(2026, 11, 1), daHuy, conNo, dong: ds, chuaTach: phanChuaTach(conNo, ds) };
}
const tongNo = (ps: readonly PhieuDeChia[]) => ps.reduce((s, p) => s + p.conNo, 0);

/** Áp kết quả thuần lên dữ liệu như server sẽ ghi. */
function ap(ps: readonly PhieuDeChia[], them: readonly ThemPhan[], tra: readonly { phieuNhapId: string; soTien: number }[], n: string) {
  return ps.map((p) => {
    const dong = p.dong.map((d) => ({ n: d.nhaCungCapId, t: d.soTien, tra: d.daTra, hoan: d.daHoan }));
    for (const t of them.filter((x) => x.phieuNhapId === p.id)) {
      const co = dong.find((d) => d.n === t.nhaCungCapId);
      if (co) co.t += t.soTien;
      else dong.push({ n: t.nhaCungCapId, t: t.soTien, tra: 0, hoan: 0 });
    }
    for (const t of tra.filter((x) => x.phieuNhapId === p.id)) dong.find((d) => d.n === n)!.tra += t.soTien;
    const daTraCu = p.dong.reduce((s, d) => s + d.daTra - d.daHoan, 0);
    const tong = p.daHuy ? 0 : p.conNo + daTraCu;
    return p.daHuy ? p : phieu(p.id, tong, dong);
  });
}

describe("chia nợ theo nơi", () => {
  it("lô mẫu 28 triệu: trả An Bình 10 triệu ⇒ 4/2/12, tổng 18", () => {
    const ps = [phieu("246", 28_000_000, [{ n: "ml", t: 14_000_000 }, { n: "pl", t: 2_000_000 }, { n: "ha", t: 12_000_000 }])];
    const kq = phanBoTraTien(ps, "ml", 10_000_000)!;
    expect(kq).toEqual({ tra: [{ phieuNhapId: "246", maPhieu: "#246", soTien: 10_000_000, het: false }], themPhan: [], traDu: 0 });
    const sau = ap(ps, kq.themPhan, kq.tra, "ml");
    expect(["ml", "pl", "ha"].map((n) => conNoCuaNoi(sau, n))).toEqual([4_000_000, 2_000_000, 12_000_000]);
    expect(tongNo(sau)).toBe(18_000_000);
  });

  it("trả qua nhiều phiếu: phiếu cũ trước, bỏ phiếu huỷ", () => {
    const ps = [phieu("1", 9, [{ n: "a", t: 9 }]), phieu("2", 5, [{ n: "a", t: 5 }], { huy: true }), phieu("3", 14, [{ n: "a", t: 14 }])];
    expect(phanBoTraTien(ps, "a", 12)!.tra.map((t) => [t.phieuNhapId, t.soTien, t.het])).toEqual([["1", 9, true], ["3", 3, false]]);
  });

  it("trả quá số đang ghi mà còn nợ cũ chưa rõ ⇒ giao thêm nợ cũ cho nơi đó, không thành trả dư", () => {
    const ps = [phieu("cu", 70, []), phieu("moi", 20, [{ n: "a", t: 9 }, { n: "b", t: 11 }])];
    const kq = phanBoTraTien(ps, "a", 30)!;
    expect(kq.themPhan).toEqual([{ phieuNhapId: "cu", nhaCungCapId: "a", soTien: 21 }]);
    expect(kq.tra.map((t) => [t.phieuNhapId, t.soTien])).toEqual([["cu", 21], ["moi", 9]]);
    expect(kq.traDu).toBe(0);
    const sau = ap(ps, kq.themPhan, kq.tra, "a");
    expect([conNoCuaNoi(sau, "a"), conNoCuaNoi(sau, "b"), tongChuaTach(sau), tongNo(sau)]).toEqual([0, 11, 49, 60]);
  });

  it("nơi chưa có phần nào vẫn trả được từ nợ cũ; không còn gì để gắn ⇒ null", () => {
    expect(phanBoTraTien([phieu("cu", 70, [])], "moi", 5)!.themPhan).toEqual([{ phieuNhapId: "cu", nhaCungCapId: "moi", soTien: 5 }]);
    expect(phanBoTraTien([phieu("1", 9, [{ n: "a", t: 9 }])], "moi", 5)).toBeNull();
    expect(phanBoTraTien([phieu("1", 9, [])], "a", 0)).toBeNull();
  });

  it("hết nợ cũ mà vẫn dư ⇒ dồn vào phiếu mới nhất của nơi, còn nợ âm", () => {
    const ps = [phieu("1", 9, [{ n: "a", t: 9 }]), phieu("2", 5, [{ n: "a", t: 5 }]), phieu("3", 1, [{ n: "b", t: 1 }])];
    const kq = phanBoTraTien(ps, "a", 20)!;
    expect(kq.tra.map((t) => [t.phieuNhapId, t.soTien])).toEqual([["1", 9], ["2", 11]]);
    expect(kq.traDu).toBe(6);
    expect(conNoCuaNoi(ap(ps, [], kq.tra, "a"), "a")).toBe(-6);
  });

  it("phiếu huỷ: phần của nơi đã nhận tiền thành số âm cần thu hồi", () => {
    const p = phieu("1", 9, [{ n: "a", t: 9, tra: 4 }], { huy: true });
    expect([p.conNo, p.dong[0].conNo, p.chuaTach, soCanChia(p)]).toEqual([-4, -4, 0, 0]);
  });

  it("phiếu đã trả một phần trước khi tách: số cần chia = phần còn nợ, không phải tổng phiếu", () => {
    const p = phieu("194", 50_000_000, [], { traChuaTach: 44_084_192 });
    expect([p.chuaTach, soCanChia(p)]).toEqual([5_915_808, 5_915_808]);
  });

  it("nhập nợ cũ: rải phần chênh vào phiếu cũ trước, tổng nợ không đổi", () => {
    const ps = [phieu("1", 40, []), phieu("2", 30, []), phieu("3", 20, [{ n: "a", t: 9 }, { n: "b", t: 11 }])];
    const kq = raiNoCu(ps, [{ nhaCungCapId: "a", conNo: 50 }, { nhaCungCapId: "b", conNo: 21 }]);
    if (!kq.ok) throw new Error("phải nhận");
    expect(kq.conLai).toBe(19);
    const sau = ap(ps, kq.themPhan, [], "a");
    expect([conNoCuaNoi(sau, "a"), conNoCuaNoi(sau, "b"), tongChuaTach(sau), tongNo(sau)]).toEqual([50, 21, 19, 90]);
  });

  it("nhập nợ cũ: thấp hơn số đang ghi hoặc vượt nợ cũ ⇒ từ chối", () => {
    const ps = [phieu("1", 10, []), phieu("2", 9, [{ n: "a", t: 9 }])];
    expect(raiNoCu(ps, [{ nhaCungCapId: "a", conNo: 8 }])).toEqual({ ok: false, loai: "THAP_HON", nhaCungCapId: "a", dangGhi: 9 });
    expect(raiNoCu(ps, [{ nhaCungCapId: "a", conNo: 20 }])).toEqual({ ok: false, loai: "VUOT", vuot: 1 });
  });

  it("lệch làm tròn: phiếu lệch 14.000đ thì dồn, lệch 1.232.000đ thì không", () => {
    expect(kiemChiaPhieu(60_014_000, [30_000_000, 15_000_000, 2_500_000, 12_500_000])).toEqual({ kieu: "LAM_TRON", lech: 14_000 });
    expect(kiemChiaPhieu(25_000_000, [23_768_000])).toEqual({ kieu: "LECH", lech: 1_232_000 });
    expect(kiemChiaPhieu(100, [150_100]).kieu).toBe("LECH");
    expect(kiemChiaPhieu(5, [2, 3])).toEqual({ kieu: "KHOP", lech: 0 });
    expect([viTriLonNhat([1, 5, 5]), viTriLonNhat([3])]).toEqual([1, 0]);
  });

  it("bảng theo nơi: nợ nhiều trước, nơi chưa có phiếu hiện 0đ", () => {
    const noi = [{ id: "a", ten: "A", moTa: "" }, { id: "b", ten: "B", moTa: "Vải" }, { id: "c", ten: "C", moTa: "" }];
    const bang = gomTheoNoi([phieu("1", 20, [{ n: "a", t: 9 }, { n: "b", t: 11, tra: 1 }])], noi);
    expect(bang.map((n) => [n.id, n.conNo, n.phieu.length])).toEqual([["b", 10, 1], ["a", 9, 1], ["c", 0, 0]]);
  });

  it("ngẫu nhiên: mọi lượt trả / nhập nợ cũ giữ đúng tổng, không giao quá phần chưa tách", () => {
    let hat = 20261225;
    const rnd = (n: number) => ((hat = (hat * 1103515245 + 12345) % 2147483648), hat % n);
    for (let v = 0; v < 3000; v++) {
      const ps = Array.from({ length: 1 + rnd(5) }, (_, i) => {
        const tong = 1 + rnd(100);
        let con = tong;
        const dong = ["a", "b", "c"].slice(0, rnd(4)).flatMap((n) => {
          const t = Math.min(con, rnd(40));
          con -= t;
          return t > 0 ? [{ n, t, tra: rnd(t + 5) }] : [];
        });
        return phieu(String(i), tong, dong, { huy: rnd(8) === 0 });
      });
      const giao = tongGiaoDuoc(ps);
      const tien = 1 + rnd(150);
      const kq = phanBoTraTien(ps, "a", tien);
      if (kq !== null) {
        expect(kq.tra.reduce((s, t) => s + t.soTien, 0)).toBe(tien);
        expect(kq.tra.every((t) => t.soTien > 0 && !ps.find((p) => p.id === t.phieuNhapId)!.daHuy)).toBe(true);
        expect(new Set(kq.tra.map((t) => t.phieuNhapId)).size).toBe(kq.tra.length);
        expect(kq.themPhan.reduce((s, t) => s + t.soTien, 0)).toBeLessThanOrEqual(giao);
        const sau = ap(ps, kq.themPhan, kq.tra, "a");
        expect(tongNo(sau)).toBe(tongNo(ps) - tien);
        const themA = kq.themPhan.reduce((s, t) => s + t.soTien, 0);
        expect(conNoCuaNoi(sau, "a")).toBe(conNoCuaNoi(ps, "a") + themA - tien);
        if (kq.traDu > 0) expect(themA).toBe(giao);
      }
      const khai = conNoCuaNoi(ps, "b") + rnd(120);
      const nc = raiNoCu(ps, [{ nhaCungCapId: "b", conNo: khai }]);
      if (nc.ok) {
        const sau = ap(ps, nc.themPhan, [], "b");
        expect([conNoCuaNoi(sau, "b"), tongNo(sau), tongGiaoDuoc(sau)]).toEqual([khai, tongNo(ps), nc.conLai]);
      }
    }
  });
});

describe("phiếu chia thừa", () => {
  it("chỉ phiếu chưa huỷ, đã chia, tổng phần chia lớn hơn số còn lại của phiếu; lọc được theo nơi", () => {
    const thua = phieu("230", 14, [{ n: "a", t: 14, tra: 14 }, { n: "b", t: 12 }]);
    const ps = [thua, phieu("2", 5, [], { traChuaTach: 8 }), phieu("3", 9, [{ n: "a", t: 9 }], { huy: true, traChuaTach: 3 }), phieu("4", 9, [{ n: "c", t: 4 }])];
    expect(phieuChiaThua(ps).map((p) => [p.id, p.thua])).toEqual([["230", 12]]);
    expect([phieuChiaThua(ps, "b").length, phieuChiaThua(ps, "c").length]).toEqual([1, 0]);
    expect(cauChiaThua({ maPhieu: "#230", thua: 12_000_000 })).toBe("Phiếu #230 đang chia thừa 12.000.000 ₫, sửa phần chia trước khi trả");
  });

  it("phần âm chưa ghi tên tách khỏi chia thừa; cộng lại đủ tổng các phiếu", () => {
    const ps = [
      phieu("1", 20, [], { huy: true, traChuaTach: 10 }),
      phieu("2", 5, [], { traChuaTach: 8 }),
      phieu("3", 14, [{ n: "a", t: 28 }]),
      phieu("4", 8, []),
    ];
    const thua = phieuChiaThua(ps).reduce((s, p) => s + p.thua, 0);
    expect([tongGiaoDuoc(ps), phanAmChuaTen(ps), thua]).toEqual([8, 13, 14]);
    // Tiền trả không ghi tên vượt cả tổng phiếu: chia thừa chỉ tới phần đang chia, còn lại là trả quá.
    const qua = [phieu("5", 10, [{ n: "a", t: 8 }], { traChuaTach: 20 })];
    expect([phieuChiaThua(qua)[0].thua, phanAmChuaTen(qua)]).toEqual([8, 10]);
    const daSua = [phieu("5", 10, [{ n: "a", t: 0, tra: 3 }], { traChuaTach: 20 })];
    expect(phieuChiaThua(daSua)).toEqual([]);
    expect(conNoCuaNoi(ps, "a") + tongGiaoDuoc(ps) - phanAmChuaTen(ps) - thua).toBe(tongNo(ps));
  });
});

describe("còn gì để trả và số sau khi trả", () => {
  it("còn gì để trả tính theo nợ ròng từng nơi và nợ cũ, không theo tổng của phiếu", () => {
    expect(coNoDeTra([phieu("1", 10, [{ n: "a", t: 6, tra: 10 }, { n: "b", t: 4 }])])).toBe(true);
    expect(coNoDeTra([phieu("1", 10, [{ n: "a", t: 10, tra: 12 }])])).toBe(false);
    // Phiếu 2 còn 5 nhưng nơi đó đang trả dư 5 ở phiếu 1.
    expect(coNoDeTra([phieu("1", 10, [{ n: "a", t: 10, tra: 15 }]), phieu("2", 5, [{ n: "a", t: 5 }])])).toBe(false);
    expect(coNoDeTra([phieu("1", 10, [])])).toBe(true);
  });

  it("nơi có phiếu trả dư: sau khi trả tính theo số ròng, không theo phần dư của riêng lượt trả", () => {
    const ps = [phieu("1", 10, [{ n: "a", t: 10, tra: 15 }]), phieu("2", 10, [{ n: "a", t: 10 }])];
    const kq = phanBoTraTien(ps, "a", 8)!;
    expect([conNoSauTra(5, kq, 8), kq.traDu]).toEqual([-3, 3]);
    expect(phanBoTraTien(ps, "a", 5)!.traDu).toBe(0);
  });
});

describe("trần dòng tiền không ghi tên nơi", () => {
  it("bỏ phần của chính dòng cũ trước khi tính; đổi hoàn ↔ trả không lách được; dòng cũ vẫn giữ / giảm được", () => {
    // Đang có một dòng hoàn 5: nó làm phần chưa rõ phồng 5 và ăn hết số trả chưa ghi tên.
    const coHoan = { chuaTach: 5, traChuaTen: 0 };
    expect(tranKhongGhiTen("SUPPLIER_PAY", coHoan, { kind: "SUPPLIER_REFUND", amount: 5 })).toBe(0);
    expect(tranKhongGhiTen("SUPPLIER_REFUND", coHoan, { kind: "SUPPLIER_REFUND", amount: 5 })).toBe(5);
    expect(tranKhongGhiTen("SUPPLIER_REFUND", { chuaTach: 0, traChuaTen: 8 }, { kind: "SUPPLIER_PAY", amount: 8 })).toBe(0);
    expect(tranKhongGhiTen("SUPPLIER_PAY", { chuaTach: 2, traChuaTen: 8 }, { kind: "SUPPLIER_PAY", amount: 8 })).toBe(10);
    // Phiếu chia thừa: dòng cũ 8 vẫn sửa được mô tả, không tăng được.
    expect(tranKhongGhiTen("SUPPLIER_PAY", { chuaTach: -3, traChuaTen: 8 }, { kind: "SUPPLIER_PAY", amount: 8 })).toBe(8);
    expect(tranKhongGhiTen("SUPPLIER_PAY", { chuaTach: -3, traChuaTen: 0 }, null)).toBe(0);
  });
});

describe("tổng còn nợ nhà cung cấp", () => {
  const tongCu = (ps: readonly PhieuDeChia[]) => ps.reduce((t, p) => t + Math.max(0, p.conNo), 0);

  it("trả dư chỉ bù cho nợ của CHÍNH nơi đó, qua mọi phiếu kể cả phiếu huỷ", () => {
    expect(tongConNoPhieu([phieu("1", 28, [{ n: "a", t: 28, tra: 30 }]), phieu("2", 10, [{ n: "a", t: 10 }])])).toBe(8);
    expect(tongConNoPhieu([phieu("1", 10, [{ n: "a", t: 6, tra: 10 }, { n: "b", t: 4 }])])).toBe(4);
    expect(tongConNoPhieu([phieu("1", 9, [{ n: "a", t: 9, tra: 6 }], { huy: true }), phieu("2", 10, [{ n: "a", t: 10 }])])).toBe(4);
  });

  it("phần chia thừa được trừ ra; tiền trả không ghi tên của phiếu huỷ hay phiếu trả quá không trừ vào phiếu khác", () => {
    expect(tongConNoPhieu([phieu("1", 14, [{ n: "a", t: 14, tra: 14 }, { n: "b", t: 14 }])])).toBe(0);
    expect(tongConNoPhieu([phieu("1", 25, [{ n: "a", t: 28 }]), phieu("2", 5, [])])).toBe(30);
    expect(tongConNoPhieu([phieu("1", 9, [{ n: "a", t: 4 }], { huy: true, traChuaTach: 5 }), phieu("2", 10, [])])).toBe(10);
    expect(tongConNoPhieu([phieu("1", 10, [{ n: "a", t: 8 }], { traChuaTach: 20 }), phieu("2", 20, [])])).toBe(20);
    expect(tongConNoPhieu([phieu("1", 5, [], { traChuaTach: 8 }), phieu("2", 10, [])])).toBe(10);
  });

  it("ngẫu nhiên: bằng công thức theo phiếu khi chưa chia, và khi đã chia mà không nơi nào trả dư; chia phiếu không đổi tổng", () => {
    let hat = 77;
    const rnd = (n: number) => ((hat = (hat * 1103515245 + 12345) % 2147483648), (hat >> 8) % n);
    let coThua = 0;
    for (let v = 0; v < 5000; v++) {
      const goc = Array.from({ length: 1 + rnd(5) }, (_, i) => ({ id: String(i), tong: 1 + rnd(60), huy: rnd(6) === 0, khongTen: rnd(3) ? 0 : rnd(80) }));
      const chuaChia = goc.map((g) => phieu(g.id, g.tong, [], { huy: g.huy, traChuaTach: g.khongTen }));
      expect(tongConNoPhieu(chuaChia)).toBe(tongCu(chuaChia));

      // Chia đúng phần còn chia được ⇒ tổng y nguyên.
      const daChia = goc.map((g, i) => {
        let con = Math.max(0, chuaChia[i].conNo);
        const dong = ["a", "b", "c"].flatMap((n) => {
          const t = rnd(2) ? rnd(con + 1) : 0;
          con -= t;
          return t > 0 ? [{ n, t }] : [];
        });
        return phieu(g.id, g.tong, dong, { huy: g.huy, traChuaTach: g.khongTen });
      });
      expect(tongConNoPhieu(daChia)).toBe(tongConNoPhieu(chuaChia));

      // Chia bất kỳ (kể cả thừa), không nơi nào trả dư, phiếu huỷ không có tiền ghi tên.
      const batKy = goc.map((g) =>
        phieu(
          g.id,
          g.tong,
          ["a", "b", "c"].filter(() => rnd(2)).map((n) => {
            const t = rnd(40);
            return { n, t, tra: g.huy ? 0 : rnd(t + 1) };
          }),
          { huy: g.huy, traChuaTach: g.khongTen },
        ),
      );
      if (phieuChiaThua(batKy).length > 0) coThua += 1;
      expect(tongConNoPhieu(batKy)).toBe(tongCu(batKy));
    }
    expect(coThua).toBeGreaterThan(1000);
  });

  it("ngẫu nhiên: không phiếu nào trả quá tổng bằng tiền không ghi tên ⇒ tổng = các dòng đang nợ + nợ cũ − chia thừa", () => {
    let hat = 5;
    const rnd = (n: number) => ((hat = (hat * 1103515245 + 12345) % 2147483648), (hat >> 8) % n);
    for (let v = 0; v < 3000; v++) {
      const ps = Array.from({ length: 1 + rnd(4) }, (_, i) =>
        phieu(String(i), 40 + rnd(60), ["a", "b", "c"].map((n) => ({ n, t: 1 + rnd(40), tra: rnd(2) ? rnd(50) : 0 })), { huy: rnd(6) === 0 }),
      );
      const dong = gomTheoNoi(ps, ["a", "b", "c"].map((id) => ({ id, ten: id, moTa: "" })));
      const tru = ps.filter((p) => !p.daHuy).reduce((t, p) => t + Math.max(0, -p.chuaTach), 0);
      const canTru = ps.filter((p) => !p.daHuy).every((p) => -p.chuaTach <= p.dong.reduce((t, d) => t + Math.max(0, d.conNo), 0));
      if (!canTru) continue;
      expect(tongConNoPhieu(ps)).toBe(Math.max(0, dong.reduce((t, n) => t + Math.max(0, n.conNo), 0) + tongGiaoDuoc(ps) - tru));
    }
  });
});
