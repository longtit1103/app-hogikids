import { describe, expect, it } from "vitest";

import { cauNhacPhieuNhap, trangThaiPhieuNhapChuaGhi } from "@/lib/nhap-hang/trang-thai-phieu-nhap";

/**
 * Dải nhắc việc phiếu nhập: hai loại việc, hai chiều lệch quỹ NGƯỢC nhau.
 *
 * Ca đã xảy ra thật trên prod: duyệt hết phiếu chờ ⇒ số về 0 ⇒ banner TẮT, trong khi phiếu
 * đã ghi sổ bị huỷ bên Pancake vẫn treo tiền khống. Test dưới khoá cả hai: banner phải
 * KÊU khi còn việc hậu kiểm, và câu chữ phải nói ĐÚNG việc.
 */
const MOC = new Date(2026, 8, 17, 3, 0).toISOString();
const BAY_GIO = new Date(2026, 8, 17, 9, 0);

describe("trangThaiPhieuNhapChuaGhi", () => {
  it("hết phiếu chờ nhưng còn việc hậu kiểm ⇒ VẪN kêu", () => {
    const t = trangThaiPhieuNhapChuaGhi("0", "1", MOC, false, BAY_GIO);

    expect(t).toMatchObject({ muc: "co-lech", soChoDuyet: 0, soViecHauKiem: 1 });
  });

  it("sạch cả hai ⇒ im", () => {
    expect(trangThaiPhieuNhapChuaGhi("0", "0", MOC, false, BAY_GIO).muc).toBe("khop");
  });

  it("ô hậu kiểm VẮNG (ngay sau deploy) hoặc rác ⇒ chua-kiem, KHÔNG coi là sạch", () => {
    expect(trangThaiPhieuNhapChuaGhi("0", undefined, MOC, false, BAY_GIO).muc).toBe("chua-kiem");
    expect(trangThaiPhieuNhapChuaGhi("0", "abc", MOC, false, BAY_GIO).muc).toBe("chua-kiem");
  });

  it("mốc quá 26 giờ ⇒ 'tre' thắng cả hai số (con số đang cầm đã cũ)", () => {
    const mocCu = new Date(2026, 8, 15, 3, 0).toISOString();

    expect(trangThaiPhieuNhapChuaGhi("3", "2", mocCu, false, BAY_GIO).muc).toBe("tre");
  });
});

describe("cauNhacPhieuNhap — chưa bật theo dõi nợ", () => {
  it("chỉ phiếu chờ ⇒ nói quỹ đang NHIỀU hơn thực tế", () => {
    const c = cauNhacPhieuNhap({ soChoDuyet: 3, soViecHauKiem: 0, ghiVaoSoNo: false });

    expect(c).toContain("3 phiếu nhập hàng bên Pancake chưa vào Sổ chi phí");
    expect(c).toContain("nhiều hơn thực tế");
  });

  it("chỉ việc hậu kiểm ⇒ KHÔNG được nói 'chưa vào Sổ chi phí' (chủ shop bấm vào không có gì để duyệt)", () => {
    const c = cauNhacPhieuNhap({ soChoDuyet: 0, soViecHauKiem: 1, ghiVaoSoNo: false });

    expect(c).toContain("1 phiếu nhập đã ghi sổ nay không khớp Pancake");
    expect(c).not.toContain("chưa vào Sổ chi phí");
  });

  it("có cả hai ⇒ nêu RIÊNG từng số, không khẳng định quỹ nhiều hay ít", () => {
    const c = cauNhacPhieuNhap({ soChoDuyet: 3, soViecHauKiem: 1, ghiVaoSoNo: false });

    expect(c).toContain("3 phiếu nhập chưa vào Sổ chi phí");
    expect(c).toContain("1 phiếu đã ghi nay không khớp");
    expect(c).toContain("quỹ đang lệch với thực tế");
    expect(c).not.toContain("nhiều hơn thực tế");
  });
});

describe("cauNhacPhieuNhap — đã bật theo dõi nợ (phiếu vào sổ nợ, KHÔNG đổi quỹ)", () => {
  const cau = (soChoDuyet: number, soViecHauKiem: number) =>
    cauNhacPhieuNhap({ soChoDuyet, soViecHauKiem, ghiVaoSoNo: true });

  it("nguyên văn từng trường hợp", () => {
    expect(cau(3, 0)).toBe(
      "3 phiếu nhập hàng bên Pancake chưa ghi vào sổ nợ — nợ nhà cung cấp đang ghi thiếu.",
    );
    expect(cau(0, 9)).toBe(
      "9 phiếu nhập trong sổ nợ cần kiểm lại (Pancake đã huỷ, đổi tổng, hoặc lệch phần đã trả trước) — " +
        "nợ nhà cung cấp đang giữ số cũ.",
    );
    expect(cau(3, 9)).toBe(
      "3 phiếu nhập chưa ghi vào sổ nợ và 9 phiếu trong sổ nợ cần kiểm lại — " +
        "nợ nhà cung cấp đang ghi thiếu và còn giữ số cũ.",
    );
  });

  it("không câu nào nhắc quỹ hay Sổ chi phí", () => {
    for (const c of [cau(3, 0), cau(0, 9), cau(3, 9)]) {
      expect(c).not.toMatch(/quỹ|sổ chi phí/i);
    }
  });
});
