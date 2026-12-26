/**
 * Tab Lãi/Lỗ của `/tai-chinh` (spec §3, §6): bốn thẻ số · biểu đồ 12 tháng (stream) · bảng cây thật · "Cách đọc
 * bảng". Kỳ = trọn tháng chứa `range.to` (gồm khoản ghi trước), so `kySoSanh` — do loader dựng sẵn trong `ky`.
 *
 * Server component: nhận `chuoi12` là Promise (loader không chờ phần nặng) và đọc bằng `use` trong `<Suspense>`.
 * Giữ từ tab cũ: tháng rỗng ⇒ thẻ rỗng + "Đồng bộ ngay" (khi `dongBo`) + không nút Xuất; chú thích tín dụng TikTok
 * dưới dòng tín dụng; đầu trang in; Xuất Excel/In qua `ReportExportButtons`.
 */
import { Suspense, use } from "react";

import { ReportExportButtons } from "@/components/bao-cao/report-export-buttons";
import { SyncNowButton } from "@/components/shell/sync-now-button";
import { BangLaiLo } from "@/components/tai-chinh/lai-lo/bang-lai-lo";
import { BieuDo12Thang } from "@/components/tai-chinh/lai-lo/bieu-do-12-thang";
import { CachDocBang } from "@/components/tai-chinh/lai-lo/cach-doc-bang";
import { DongHoanMotPhan } from "@/components/tai-chinh/lai-lo/dong-hoan-mot-phan";
import { DongPhiHoanGhiNham } from "@/components/tai-chinh/lai-lo/dong-phi-hoan-ghi-nham";
import { DauTrangIn } from "@/components/tai-chinh/lai-lo/dau-trang-in";
import { TheSoLaiLo } from "@/components/tai-chinh/lai-lo/the-so-lai-lo";
import { isPnlMonthEmpty, type PnlLineItem } from "@/lib/reports/pnl-line-items";
import { pnlPercentBase } from "@/lib/reports/pnl-percent-base";
import { huyHieuSoSanh, tiLeDoanhThu } from "@/lib/tai-chinh/huy-hieu-so-sanh";
import type { DiemChuoiLaiLo, DuLieuLaiLo } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { cauCanhBaoTinDung, cauTiLeQuangCao } from "@/lib/tai-chinh/nhan-dong-lai-lo";

/** Giá trị (dương) của một dòng cây theo id; vắng ⇒ 0. */
const giaTriDong = (items: PnlLineItem[], id: string): number => items.find((i) => i.id === id)?.value ?? 0;

function BieuDoCho({ chuoi12, thangChon, homNay }: { chuoi12: Promise<DiemChuoiLaiLo[]>; thangChon: Date; homNay: Date }) {
  const chuoi = use(chuoi12);
  return <BieuDo12Thang chuoi={chuoi} thangChon={thangChon} homNay={homNay} />;
}

export function TabLaiLo({ du, homNay }: { du: DuLieuLaiLo; homNay: Date }) {
  const { ky, b, bSoSanh, items, itemsSoSanh, gmv, canhBaoTinDung, hoanMotPhan, phiHoanGhiNham, hrefXuat, dongBo, chuoi12 } = du;

  if (isPnlMonthEmpty(b) || items.length === 0) {
    return (
      <div className="flex flex-col gap-3.5">
        <DauTrangIn ky={ky} />
        <div className="flex flex-col items-center gap-3 rounded-xl bg-tq-the px-6 py-16 text-center shadow-tq-the">
          <p className="text-sm text-tq-chu-phu">
            Chưa có dữ liệu tháng {ky.tinh.from.getMonth() + 1}/{ky.tinh.from.getFullYear()}
          </p>
          <SyncNowButton choPhepDongBo={dongBo} />
        </div>
      </div>
    );
  }

  const doanhThu = pnlPercentBase(b);
  const doanhThuSoSanh = pnlPercentBase(bSoSanh);
  const chiPhiVanHanh = giaTriDong(items, "opex");
  const nhanSoSanhThe = ky.cungKy !== null ? `so ${ky.cungKy}` : ky.nhanSoSanh;
  const tiLeLoiNhuanRong = tiLeDoanhThu(b.netProfit, doanhThu);

  return (
    <div className="flex flex-col gap-3.5">
      <DauTrangIn ky={ky} />
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <p className="text-xs text-tq-chu-phu md:hidden">
          {ky.nhanKy} · {ky.nhanSoSanh}
        </p>
        <div className="ml-auto">
          <ReportExportButtons hasData href={hrefXuat} />
        </div>
      </div>

      <section aria-label="Bốn số chính của kỳ" className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3.5">
        <TheSoLaiLo
          nhan="Doanh thu"
          khoa="doanh-thu"
          soTien={doanhThu}
          huyHieu={huyHieuSoSanh(doanhThu, doanhThuSoSanh, true)}
          dongPhu={nhanSoSanhThe}
        />
        <TheSoLaiLo
          nhan="Lợi nhuận gộp"
          khoa="ln-gop"
          soTien={b.grossProfit}
          huyHieu={huyHieuSoSanh(b.grossProfit, bSoSanh.grossProfit, true)}
          dongPhu={tiLeDoanhThu(b.grossProfit, doanhThu)}
        />
        <TheSoLaiLo
          nhan="Chi phí vận hành"
          khoa="cp-van-hanh"
          soTien={chiPhiVanHanh}
          huyHieu={huyHieuSoSanh(chiPhiVanHanh, giaTriDong(itemsSoSanh, "opex"), false)}
          dongPhu={cauTiLeQuangCao(giaTriDong(items, "ads"), doanhThu)}
        />
        <TheSoLaiLo
          nhan="Lợi nhuận ròng"
          khoa="ln-rong"
          soTien={b.netProfit}
          huyHieu={huyHieuSoSanh(b.netProfit, bSoSanh.netProfit, true)}
          dongPhu={[tiLeLoiNhuanRong, ky.dangChay ? "tạm tính" : null].filter(Boolean).join(" · ") || null}
          tongLoiNhuan
        />
      </section>

      <div className="print:hidden">
        <Suspense fallback={<div aria-hidden className="h-[310px] animate-pulse rounded-xl bg-tq-the shadow-tq-the" />}>
          <BieuDoCho chuoi12={chuoi12} thangChon={ky.tinh.from} homNay={homNay} />
        </Suspense>
      </div>

      <BangLaiLo
        ky={ky}
        items={items}
        itemsSoSanh={itemsSoSanh}
        doanhThu={doanhThu}
        canhBaoTinDung={canhBaoTinDung ? cauCanhBaoTinDung(canhBaoTinDung) : null}
      />
      <DongPhiHoanGhiNham du={phiHoanGhiNham} />
      <DongHoanMotPhan du={hoanMotPhan} />
      <CachDocBang doanhSoDatHang={gmv} />
    </div>
  );
}
