/** "Tất cả KOC": một trang dòng đã lọc và xếp sẵn. Điện thoại và khung hẹp: mỗi KOC một thẻ. */
import Link from "next/link";

import {
  BANG, chuKenhChinh, DAU_BANG, DONG, HoiKoc, LIEN_KET, mauLai, O, O_DAU_COT, O_TEN, phanTram, Phu, tenKoc, THAN_BANG,
} from "@/components/marketing/koc/dinh-dang-koc";
import { formatSoDem, formatVnd } from "@/lib/format";
import { NGUONG_IT_DON } from "@/lib/marketing/koc/can-xem-lai-koc";
import type { DongKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { hrefMarketing } from "@/lib/marketing/koc/tham-so-marketing";
import type { KhoaTuDienKoc } from "@/lib/marketing/koc/tu-dien-koc";
import { cn } from "@/lib/utils";

/** `truoc` = `null` khi kỳ so sánh không đủ dữ liệu KOC để so từng người. */
export function BangKoc({ ds, truoc, sp, coTien }: {
  ds: DongKoc[];
  truoc: ReadonlyMap<string, DongKoc> | null;
  sp: Record<string, string | undefined>;
  coTien: boolean;
}) {
  const cot = (nhan: React.ReactNode) => <th className={O_DAU_COT}>{nhan}</th>;
  return (
    <table className={BANG}>
      <thead className={DAU_BANG}>
        <tr>
          {cot("KOC")}
          {cot("Đơn")}
          {cot("Doanh thu")}
          {cot(<>Hoa hồng<HoiKoc khoa="koc-hoa-hong" nhan="Hoa hồng" /></>)}
          {cot(<>Hoàn<HoiKoc khoa="koc-hoan" nhan="Hoàn" /></>)}
          {cot(<>Hủy<HoiKoc khoa="koc-huy" nhan="Hủy" /></>)}
          {coTien ? (
            <>
              {cot(<>Mất vì hoàn<HoiKoc khoa="koc-mat-vi-hoan" nhan="Mất vì hoàn" /></>)}
              {cot(<>Lãi còn lại (trước quảng cáo)<HoiKoc khoa="koc-lai-con-lai" nhan="Lãi còn lại" /></>)}
            </>
          ) : null}
        </tr>
      </thead>
      <tbody className={THAN_BANG}>
        {ds.map((k) => (
          <tr key={k.koc} data-koc={k.koc} className={DONG}>
            <td className={O_TEN}>
              {/* Bề rộng tối thiểu để tên KOC không bị gãy giữa chữ khi bảng chật. */}
              <span className="block @min-[680px]:min-w-[8.5rem]">
                <Link href={hrefMarketing(sp, { creator: k.koc })} scroll={false} className={cn(LIEN_KET, "inline-flex min-h-11 items-center font-semibold [overflow-wrap:anywhere] md:min-h-0")}>
                  {tenKoc(k.koc)}
                </Link>
              </span>
              <Phu className="whitespace-normal">
                {k.don < NGUONG_IT_DON ? "Ít đơn, theo dõi thêm" : chuKenhChinh(k.kenhChinh).replace(/^c/, "C")}
              </Phu>
            </td>
            <O nhan="Đơn">
              {formatSoDem(k.don)}
              {truoc ? <Phu>trước: {formatSoDem(truoc.get(k.koc)?.don ?? 0)}</Phu> : null}
            </O>
            <O nhan="Doanh thu">{formatVnd(k.doanhThu)}</O>
            <O nhan="Hoa hồng">{formatVnd(k.hoaHong)}</O>
            <O nhan="Hoàn">
              {formatSoDem(k.hoan)}
              <Phu>{phanTram(k.hoan, k.don)}</Phu>
            </O>
            <O nhan="Hủy">{formatSoDem(k.huy)}</O>
            {k.tien ? (
              <>
                <O nhan="Mất vì hoàn" rong>
                  {k.tien.matViHoan === 0 && k.tien.donChuaChotPhi > 0 ? (
                    <span className="block text-xs whitespace-normal text-tq-chu-phu">chưa ghi phí, {k.tien.donChuaChotPhi} đơn</span>
                  ) : (
                    <>
                      {formatVnd(k.tien.matViHoan)}
                      {k.tien.donChuaChotPhi > 0 ? <Phu>{k.tien.donChuaChotPhi} đơn chưa ghi phí</Phu> : null}
                    </>
                  )}
                </O>
                <O nhan="Lãi còn lại (trước quảng cáo)" rong className={mauLai(k.tien.lai)}>
                  {formatVnd(k.tien.lai)}
                  {k.tien.donThieuGiaVon > 0 ? <Phu className="text-[#7a4f01]">thiếu giá vốn</Phu> : null}
                </O>
              </>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Dạng thẻ không có hàng tiêu đề cột ⇒ đặt các dấu "?" của cột ở một dòng cuối bảng. */
export function GiaiThichCot({ coTien }: { coTien: boolean }) {
  const cot: [KhoaTuDienKoc, string][] = [["koc-hoa-hong", "Hoa hồng"], ["koc-hoan", "Hoàn"], ["koc-huy", "Hủy"]];
  if (coTien) cot.push(["koc-mat-vi-hoan", "Mất vì hoàn"]);
  return (
    <p className="m-0 mt-3 flex flex-wrap gap-x-5 gap-y-6 text-xs text-tq-chu-phu @min-[680px]:hidden">
      {cot.map(([khoa, nhan]) => (
        <span key={khoa} className="whitespace-nowrap">
          {nhan}
          <HoiKoc khoa={khoa} nhan={nhan} />
        </span>
      ))}
    </p>
  );
}
