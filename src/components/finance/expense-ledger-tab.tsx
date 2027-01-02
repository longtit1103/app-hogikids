import { endOfDay, format } from "date-fns";

import { AdsImportButton } from "@/components/expenses/ads-import-button";
import { ExpenseAddButton } from "@/components/expenses/expense-add-button";
import { ExpenseKpiCards } from "@/components/expenses/expense-kpi-cards";
import { ExpenseTable } from "@/components/expenses/expense-table";
import { MenuSoChiPhi } from "@/components/expenses/menu-so-chi-phi";
import { ThanhTiLeDanhMuc } from "@/components/expenses/thanh-ti-le-danh-muc";
import { KhoanChiDinhKySection } from "@/components/finance/khoan-chi-dinh-ky-section";
import { chuanHoaSearchParams } from "@/lib/chuan-hoa-search-params";
import { type DateRange } from "@/lib/date-range";
import { docBoLocSoChiPhi, type ExpenseLedgerParams } from "@/lib/expenses/doc-bo-loc-so-chi-phi";
import { ensureRecurringExpensesForMonthsChiTiet, monthStartsInRange } from "@/lib/expenses/ensure-recurring-expenses";
import { EXPENSE_PAGE_SIZE } from "@/lib/expenses/expense-page-size";
import {
  getExpenseSummary,
  getExpensesPage,
  getRecurringExpenseList,
  sumPlatformFeeEst,
} from "@/lib/expenses/expense-queries";
import { kyDaTronNgay } from "@/lib/expenses/so-chi-phi-dieu-huong";
import { docTrangThaiPhieuNhap } from "@/lib/nhap-hang/doc-trang-thai-phieu-nhap";
import { docMocM } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { coHoSoViShopeeAds } from "@/lib/no-phai-tra/shopee-ads-mot-duong-nap-the";
import { veTrangCuoiNeuVuot } from "@/lib/pagination";
import { prisma } from "@/lib/prisma";

export type { ExpenseLedgerParams };

/** Nút "+ Thêm chi phí" của thanh lọc: nền tối như bản mẫu, cao ≥44px trên cảm ứng. */
const LOP_NUT_THEM = "h-11 bg-tq-chu-dam px-3.5 text-white hover:bg-tq-chu md:h-9";

/**
 * Tab "Sổ chi phí" của trang Tài chính — nguyên hành vi `/chi-phi` cũ (CRUD + import ads + lọc). Async server
 * component: nhận `range` chung của bộ chọn kỳ trên thanh đầu (đã resolve ở page) + các bộ lọc riêng, tự backfill
 * chi phí định kỳ + truy vấn rồi dựng 3 thẻ / thanh tỉ lệ danh mục / bảng / khối định kỳ. Số + phép so kỳ
 * (`khoangKyTruoc`) lấy nguyên từ `expense-queries`.
 */
export async function ExpenseLedgerTab({
  sp: spTho,
  range,
  choPhepSua = false,
  choPhepTruThe = false,
  laChuShop = false,
  tinDungTiktok = null,
}: {
  sp: ExpenseLedgerParams;
  range: DateRange;
  /** Có `chi-phi:sua`? `false` ⇒ ẩn nút thêm/nhập ads/thùng rác (server vẫn chặn ở cổng action). */
  choPhepSua?: boolean;
  /**
   * Có `tai-chinh-so-quy:sua`? Thẻ tín dụng là hồ sơ của Sổ quỹ — thiếu ⇒ KHÔNG đọc danh sách thẻ, form chi
   * phí không có ô "Trừ vào thẻ" (tên thẻ không lộ ra người chỉ có quyền chi phí). Action gắn/đổi thẻ còn
   * đòi `tai-chinh-so-quy:sua`.
   */
  choPhepTruThe?: boolean;
  /** Người xem là chủ shop? Chỉ chủ shop thấy lối "Sửa số tiền (trước ngày bật)" ở dòng chi phí ngày < M. */
  laChuShop?: boolean;
  /**
   * Tín dụng TikTok tặng của kỳ (đồng) cho câu "?" ở thẻ Quảng cáo. Chỉ truyền số khi người xem có quyền xem
   * Lãi/Lỗ; `null`/vắng ⇒ câu không nêu số.
   */
  tinDungTiktok?: number | null;
}) {
  // Tham số lặp trên URL (?q=a&q=b) là MẢNG lúc chạy dù kiểu nói là chuỗi — `.split`/`.trim` bên dưới sẽ ném.
  const sp = chuanHoaSearchParams(spTho);
  // Backfill chi phí định kỳ cho MỌI tháng giao với range đang xem TRƯỚC khi truy vấn sổ (range "Tùy chọn" có
  // thể là tháng quá khứ/đa tháng). Số lần bộ sinh bỏ qua vì đã bật nợ phải trả (mẫu "Nhập hàng"; lần đến hạn
  // trước mốc) — khối định kỳ nhắc.
  const { boQuaNhapHang, boQuaTruocM } = await ensureRecurringExpensesForMonthsChiTiet(monthStartsInRange(range));

  const [categoriesAll, channels, phieuNhapChuaGhi, mocNoPhaiTra] = await Promise.all([
    prisma.expenseCategory.findMany(),
    prisma.channel.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    // Chỉ ĐỌC ô `Setting` đã chốt — KHÔNG đếm ở đây (phép đếm phải quét trọn Bronze).
    docTrangThaiPhieuNhap(),
    // Mốc M (một câu đọc `Setting`): ô "Trừ vào thẻ" của form chi phí (chỉ khi có thêm `tai-chinh-so-quy:sua` —
    // thẻ thuộc Sổ quỹ, kiểm ở `theTinDung` dưới) và việc ẩn nút "Bật lại" mẫu Nhập hàng ở khối định kỳ (chỉ
    // người có quyền sửa chi phí thấy nút).
    choPhepSua ? docMocM() : Promise.resolve(null),
  ]);
  // Mốc cho form chi phí: đã bật thì không mời chọn Nhập hàng — không phụ thuộc quyền Sổ quỹ như `theTinDung`.
  const mocKhoaSo = mocNoPhaiTra === null ? null : format(mocNoPhaiTra, "yyyy-MM-dd");
  const coHoSoVi = mocNoPhaiTra !== null && (await coHoSoViShopeeAds());
  // Chỉ tên + id thẻ đang mở (không số dư): đủ cho ô chọn; số dư là dữ liệu của quyền Sổ quỹ.
  const theTinDung =
    mocNoPhaiTra === null || !choPhepTruThe
      ? undefined
      : {
          mocM: format(mocNoPhaiTra, "yyyy-MM-dd"),
          the: await prisma.theTinDung.findMany({
            where: { closedAt: null },
            select: { id: true, ten: true },
            orderBy: { createdAt: "asc" },
          }),
        };

  // HAI con số RIÊNG, không cộng lại: "chờ ghi" là việc duyệt, "cần kiểm lại" là phiếu ĐÃ ghi nay không khớp
  // Pancake (bị huỷ / đổi số tiền / trạng thái lạ). Gộp một số là chủ shop mở màn ra không hiểu đang đếm gì.
  const huyHieuNhapHang =
    phieuNhapChuaGhi.muc === "co-lech"
      ? [
          phieuNhapChuaGhi.soChoDuyet > 0 ? `(${phieuNhapChuaGhi.soChoDuyet} phiếu chờ)` : null,
          phieuNhapChuaGhi.soViecHauKiem > 0 ? `(${phieuNhapChuaGhi.soViecHauKiem} phiếu cần kiểm lại)` : null,
        ]
          .filter((x): x is string => x !== null)
          .join(" ") || null
      : null;

  // Dropdown "Thêm chi phí" + bảng chỉ nên thấy danh mục ĐANG HIỆN…
  const categories = categoriesAll.filter((c) => !c.isHidden);
  // …nhưng tập id HỢP LỆ nhận từ URL phải gồm CẢ danh mục đã ẩn (xem `docBoLocSoChiPhi`).
  const { categoryIds, channelId, sources, sort, page } = docBoLocSoChiPhi(
    sp,
    new Set(categoriesAll.map((c) => c.id)),
  );

  const now = new Date();
  const kySo = kyDaTronNgay(range, now);
  const [summary, tongSoSanh, platformFeeEst, expensesPage, validOrderCount, recurringList] = await Promise.all([
    getExpenseSummary(range),
    // Kỳ chạm hôm nay: hai vế so kỳ đọc riêng, chỉ tính tới hôm qua. Kỳ đã trọn thì dùng luôn `summary`.
    kySo === null || kySo === range ? null : getExpenseSummary(kySo),
    sumPlatformFeeEst(range),
    getExpensesPage({
      range,
      // CÓ `danh_muc` trên URL thì LUÔN truyền mảng — kể cả rỗng (id rác/danh mục vừa bị xoá) để sổ ra 0
      // dòng. Lùi về `undefined` khi rỗng là bỏ lọc: sổ liệt kê MỌI khoản chi trong kỳ trong khi thanh lọc
      // vẫn hiện "Danh mục · 1" — sai mà trông như đúng.
      categoryIds: sp.danh_muc ? categoryIds : undefined,
      channelId,
      sources: sources.length ? sources : undefined,
      q: sp.q,
      sort,
      page,
    }),
    // Đếm đơn hợp lệ trong kỳ — ẩn dòng phí sàn tham khảo khi kỳ không có đơn.
    prisma.order.count({
      where: {
        orderedAt: { gte: range.from, lte: endOfDay(range.to) },
        status: { notIn: ["RETURNED", "CANCELLED"] },
      },
    }),
    // Danh sách mẫu định kỳ (đang chạy lẫn đã dừng) — ĐỘC LẬP range đang lọc, khối chỉ-đọc phía dưới.
    getRecurringExpenseList(),
  ]);

  // ?trang= vượt trang cuối (đang ở trang 5 rồi lọc lại còn 2 trang) ⇒ về trang cuối, không để bảng rỗng
  // kèm thanh phân trang biến mất. `tab` gắn lại cho chắc: mất nó là rơi về tab mặc định.
  veTrangCuoiNeuVuot({
    duongDan: "/tai-chinh",
    sp: { ...sp, tab: "chi-phi" },
    trang: page,
    tong: expensesPage.count,
    soDongMoiTrang: EXPENSE_PAGE_SIZE,
  });

  const isEmpty = summary.total === 0;
  const menu = <MenuSoChiPhi channels={channels} choPhepSua={choPhepSua} huyHieuNhapHang={huyHieuNhapHang} />;
  const nutThem = choPhepSua ? (
    <ExpenseAddButton categories={categories} channels={channels} theTinDung={theTinDung} mocKhoaSo={mocKhoaSo} coHoSoViShopeeAds={coHoSoVi} className={LOP_NUT_THEM} />
  ) : null;

  return (
    <div className="flex flex-col gap-3 md:gap-4">
      <ExpenseKpiCards
        summary={summary}
        soSanh={kySo === null ? null : { so: tongSoSanh ?? summary, range: kySo, boHomNay: kySo !== range }}
        tinDungTiktok={tinDungTiktok}
      />

      {isEmpty ? (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-hairline bg-white px-6 py-14 text-center">
          <h2 className="text-lg font-semibold text-tq-chu-dam">Chưa có khoản chi nào trong kỳ này</h2>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {choPhepSua && (
              <>
                <ExpenseAddButton categories={categories} channels={channels} theTinDung={theTinDung} mocKhoaSo={mocKhoaSo} coHoSoViShopeeAds={coHoSoVi} className={LOP_NUT_THEM} />
                <AdsImportButton channels={channels} variant="link" className="min-h-11 text-primary" />
              </>
            )}
            {menu}
          </div>
        </div>
      ) : (
        <>
          <ThanhTiLeDanhMuc
            breakdown={summary.breakdown}
            tong={summary.total}
            dangLoc={categoryIds}
            sp={sp}
            phiSan={validOrderCount > 0 ? platformFeeEst : null}
          />
          <ExpenseTable
            rows={expensesPage.rows}
            count={expensesPage.count}
            totalAmount={expensesPage.totalAmount}
            categories={categories}
            channels={channels}
            choPhepSua={choPhepSua}
            theTinDung={theTinDung}
            coHoSoViShopeeAds={coHoSoVi}
            mocM={mocNoPhaiTra}
            laChuShop={laChuShop}
            homNay={now}
            hanhDong={
              <>
                {nutThem}
                {menu}
              </>
            }
          />
        </>
      )}

      {/* Độc lập kỳ đang lọc ở trên — mẫu định kỳ là dữ liệu toàn cục, không theo range. */}
      <KhoanChiDinhKySection
        items={recurringList}
        choPhepSua={choPhepSua}
        boQuaNhapHang={boQuaNhapHang}
        boQuaTruocM={boQuaTruocM}
        mocNoPhaiTra={mocNoPhaiTra}
      />
    </div>
  );
}
