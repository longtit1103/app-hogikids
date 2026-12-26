"use client";

/**
 * B3 — thác "Từ doanh thu đến lợi nhuận" (CHỈ chủ shop: bản che không có khối này trong DOM). Một markup:
 * từ 1280 là lưới 5 cột (nhãn · vệt thanh · số tiền · trên mỗi 100 đ · cùng kỳ); dưới 1280 là dạng điện thoại —
 * vệt thanh xuống dòng dưới nhãn, ẩn cột cùng kỳ, thêm hậu tố "trên 100 đ"/"đ làm mốc" (bản mẫu vỡ ở 768–1279 nên
 * mốc giữa theo spec §7). Mọi thanh dùng MỘT thang chung (100% = giá bán trước voucher).
 * Client chỉ vì hàng "Chi phí khác" bung/thu dòng con.
 */
import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { dongThacKenh, MAU_SOC, type CotCungKy, type DongThac } from "@/components/kenh/mot-kenh/dong-thac";
import { HoiKenh, HuyHieuDiem, HuyHieuPhanTram } from "@/components/kenh/mot-kenh/huy-hieu-kenh";
import { NGUONG_DIEM_HIEN_HUY_HIEU } from "@/lib/kenh/nguong-kenh";
import type { DongKenh } from "@/lib/kenh/kieu-du-lieu-kenh";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";

const COT_XL = "xl:grid-cols-[minmax(0,300px)_minmax(0,1fr)_120px_128px_148px]";
const NEN_SOC = "repeating-linear-gradient(45deg,#b9b9b9 0 4px,#d6d6d6 4px 8px)";

function OCungKy({ ck }: { ck: CotCungKy }) {
  if (ck.loai === "gach") return <span className="text-[#6b6b6b]">—</span>;
  if (ck.loai === "phan-tram") return <HuyHieuPhanTram nay={ck.nay} truoc={ck.truoc} tangLaTot />;
  if (ck.loai === "trung-tinh") return <span className="font-medium text-tq-chu">{ck.chu}</span>;
  const hienHuyHieu = ck.d != null && Math.abs(ck.d) >= NGUONG_DIEM_HIEN_HUY_HIEU;
  return (
    <>
      <span className="font-medium text-tq-chu">{ck.chu}</span>
      {hienHuyHieu ? <HuyHieuDiem d={ck.d} tangLaXau={ck.tangLaXau} /> : null}
    </>
  );
}

function VetThanh({ r }: { r: DongThac }) {
  const co = r.so !== 0 && !r.ghiChu;
  const rong = Math.max(Math.min(r.x1, 100) - r.x0, 0);
  return (
    <div
      aria-hidden
      data-vet
      className={cn(
        "relative col-span-2 row-start-2 mt-0.5 h-[18px]",
        "xl:col-span-1 xl:col-start-2 xl:row-start-1 xl:-my-2 xl:mt-0 xl:h-auto xl:self-stretch",
        r.ghiChu && "max-xl:hidden",
      )}
    >
      {r.vao != null && co ? <i className="absolute hidden w-0 border-l border-dashed border-[#9a9a9a] xl:block" style={{ left: `${r.vao}%`, top: 0, height: 10 }} /> : null}
      {co ? (
        <span
          data-thanh
          className="absolute top-px h-4 min-w-[3px] rounded-[3px] xl:top-2.5"
          style={{ left: `${r.x0}%`, width: `${rong}%`, background: r.mau === MAU_SOC ? NEN_SOC : r.mau }}
        />
      ) : r.vao != null ? (
        <i className="absolute inset-y-0 hidden w-0 border-l border-dashed border-[#9a9a9a] xl:block" style={{ left: `${r.vao}%` }} />
      ) : null}
      {r.ra != null && co ? <i className="absolute inset-y-0 top-[26px] hidden w-0 border-l border-dashed border-[#9a9a9a] xl:block" style={{ left: `${r.ra}%` }} /> : null}
    </div>
  );
}

function HangThac({ r, nay, bung, doiBung }: { r: DongThac; nay: DongKenh; bung: boolean; doiBung: () => void }) {
  const co = r.so !== 0;
  return (
    <div
      data-hang={r.khoa}
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-0.5 border-t border-[#f0f0f0] px-4 py-[9px] text-[13.5px] leading-5 xl:gap-x-3.5 xl:py-2",
        COT_XL,
        r.dam && "font-bold",
        r.ln && (r.am ? "bg-tq-xau-nen text-tq-xau-chu" : "bg-tq-tot-nen text-tq-tot-chu"),
        !co && !r.ghiChu && "text-[#6b6b6b]",
      )}
    >
      <div className={cn("col-start-1 row-start-1 flex min-w-0 flex-wrap items-center gap-x-0.5 xl:col-start-1", r.ln ? "" : "text-tq-chu-dam", r.ghiChu && "italic")}>
        <span className="w-4 flex-none font-medium opacity-80">{r.dau ?? ""}</span>
        {r.bung ? (
          <button
            type="button"
            aria-expanded={bung}
            onClick={doiBung}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-left font-[inherit] hover:underline hover:underline-offset-[3px] max-xl:-my-3 xl:min-h-5"
          >
            {r.nhan}
            <ChevronDown aria-hidden className={cn("size-3.5 text-[#4d4d4d] transition-transform", bung && "rotate-180")} />
          </button>
        ) : (
          <span>{r.nhan}</span>
        )}
        <HoiKenh khoa={r.hoi} nhan={r.nhan} />
        {r.lienKetPhiSan ? (
          <a
            href="#phi-san-tung-khoan"
            className="inline-flex min-h-11 items-center text-xs font-normal text-[#1d4f91] underline underline-offset-2 max-xl:basis-full max-xl:pl-[18px] xl:ml-2 xl:min-h-5 max-xl:-my-3.5"
          >
            xem từng khoản ↓
          </a>
        ) : null}
        {r.tinDung ? (
          <span className="basis-full pl-[18px] text-xs leading-[18px] font-normal text-tq-chu-phu">
            Sàn báo chi tiêu <span className="whitespace-nowrap">{formatVnd(r.tinDung.sanBao)}</span> − tín dụng TikTok tặng{" "}
            <span className="whitespace-nowrap">{formatVnd(r.tinDung.tinDung)}</span>
            <HoiKenh khoa="tin-dung-tang" nhan="Tín dụng TikTok tặng" />
          </span>
        ) : null}
        {r.dongPhu ? <span className="basis-full pl-[18px] text-xs leading-[18px] font-normal not-italic text-tq-chu-phu">{r.dongPhu}</span> : null}
        {r.bung && bung ? (
          <div className="mt-px grid basis-full grid-cols-[auto_auto] justify-start gap-x-3.5 gap-y-px pl-[18px] text-xs leading-[18px] font-normal text-tq-chu-phu">
            {nay.chiPhiKhacChiTiet.map((d) => (
              <FragmentoChiTiet key={d.nhan} nhan={d.nhan} soTien={d.soTien} />
            ))}
          </div>
        ) : null}
      </div>
      <VetThanh r={r} />
      <div className={cn("col-start-2 row-start-1 text-right whitespace-nowrap tabular-nums xl:col-start-3", r.ghiChu && "italic")}>
        {co ? formatVnd(r.so) : "—"}
      </div>
      <div
        className={cn(
          "col-span-2 row-start-3 mt-0.5 text-[12.5px] leading-[18px] whitespace-nowrap text-tq-chu-phu",
          "xl:col-span-1 xl:col-start-4 xl:row-start-1 xl:mt-0 xl:text-right xl:text-[13.5px] xl:leading-5 xl:text-tq-chu",
          r.ln && "font-semibold text-current xl:text-current",
          !co && !r.ghiChu && "text-[#6b6b6b] xl:text-[#6b6b6b]",
          r.ghiChu && "max-xl:hidden",
        )}
      >
        {r.m100 ?? ""}
        {r.hau && r.m100 && /^[\d−,]+$/.test(r.m100) ? (
          <span className="xl:hidden">{r.hau === "lam-moc" ? " đ làm mốc" : " trên 100 đ"}</span>
        ) : null}
      </div>
      <div className="hidden min-w-0 items-center gap-2 text-[13px] whitespace-nowrap xl:col-start-5 xl:flex">
        <OCungKy ck={r.ck} />
      </div>
    </div>
  );
}

function FragmentoChiTiet({ nhan, soTien }: { nhan: string; soTien: number }) {
  return (
    <>
      <span>{nhan}</span>
      <span className="text-right tabular-nums">{formatVnd(soTien)}</span>
    </>
  );
}

export function ThacLoiNhuanKenh({ nay, truoc }: { nay: DongKenh; truoc: DongKenh }) {
  const [bung, setBung] = useState(false);
  const dong = dongThacKenh(nay, truoc);
  const coSo = nay.doanhThu > 0 && nay.doanhThu + nay.voucher > 0;

  return (
    <section aria-labelledby="thac-tieu-de" id="thac-loi-nhuan" className="scroll-mt-20 rounded-xl bg-tq-the px-4 pt-3.5 pb-0 shadow-tq-the">
      <h2 id="thac-tieu-de" className="font-sans text-[15px] font-bold text-tq-chu-dam">
        Từ doanh thu đến lợi nhuận
      </h2>
      {coSo ? (
        <>
          <p className="mt-0.5 mb-2.5 text-[12.5px] text-tq-chu-phu">Mọi thanh dùng một thang: 100% = giá bán trước voucher.</p>
          <div className="-mx-4 overflow-hidden rounded-b-xl">
            <div className={cn("hidden items-end gap-x-3.5 border-t border-[#ebebeb] bg-[#f7f7f7] px-4 py-2 text-xs leading-[18px] font-medium text-tq-chu-phu xl:grid", COT_XL)}>
              <div>Khoản</div>
              <div>Thang so với giá bán trước voucher</div>
              <div className="text-right">Số tiền</div>
              <div className="text-right">
                Trên mỗi 100 đ
                <HoiKenh khoa="moi-100" nhan="Trên mỗi 100 đồng doanh thu" />
              </div>
              <div>Cùng kỳ (trên mỗi 100 đ)</div>
            </div>
            {dong.map((r) => (
              <HangThac key={r.khoa} r={r} nay={nay} bung={bung} doiBung={() => setBung((v) => !v)} />
            ))}
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center gap-1.5 px-4 py-9 text-center text-sm text-tq-chu-phu">
          <b className="text-[15px] font-semibold text-tq-chu-dam">Chưa có doanh thu trong kỳ này</b>
          Thác chỉ vẽ khi kênh có doanh thu để chia tỉ lệ.
        </div>
      )}
    </section>
  );
}
