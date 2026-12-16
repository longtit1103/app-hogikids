/**
 * Dải vàng nhắc việc trên `/tai-chinh`: dòng nào ĐÃ có trong "Việc cần làm" của người xem thì ẩn (không nhắc đôi),
 * dòng còn lại vẫn hiện. Ẩn sai = mất lời nhắc ⇒ soi TỪNG dòng, tập rỗng (người không thấy Tổng quan) và ba trang con.
 * Băng đỏ "hệ đang hỏng" không bao giờ ẩn. Sidebar/Topbar/thanh tab thay bằng khung rỗng — chỉ đo vùng dải.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ pathname: "/tai-chinh" }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/components/shell/sidebar", () => ({ Sidebar: () => null }));
vi.mock("@/components/shell/topbar", () => ({ Topbar: () => null }));
vi.mock("@/components/shell/bottom-tab-bar", () => ({ BottomTabBar: () => null }));

import { ShellChrome } from "@/components/shell/shell-chrome";
import { nguoiDungGia } from "../../helpers/nguoi-dung-gia";
import { cauDaiVang, type LoaiNhacViec, type TinHieuNhacViec } from "@/lib/nhac-viec/cau-nhac-viec";
import { loaiNhacCoTrongViecCanLam } from "@/lib/tai-chinh/gom-viec-can-lam";
import { quyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

/** Đủ bốn tín hiệu cùng lúc — mỗi dòng dải vàng đều có câu. */
const TIN_HIEU: TinHieuNhacViec = {
  lechGiaVon: { soLech: 3, mocLuc: new Date("2026-12-15T01:00:00+07:00"), gioTruoc: 2, muc: "co-lech" },
  soKhoanVayCoKyCho: 2,
  phieuNhapChuaGhi: { soChoDuyet: 4, soViecHauKiem: 0, mocLuc: new Date("2026-12-15T01:00:00+07:00"), muc: "co-lech" },
  canhBaoSapCanQuy: { ngay: "2026-12-28", soDu: -1_000_000, nguong: 0, nguongDaDat: false },
};

const BON_LOAI: LoaiNhacViec[] = ["gia-von", "ky-vay", "phieu-nhap", "quy"];
const CAU_DO = "Bronze còn backlog";

function ve(anNhacTaiTaiChinh: readonly LoaiNhacViec[]): string {
  return renderToStaticMarkup(
    <ShellChrome
      shopName="Shop"
      missingCostCount={0}
      lowStockWarning={false}
      dataSyncHasError={false}
      syncHasBacklog
      saoLuuCoVanDe={false}
      lechGiaVon={TIN_HIEU.lechGiaVon}
      soKhoanVayCoKyCho={TIN_HIEU.soKhoanVayCoKyCho}
      phieuNhapChuaGhi={TIN_HIEU.phieuNhapChuaGhi}
      canhBaoSapCanQuy={TIN_HIEU.canhBaoSapCanQuy}
      hrefDuocPhep={[]}
      nguoiDung={{ email: "a@b.c", tenHienThi: "" }}
      anNhacTaiTaiChinh={anNhacTaiTaiChinh}
    >
      <p>noi-dung</p>
    </ShellChrome>,
  );
}

/** Câu của dòng `loai` (đã thoát HTML như renderToStaticMarkup). */
function cau(loai: LoaiNhacViec): string {
  const c = cauDaiVang(loai, TIN_HIEU);
  if (!c) throw new Error(`tín hiệu mẫu phải sinh câu cho ${loai}`);
  return renderToStaticMarkup(<>{c}</>);
}

const dongHien = (html: string) => BON_LOAI.filter((l) => html.includes(cau(l)));

beforeEach(() => {
  nav.pathname = "/tai-chinh";
});

describe("dải vàng trên /tai-chinh — ẩn từng dòng đã có trong Việc cần làm", () => {
  it("tập {ky-vay, quy} ⇒ hai dòng đó ẩn, phiếu nhập + giá vốn vẫn hiện; băng đỏ vẫn hiện", () => {
    const html = ve(["ky-vay", "quy"]);
    expect(dongHien(html)).toEqual(["gia-von", "phieu-nhap"]);
    expect(html).toContain(CAU_DO);
  });

  it("tập rỗng (người không thấy Tổng quan) ⇒ đủ 4 dòng", () => {
    expect(dongHien(ve([]))).toEqual(BON_LOAI);
  });

  it("đủ 4 loại ⇒ dải vàng rỗng nhưng băng đỏ không bao giờ ẩn", () => {
    const html = ve(BON_LOAI);
    expect(dongHien(html)).toEqual([]);
    expect(html).toContain(CAU_DO);
    expect(html).toContain("noi-dung");
  });

  it("trang con /tai-chinh/chi-phi-nhap-hang (không có Việc cần làm) ⇒ đủ 4 dòng dù tập đầy", () => {
    nav.pathname = "/tai-chinh/chi-phi-nhap-hang";
    expect(dongHien(ve(BON_LOAI))).toEqual(BON_LOAI);
  });

  it("trang khác (/) ⇒ đủ 4 dòng", () => {
    nav.pathname = "/";
    expect(dongHien(ve(BON_LOAI))).toEqual(BON_LOAI);
  });

  it("câu quỹ trỏ về Lịch tiền, link kỳ vay về tab Vay & nợ", () => {
    expect(cau("quy")).toContain("xem Lịch tiền");
    const html = ve([]);
    expect(html).toContain('href="/tai-chinh?tab=tien#lich-tien"');
    expect(html).toContain('href="/tai-chinh?tab=vay-no#khoan-vay"');
  });
});

describe("tập ẩn layout tính theo quyền người xem", () => {
  it("nhân viên chỉ chi phí ⇒ rỗng (không thấy Tổng quan) ⇒ dải đủ dòng", () => {
    const q = quyenTaiChinh(nguoiDungGia({ role: "STAFF", quyen: new Set(["chi-phi:xem", "chi-phi:sua"]) }));
    expect([...loaiNhacCoTrongViecCanLam(q)]).toEqual([]);
  });

  it("chủ shop ⇒ đủ bốn loại", () => {
    const q = quyenTaiChinh(nguoiDungGia({ role: "OWNER" }));
    expect([...loaiNhacCoTrongViecCanLam(q)].sort()).toEqual([...BON_LOAI].sort());
  });
});
