/**
 * A1 — tiêu đề "Kênh" (ẩn trên điện thoại vì thanh trên đã ghi tên trang) + dòng kỳ "so cùng kỳ …" kèm "?".
 * Dòng kỳ LUÔN hiện: máy tính "Tháng này · 01/12 – 16/12/2026 · so cùng kỳ tháng trước 01/11 – 16/11/2026", điện thoại gọn
 * "1–16/12 · so 1–16/11".
 */
import { HoiKenh } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import { khoangNgayDai, khoangNgayGon } from "@/lib/kenh/khoang-ngay-kenh";
import { PageTitle } from "@/components/shell/page-title";
import type { ThongTinKy } from "@/lib/kenh/kieu-du-lieu-kenh";
import { cauSoCungKyKenh } from "@/lib/tai-chinh/tu-dien-thuat-ngu";

export function DauTrangSoKenh({ ky }: { ky: ThongTinKy }) {
  const gon = khoangNgayGon(ky.kySoSanh.tu, ky.kySoSanh.den);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <PageTitle title="Kênh" />
      <p className="m-0 flex flex-wrap items-center gap-x-1 text-[13px] text-tq-chu-phu">
        <span className="hidden md:inline">
          {ky.nhanKy ? `${ky.nhanKy} · ` : null}
          {khoangNgayDai(ky.kyTinh.tu, ky.kyTinh.den)} · so {ky.nhanKySoSanh} {khoangNgayDai(ky.kySoSanh.tu, ky.kySoSanh.den)}
        </span>
        <span className="md:hidden">
          {khoangNgayGon(ky.kyTinh.tu, ky.kyTinh.den)} · so {gon}
        </span>
        <HoiKenh khoa="kenh-so-cung-ky" nhan="So cùng kỳ" noiDung={cauSoCungKyKenh(ky.nhanKySoSanh, gon)} />
      </p>
    </div>
  );
}
