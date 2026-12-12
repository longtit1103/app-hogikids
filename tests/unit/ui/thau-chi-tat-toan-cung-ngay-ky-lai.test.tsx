// @vitest-environment jsdom
/**
 * Hộp "Tất toán" thấu chi — ranh giới ngày tất toán so với con dấu kỳ lãi đã duyệt (`lastDueHandled`):
 * TRƯỚC con dấu ⇒ nút mờ; ĐÚNG ngày con dấu ⇒ được tất toán, lãi đề xuất 0 nhưng KHÔNG khoá (hộp không
 * biết kỳ đó có dòng lãi hay đã "không thu" — server tra rồi quyết); SAU con dấu ⇒ lãi đề xuất như cũ.
 *
 * Khoản mẫu: rút 100tr 05/09/2026, 12%/năm, trả bớt 40tr 20/09, đã duyệt kỳ lãi 10/10 (con dấu).
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hanhDong = vi.hoisted(() => ({ tatToanThauChi: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }),
}));
vi.mock("sonner", () => ({ toast: { success: () => {}, error: () => {}, info: () => {} } }));
vi.mock("@/lib/actions/tat-toan-thau-chi", () => ({ tatToanThauChi: hanhDong.tatToanThauChi }));

import { ThauChiTatToanDialog } from "@/components/finance/thau-chi-tat-toan-dialog";
import type { KhoanVayRow } from "@/lib/so-quy/khoan-vay-queries";

const vn = (s: string) => new Date(`${s}T00:00:00+07:00`);

const thauChi = {
  id: "tc1",
  name: "Thấu chi A",
  lender: "MB",
  kind: "OVERDRAFT",
  duNoMoSo: 0,
  giaiNgan: 100_000_000,
  giaiNganNgay: vn("2026-09-05"),
  startDate: vn("2026-09-05"),
  firstDueDate: vn("2026-10-10"),
  termMonths: null,
  annualRateBp: 1200,
  note: "",
  laiCoDinhMoiKy: null,
  tienGuiBatBuocMoiKy: 0,
  laiNhapGoc: false,
  lastDueHandled: vn("2026-10-10"),
  coTraGoc: true,
  closedAt: null,
  traGoc: [{ ngay: vn("2026-09-20"), soTien: 40_000_000 }],
  nhapGoc: [],
  duNo: 60_000_000,
  laiTamTinh: null,
  kyCho: null,
  tienGuiDangGiu: 0,
  coDongTienGui: false,
  ngayTatToanSomNhat: vn("2026-09-05"),
} as unknown as KhoanVayRow;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-01T09:00:00+07:00"));
  hanhDong.tatToanThauChi.mockReset().mockResolvedValue({ ok: true, data: { lai: 0, goc: 60_000_000 } });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function moHop(loan: KhoanVayRow = thauChi) {
  const ve = render(<ThauChiTatToanDialog loan={loan} open onOpenChange={() => {}} />);
  const oNgay = document.body.querySelector<HTMLInputElement>('input[type="date"]');
  if (oNgay === null) throw new Error("Không thấy ô Ngày tất toán");
  const doiNgay = (v: string) => fireEvent.change(oNgay, { target: { value: v } });
  const nut = () => screen.getByRole("button", { name: /tất toán/ });
  const oLai = () => screen.getByRole("textbox", { name: "Lãi" }) as HTMLInputElement;
  /** Trang tự làm mới (`router.refresh()`) đổ prop khoản vay MỚI vào hộp đang mở. */
  const doiProp = (moi: KhoanVayRow) =>
    ve.rerender(<ThauChiTatToanDialog loan={moi} open onOpenChange={() => {}} />);
  return { oNgay, doiNgay, nut, oLai, doiProp };
}

type Payload = { ngayTatToan: Date; lai: number; conDauDaThay: Date | null };
async function bamVaDocPayload(nut: () => HTMLElement): Promise<Payload> {
  fireEvent.click(nut());
  await waitFor(() => expect(hanhDong.tatToanThauChi).toHaveBeenCalledTimes(1));
  return (hanhDong.tatToanThauChi.mock.calls[0] as [Payload])[0];
}

/** Cùng khoản nhưng ảnh chụp TRƯỚC lượt duyệt kỳ 10/10 (con dấu còn null). */
const truocDuyetKy = { ...thauChi, lastDueHandled: null } as unknown as KhoanVayRow;

describe("hộp Tất toán thấu chi — ngày so với con dấu kỳ lãi đã duyệt", () => {
  it("ô ngày cho chọn TỪ đúng ngày con dấu (min = 10/10)", () => {
    const { oNgay } = moHop();
    expect(oNgay.min).toBe("2026-10-10");
  });

  it("ĐÚNG ngày con dấu: lãi đề xuất 0 nhưng KHÔNG khoá (server quyết), câu nhắc trung tính, nút bật", async () => {
    const { doiNgay, nut, oLai } = moHop();
    doiNgay("2026-10-10");

    expect(oLai().value).toBe(""); // `formatAmountInput(0)` = ô trống
    expect(oLai().disabled).toBe(false);
    expect(screen.getByText(/đã duyệt — lãi đoạn cuối mặc định 0; chỉ nhập nếu ngân hàng thu thêm/)).toBeTruthy();
    expect(screen.queryByText(/đã thu tới ngày này/)).toBeNull();
    expect(screen.getByText("60.000.000 ₫")).toBeTruthy();
    expect(nut()).toHaveProperty("disabled", false);

    const input = await bamVaDocPayload(nut);
    expect(input.lai).toBe(0);
    expect(input.ngayTatToan.getTime()).toBe(vn("2026-10-10").getTime());
    expect(input.conDauDaThay?.getTime()).toBe(vn("2026-10-10").getTime());
  });

  it("ĐÚNG ngày con dấu, chủ shop nhập lãi ngân hàng thu thêm → nút vẫn bật, gửi đúng số (server là cổng)", async () => {
    const { doiNgay, nut, oLai } = moHop();
    doiNgay("2026-10-10");
    fireEvent.change(oLai(), { target: { value: "500000" } });
    expect(nut()).toHaveProperty("disabled", false);
    expect((await bamVaDocPayload(nut)).lai).toBe(500_000);
  });

  it("TRƯỚC con dấu: nút mờ + nhắc chọn từ ngày con dấu", () => {
    const { doiNgay, nut } = moHop();
    doiNgay("2026-10-09");
    expect(nut()).toHaveProperty("disabled", true);
    expect(screen.getByText(/đã duyệt — chọn từ ngày đó trở đi/)).toBeTruthy();
  });

  it("SAU con dấu: lãi đề xuất 295.890 (15 ngày × 60tr), ô Lãi sửa được", () => {
    const { doiNgay, nut, oLai } = moHop();
    doiNgay("2026-10-25");
    expect(oLai().value).toBe("295.890");
    expect(oLai().disabled).toBe(false);
    expect(nut()).toHaveProperty("disabled", false);
  });
});

/**
 * Lãi gửi đi và con dấu gửi đi phải là CÙNG MỘT ảnh chụp: hộp mở khi con dấu còn null, rồi trang làm mới
 * sau lượt duyệt kỳ 10/10 đổ prop mới vào. Nếu lãi giữ số tính từ ngày rút (gồm cả đoạn kỳ vừa ghi) mà con
 * dấu gửi lại là bản MỚI, server so khớp và nhận ⇒ Lãi/Lỗ thừa đúng lãi kỳ đó.
 */
describe("hộp Tất toán thấu chi — con dấu đổi khi hộp đang mở", () => {
  it("25/10: con dấu null → 10/10 ⇒ lãi tính lại 1.183.562 → 295.890, payload lãi + con dấu khớp nhau", async () => {
    const { doiNgay, nut, oLai, doiProp } = moHop(truocDuyetKy);
    doiNgay("2026-10-25");
    // 15 ngày × 100tr + 35 ngày × 60tr = 3,6e9 ⇒ × 1200 / 3,65e6 = 1.183.561,64.
    expect(oLai().value).toBe("1.183.562");

    doiProp(thauChi);
    expect(oLai().value).toBe("295.890");

    const input = await bamVaDocPayload(nut);
    expect(input.lai).toBe(295_890);
    expect(input.conDauDaThay?.getTime()).toBe(vn("2026-10-10").getTime());
    expect(input.ngayTatToan.getTime()).toBe(vn("2026-10-25").getTime());
  });

  it("10/10: con dấu null → 10/10 ⇒ lãi về 0, nút bấm được, payload lãi 0 + con dấu 10/10", async () => {
    const { doiNgay, nut, oLai, doiProp } = moHop(truocDuyetKy);
    doiNgay("2026-10-10");
    expect(oLai().value).toBe("887.671"); // 15 ngày × 100tr + 20 ngày × 60tr

    doiProp(thauChi);
    expect(oLai().value).toBe("");
    expect(nut()).toHaveProperty("disabled", false);

    const input = await bamVaDocPayload(nut);
    expect(input.lai).toBe(0);
    expect(input.conDauDaThay?.getTime()).toBe(vn("2026-10-10").getTime());
  });
});

/**
 * Mọi đầu vào của đề xuất (con dấu, các lần trả gốc, lãi nhập gốc, giải ngân, lãi suất…) đổi khi hộp đang
 * mở thì lãi + gốc phải tính lại — server không có ảnh chụp `traGoc` để bắt lãi cũ. Nhưng prop mang GIÁ
 * TRỊ y hệt (mảng mới mỗi lần trang làm mới) thì KHÔNG được đè số chủ shop đã sửa tay theo giấy báo.
 */
describe("hộp Tất toán thấu chi — đầu vào lịch đổi khi hộp đang mở", () => {
  /** Trang làm mới sau khi ghi trả bớt thêm 40tr ngày 20/10 ⇒ dư nợ còn 20tr. */
  const sauTraBot2010 = {
    ...thauChi,
    traGoc: [
      { ngay: vn("2026-09-20"), soTien: 40_000_000 },
      { ngay: vn("2026-10-20"), soTien: 40_000_000 },
    ],
    duNo: 20_000_000,
  } as unknown as KhoanVayRow;

  it("thêm lần trả gốc 20/10 ⇒ lãi 25/10 tính lại 295.890 → 230.137, gốc 60tr → 20tr, payload đúng số mới", async () => {
    const { doiNgay, nut, oLai, doiProp } = moHop();
    doiNgay("2026-10-25");
    expect(oLai().value).toBe("295.890");
    expect(screen.getByText("60.000.000 ₫")).toBeTruthy();

    doiProp(sauTraBot2010);
    // 10 ngày × 60tr + 5 ngày × 20tr = 7e8 ⇒ × 1200 / 3,65e6 = 230.136,99.
    expect(oLai().value).toBe("230.137");
    expect(screen.getByText("20.000.000 ₫")).toBeTruthy();

    const input = await bamVaDocPayload(nut);
    expect(input.lai).toBe(230_137);
    expect(input.conDauDaThay?.getTime()).toBe(vn("2026-10-10").getTime());
  });

  it("prop GIÁ TRỊ y hệt (mảng mới) sau khi sửa tay ô Lãi ⇒ giữ số sửa tay", async () => {
    const { doiNgay, nut, oLai, doiProp } = moHop();
    doiNgay("2026-10-25");
    fireEvent.change(oLai(), { target: { value: "300000" } });

    doiProp({
      ...thauChi,
      traGoc: thauChi.traGoc.map((t) => ({ ...t, ngay: new Date(t.ngay) })),
      nhapGoc: [],
      lastDueHandled: new Date(thauChi.lastDueHandled as Date),
    } as unknown as KhoanVayRow);
    expect(oLai().value).toBe("300.000");
    expect((await bamVaDocPayload(nut)).lai).toBe(300_000);
  });

  it("sửa tay ô Lãi rồi con dấu đổi ⇒ lãi tính lại theo con dấu mới, payload mang con dấu CỦA lượt tính đó", async () => {
    const { doiNgay, nut, oLai, doiProp } = moHop(truocDuyetKy);
    doiNgay("2026-10-25");
    fireEvent.change(oLai(), { target: { value: "1200000" } });

    doiProp(thauChi);
    expect(oLai().value).toBe("295.890");
    const input = await bamVaDocPayload(nut);
    expect(input.lai).toBe(295_890);
    expect(input.conDauDaThay?.getTime()).toBe(vn("2026-10-10").getTime());
  });
});
