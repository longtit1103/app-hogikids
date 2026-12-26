"use client";

/**
 * A3 — "Xếp hạng kênh", khối chính của trang. Sắp ở CLIENT theo `xep` (đổi nút ⇒ `history.replaceState` cập nhật
 * `?xep=`, không tải lại loader); hoà theo `Channel.sortOrder`. Bảng khi khung chứa ≥ 980px, dưới đó thẻ 4 tầng.
 * Trạng thái trống: không kênh nào đang bật ⇒ link Cài đặt; kỳ không phát sinh ⇒ chỉ dòng mờ "chưa có đơn trong kỳ".
 */
import Link from "next/link";
import { useMemo, useState } from "react";

import { HoiKenh, TieuDeKhoi } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import { COT_BANG_CHE, COT_BANG_CHU, HangXepHang, type HangView } from "@/components/kenh/so-kenh/hang-xep-hang-kenh";
import { chiSoHienThi, chiSoTruocCua, sapXepHienThi, tongHienThi, type DongHienThi } from "@/components/kenh/so-kenh/kieu-xem";
import { NhanMoi } from "@/components/tai-chinh/nhan-moi";
import { PHAN_100 } from "@/lib/kenh/chenh-diem-va-mau-kenh";
import type { ThamSoKy, ThongTinKenh, ThuTuXep } from "@/lib/kenh/kieu-du-lieu-kenh";
import { hrefSoKenh } from "@/lib/kenh/tham-so-kenh";
import { cn } from "@/lib/utils";

const NUT_XEP: { khoa: ThuTuXep; nhan: string }[] = [
  { khoa: "loi-nhuan", nhan: "Lợi nhuận" },
  { khoa: "doanh-thu", nhan: "Doanh thu" },
  { khoa: "so-don", nhan: "Số đơn" },
];

function TieuDeCot({ nhan, khoa, dangXep, hoi }: { nhan: string; khoa?: ThuTuXep; dangXep: ThuTuXep; hoi?: React.ReactNode }) {
  const la = khoa !== undefined && khoa === dangXep;
  return (
    <div className={cn("flex items-center gap-0.5", la && "font-semibold text-tq-chu-dam")}>
      {nhan}
      {la ? <span aria-hidden>&nbsp;▼</span> : null}
      {hoi}
    </div>
  );
}

export function XepHangKenh({
  nay,
  truoc,
  chuaPhatSinh,
  che,
  xepBanDau,
  kyThamSo,
  coKenhDangBat,
  xemCaiDat,
  homNay,
}: {
  nay: readonly DongHienThi[];
  truoc: readonly DongHienThi[];
  chuaPhatSinh: readonly ThongTinKenh[];
  che: boolean;
  xepBanDau: ThuTuXep;
  kyThamSo: ThamSoKy;
  coKenhDangBat: boolean;
  xemCaiDat: boolean;
  homNay: Date;
}) {
  const [xep, setXep] = useState<ThuTuXep>(xepBanDau);
  const nut = NUT_XEP.filter((n) => !(che && n.khoa === "loi-nhuan"));

  const hang = useMemo<HangView[]>(
    () =>
      sapXepHienThi(nay, xep, che).map((d, i) => ({
        id: d.id, ten: d.ten, mau: d.mau, daTat: d.daTat, hang: i + 1, a: chiSoHienThi(d), b: chiSoTruocCua(truoc, d),
      })),
    [nay, truoc, xep, che],
  );
  const tong = useMemo<HangView | null>(
    () => (nay.length === 0 ? null : { id: null, ten: "Tổng các kênh", mau: "", daTat: false, hang: null, a: tongHienThi(nay, che), b: tongHienThi(truoc, che) }),
    [nay, truoc, che],
  );

  const doiXep = (k: ThuTuXep) => {
    setXep(k);
    // Đổi thứ tự ở client, chỉ cập nhật URL (không điều hướng) để chia sẻ/tải lại giữ đúng thứ tự.
    window.history.replaceState(null, "", hrefSoKenh(kyThamSo, k));
  };

  return (
    <section aria-label="Xếp hạng kênh" className="@container min-w-0 overflow-hidden rounded-xl bg-tq-the shadow-tq-the">
      <div className="px-3 pt-3.5 pb-2.5 md:px-4">
        <TieuDeKhoi
          phai={
            <>
              <span className="text-[12.5px] text-tq-chu-phu">Xếp theo:</span>
              <div role="group" aria-label="Xếp theo" className="inline-flex overflow-hidden rounded-[10px] border border-[#d4d4d4] bg-white">
                {nut.map((n) => (
                  <button
                    key={n.khoa}
                    type="button"
                    aria-pressed={xep === n.khoa}
                    onClick={() => doiXep(n.khoa)}
                    className="min-h-11 border-r border-[#e8e8e8] px-3 text-[13px] whitespace-nowrap last:border-r-0 hover:bg-[#f7f7f7] aria-pressed:bg-[#1a1a1a] aria-pressed:font-semibold aria-pressed:text-white md:min-h-[34px]"
                  >
                    {n.nhan}
                  </button>
                ))}
              </div>
            </>
          }
        >
          Xếp hạng kênh
          <NhanMoi homNay={homNay} />
        </TieuDeKhoi>
        {che ? null : (
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12.5px] text-tq-chu-phu">
            <span>Mỗi 100 đ doanh thu:</span>
            {PHAN_100.map((p) => (
              <span key={p.khoa} className="inline-flex items-center gap-1.5">
                <i className="inline-block size-2.5 rounded-[3px]" style={{ background: p.mau }} />
                {p.nhan}
              </span>
            ))}
            <HoiKenh khoa="moi-100" nhan="Mỗi 100 đ doanh thu" />
          </div>
        )}
      </div>

      {!coKenhDangBat && hang.length === 0 ? (
        <div className="border-t border-[#f0f0f0] px-4 py-8 text-center text-[13.5px] text-tq-chu-phu">
          <p className="m-0 font-medium text-tq-chu-dam">Chưa có kênh nào đang bật</p>
          {xemCaiDat ? (
            <Link href="/cai-dat#kenh" className="mt-2 inline-flex min-h-11 items-center text-[13px] text-[#1d4f91] underline underline-offset-2">
              Bật kênh trong Cài đặt
            </Link>
          ) : null}
        </div>
      ) : (
        <>
          <div className={cn("hidden border-y border-[#ebebeb] bg-[#f7f7f7] px-4 py-[9px] text-xs font-medium text-tq-chu-phu @min-[980px]:items-center @min-[980px]:gap-x-2", hang.length > 0 && "@min-[980px]:grid", che ? COT_BANG_CHE : COT_BANG_CHU)}>
            <TieuDeCot nhan="Kênh" dangXep={xep} />
            {che ? null : <TieuDeCot nhan="Lợi nhuận kênh" khoa="loi-nhuan" dangXep={xep} hoi={<HoiKenh khoa="loi-nhuan-kenh" nhan="Lợi nhuận kênh" />} />}
            <TieuDeCot nhan="Doanh thu" khoa="doanh-thu" dangXep={xep} hoi={<HoiKenh khoa="kenh-doanh-thu" nhan="Doanh thu" />} />
            {che ? null : <TieuDeCot nhan="Mỗi 100 đ doanh thu" dangXep={xep} />}
            <TieuDeCot nhan="Mỗi đơn" dangXep={xep} />
            <TieuDeCot nhan="Hoàn/huỷ" dangXep={xep} hoi={<HoiKenh khoa="ti-le-hoan-huy" nhan="Hoàn/huỷ" />} />
            <div />
          </div>
          {hang.map((v) => (
            <HangXepHang key={v.id} v={v} che={che} kyThamSo={kyThamSo} xep={xep} />
          ))}
          {chuaPhatSinh.map((k) => (
            <div key={k.id} className="flex items-center gap-2 border-t border-[#f0f0f0] px-3 py-3.5 text-[13px] text-[#6b6b6b] md:px-4">
              <i aria-hidden className="inline-block size-2.5 flex-none rounded-full opacity-55" style={{ background: k.mau }} />
              <span>{k.ten} — chưa có đơn trong kỳ</span>
            </div>
          ))}
          {tong ? <HangXepHang v={tong} che={che} kyThamSo={kyThamSo} xep={xep} /> : null}
        </>
      )}
    </section>
  );
}
