import type { PhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import { describe, expect, it } from "vitest";

import {
  dongPhuGhiNhanh,
  goiYTraTheTuDuLieu,
  theHanTraSomNhat,
} from "@/lib/tai-chinh/dong-phu-ghi-nhanh";

import { duLieuGhiNhanhMau, phieuMau, theMau } from "./du-lieu-ghi-nhanh-mau";

describe("dongPhuGhiNhanh", () => {
  it("trả thẻ: cộng dư nợ các thẻ còn nợ", () => {
    expect(dongPhuGhiNhanh("tra-the", duLieuGhiNhanhMau())).toBe("Đang nợ 46.995.000 ₫ trên 2 thẻ");
  });

  it("trả thẻ: bỏ thẻ đã đóng và thẻ không nợ; hết nợ ⇒ câu riêng", () => {
    const du = duLieuGhiNhanhMau({
      theTruThe: [
        theMau("a", 1_000_000, null),
        theMau("b", 0, null),
        theMau("c", null, null),
        theMau("d", 9_000_000, null, { closedAt: new Date("2026-01-01") }),
      ],
    });
    expect(dongPhuGhiNhanh("tra-the", du)).toBe("Đang nợ 1.000.000 ₫ trên 1 thẻ");
    expect(dongPhuGhiNhanh("tra-the", duLieuGhiNhanhMau({ theTruThe: [theMau("b", 0, null)] }))).toBe("Chưa có dư nợ thẻ");
  });

  it("trả tiền hàng: chỉ phiếu còn nợ, bỏ phiếu huỷ", () => {
    const du = duLieuGhiNhanhMau({
      phieu: [phieuMau("a", 10_000_000), phieuMau("b", 14_800_000), phieuMau("c", -5_000_000, true), phieuMau("d", 0)],
    });
    expect(dongPhuGhiNhanh("tra-tien-hang", du)).toBe("Còn nợ 24.800.000 ₫ · 2 phiếu");
  });

  it("trả tiền hàng: phiếu đã chia tính ròng theo nơi", () => {
    const phan = (id: string, soTien: number, daTra: number): PhieuConNo => ({
      ...phieuMau(id, soTien - daTra),
      dong: [{ nhaCungCapId: "a", soTien, daTra, daHoan: 0, conNo: soTien - daTra }],
      chuaTach: 0,
    });
    const cau = (phieu: PhieuConNo[]) => dongPhuGhiNhanh("tra-tien-hang", duLieuGhiNhanhMau({ phieu }));
    expect(cau([phan("a", 10_000_000, 12_000_000), phan("b", 10_000_000, 0)])).toBe("Còn nợ 8.000.000 ₫ · 1 phiếu");
    expect(cau([phan("a", 10_000_000, 12_000_000), phan("b", 2_000_000, 0)])).toBe("Không có phiếu còn nợ");
  });

  it("chốt số dư: tháng trước chưa chốt ⇒ nhắc chốt tháng trước", () => {
    expect(dongPhuGhiNhanh("chot-so-du", duLieuGhiNhanhMau())).toBe("Tháng 11 chưa chốt");
  });

  it("chốt số dư: tháng trước đã chốt, tháng đang chạy CHƯA có bản chốt ⇒ không được báo 'đã chốt'", () => {
    // Ca có thật: T11 đã chốt ⇒ đích chuyển sang T12, T12 chưa có bản chốt.
    const du = duLieuGhiNhanhMau();
    du.chotThangTruoc = { ...du.chotThangTruoc!, thangNhan: "12/2026", chuaChot: false, chot: null };
    expect(dongPhuGhiNhanh("chot-so-du", du)).toBe("Tháng 12 — chốt khi hết tháng");
  });

  it("chốt số dư: tháng đang chạy đã có bản chốt ⇒ 'đã chốt — sửa số'", () => {
    const du = duLieuGhiNhanhMau();
    du.chotThangTruoc = {
      ...du.chotThangTruoc!,
      thangNhan: "12/2026",
      chuaChot: false,
      chot: { soDuBank: 76_540_320, tienMat: 0, note: "" },
    };
    expect(dongPhuGhiNhanh("chot-so-du", du)).toBe("Tháng 12 đã chốt — sửa số");
  });

  it("trường dữ liệu null (không quyền) ⇒ null", () => {
    expect(dongPhuGhiNhanh("tra-the", duLieuGhiNhanhMau({ theTruThe: null }))).toBeNull();
    expect(dongPhuGhiNhanh("tra-tien-hang", duLieuGhiNhanhMau({ phieu: null }))).toBeNull();
    expect(dongPhuGhiNhanh("chot-so-du", duLieuGhiNhanhMau({ chotThangTruoc: null }))).toBeNull();
  });

  it("ba mục còn lại có câu mô tả cố định", () => {
    const du = duLieuGhiNhanhMau();
    expect(dongPhuGhiNhanh("chi-phi", du)).toContain("Ship");
    expect(dongPhuGhiNhanh("tien-vao", du)).toContain("Góp vốn");
    expect(dongPhuGhiNhanh("tien-ra", du)).toContain("Rút vốn");
  });
});

describe("theHanTraSomNhat", () => {
  it("chọn thẻ mở có hạn trả sớm nhất; thẻ chưa có hạn xếp sau, thẻ đóng bị bỏ", () => {
    const du = duLieuGhiNhanhMau();
    expect(theHanTraSomNhat(du)).toBe("tcb");
    const du2 = duLieuGhiNhanhMau({
      theTruThe: [
        theMau("khong-han", 1, null),
        theMau("dong", 1, new Date("2026-12-01T00:00:00+07:00"), { closedAt: new Date("2026-06-01") }),
        theMau("co-han", 1, new Date("2026-12-30T00:00:00+07:00")),
      ],
    });
    expect(theHanTraSomNhat(du2)).toBe("co-han");
  });

  it("thẻ kỳ gần nhất đã trả đủ nhường cho thẻ còn phải trả dù hạn sớm hơn", () => {
    const du = duLieuGhiNhanhMau({
      theTruThe: [
        theMau("da-tra-du", 14_600_000, new Date("2026-12-05T00:00:00+07:00"), {
          phaiTra: { nghiaVuKy: 0, phanTruoc: null, phanMoi: null },
        }),
        theMau("con-no", 32_395_000, new Date("2026-12-20T00:00:00+07:00")),
      ],
    });
    expect(theHanTraSomNhat(du)).toBe("con-no");
  });

  it("thiếu quyền đọc thẻ ⇒ thẻ mở đầu tiên trong danh sách chọn của form dòng tiền", () => {
    expect(theHanTraSomNhat(duLieuGhiNhanhMau({ theTruThe: null }))).toBe("mb");
    expect(theHanTraSomNhat(duLieuGhiNhanhMau({ theTruThe: null, noPhaiTra: null }))).toBeUndefined();
  });
});

describe("goiYTraTheTuDuLieu", () => {
  it("dư nợ + số phải trả kỳ từng thẻ mở; thiếu quyền ⇒ rỗng", () => {
    expect(goiYTraTheTuDuLieu(duLieuGhiNhanhMau())).toEqual([
      { id: "mb", duNo: 14_600_000, phaiTraKy: 7_300_000 },
      { id: "tcb", duNo: 32_395_000, phaiTraKy: 16_197_500 },
    ]);
    expect(goiYTraTheTuDuLieu(duLieuGhiNhanhMau({ theTruThe: null }))).toEqual([]);
  });
});
