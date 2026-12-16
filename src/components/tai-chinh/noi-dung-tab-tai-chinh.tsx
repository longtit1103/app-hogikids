/**
 * Nội dung tab đang mở của `/tai-chinh` — CHỈ gọi loader của đúng tab đó (tab khác không truy vấn gì). Server
 * component async; mọi số lấy từ loader `src/lib/tai-chinh/doc-*` (cổng quyền từng khối nằm trong loader), ở đây
 * chỉ ghép props. Loader tự sinh chi phí định kỳ cho đúng các tháng tab cần TRƯỚC khi đọc (y trang cũ).
 */
import { ExpenseLedgerTab } from "@/components/finance/expense-ledger-tab";
import { TabLaiLo } from "@/components/tai-chinh/lai-lo/tab-lai-lo";
import { NoiDungTien60NgayGon } from "@/components/tai-chinh/tien-quy/khoi-tien-60-ngay-gon";
import { TabTienQuy } from "@/components/tai-chinh/tien-quy/tab-tien-quy";
import { TabTongQuan } from "@/components/tai-chinh/tong-quan/tab-tong-quan";
import { TabVayNo } from "@/components/tai-chinh/vay-no/tab-vay-no";
import type { DateRange } from "@/lib/date-range";
import type { ExpenseLedgerParams } from "@/lib/expenses/doc-bo-loc-so-chi-phi";
import { docMocM } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { prisma } from "@/lib/prisma";
import type { NguoiDung } from "@/lib/quyen/nguoi-dung-phien";
import { ngayMoSo } from "@/lib/so-quy/so-quy-queries";
import { docDuLieuLaiLo, docTinDungTiktokTrongKhoang } from "@/lib/tai-chinh/doc-du-lieu-lai-lo";
import { docDuLieuTienQuy } from "@/lib/tai-chinh/doc-du-lieu-tien-quy";
import { docDuLieuTongQuan } from "@/lib/tai-chinh/doc-du-lieu-tong-quan";
import { docDuLieuVayNo } from "@/lib/tai-chinh/doc-du-lieu-vay-no";
import type { DuLieuGhiNhanh, ViecCanLam } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";
import type { TabTaiChinh } from "@/lib/tai-chinh/tham-so-tai-chinh";

export type NoiDungTabTaiChinhProps = {
  tab: TabTaiChinh;
  quyen: QuyenTaiChinh;
  nd: NguoiDung;
  range: DateRange;
  /** Tham số URL đã chuẩn hoá về chuỗi (trang gọi `chuanHoaSearchParams`). */
  sp: ExpenseLedgerParams;
  now: Date;
  /** Promise Việc cần làm của trang (đã dùng cho huy hiệu thanh tab); null khi người xem không thấy Tổng quan. */
  viec: Promise<ViecCanLam[]> | null;
  /** Dữ liệu "+ Ghi" (không bao giờ reject) — tab Tiền & quỹ dùng lại cho modal sửa dòng ghi tay. */
  duGhiNhanh: Promise<DuLieuGhiNhanh>;
};

/**
 * Câu "Quảng cáo TikTok trả bằng gì" của thẻ Quỹ: đã bật nợ phải trả VÀ có mốc gắn TikTok Ads vào thẻ đã hiệu lực
 * (y thẻ Quỹ cũ: `the.some(t => t.gan.some(g => TIKTOK_ADS && tuNgay <= hôm nay))` trên MỌI thẻ, kể cả thẻ đóng).
 * Chỉ ngày + nền tảng — không số tiền nào.
 */
async function docAdsTiktokQuaThe(now: Date): Promise<boolean> {
  const [moc, soMocGan] = await Promise.all([
    docMocM(),
    prisma.ganNenTangThe.count({ where: { nenTang: "TIKTOK_ADS", tuNgay: { lte: now } } }),
  ]);
  return moc !== null && soMocGan > 0;
}

export async function NoiDungTabTaiChinh({ tab, quyen: q, nd, range, sp, now, viec, duGhiNhanh }: NoiDungTabTaiChinhProps) {
  switch (tab) {
    case "tong-quan": {
      const du = await docDuLieuTongQuan(range, q, nd, now, viec ?? undefined);
      return (
        <TabTongQuan
          du={du}
          quyen={q}
          homNay={now}
          khoiTien60Ngay={(lich) => <NoiDungTien60NgayGon lich={lich} />}
        />
      );
    }
    case "loi-lo":
      return <TabLaiLo du={await docDuLieuLaiLo(range, q, now)} homNay={now} />;
    case "tien": {
      const [du, ghi, adsTiktokQuaThe] = await Promise.all([
        docDuLieuTienQuy(range, q, now),
        q.suaDongTien ? duGhiNhanh : null,
        q.xemSoQuy ? docAdsTiktokQuaThe(now) : Promise.resolve(false),
      ]);
      // Modal sửa dòng ghi tay = form ĐANG CÓ; lựa chọn khoản vay/sổ/nợ chỉ có khi người xem có quyền ghi chúng
      // (`DuLieuGhiNhanh` đã cổng từng trường). Không `dong-tien:sua` ⇒ không ai sửa được dòng nào.
      const formSua = ghi
        ? {
            loans: ghi.loans ?? [],
            soTietKiem: ghi.soTietKiem ?? [],
            d0: du.quy?.soQuy.d0 ?? ghi.d0,
            noPhaiTra: ghi.noPhaiTra,
          }
        : null;
      return <TabTienQuy du={du} homNay={now} formSua={formSua} adsTiktokQuaThe={adsTiktokQuaThe} />;
    }
    case "vay-no": {
      const [du, d0] = await Promise.all([docDuLieuVayNo(q, now), ngayMoSo()]);
      return <TabVayNo du={du} quyen={q} daBat={du.khoi.mocM !== null} homNay={now} d0={d0} />;
    }
    case "chi-phi": {
      // Số tín dụng TikTok tặng trong câu "?" thẻ Quảng cáo là số Lãi/Lỗ ⇒ chỉ người xem được Lãi/Lỗ.
      // Lỗi đọc (bên trong là `calcPnl`) KHÔNG được kéo sập cả Sổ chi phí: rơi về câu "không có số" của thẻ Quảng cáo.
      const tinDungTiktok = q.xemLaiLo
        ? await docTinDungTiktokTrongKhoang(range, q).catch((e: unknown) => {
            console.error("[tai-chinh] không đọc được tín dụng TikTok cho Sổ chi phí — bỏ câu tín dụng", e);
            return null;
          })
        : null;
      return (
        <ExpenseLedgerTab
          sp={sp}
          range={range}
          choPhepSua={q.suaChiPhi}
          choPhepTruThe={q.suaSoQuy}
          laChuShop={q.laChuShop}
          tinDungTiktok={tinDungTiktok}
        />
      );
    }
  }
}
