"use client";

/**
 * A2 — hàng thẻ số (full ngang) + [biểu đồ 7fr | Đáng chú ý 5fr]. Giữ trạng thái "thẻ nào đang chọn" cho biểu đồ.
 * Điện thoại/khung hẹp: Đáng chú ý nằm TRƯỚC biểu đồ (thứ tự DOM), từ 1024px đảo sang hai cột (biểu đồ trái).
 */
import { useState } from "react";

import { BieuDoNgayKenh } from "@/components/kenh/so-kenh/bieu-do-ngay-kenh";
import { DangChuY } from "@/components/kenh/so-kenh/dang-chu-y";
import { tongHienThi, type DongHienThi } from "@/components/kenh/so-kenh/kieu-xem";
import { CAC_THE, TheSoKenh, type KhoaChiSo } from "@/components/kenh/so-kenh/the-so-kenh";
import type { ChuoiNgayKenh, ChuoiNgayKenhChe, KetQuaKhoi, ThamSoKy } from "@/lib/kenh/kieu-du-lieu-kenh";
import type { NhanXetKenh } from "@/lib/kenh/nhan-xet-kenh";
import { cn } from "@/lib/utils";

export function KhuDauSoKenh({
  nay,
  truoc,
  che,
  chuoiNgay,
  nhanXet,
  kyThamSo,
  homNay,
}: {
  nay: readonly DongHienThi[];
  truoc: readonly DongHienThi[];
  che: boolean;
  chuoiNgay: Promise<KetQuaKhoi<(ChuoiNgayKenh | ChuoiNgayKenhChe)[]>>;
  nhanXet: NhanXetKenh[];
  kyThamSo: ThamSoKy;
  homNay: Date;
}) {
  const cacThe = CAC_THE.filter((t) => !(che && t.chiChuShop));
  const [chiSo, setChiSo] = useState<KhoaChiSo>(che ? "doanhThu" : "loiNhuan");
  const tongNay = tongHienThi(nay, che);
  const tongTruoc = tongHienThi(truoc, che);

  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      <div className="@container min-w-0">
        <div className={cn("grid grid-cols-2 gap-2.5 @min-[600px]:gap-3.5", cacThe.length === 3 ? "@min-[600px]:grid-cols-3" : "@min-[600px]:grid-cols-4")}>
          {cacThe.map((t, i) => (
            <div key={t.khoa} className={cn("min-w-0", cacThe.length === 3 && i === 2 && "col-span-2 @min-[600px]:col-span-1")}>
              <TheSoKenh mo={t} nay={tongNay} truoc={tongTruoc} dangChon={chiSo === t.khoa} onChon={setChiSo} />
            </div>
          ))}
        </div>
      </div>
      <div className="grid min-w-0 gap-3.5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start">
        <DangChuY nhanXet={nhanXet} kyThamSo={kyThamSo} homNay={homNay} className="lg:col-start-2 lg:row-start-1" />
        <BieuDoNgayKenh chuoiNgay={chuoiNgay} chiSo={chiSo} className="lg:col-start-1 lg:row-start-1" />
      </div>
    </div>
  );
}
