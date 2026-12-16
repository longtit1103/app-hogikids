import { chuanHoaSearchParams, type SearchParamsTho } from "@/lib/chuan-hoa-search-params";
import { format } from "date-fns";
import Link from "next/link";

import { BatChecklist } from "@/components/no-phai-tra/bat-checklist";
import { dongBcTiktokChoKhoi } from "@/components/no-phai-tra/bc-tiktok-dong";
import { BcTiktokSection } from "@/components/no-phai-tra/bc-tiktok-section";
import { BatChonNgayForm } from "@/components/no-phai-tra/bat-chon-ngay-form";
import { BatDaBatTomTat } from "@/components/no-phai-tra/bat-da-bat-tom-tat";
import { XacNhanBatWizard } from "@/components/no-phai-tra/bat-xac-nhan-wizard";
import { GhiNhanPhieuVaoSoNo } from "@/components/no-phai-tra/ghi-nhan-phieu-vao-so-no";
import { NoPhieuNhapSection } from "@/components/no-phai-tra/no-phieu-nhap-section";
import { TheTinDungSection } from "@/components/no-phai-tra/the-tin-dung-section";
import { ViAdsSection } from "@/components/no-phai-tra/vi-ads-section";
import { DauTrangConTaiChinh } from "@/components/tai-chinh/dau-trang-con-tai-chinh";
import { docDanhSachBcTiktok } from "@/lib/no-phai-tra/bc-tiktok-hoa-don";
import { docMocM } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { kiemDieuKienBat } from "@/lib/no-phai-tra/dieu-kien-bat-no-phai-tra";
import { docNhacTruocBat } from "@/lib/no-phai-tra/dieu-kien-bat-truoc-m";
import { docKhoiNoPhaiTra } from "@/lib/no-phai-tra/doc-khoi-no-phai-tra";
import { docPhieuChoGhiNo } from "@/lib/no-phai-tra/doc-phieu-cho-ghi-no";
import {
  chuanHoaNgayM,
  docDieuChinhDaGhi,
  docTroiQuyTruocM,
  ngayTruoc,
  nhanNgay,
  theChoBat,
  viChoBat,
} from "@/lib/no-phai-tra/doc-trang-no-phai-tra";
import { locTheDongConNo } from "@/lib/no-phai-tra/the-da-dong-con-no";
import { docTheKemTrangThai } from "@/lib/no-phai-tra/the-tin-dung-queries";
import { docHoSoViAds } from "@/lib/no-phai-tra/vi-ads-queries";
import { prisma } from "@/lib/prisma";
import { yeuCauChuShopTrang } from "@/lib/quyen/cong-trang";
import { khoaNgayVn } from "@/lib/so-quy/dong-chay-so-quy";

type SearchParams = { tab?: string; m?: string };

/**
 * Trang NỢ PHẢI TRẢ — chuẩn bị và xác nhận BẬT theo dõi nợ (spec `design.md` §5.4). CHỈ chủ shop.
 *
 * Chưa bật: tab **Chuẩn bị** (chọn ngày bật, checklist điều kiện, hồ sơ thẻ + gắn nền tảng, ghi nhận phiếu
 * còn nợ, hồ sơ ví quảng cáo trả trước — hồ sơ KHÔNG đổi quỹ) và tab **Xác nhận** (chỉ mở khi hôm nay ≥
 * ngày bật: khai số dư cuối ngày trước đó, đối chiếu tiền thật, chọn điều chỉnh, bật một lần). Đã bật:
 * hiện mốc + chỉ báo trôi quỹ trước ngày bật + chỉ báo thẻ đã đóng còn dư nợ + các dòng điều chỉnh đã ghi + hồ sơ
 * ví (ví mới vẫn tạo được). Cả hai trạng thái có khối Business Center TikTok (đánh dấu BC "không dùng thẻ" cho cổng
 * chốt sao kê thẻ).
 */
export default async function NoPhaiTraPage({ searchParams }: { searchParams: Promise<SearchParamsTho<SearchParams>> }) {
  await yeuCauChuShopTrang("/tai-chinh/no-phai-tra");
  const sp = chuanHoaSearchParams(await searchParams);
  const daBat = await docMocM();

  if (daBat !== null) {
    const [dieuChinh, vis, troi, the, bcs] = await Promise.all([
      docDieuChinhDaGhi(),
      docHoSoViAds(),
      docTroiQuyTruocM(daBat),
      // Thẻ đã đóng còn dư nợ ≠ 0 (ads về muộn gán thẻ đóng) — chỉ báo cạnh trôi quỹ.
      docTheKemTrangThai(),
      docDanhSachBcTiktok(prisma),
    ]);
    return (
      <div className="flex flex-col gap-6">
        <TieuDe />
        <BatDaBatTomTat
          nhanM={format(daBat, "dd/MM/yyyy")}
          dieuChinh={dieuChinh}
          troi={troi}
          theDongConNo={locTheDongConNo(the)}
        />
        <ViAdsSection vis={vis} daBat />
        <BcTiktokSection dong={dongBcTiktokChoKhoi(bcs)} />
      </div>
    );
  }

  const mocM = chuanHoaNgayM(sp.m);
  const mocMDate = new Date(`${mocM}T00:00:00+07:00`);
  const daToiM = khoaNgayVn(new Date()) >= mocM;
  const tab = sp.tab === "xac-nhan" && daToiM ? "xac-nhan" : "chuan-bi";
  const [khoi, vis, loiDieuKien, nhacTruocBat, phieuChoGhi, bcs] = await Promise.all([
    docKhoiNoPhaiTra(),
    docHoSoViAds(),
    kiemDieuKienBat({ mocM: mocMDate }),
    docNhacTruocBat(mocMDate, prisma),
    tab === "chuan-bi" ? docPhieuChoGhiNo() : Promise.resolve([]),
    tab === "chuan-bi" ? docDanhSachBcTiktok(prisma) : Promise.resolve([]),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <TieuDe />
      <BatChonNgayForm mocM={mocM} tab={tab} />
      <nav className="flex gap-2 border-b border-hairline" aria-label="Các bước bật theo dõi nợ">
        <TabLink href={`/tai-chinh/no-phai-tra?tab=chuan-bi&m=${mocM}`} active={tab === "chuan-bi"}>
          Chuẩn bị
        </TabLink>
        {daToiM ? (
          <TabLink href={`/tai-chinh/no-phai-tra?tab=xac-nhan&m=${mocM}`} active={tab === "xac-nhan"}>
            Xác nhận
          </TabLink>
        ) : (
          <span className="px-3 py-2 text-sm text-muted-foreground" title="Mở từ ngày bật">
            Xác nhận (mở từ {nhanNgay(mocM)})
          </span>
        )}
      </nav>

      {tab === "chuan-bi" ? (
        <>
          <BatChecklist loi={loiDieuKien} nhac={nhacTruocBat} />
          <TheTinDungSection the={khoi.the} mocM={null} goiYChot={khoi.goiYChot} choPhepSua laChuShop />
          <ViAdsSection vis={vis} daBat={false} />
          <BcTiktokSection dong={dongBcTiktokChoKhoi(bcs)} />
          {khoi.phieu.length > 0 && <NoPhieuNhapSection phieu={khoi.phieu} vanTay={khoi.vanTay} mocM={null} choPhepSua />}
          <section className="flex flex-col gap-2">
            <h2 className="font-serif text-lg text-ink">Ghi nhận phiếu nhập còn nợ nhà cung cấp</h2>
            {phieuChoGhi.length === 0 ? (
              <p className="text-sm text-muted-foreground">Không có phiếu nhập Pancake nào chờ ghi nhận.</p>
            ) : (
              <GhiNhanPhieuVaoSoNo
                key={phieuChoGhi.map((p) => p.uuid).join("|")}
                phieu={phieuChoGhi}
                mocM={mocM}
                laChuShop
                choPhepSua
                choPhepTraNgay={false}
              />
            )}
          </section>
        </>
      ) : (
        <XacNhanBatWizard
          mocM={mocM}
          nhanM={nhanNgay(mocM)}
          ngayTruocM={ngayTruoc(mocM)}
          nhanTruocM={nhanNgay(ngayTruoc(mocM))}
          the={theChoBat(khoi.the, mocMDate)}
          vi={viChoBat(vis)}
          loiDieuKien={loiDieuKien
            .filter((l) => l.code !== "THIEU_HO_SO_VI" && l.code !== "CON_NHAP_HANG_SAU_M")
            .map((l) => l.message)}
          thieuHoSoVi={loiDieuKien.find((l) => l.code === "THIEU_HO_SO_VI")?.message ?? null}
          nhapHangSauM={loiDieuKien.find((l) => l.code === "CON_NHAP_HANG_SAU_M")?.nhapHangSauM ?? null}
          nhac={nhacTruocBat.map((n) => n.message)}
        />
      )}
    </div>
  );
}

function TieuDe() {
  return (
    <DauTrangConTaiChinh
      tieuDe="Nợ phải trả"
      href="/tai-chinh?tab=vay-no"
      dongPhu="Theo dõi tiền hàng nhà cung cấp, thẻ tín dụng và ví quảng cáo trả trước để quỹ khớp số dư ngân hàng thật."
    />
  );
}

function TabLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`-mb-px border-b-2 px-3 py-2 text-sm ${active ? "border-ink text-ink" : "border-transparent text-muted-foreground"}`}
    >
      {children}
    </Link>
  );
}
