import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { KhungNhapXuatKho } from "@/components/nhap-xuat-kho/khung-nhap-xuat-kho";
import { chuanHoaSearchParams, type SearchParamsTho } from "@/lib/chuan-hoa-search-params";
import { clampRangeEndToNow } from "@/lib/date-range";
import { docLuaChonDaLuu } from "@/lib/date-range-cookie-server";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { giaiKyGocKenh } from "@/lib/kenh/tham-so-kenh";
import { docNhapXuatKho } from "@/lib/nhap-xuat-kho/doc-nhap-xuat-kho";
import { DUONG_DAN_NHAP_XUAT_KHO, giaiThamSoNhapXuatKho } from "@/lib/nhap-xuat-kho/tham-so-nhap-xuat-kho";
import { yeuCauQuyenTrang } from "@/lib/quyen/cong-trang";
import { coQuyen } from "@/lib/quyen/nguoi-dung-phien";
import { giuKyTuThamSo, hrefSanPham, TRANG_THAI_MAC_DINH } from "@/lib/san-pham/tham-so-san-pham";

type ThamSoTrang = SearchParamsTho<{
  q?: string; loai?: string; chieu?: string; ma?: string; sp?: string; trang?: string; tu?: string; den?: string; range?: string;
}>;

/**
 * `/san-pham/nhap-xuat` — xem lại từng lần hàng vào, hàng ra của mỗi mã. CHỈ XEM: nhập, xuất, kiểm hàng làm ở Pancake.
 * Kỳ theo bộ chọn kỳ toàn cục. Nguồn là kho thô kéo mỗi đêm nên việc trong ngày chưa có ở đây.
 */
export default async function NhapXuatKhoPage({ searchParams }: { searchParams: Promise<ThamSoTrang> }) {
  const nd = await yeuCauQuyenTrang(DUONG_DAN_NHAP_XUAT_KHO, "san-pham:xem");
  const coQuyenGiaVon = coQuyen(nd, "gia-von-loi-nhuan:xem");

  const sp = chuanHoaSearchParams(await searchParams);
  const now = new Date();
  const { rangeGoc } = giaiKyGocKenh(sp, now, await docLuaChonDaLuu(now));
  const ky = clampRangeEndToNow(rangeGoc, now);
  const giuKy = giuKyTuThamSo(sp);
  const loc = giaiThamSoNhapXuatKho(sp);
  const kq = await docNhapXuatKho({ ky, loc, coQuyenGiaVon });

  return (
    <div className="flex flex-col gap-3 md:gap-4">
      <div className="flex items-center gap-1.5">
        <Link
          href={hrefSanPham(TRANG_THAI_MAC_DINH, giuKy)}
          aria-label="Về trang Sản phẩm"
          className="-ml-2.5 grid size-11 flex-none place-items-center rounded-lg text-tq-chu-phu hover:bg-surface-soft hover:text-ink print:hidden"
        >
          <ArrowLeft className="size-5" aria-hidden />
        </Link>
        <div className="min-w-0">
          <h1 className="font-serif text-xl leading-tight text-ink md:text-2xl">Nhập – xuất kho</h1>
          <p className="text-xs text-muted-foreground md:text-sm" data-du-lieu-toi>
            {kq.dongBoLuc ? `Dữ liệu tới ${formatNgayVn(kq.dongBoLuc, "HH:mm dd/MM")}` : "Chưa lấy được lịch sử kho nào từ Pancake"}
          </p>
        </div>
      </div>
      <KhungNhapXuatKho kq={kq} loc={loc} giuKy={giuKy} ky={ky} now={now} />
    </div>
  );
}
