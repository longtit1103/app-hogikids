/**
 * B1 — đầu trang một kênh: đường dẫn "Kênh / tên", h1 chấm màu + nhãn "Đã tắt" + badge phí % (kênh ước phí),
 * bộ chuyển kênh, dòng kỳ (máy tính: tên kỳ đang chọn + khoảng ngày; điện thoại: gọn; kèm "?"), "Sửa kênh trong
 * Cài đặt" (`cai-dat:xem`) và nút "+ Ghi chi phí quảng cáo" (`chi-phi:sua`, truyền từ ngoài vì cần dữ liệu form). Điện thoại: h1 ẩn (thanh trên
 * đã ghi "Kênh"; tên kênh nằm ở đường dẫn + chip đang chọn), nút chính full rộng ở TRÊN, nút phụ ở dưới.
 */
import Link from "next/link";
import { Settings } from "lucide-react";

import { BoChuyenKenh } from "@/components/kenh/mot-kenh/bo-chuyen-kenh";
import { HoiKenh } from "@/components/kenh/mot-kenh/huy-hieu-kenh";
import { buttonVariants } from "@/components/ui/button";
import { khoangNgayDai, khoangNgayGon } from "@/lib/kenh/khoang-ngay-kenh";
import type { QuyenThaoTacKenh, ThongTinKenh, ThongTinKy } from "@/lib/kenh/kieu-du-lieu-kenh";
import { formatPercent } from "@/lib/format";
import { cauSoCungKyKenh } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

export function DauTrangKenh({
  kenh,
  boChuyenKenh,
  ky,
  quyen,
  nutGhiChiPhi,
}: {
  kenh: ThongTinKenh;
  boChuyenKenh: ThongTinKenh[];
  ky: ThongTinKy;
  quyen: QuyenThaoTacKenh;
  /** Nút "+ Ghi chi phí quảng cáo" đã dựng (null khi thiếu quyền sửa chi phí). */
  nutGhiChiPhi: React.ReactNode;
}) {
  const { kyTinh, kySoSanh } = ky;
  const khoangSoSanhNgan = khoangNgayGon(kySoSanh.tu, kySoSanh.den);
  const chamMau = <i aria-hidden className="size-3.5 shrink-0 rounded-full" style={{ backgroundColor: kenh.mau }} />;

  return (
    <div className="mb-3.5 flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0 flex-[1_1_660px]">
        <nav aria-label="Đường dẫn" className="mb-1.5 flex items-center gap-1.5 text-[13px] text-tq-chu-phu">
          <Link href="/kenh" className="inline-flex min-h-11 min-w-11 items-center rounded-md pr-0.5 hover:text-tq-chu-dam hover:underline md:min-h-7 md:min-w-0">
            Kênh
          </Link>
          <span aria-hidden>/</span>
          <span aria-current="page" className="inline-flex items-center gap-1.5 font-semibold text-tq-chu-dam">
            <span className="md:hidden">{chamMau}</span>
            {kenh.ten}
            {!kenh.dangBat ? <span className="rounded-md bg-surface-soft px-1.5 py-px text-xs font-medium text-muted-foreground md:hidden">Đã tắt</span> : null}
          </span>
        </nav>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div data-slot="page-title" className="hidden flex-wrap items-center gap-2.5 md:flex print:flex">
            {chamMau}
            <h1 className="font-sans text-2xl leading-tight font-semibold tracking-[-0.3px] text-tq-chu-dam">{kenh.ten}</h1>
            {kenh.phiUocTinhPct !== null ? (
              <span className="rounded-md bg-surface-cream-strong px-2 py-0.5 text-xs font-medium text-ink">
                Phí sàn {formatPercent(kenh.phiUocTinhPct)}
              </span>
            ) : null}
            {!kenh.dangBat ? <span className="rounded-md bg-surface-soft px-2 py-0.5 text-xs font-medium text-muted-foreground">Đã tắt</span> : null}
          </div>
          <BoChuyenKenh cacKenh={boChuyenKenh} dangXem={kenh.id} ky={ky.thamSo} />
        </div>
        <p className="mt-1.5 text-[13px] text-tq-chu-phu">
          <span className="hidden md:inline">
            {ky.nhanKy ? `${ky.nhanKy} · ` : null}
            {khoangNgayDai(kyTinh.tu, kyTinh.den)} · so {ky.nhanKySoSanh} {khoangNgayDai(kySoSanh.tu, kySoSanh.den)}
          </span>
          <span className="md:hidden">
            {khoangNgayGon(kyTinh.tu, kyTinh.den)} · so {khoangSoSanhNgan}
          </span>
          <HoiKenh khoa="kenh-so-cung-ky" nhan="So cùng kỳ" noiDung={cauSoCungKyKenh(ky.nhanKySoSanh, khoangSoSanhNgan)} />
        </p>
      </div>
      {nutGhiChiPhi || quyen.xemCaiDat ? (
        <div className="flex w-full flex-none flex-col-reverse gap-2 md:w-auto md:flex-row md:items-center">
          {quyen.xemCaiDat ? (
            <Link
              href="/cai-dat#kenh"
              className={cn(buttonVariants({ variant: "outline" }), "min-h-11 justify-center md:min-h-8")}
            >
              <Settings aria-hidden />
              Sửa kênh trong Cài đặt
            </Link>
          ) : null}
          {nutGhiChiPhi}
        </div>
      ) : null}
    </div>
  );
}
