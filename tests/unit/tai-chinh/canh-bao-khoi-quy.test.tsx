// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/finance/shopee-import-button", () => ({
  ShopeeImportButton: ({ nhan }: { nhan?: string }) => <button type="button">{nhan ?? "Import file ví Shopee"}</button>,
}));
vi.mock("@/components/finance/so-du-chot-thang-card", () => ({
  SoDuChotThangCard: ({ choPhepSua }: { choPhepSua: boolean }) => (
    <div data-testid="the-chot-thang">{choPhepSua ? "sua-duoc" : "chi-xem"}</div>
  ),
}));

import { NguCanhGhiNhanh } from "@/components/tai-chinh/ghi-nhanh-ngu-canh";
import { KhoiQuy, type KhoiQuyProps } from "@/components/tai-chinh/tien-quy/khoi-quy";
import { formatVnd } from "@/lib/format";
import type { CanhBaoQuy, SoQuyThangDayDu } from "@/lib/so-quy/so-quy-queries";

afterEach(cleanup);

const CANH_BAO_SACH: CanhBaoQuy = {
  tiktokPaidThieuNgay: 0,
  shopeeViTuNgay: null,
  shopeeViToiNgay: null,
  shopeeThieuTruocD0: false,
  shopeeChuaPhanLoai: 0,
  dinhKyChuaGhi: { soKhoan: 0, thang: [], khoang: null } as CanhBaoQuy["dinhKyChuaGhi"],
  adsViVuotSo: false,
};

function soQuy(over: Partial<SoQuyThangDayDu> = {}): SoQuyThangDayDu {
  return {
    d0: new Date("2026-01-01T00:00:00+07:00"),
    dauKy: 162_300_000,
    thu: 40_000_000,
    chi: 20_000_000,
    thuToiHomNay: 40_000_000,
    chiToiHomNay: 20_000_000,
    cuoiKy: 182_300_000,
    quyHomNay: 170_000_000,
    truocMoSo: false,
    adsTiktok: { soChiPhi: 0, sanTruVi: 0 },
    canhBao: CANH_BAO_SACH,
    ...over,
  };
}

function quyProps(over: Partial<NonNullable<KhoiQuyProps["quy"]>> = {}): KhoiQuyProps["quy"] {
  return {
    soQuy: soQuy(),
    so: { trangThai: "CHUA_MO_SO" },
    soKhoanVayCoKyCho: 0,
    tongDangGui: { tong: 0, daoHanGanNhat: null, gocDaoHanGanNhat: 0, laiDaoHanGanNhat: 0 } as never, // chỉ đọc 4 trường này
    duNoThauChi: 0,
    lich: Promise.resolve({ trangThai: "LOI" } as const),
    ...over,
  };
}

function dung(over: Partial<KhoiQuyProps> = {}, moForm = vi.fn(), duocMo: (loai: string) => boolean = () => true) {
  const props: KhoiQuyProps = {
    quy: quyProps(),
    chot: null,
    viTiktok: null,
    laThangHienTai: true,
    quyen: { suaDongTien: true },
    adsTiktokQuaThe: false,
    tienGuiBatBuoc: null,
    ...over,
  };
  render(
    <NguCanhGhiNhanh.Provider value={{ moForm, duocMo }}>
      <KhoiQuy {...props} />
    </NguCanhGhiNhanh.Provider>,
  );
  return moForm;
}

function chotGiaLap(over: Record<string, unknown>): KhoiQuyProps["chot"] {
  // Chỉ các trường khối Quỹ đọc; phần còn lại do thẻ chốt (đã thay bằng bản giả) tự dùng.
  return {
    doiChieu: {
      thang: new Date("2026-12-01T00:00:00+07:00"),
      khaDung: "ok",
      chot: null,
      cuoiKy: 0,
      quyHomNay: 0,
      cauTruc: { duNoThauChi: 0, tienDangGui: 0 },
      soChot: null,
      chenhLech: null,
      thangTruocChuaChot: null,
      ...over,
    },
    nguCanhChot: { sauBatNoPhaiTra: false, coHoSoViAds: false },
  } as unknown as KhoiQuyProps["chot"];
}

describe("KhoiQuy — cảnh báo dữ liệu của quỹ", () => {
  it("mỗi cảnh báo dữ liệu đều còn hiện, khoản vay có kỳ chờ trỏ về tab Vay & nợ", () => {
    dung({
      quy: quyProps({
        soKhoanVayCoKyCho: 2,
        soQuy: soQuy({
          canhBao: {
            tiktokPaidThieuNgay: 3,
            shopeeViTuNgay: new Date("2026-03-01T00:00:00+07:00"),
            shopeeViToiNgay: new Date("2026-01-05T00:00:00+07:00"),
            shopeeThieuTruocD0: true,
            shopeeChuaPhanLoai: 4,
            dinhKyChuaGhi: { soKhoan: 2, thang: ["11/2026"], khoang: null } as CanhBaoQuy["dinhKyChuaGhi"],
            adsViVuotSo: true,
          },
        }),
      }),
    });
    expect(screen.getByText(/3 lệnh TikTok đã trả nhưng thiếu ngày/)).toBeTruthy();
    expect(screen.getByText(/ví Shopee chỉ có dữ liệu từ 01\/03/)).toBeTruthy();
    expect(screen.getByText(/ví Shopee mới nhập tới 05\/01/)).toBeTruthy();
    expect(screen.getByText(/4 giao dịch Shopee chưa phân loại/)).toBeTruthy();
    expect(screen.getByText(/2 khoản chi định kỳ chưa ghi/)).toBeTruthy();
    expect(screen.getByText(/sàn trừ ví ads TikTok nhiều hơn/)).toBeTruthy();
    const lienKetVay = screen.getAllByRole("link").find((a) => a.getAttribute("href")?.includes("vay-no"));
    expect(lienKetVay?.getAttribute("href")).toBe("/tai-chinh?tab=vay-no#khoan-vay");
  });

  it("không có cảnh báo nào thì không vẽ hộp vàng", () => {
    dung();
    expect(screen.queryByText(/lệnh TikTok đã trả/)).toBeNull();
  });
});

describe("KhoiQuy — trạng thái và các chip", () => {
  it("chưa mở sổ: mời nhập quỹ, nút mở form góp vốn", () => {
    const moForm = dung({ quy: quyProps({ soQuy: soQuy({ d0: null }) }) });
    fireEvent.click(screen.getByRole("button", { name: "+ Nhập quỹ" }));
    expect(moForm).toHaveBeenCalledWith({ loai: "tien", chieu: "VAO", kind: "CAPITAL_IN" });
  });

  it("chưa mở sổ mà người xem không mở được form ghi tiền ⇒ không nút, không mời bấm", () => {
    dung({ quy: quyProps({ soQuy: soQuy({ d0: null }) }) }, vi.fn(), () => false);
    expect(screen.getByText(/Chưa mở sổ quỹ/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "+ Nhập quỹ" })).toBeNull();
  });

  it("tháng hiện tại: 'Quỹ hôm nay'; tháng cũ: 'Quỹ cuối tháng 11'", () => {
    dung();
    expect(screen.getByText("Quỹ hôm nay")).toBeTruthy();
    cleanup();
    dung({
      laThangHienTai: false,
      quy: quyProps({
        so: {
          trangThai: "CO_SO",
          d0: new Date("2026-01-01T00:00:00+07:00"),
          tu: new Date("2026-11-01T00:00:00+07:00"),
          den: new Date("2026-11-30T23:59:59+07:00"),
          dauKy: 0,
          cuoiKy: 0,
          tongThu: 0,
          tongChi: 0,
          dong: [],
          lechDoiChieu: null,
          the: soQuy(),
        } as never, // chỉ đọc `den` để lấy số tháng
      }),
    });
    expect(screen.getByText("Quỹ cuối tháng 11")).toBeTruthy();
  });

  it("chip tiết kiệm + tiền gửi + ví TikTok + thấu chi", () => {
    dung({
      quy: quyProps({
        tongDangGui: { tong: 50_000_000, daoHanGanNhat: null, gocDaoHanGanNhat: 0, laiDaoHanGanNhat: 0 } as never,
        duNoThauChi: 90_000_000,
      }),
      tienGuiBatBuoc: 20_000_000,
      viTiktok: { viHienTai: 7_000_000 } as never,
    });
    expect(screen.getByTestId("quy-chip-tiet-kiem").textContent).toContain("50.000.000");
    expect(screen.getByTestId("quy-chip-tien-gui").textContent).toContain("20.000.000");
    expect(screen.getByTestId("quy-chip-vi-tiktok").textContent).toContain("7.000.000");
    expect(screen.getByTestId("quy-chip-thau-chi").textContent).toContain("90.000.000");
  });

  it("câu ads TikTok trả qua thẻ chỉ có khi ads gắn thẻ", () => {
    const coAds = quyProps({ soQuy: soQuy({ adsTiktok: { soChiPhi: 10_000_000, sanTruVi: 4_000_000 } }) });
    dung({ quy: coAds, adsTiktokQuaThe: true });
    expect(screen.getByTestId("so-quy-ghi-chu-ads-tiktok")).toBeTruthy();
    cleanup();
    dung({ quy: coAds, adsTiktokQuaThe: false });
    expect(screen.queryByTestId("so-quy-ghi-chu-ads-tiktok")).toBeNull();
    expect(screen.getByText(/trả thẻ ≈ 6\.000\.000/)).toBeTruthy();
  });
});

describe("KhoiQuy — chốt số dư", () => {
  it("đã có bản chốt thì thẻ chốt hiện, sửa được theo quyền dòng tiền", () => {
    dung({ chot: chotGiaLap({ chot: { id: "c1" } }) });
    expect(screen.getByTestId("the-chot-thang").textContent).toBe("sua-duoc");
    expect(screen.queryByTestId("dai-chua-chot-thang-truoc")).toBeNull();
  });

  it("tháng trước chưa chốt (kỳ này chưa có thẻ): dải cam mở form chốt số dư", () => {
    const moForm = dung({
      chot: chotGiaLap({ khaDung: "khong", thangTruocChuaChot: new Date("2026-11-01T00:00:00+07:00") }),
    });
    expect(screen.getByTestId("dai-chua-chot-thang-truoc").textContent).toContain("Chưa chốt số dư tháng 11");
    fireEvent.click(screen.getByRole("button", { name: "Chốt số dư" }));
    expect(moForm).toHaveBeenCalledWith({ loai: "chot-so-du" });
  });
});

/**
 * Chip sổ tiết kiệm SINH LÃI (thay câu chú thích thẻ Quỹ cũ): gửi 200tr xong quỹ tụt đúng 200tr mà không một chữ giải
 * thích thì chủ shop đọc thành khoản lỗ. Chữ phải KHÁC HẲN tiền gửi BẮT BUỘC theo khoản vay — hai loại nằm cạnh nhau.
 */
describe("KhoiQuy — chip tiết kiệm sinh lãi", () => {
  const SO = { tong: 200_000_000, daoHanGanNhat: new Date("2027-03-15T00:00:00+07:00"), gocDaoHanGanNhat: 200_000_000, laiDaoHanGanNhat: 5_200_000 };

  it("không sổ nào đang gửi ⇒ không chip", () => {
    dung({ quy: quyProps() });
    expect(screen.queryByTestId("quy-chip-tiet-kiem")).toBeNull();
  });

  it("có sổ ⇒ Σ đang gửi · đáo hạn dd/MM · gốc nhận lại · lãi dự kiến; không nhắc khoản vay", () => {
    dung({ quy: quyProps({ tongDangGui: SO as never }) });
    const chip = screen.getByTestId("quy-chip-tiet-kiem").textContent ?? "";
    expect(chip).toContain("Đang gửi tiết kiệm 200.000.000");
    expect(chip).toContain("đáo hạn gần nhất 15/03 nhận lại 200.000.000");
    expect(chip).toContain("lãi ≈ 5.200.000");
    expect(chip).not.toContain("khoản vay");
    expect(chip).not.toContain("hợp đồng vay");
  });

  it("không đọc được ngày đáo hạn ⇒ chỉ vế Σ đang gửi, KHÔNG bịa ngày", () => {
    dung({ quy: quyProps({ tongDangGui: { ...SO, daoHanGanNhat: null } as never }) });
    const chip = screen.getByTestId("quy-chip-tiet-kiem").textContent ?? "";
    expect(chip).toContain("Đang gửi tiết kiệm 200.000.000");
    expect(chip).not.toContain("đáo hạn");
  });
});

describe("KhoiQuy — ô Thu / Chi", () => {
  // Tháng đang chạy có khoản ghi ngày sau hôm nay: cả tháng thu 42tr chi 35tr, tới hôm nay thu 40tr chi 32,3tr.
  const coKhoanGhiTruoc = { thu: 42_000_000, chi: 35_000_000, thuToiHomNay: 40_000_000, chiToiHomNay: 32_300_000 };

  it("tháng đang chạy: Thu / Chi chỉ tới hôm nay ⇒ Đầu tháng + Thu − Chi = Hôm nay", () => {
    dung({ quy: quyProps({ soQuy: soQuy(coKhoanGhiTruoc) }), laThangHienTai: true });
    expect(screen.getByTestId("quy-o-thu").textContent).toBe(`+${formatVnd(40_000_000)}`);
    expect(screen.getByTestId("quy-o-chi").textContent).toBe(`−${formatVnd(32_300_000)}`);
    // 162,3tr + 40tr − 32,3tr = 170tr = quỹ hôm nay của dữ liệu mẫu.
    expect(162_300_000 + 40_000_000 - 32_300_000).toBe(170_000_000);
  });

  it("tháng đã qua: Thu / Chi là cả tháng", () => {
    dung({ quy: quyProps({ soQuy: soQuy(coKhoanGhiTruoc) }), laThangHienTai: false });
    expect(screen.getByTestId("quy-o-thu").textContent).toBe(`+${formatVnd(42_000_000)}`);
    expect(screen.getByTestId("quy-o-chi").textContent).toBe(`−${formatVnd(35_000_000)}`);
  });
});
