// @vitest-environment jsdom
/**
 * Tab Vay & nợ theo quyền: chủ shop thấy Ví quảng cáo + link trang Nợ phải trả; nhân viên chỉ có quyền xem Sổ
 * quỹ thì chỉ đọc (không nút thêm/sửa, không thẻ duyệt kỳ); nhân viên có quyền sửa Sổ quỹ + đã bật + còn phiếu nợ
 * mới có "Trả tiền" ở khối Nhà cung cấp (cổng thật của action trả tiền, không đòi chủ shop). Giữ testid cũ + neo mục con.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, replace: () => {}, push: () => {} }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/actions/khoan-vay", () => ({
  taoKhoanVay: vi.fn(),
  suaKhoanVay: vi.fn(),
  ghiKyTraNo: vi.fn(),
  tatToanKhoanVay: vi.fn(),
  xoaKhoanVay: vi.fn(),
}));
vi.mock("@/lib/actions/tat-toan-thau-chi", () => ({ tatToanThauChi: vi.fn() }));
vi.mock("@/lib/actions/so-tiet-kiem", () => ({ taoSoTietKiem: vi.fn(), suaSoTietKiem: vi.fn(), xoaSoTietKiem: vi.fn() }));
vi.mock("@/lib/actions/tat-toan-so-tiet-kiem", () => ({ tatToanSoTietKiem: vi.fn() }));
vi.mock("@/lib/actions/the-tin-dung", () => ({
  taoThe: vi.fn(),
  suaThe: vi.fn(),
  dongThe: vi.fn(),
  xoaThe: vi.fn(),
  ganNenTang: vi.fn(),
  xoaGanNenTang: vi.fn(),
}));
vi.mock("@/lib/actions/chot-sao-ke", () => ({ chotSaoKe: vi.fn() }));
vi.mock("@/lib/actions/uoc-tinh-sao-ke", () => ({ docUocTinhSaoKe: vi.fn() }));
vi.mock("@/lib/actions/sao-ke-the", () => ({ xemTruocSaoKeThe: vi.fn(), chotSaoKeTuPdf: vi.fn() }));
vi.mock("@/lib/actions/phieu-nhap-no", () => ({ xoaPhieu: vi.fn() }));
vi.mock("@/lib/actions/tach-no-nha-cung-cap", () => ({
  ghiNoPhieu: vi.fn(),
  traTienNhaCungCap: vi.fn(),
  nhapNoCu: vi.fn(),
  suaPhanChiaPhieu: vi.fn(),
  suaNhaCungCap: vi.fn(),
}));
vi.mock("@/lib/actions/vi-ads", () => ({ taoViAds: vi.fn(), suaViAds: vi.fn(), xoaViAds: vi.fn() }));

import { NguCanhGhiNhanh } from "@/components/tai-chinh/ghi-nhanh-ngu-canh";
import { TabVayNo, type TabVayNoProps } from "@/components/tai-chinh/vay-no/tab-vay-no";
import type { HoSoViAds } from "@/lib/no-phai-tra/vi-ads-queries";

import { HOM_NAY, duLieuVayNo, phieuNo, soTietKiem, vn } from "./mau-vay-no";
import { nhanVienQuyen, quyenDayDu } from "./mau-quyen-vay-no";

afterEach(cleanup);

const VI_ADS: HoSoViAds = {
  id: "v1",
  nenTang: "SHOPEE_ADS",
  nguonNap: "BANK",
  soDuNeo: 2_150_000,
  ngayNeo: vn("2026-11-30"),
  ngayNeoNhan: "30/11/2026",
  note: "",
  soLanNap: 3,
  soDuHienTai: 2_150_000,
};

const CHI_XEM = nhanVienQuyen("tai-chinh-so-quy:xem");
const NV_SUA = nhanVienQuyen("tai-chinh-so-quy:xem", "tai-chinh-so-quy:sua");

function dung(p: Partial<TabVayNoProps> = {}) {
  return render(
    <NguCanhGhiNhanh.Provider value={{ moForm: vi.fn(), duocMo: () => true }}>
      <TabVayNo du={duLieuVayNo({ viAds: [VI_ADS] })} quyen={quyenDayDu} daBat homNay={HOM_NAY} d0={vn("2026-01-01")} {...p} />
    </NguCanhGhiNhanh.Provider>,
  );
}

const nut = (ten: string | RegExp) => screen.queryByRole("button", { name: ten });

describe("TabVayNo — chủ shop", () => {
  it("thấy Ví quảng cáo + link trang Nợ phải trả + chip mục con đủ 5; số tóm tắt đúng bộ số bản mẫu", () => {
    dung();
    expect(screen.getByRole("heading", { name: /Ví quảng cáo trả trước/ })).toBeTruthy();
    const link = screen.getByTestId("link-trang-no-phai-tra");
    expect(link.getAttribute("href")).toBe("/tai-chinh/no-phai-tra");
    expect(link.textContent).toBe("Nợ phải trả: ngày bật, điều chỉnh, ví quảng cáo →");
    const chip = within(screen.getByRole("navigation", { name: "Mục trong tab" }));
    expect(chip.getAllByRole("link").map((a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Khoản vay", "#khoan-vay"],
      ["Thẻ tín dụng", "#the-tin-dung"],
      ["Nhà cung cấp", "#no-phieu-nhap"],
      ["Ví quảng cáo", "#vi-ads"],
      ["Tiết kiệm", "#tiet-kiem"],
    ]);
    for (const id of ["khoan-vay", "the-tin-dung", "no-phieu-nhap", "vi-ads", "tiet-kiem"]) {
      expect(document.getElementById(id)).not.toBeNull();
    }
    const tomTat = screen.getByTestId("vay-no-tom-tat").textContent ?? "";
    expect(tomTat).toContain("71.795.000 ₫");
    expect(tomTat).toContain("200.000.000 ₫");
    expect(tomTat).toContain("2 khoản");
    expect(tomTat).toContain("50.000.000 ₫");
    expect(tomTat).toContain("Hôm nay · VPBank 6.084.932 ₫");
  });

  it("chưa bật theo dõi nợ ⇒ link nói 'Chuẩn bị bật…'; ô Nợ cần trả là '—'", () => {
    dung({ daBat: false, du: duLieuVayNo({ sauTraNo: null, khoi: { ...duLieuVayNo().khoi, mocM: null } }) });
    expect(screen.getByTestId("link-trang-no-phai-tra").textContent).toBe("Chuẩn bị bật theo dõi nợ phải trả →");
    expect(within(screen.getByTestId("o-no-can-tra")).getByText("—")).toBeTruthy();
  });

  it("có đủ nút thêm khoản vay / thẻ / sổ tiết kiệm + thẻ kỳ chờ duyệt + 'Trả tiền'", () => {
    dung();
    expect(nut("+ Thêm khoản vay")).toBeTruthy();
    expect(nut("+ Thêm thẻ")).toBeTruthy();
    expect(nut("+ Thêm sổ tiết kiệm")).toBeTruthy();
    expect(screen.getByTestId("ky-cho-duyet")).toBeTruthy();
    expect(nut("Trả tiền")).toBeTruthy();
  });
});

describe("TabVayNo — nhân viên chỉ xem Sổ quỹ", () => {
  it("không Ví quảng cáo (kể cả khi dữ liệu có), không link Nợ phải trả, không chip Ví quảng cáo", () => {
    dung({ quyen: CHI_XEM });
    expect(screen.queryByText("Ví quảng cáo trả trước")).toBeNull();
    expect(document.getElementById("vi-ads")).toBeNull();
    expect(screen.queryByTestId("link-trang-no-phai-tra")).toBeNull();
    expect(within(screen.getByRole("navigation", { name: "Mục trong tab" })).queryByText("Ví quảng cáo")).toBeNull();
  });

  it("chỉ đọc: không nút thêm, không thẻ duyệt kỳ, không Trả tiền/Trả thẻ/Nhập sao kê, không nút Xoá phiếu", () => {
    dung({ quyen: CHI_XEM });
    for (const ten of ["+ Thêm khoản vay", "+ Thêm thẻ", "+ Thêm sổ tiết kiệm", "Trả tiền", "Trả thẻ", "Nhập sao kê PDF", "Xoá"]) {
      expect(nut(ten)).toBeNull();
    }
    expect(screen.queryByTestId("ky-cho-duyet")).toBeNull();
    // Vẫn thấy SỐ: khoản vay, thẻ, phiếu, sổ tiết kiệm.
    expect(screen.getByTestId("the-khoan-vay-vp")).toBeTruthy();
    expect(screen.getByTestId("the-tin-dung-mb")).toBeTruthy();
    expect(screen.getByTestId("khoi-nha-cung-cap")).toBeTruthy();
    expect(screen.getByTestId("the-so-tiet-kiem-acb")).toBeTruthy();
  });

  it("sổ tiết kiệm đã đáo hạn: thẻ nhắc tất toán chỉ hiện cho người sửa được", () => {
    const quaHan = soTietKiem({ maturityDate: vn("2026-12-10") });
    const coThe = () => /ACB 3 tháng — đáo hạn 10\/12\/2026 · gốc/.test(document.body.textContent ?? "");
    dung({ quyen: CHI_XEM, du: duLieuVayNo({ sos: [quaHan] }) });
    expect(coThe()).toBe(false);
    cleanup();
    dung({ quyen: NV_SUA, du: duLieuVayNo({ sos: [quaHan] }) });
    expect(coThe()).toBe(true);
    expect(nut("Tất toán")).toBeTruthy();
  });
});

describe("TabVayNo — nhân viên có quyền sửa Sổ quỹ", () => {
  it("đã bật + còn phiếu nợ ⇒ CÓ 'Trả tiền' (không đòi chủ shop); vẫn không có Ví quảng cáo, 'Nhập sao kê PDF'", () => {
    dung({ quyen: NV_SUA });
    expect(nut("Trả tiền")).toBeTruthy();
    expect(nut("+ Thêm khoản vay")).toBeTruthy();
    expect(nut("Nhập sao kê PDF")).toBeNull();
    expect(screen.queryByText("Ví quảng cáo trả trước")).toBeNull();
  });

  it("chưa bật ⇒ không 'Trả tiền'; hết nợ ⇒ nút khoá", () => {
    dung({ quyen: NV_SUA, daBat: false });
    expect(nut("Trả tiền")).toBeNull();
    cleanup();
    const hetNo = duLieuVayNo();
    dung({ quyen: NV_SUA, du: { ...hetNo, khoi: { ...hetNo.khoi, phieu: [phieuNo("#1", 5_000_000, 5_000_000)] } } });
    expect((nut("Trả tiền") as HTMLButtonElement).disabled).toBe(true);
  });

  it("khối Nhà cung cấp ẩn khi chưa bật và chưa có phiếu nào", () => {
    const rong = duLieuVayNo();
    dung({ du: { ...rong, khoi: { ...rong.khoi, mocM: null, phieu: [] } }, daBat: false });
    expect(document.getElementById("no-phieu-nhap")).toBeNull();
    expect(within(screen.getByRole("navigation", { name: "Mục trong tab" })).queryByText("Nhà cung cấp")).toBeNull();
  });
});

describe("TabVayNo — giữ testid cũ, cảnh báo và chữ cấm", () => {
  it("ô Vay theo lịch giữ testid so-quy-vay-ky-han-tham-khao", () => {
    dung({ quyen: CHI_XEM });
    expect(screen.getByTestId("so-quy-vay-ky-han-tham-khao").textContent).toContain("Vay theo lịch còn nợ");
  });

  it("cảnh báo hoá đơn TikTok trễ nằm ở thẻ gánh TikTok Ads; không thẻ nào gánh ⇒ dải ở đầu khối", () => {
    const co = duLieuVayNo();
    const the = { ...co.khoi.the[0], nenTangDangGan: ["TIKTOK_ADS"] };
    dung({ du: { ...co, khoi: { ...co.khoi, the: [the], canhBaoHoaDonTiktok: { tuNgay: "2026-12-13" } } } });
    expect(within(screen.getByTestId("the-tin-dung-mb")).getByTestId("the-canh-bao-hoa-don-tiktok")).toBeTruthy();
    cleanup();
    dung({ du: { ...co, khoi: { ...co.khoi, canhBaoHoaDonTiktok: { tuNgay: "2026-12-13" } } } });
    const dai = screen.getByTestId("the-canh-bao-hoa-don-tiktok");
    expect(dai.closest("[data-testid='the-tin-dung-mb']")).toBeNull();
    expect(dai.textContent).toContain("từ 13/12");
  });

  it("thẻ đã đóng còn dư nợ ⇒ chỉ báo CanhBaoTheDongConNo", () => {
    const co = duLieuVayNo();
    const dong = { ...co.khoi.the[0], id: "cu", ten: "Thẻ cũ", closedAt: vn("2026-10-01"), duNo: 700_000, phaiTra: null };
    dung({ du: { ...co, khoi: { ...co.khoi, the: [...co.khoi.the, dong] } } });
    expect(screen.getByTestId("the-dong-con-no")).toBeTruthy();
    expect(screen.getByText(/Thẻ đã đóng \(1\)/)).toBeTruthy();
  });

  it("không có chữ cấm LN/COGS/GMV/biên", () => {
    dung();
    expect(document.body.textContent ?? "").not.toMatch(/\bLN\b|COGS|GMV|biên/);
  });

  it("khoản vay / thẻ / sổ rỗng ⇒ câu trạng thái rỗng, không vỡ", () => {
    dung({
      du: duLieuVayNo({
        loans: [],
        sos: [],
        khoi: { ...duLieuVayNo().khoi, the: [], phieu: [] },
        tongDangGui: { tong: 0, soSoDangGui: 0, daoHanGanNhat: null, gocDaoHanGanNhat: 0, laiDaoHanGanNhat: 0 },
      }),
    });
    expect(screen.getByText("Chưa có khoản vay nào.")).toBeTruthy();
    expect(screen.getByText("Chưa có thẻ tín dụng nào.")).toBeTruthy();
    expect(screen.getByText("Chưa có sổ tiết kiệm nào đang gửi.")).toBeTruthy();
    expect(within(screen.getByTestId("o-toi-han-gan-nhat")).getByText("—")).toBeTruthy();
  });
});
