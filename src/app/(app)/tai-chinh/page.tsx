import { NhanAdsTrongNgay } from "@/components/ads/nhan-ads-trong-ngay";
import { redirect } from "next/navigation";
import { Suspense, use } from "react";

import { chuanHoaSearchParams, type SearchParamsTho } from "@/lib/chuan-hoa-search-params";
import { ChuyenNeoCu } from "@/components/tai-chinh/chuyen-neo-cu";
import { GhiNhanhProvider } from "@/components/tai-chinh/ghi-nhanh/ghi-nhanh-provider";
import { NutGhiNhanh } from "@/components/tai-chinh/ghi-nhanh/nut-ghi-nhanh";
import { KhungTrangTaiChinh } from "@/components/tai-chinh/khung-trang-tai-chinh";
import { NoiDungTabTaiChinh } from "@/components/tai-chinh/noi-dung-tab-tai-chinh";
import type { MucTabTaiChinh } from "@/components/tai-chinh/thanh-tab-tai-chinh";
import { khoangServerThuocTinh, resolveRangeFromParams } from "@/lib/date-range";
import { docLuaChonDaLuu } from "@/lib/date-range-cookie-server";
import type { ExpenseLedgerParams } from "@/lib/expenses/doc-bo-loc-so-chi-phi";
import { yeuCauQuyenTrang } from "@/lib/quyen/cong-trang";
import type { Quyen } from "@/lib/quyen/danh-muc-quyen";
import { boLoiChoSuspense } from "@/lib/tai-chinh/bo-loi-cho-suspense";
import { docDuLieuGhiNhanh } from "@/lib/tai-chinh/doc-du-lieu-ghi-nhanh";
import { docViecCanLamAnToan } from "@/lib/tai-chinh/doc-du-lieu-tong-quan";
import type { DuLieuGhiNhanh, ViecCanLam } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { quyenTaiChinh, tabDuocXem } from "@/lib/tai-chinh/quyen-tai-chinh";
import {
  chuThichKyKhongTronThang,
  docThamSoTaiChinh,
  dongPhuTheoTab,
  khoangThangChua,
  kyLaiLo,
  type TabTaiChinh,
} from "@/lib/tai-chinh/tham-so-tai-chinh";

/** Cổng trang GIỮ NGUYÊN khoá quyền trang cũ (bảng quyền mong đợi của lưới không đổi): có MỘT trong bốn là vào được. */
const MOI_QUYEN_TAB: readonly Quyen[] = [
  "tai-chinh-loi-lo:xem",
  "tai-chinh-dong-tien:xem",
  "tai-chinh-so-quy:xem",
  "chi-phi:xem",
];

const NHAN_TAB: Record<TabTaiChinh, string> = {
  "tong-quan": "Tổng quan",
  "loi-lo": "Lãi/Lỗ",
  tien: "Tiền & quỹ",
  "vay-no": "Vay & nợ",
  "chi-phi": "Sổ chi phí",
};

/** Tab theo THÁNG (chứa `range.to`) — kỳ chung không trọn tháng thì hiện câu chú thích. */
const TAB_THEO_THANG: ReadonlySet<TabTaiChinh> = new Set(["loi-lo", "tien"]);

/** Dữ liệu "+ Ghi" khi loader lỗi: không mục nào ⇒ nút ẩn, trang vẫn hiện. */
const GHI_NHANH_KHI_LOI: DuLieuGhiNhanh = {
  muc: [],
  categories: null,
  channels: null,
  theTruThe: null,
  loans: null,
  soTietKiem: null,
  d0: null,
  noPhaiTra: null,
  phieu: null,
  noiNo: null,
  vanTay: null,
  mocM: null,
  mocKhoaSoChiPhi: null,
  coHoSoViShopeeAds: false,
  chotThangTruoc: null,
};

/** Tab có số quảng cáo trong đó: hiện dòng "số tạm" của hôm nay. */
const TAB_CO_SO_QUANG_CAO: ReadonlySet<TabTaiChinh> = new Set(["tong-quan", "loi-lo", "chi-phi"]);

/** Huy hiệu số việc trên tab Tổng quan — stream riêng, 0 việc thì không hiện. */
function DemViecCanLam({ viec }: { viec: Promise<ViecCanLam[]> }) {
  const n = use(viec).length;
  if (n === 0) return null;
  return (
    <span
      title="Việc cần làm"
      data-testid="dem-viec-can-lam"
      className="rounded-full bg-[#fff0d6] px-[7px] py-px text-[11.5px] leading-snug font-bold text-[#7a4f01]"
    >
      {n}
    </span>
  );
}

/**
 * `/tai-chinh` — năm tab Tổng quan · Lãi/Lỗ · Tiền & quỹ · Vay & nợ · Sổ chi phí (`?tab=`, bí danh link cũ giải ở
 * `docThamSoTaiChinh`). Kỳ = bộ chọn kỳ trên thanh đầu (#254): `tu/den` > `range` > cookie > "Tháng này". Chỉ nạp
 * loader của tab đang mở (`NoiDungTabTaiChinh`); phần nặng (Việc cần làm, dữ liệu "+ Ghi") là Promise stream xuống.
 */
export default async function TaiChinhPage({ searchParams }: { searchParams: Promise<SearchParamsTho<ExpenseLedgerParams>> }) {
  const nd = await yeuCauQuyenTrang("/tai-chinh", MOI_QUYEN_TAB);
  // Tham số lặp trên URL là MẢNG lúc chạy ⇒ ép về chuỗi đầu ngay (Sổ chi phí `.split`/`.trim` từng tham số).
  const sp = chuanHoaSearchParams(await searchParams);
  const q = quyenTaiChinh(nd);
  const tabs = tabDuocXem(q);
  const ts = docThamSoTaiChinh(sp, tabs);
  // Tab xin RÕ mà không đủ quyền ⇒ từ chối, KHÔNG rơi về tab mặc định (y trang cũ).
  if (ts.tabKhongDuQuyen) {
    redirect(`/khong-co-quyen?tu=${encodeURIComponent(`/tai-chinh?tab=${sp.tab ?? ""}`)}`);
  }

  const now = new Date();
  const range = resolveRangeFromParams(
    { tu: sp.tu, den: sp.den, range: sp.range },
    now,
    await docLuaChonDaLuu(),
  );
  const ky = kyLaiLo(khoangThangChua(range), now);

  // Việc cần làm: một Promise cho cả huy hiệu thanh tab (mọi tab) lẫn khối Tổng quan — một lượt đọc mỗi request.
  const viec = tabs.includes("tong-quan") ? docViecCanLamAnToan(nd, q, now) : null;
  const duGhiNhanh = boLoiChoSuspense(docDuLieuGhiNhanh(q, now), GHI_NHANH_KHI_LOI, "dữ liệu + Ghi");

  const mucTab: MucTabTaiChinh[] = tabs.map((t) => ({
    tab: t,
    nhan: NHAN_TAB[t],
    huyHieu:
      t === "tong-quan" && viec ? (
        <Suspense fallback={null}>
          <DemViecCanLam viec={viec} />
        </Suspense>
      ) : undefined,
  }));

  return (
    <div data-khoang-server={khoangServerThuocTinh(range)}>
      <GhiNhanhProvider du={duGhiNhanh}>
        <KhungTrangTaiChinh
          tab={ts.tab}
          tabs={mucTab}
          dongPhu={dongPhuTheoTab(ts.tab, ky, now, range)}
          nutGhi={<NutGhiNhanh homNay={now} />}
          chuThichKy={TAB_THEO_THANG.has(ts.tab) ? chuThichKyKhongTronThang(range) : null}
        >
          {TAB_CO_SO_QUANG_CAO.has(ts.tab) ? (
            <div className="mb-3 empty:hidden print:hidden">
              <NhanAdsTrongNgay ky={TAB_THEO_THANG.has(ts.tab) ? ky.tinh : range} bayGio={now} />
            </div>
          ) : null}
          <NoiDungTabTaiChinh
            tab={ts.tab}
            quyen={q}
            nd={nd}
            range={range}
            sp={sp}
            now={now}
            viec={viec}
            duGhiNhanh={duGhiNhanh}
          />
        </KhungTrangTaiChinh>
        <ChuyenNeoCu tab={ts.tab} neoMacDinh={ts.neoMacDinh} tabDuocXem={tabs} />
      </GhiNhanhProvider>
    </div>
  );
}
