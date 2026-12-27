"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { MAU_CHU_PHU, MAU_KY_TRUOC, MAU_TRANG_THAI } from "@/components/trang-chu/mau-trang-chu";
import { formatPercent, formatSoDem } from "@/lib/format";
import {
  nhanCot,
  nhanTrucCot,
  tongCacCot,
  type BieuDoDonHang as DuBieuDo,
  type CotDon,
  type DonViCot,
  type NhomDon,
  type SoDonTheoNhom,
} from "@/lib/orders/cot-bieu-do-don-hang";

const TIEU_DE: Record<DonViCot, string> = { ngay: "Đơn theo ngày", tuan: "Đơn theo tuần", thang: "Đơn theo tháng" };
const TEN_COT: Record<DonViCot, string> = { ngay: "Ngày", tuan: "Tuần", thang: "Tháng" };

const NHOM: readonly { khoa: NhomDon; nhan: string; mau: string }[] = [
  { khoa: "hopLe", nhan: "Hợp lệ", mau: MAU_TRANG_THAI.COMPLETED },
  { khoa: "hoan", nhan: "Hoàn", mau: MAU_TRANG_THAI.RETURNED },
  { khoa: "huy", nhan: "Hủy", mau: MAU_TRANG_THAI.CANCELLED },
];

type CheDo = "tatCa" | "hoan" | "huy";
const CHE_DO: readonly { khoa: CheDo; nhan: string }[] = [
  { khoa: "tatCa", nhan: "Tất cả" },
  { khoa: "hoan", nhan: "Hoàn" },
  { khoa: "huy", nhan: "Hủy" },
];

const tongNhom = (s: SoDonTheoNhom) => s.hopLe + s.hoan + s.huy;
/** "9 (2,9%)"; tổng 0 ⇒ chỉ "0" (không chia 0). */
const soVaTiLe = (so: number, tong: number) =>
  tong > 0 ? `${formatSoDem(so)} (${formatPercent((so / tong) * 100)})` : formatSoDem(so);

type DiemVe = CotDon & { truc: string };

/** Ô chi tiết của một cột: luôn đủ ba nhóm + tổng, kể cả khi biểu đồ chỉ đang vẽ Hoàn hoặc Hủy. */
export function OChiTietCot(props: { active?: boolean; payload?: ReadonlyArray<{ payload?: CotDon }>; donVi: DonViCot }) {
  const cot = props.payload?.[0]?.payload;
  if (!props.active || !cot) return null;
  const tong = tongNhom(cot);
  return (
    <div data-testid="o-chi-tiet-bieu-do-don" className="rounded-lg bg-tq-the px-3 py-2 text-[12px] shadow-tq-the">
      <div className="mb-1 font-semibold text-tq-chu-dam">{nhanCot(cot, props.donVi)}</div>
      {NHOM.map((n) => (
        <div key={n.khoa} className="flex items-center justify-between gap-4 text-tq-chu">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-2 rounded-[2px]" style={{ background: n.mau }} />
            {n.nhan}
          </span>
          <span className="font-medium tabular-nums">{soVaTiLe(cot[n.khoa], tong)}</span>
        </div>
      ))}
      <div className="mt-1 flex justify-between gap-4 border-t border-black/[0.06] pt-1 font-semibold text-tq-chu-dam">
        <span>Tổng</span>
        <span className="tabular-nums">{formatSoDem(tong)} đơn</span>
      </div>
    </div>
  );
}

/**
 * Khối "Đơn theo ngày/tuần/tháng" giữa thẻ số và danh sách: cột xếp chồng hợp lệ / hoàn / hủy của mọi bộ lọc TRỪ trạng
 * thái — cùng tập đơn với số đếm trên tab. Nút Hoàn / Hủy chỉ đổi cách vẽ (trục riêng cho số nhỏ), không lọc danh sách
 * và không ghi URL. `du = null` ⇒ đọc lỗi: nói ra một dòng, danh sách đơn bên dưới vẫn dùng bình thường.
 */
export function BieuDoDonHang({ du }: { du: DuBieuDo | null }) {
  const [cheDo, setCheDo] = useState<CheDo>("tatCa");
  const tong = tongCacCot(du?.cot ?? []);
  const tongDon = tongNhom(tong);

  if (!du || tongDon === 0) {
    return (
      <section
        aria-label="Biểu đồ đơn"
        data-testid="bieu-do-don-hang"
        className="rounded-xl bg-tq-the px-4 py-3 text-[13px] text-tq-chu-phu shadow-tq-the"
      >
        {du ? "Chưa có đơn nào trong kỳ này" : "Không đọc được biểu đồ đơn — tải lại trang sau ít phút."}
      </section>
    );
  }

  const { donVi, cot } = du;
  const tieuDe = TIEU_DE[donVi];
  const diem: DiemVe[] = cot.map((c) => ({ ...c, truc: nhanTrucCot(c, donVi) }));
  const dangVe = cheDo === "tatCa" ? NHOM : NHOM.filter((n) => n.khoa === cheDo);

  return (
    <section aria-label={tieuDe} data-testid="bieu-do-don-hang" className="rounded-xl bg-tq-the p-3 shadow-tq-the sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 className="font-sans text-sm font-semibold tracking-normal text-tq-chu-dam">{tieuDe}</h2>
        <div role="group" aria-label="Loại đơn trên biểu đồ" className="flex gap-1.5">
          {CHE_DO.map((c) => (
            <button
              key={c.khoa}
              type="button"
              aria-pressed={c.khoa === cheDo}
              onClick={() => setCheDo(c.khoa)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[#c9c9c9] bg-white px-3 text-[13px] whitespace-nowrap hover:bg-[#f7f7f7] aria-pressed:border-[#1a1a1a] aria-pressed:bg-[#1a1a1a] aria-pressed:text-white md:min-h-[34px]"
            >
              {c.nhan}
            </button>
          ))}
        </div>
      </div>

      <ul data-testid="chu-thich-bieu-do-don" className="mt-2 mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-tq-chu">
        {NHOM.map((n) => (
          <li key={n.khoa} data-nhom={n.khoa} className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: n.mau }} />
            <span>
              {n.nhan} <b className="font-semibold tabular-nums text-tq-chu-dam">{soVaTiLe(tong[n.khoa], tongDon)}</b>
            </span>
          </li>
        ))}
      </ul>

      <div className="h-[140px] w-full md:h-[200px]" data-testid="vung-ve-bieu-do-don">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={diem} margin={{ top: 6, right: 4, bottom: 0, left: 0 }} barCategoryGap="20%">
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={MAU_KY_TRUOC} />
            <XAxis dataKey="truc" tickLine={false} axisLine={false} interval="equidistantPreserveStart" minTickGap={10} height={22} tick={{ fontSize: 11, fill: MAU_CHU_PHU }} />
            <YAxis
              width={36}
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 11, fill: MAU_CHU_PHU }}
              tickFormatter={(v: number) => formatSoDem(v)}
            />
            <Tooltip content={<OChiTietCot donVi={donVi} />} cursor={{ fill: "rgba(0,0,0,0.05)" }} isAnimationActive={false} />
            {dangVe.map((n) => (
              <Bar key={n.khoa} dataKey={n.khoa} name={n.nhan} stackId="don" fill={n.mau} maxBarSize={36} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>

      <p className="mt-2 text-[11.5px] text-tq-chu-phu">
        Tính theo ngày khách đặt đơn; các ngày gần đây có thể còn tăng số hoàn vì hàng chưa kịp quay về.
      </p>

      {/* Bản chữ cho trình đọc màn hình: SVG không đọc được từng cột. */}
      <div className="sr-only">
        <table>
          <caption>{tieuDe}: số đơn hợp lệ, hoàn, hủy</caption>
          <thead>
            <tr>
              <th scope="col">{TEN_COT[donVi]}</th>
              {NHOM.map((n) => (
                <th key={n.khoa} scope="col">
                  {n.nhan}
                </th>
              ))}
              <th scope="col">Tổng</th>
            </tr>
          </thead>
          <tbody>
            {cot.map((c) => (
              <tr key={c.tu}>
                <th scope="row">{nhanCot(c, donVi)}</th>
                {NHOM.map((n) => (
                  <td key={n.khoa}>{formatSoDem(c[n.khoa])}</td>
                ))}
                <td>{formatSoDem(tongNhom(c))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
