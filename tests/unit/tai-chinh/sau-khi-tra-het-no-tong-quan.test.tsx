// @vitest-environment jsdom
/**
 * "Sau khi trả hết nợ" = quỹ − nợ thẻ(>0) − còn nợ phiếu(>0) − dư nợ THẤU CHI đang mở(>0); vay kỳ hạn/BULLET KHÔNG
 * trừ (dòng tham khảo — chủ shop chốt 23/10). Phép tính thuần + cách thẻ Tổng quan hiện nó (thay thẻ Quỹ cũ của tab
 * Dòng tiền). Câu ads TikTok "trả qua thẻ" sau mốc nằm ở khối Quỹ (test `canh-bao-khoi-quy`), dòng tham khảo vay kỳ
 * hạn ở ô tóm tắt Vay & nợ (`tab-vay-no-theo-quyen`).
 */
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {}, prefetch: () => {} }),
  usePathname: () => "/tai-chinh",
  useSearchParams: () => new URLSearchParams(),
}));

import { TheNoTongQuan, TheSauTraNoTongQuan } from "@/components/tai-chinh/tong-quan/the-tien-that-tong-quan";
import { tinhSauKhiTraHetNo } from "@/lib/no-phai-tra/sau-khi-tra-het-no";

afterEach(cleanup);

/** Khoản vay dạng `KhoanVayRow` rút gọn — `duNo` là số đã tính sẵn (`duNoTai`). */
const vay = (kind: string, duNo: number, closedAt: Date | null = null) => ({ kind, duNo, closedAt });

/** Phiếu chưa chia cho nơi nào. */
const no = (conNo: number) => ({ conNo, daHuy: false, dong: [], chuaTach: conNo });

describe("tinhSauKhiTraHetNo", () => {
  it("quỹ − nợ thẻ (>0) − còn nợ phiếu (>0); số âm (trả thừa / thu hồi / dư nợ âm) không cộng ngược", () => {
    const t = tinhSauKhiTraHetNo(
      10_000_000,
      [{ duNo: 3_000_000 }, { duNo: -500_000 }, { duNo: null }],
      [no(2_000_000), no(-700_000)],
      [],
    );
    expect(t).toEqual({
      quyHomNay: 10_000_000,
      noThe: 3_000_000,
      noPhieu: 2_000_000,
      noThauChi: 0,
      vayKyHan: 0,
      conLai: 5_000_000,
    });
  });

  it("phiếu đã chia: trả dư của một nơi trừ vào nợ của chính nơi đó ở phiếu khác, không trừ sang nơi khác", () => {
    const phan = (nhaCungCapId: string, soTien: number, daTra = 0) => ({ nhaCungCapId, soTien, daTra, daHoan: 0, conNo: soTien - daTra });
    const phieu = [
      { conNo: -2_000_000, daHuy: false, chuaTach: 0, dong: [phan("a", 10_000_000, 12_000_000)] },
      { conNo: 13_000_000, daHuy: false, chuaTach: 0, dong: [phan("a", 10_000_000), phan("b", 3_000_000)] },
    ];
    expect(tinhSauKhiTraHetNo(20_000_000, [], phieu, [])).toMatchObject({ noPhieu: 11_000_000, conLai: 9_000_000 });
    expect(tinhSauKhiTraHetNo(20_000_000, [], phieu.slice(0, 1), [])).toMatchObject({ noPhieu: 0, conLai: 20_000_000 });
  });

  it("nợ nhiều hơn quỹ ⇒ âm (không kẹp về 0)", () => {
    expect(tinhSauKhiTraHetNo(1_000_000, [{ duNo: 4_000_000 }], [], []).conLai).toBe(-3_000_000);
  });

  it("thấu chi đang mở: dư nợ dương TRỪ vào số còn lại; dư nợ âm / đã tất toán bỏ qua", () => {
    const t = tinhSauKhiTraHetNo(50_000_000, [{ duNo: 3_000_000 }], [no(2_000_000)], [
      vay("OVERDRAFT", 20_000_000),
      vay("OVERDRAFT", -1_000_000),
      vay("OVERDRAFT", 9_000_000, new Date(2026, 9, 1)),
    ]);
    expect(t.noThauChi).toBe(20_000_000);
    expect(t.conLai).toBe(25_000_000); // 50 − 3 − 2 − 20
  });

  it("vay kỳ hạn / trả gốc cuối kỳ: KHÔNG trừ, chỉ cộng vào dòng tham khảo (khoản đã tất toán bỏ)", () => {
    const t = tinhSauKhiTraHetNo(50_000_000, [], [], [
      vay("TERM", 100_000_000),
      vay("BULLET", 30_000_000),
      vay("TERM", 7_000_000, new Date(2026, 9, 1)),
    ]);
    expect(t.vayKyHan).toBe(130_000_000);
    expect(t.noThauChi).toBe(0);
    expect(t.conLai).toBe(50_000_000);
  });
});

describe("Thẻ Tổng quan — Nợ cần trả · Sau khi trả hết nợ", () => {
  it("ĐÃ bật: số còn lại dương + công thức; nợ tách thẻ · NCC · thấu chi", () => {
    const sau = tinhSauKhiTraHetNo(10_000_000, [{ duNo: 3_000_000 }], [no(2_000_000)], [vay("OVERDRAFT", 4_000_000)]);
    render(
      <>
        <TheNoTongQuan sauTraNo={sau} />
        <TheSauTraNoTongQuan sauTraNo={sau} />
      </>,
    );
    const con = screen.getByTestId("so-quy-sau-khi-tra-het-no");
    expect(con.textContent).toContain("1.000.000"); // 10 − 3 − 2 − 4
    expect(con.className).toContain("text-tq-loi-nhuan-chu");
    expect(screen.getByText("= quỹ hôm nay − nợ cần trả")).toBeTruthy();
    expect(screen.getByText("Thẻ 3.000.000 ₫ · NCC 2.000.000 ₫ · Thấu chi 4.000.000 ₫")).toBeTruthy();
  });

  it("nợ vượt quỹ ⇒ số còn lại tô đỏ (không kẹp về 0)", () => {
    const sau = tinhSauKhiTraHetNo(1_000_000, [{ duNo: 4_000_000 }], [], []);
    render(<TheSauTraNoTongQuan sauTraNo={sau} />);
    const con = screen.getByTestId("so-quy-sau-khi-tra-het-no");
    expect(con.className).toContain("text-tq-xau-chu");
    expect(con.textContent).toContain("3.000.000");
  });

  it("CHƯA bật ⇒ '—', không testid số còn lại", () => {
    render(<TheSauTraNoTongQuan sauTraNo={null} />);
    expect(screen.getByText("—")).toBeTruthy();
    expect(screen.queryByTestId("so-quy-sau-khi-tra-het-no")).toBeNull();
  });

  it("đọc nợ LỖI ⇒ cả hai thẻ nói 'Lỗi' kèm câu lỗi — không '—' (chưa bật), không số 0 (không nợ)", () => {
    render(
      <>
        <TheNoTongQuan sauTraNo="LOI" />
        <TheSauTraNoTongQuan sauTraNo="LOI" />
      </>,
    );
    expect(screen.getAllByText("Lỗi")).toHaveLength(2);
    expect(screen.getAllByTestId("the-no-tong-quan-loi")).toHaveLength(2);
    expect(screen.queryByText("—")).toBeNull();
    expect(screen.queryByTestId("so-quy-sau-khi-tra-het-no")).toBeNull();
    expect(document.body.textContent).not.toMatch(/0 ₫|0đ/);
  });
});
