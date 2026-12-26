"use client";

/**
 * A5 phải — "Từ lợi nhuận các kênh đến lợi nhuận ròng của shop" (chỉ chủ shop): từng kênh → tổng → trừ chi phí
 * chung chưa chia về kênh (bung/thu, mặc định BUNG) → cộng thu nhập tài chính → lợi nhuận ròng (dòng cuối nền tối,
 * huy hiệu so cùng kỳ). Số lấy trọn từ loader — khớp TỪNG ĐỒNG; "Chênh lệch chưa giải thích" khác 0 ⇒ dòng ĐỎ và
 * `console.error` (không giấu). Chân khối dẫn sang bảng Lãi/Lỗ cùng kỳ.
 */
import Link from "next/link";
import { Suspense, use, useEffect, useState } from "react";

import { HoiKenh, HuyHieuPhanTram, KHOI, Tien, TieuDeKhoi } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import { HopLoiKhoi, KhungChoKhoi } from "@/components/kenh/so-kenh/hop-loi-khoi";
import { NhanMoi } from "@/components/tai-chinh/nhan-moi";
import type { CauNoiLoiNhuanRong, KetQuaKhoi, ThamSoKy } from "@/lib/kenh/kieu-du-lieu-kenh";
import { cn } from "@/lib/utils";

function DongPhep({ ma, dau, children, so, am, con, tong }: { ma?: string; dau?: string; children: React.ReactNode; so: number; am?: boolean; con?: boolean; tong?: boolean }) {
  return (
    <div
      data-dong={ma}
      className={cn(
        "grid min-h-11 grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-x-2 border-b border-[#f0f0f0] py-[9px] text-sm",
        con && "min-h-9 py-1.5 text-tq-chu",
        tong && "mt-0.5 border-t border-t-[#9a9a9a] bg-[#fafafa] font-bold",
      )}
    >
      <span aria-hidden className="text-center font-bold text-tq-chu-phu">
        {dau}
      </span>
      <span className={cn("flex min-w-0 flex-wrap items-center gap-0.5", con && "pl-3")}>{children}</span>
      <span className={cn("text-right font-semibold whitespace-nowrap text-tq-chu-dam", con && "font-medium text-tq-chu", am && "text-tq-xau-chu")}>
        <Tien v={so} />
      </span>
    </div>
  );
}

function NoiDung({ khoi, kyThamSo }: { khoi: Promise<KetQuaKhoi<CauNoiLoiNhuanRong>>; kyThamSo: ThamSoKy }) {
  const kq = use(khoi);
  const [bung, setBung] = useState(true);
  const chenh = kq.ok ? kq.duLieu.chenhLechChuaGiaiThich : 0;
  useEffect(() => {
    if (chenh !== 0) console.error(`Cầu nối lợi nhuận ròng: chênh lệch chưa giải thích = ${chenh} ₫ (phải bằng 0).`);
  }, [chenh]);
  if (!kq.ok) return <HopLoiKhoi loi={kq.loi} ten="từ lợi nhuận các kênh đến lợi nhuận ròng" />;
  const c = kq.duLieu;
  const hrefLaiLo = `/tai-chinh?${new URLSearchParams({ tab: "loi-lo", ...(kyThamSo.tu && kyThamSo.den ? { tu: kyThamSo.tu, den: kyThamSo.den } : kyThamSo.range ? { range: kyThamSo.range } : {}) }).toString()}`;
  return (
    <div>
      {c.kenh.map((k, i) => (
        <DongPhep key={k.id} ma={`kenh-${k.id}`} dau={i ? "+" : ""} so={k.loiNhuan} am={k.loiNhuan < 0}>
          {k.ten}
          {k.daTat ? <span className="ml-1.5 rounded-md bg-[#ececec] px-1.5 py-px text-[11px] font-medium text-tq-chu-phu">đã tắt</span> : null}
        </DongPhep>
      ))}
      <DongPhep ma="tong-kenh" dau="=" so={c.tongLoiNhuanCacKenh} tong>
        Tổng lợi nhuận các kênh
        <HoiKenh khoa="loi-nhuan-kenh" nhan="Tổng lợi nhuận các kênh" />
      </DongPhep>
      <DongPhep ma="chi-phi-chung" dau="−" so={c.chiPhiChung}>
        <button
          type="button"
          aria-expanded={bung}
          onClick={() => setBung((b) => !b)}
          className="inline-flex min-h-11 items-center gap-1 border-0 bg-transparent p-0 text-left font-semibold text-tq-chu-dam md:min-h-8"
        >
          <svg aria-hidden viewBox="0 0 24 24" className={cn("size-4 fill-none stroke-current stroke-[1.8] transition-transform", !bung && "-rotate-90")} strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
          Chi phí chung chưa chia về kênh
        </button>
        <HoiKenh khoa="chi-phi-chung" nhan="Chi phí chung chưa chia về kênh" />
      </DongPhep>
      {bung
        ? c.dongChiPhiChung.map((d) => (
            <div key={d.khoa}>
              <DongPhep con so={d.soTien}>
                {d.nhan}
              </DongPhep>
              {d.con.map((x) => (
                <div key={x.nhan} className="grid grid-cols-[18px_minmax(0,1fr)_auto] gap-x-2 py-0.5 pl-3 text-[12.5px] text-tq-chu-phu">
                  <span />
                  <span className="pl-3">{x.nhan}</span>
                  <span className="text-right whitespace-nowrap">
                    <Tien v={x.soTien} />
                  </span>
                </div>
              ))}
            </div>
          ))
        : null}
      {chenh !== 0 ? (
        <div role="alert" className="mt-1 rounded-lg bg-tq-xau-nen px-2.5 py-1">
          <DongPhep ma="chenh-lech" con so={chenh} am>
            <span className="font-semibold text-tq-xau-chu">Chênh lệch chưa giải thích</span>
          </DongPhep>
        </div>
      ) : null}
      <DongPhep ma="thu-nhap-tai-chinh" dau="+" so={c.thuNhapTaiChinh}>
        Thu nhập tài chính
        <HoiKenh khoa="kenh-thu-nhap-tc" nhan="Thu nhập tài chính" />
      </DongPhep>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2 rounded-[10px] bg-[#1a1a1a] px-3.5 py-3 text-white">
        <span className="flex items-center gap-1.5 text-sm font-bold">
          <span aria-hidden>=</span> Lợi nhuận ròng của shop
          <HoiKenh khoa="loi-nhuan-rong" nhan="Lợi nhuận ròng của shop" className="border-[#aaa] bg-[#1a1a1a] text-white" />
        </span>
        <span className="ml-auto flex items-center gap-2.5">
          <span data-dong="loi-nhuan-rong" className={cn("text-xl font-bold whitespace-nowrap", c.loiNhuanRong < 0 ? "text-[#ffb4a8]" : "text-[#7ee2a8]")}>
            <Tien v={c.loiNhuanRong} />
          </span>
          <HuyHieuPhanTram nay={c.loiNhuanRong} truoc={c.loiNhuanRongTruoc} tangLaTot />
        </span>
      </div>
      <div className="mt-3 flex flex-col items-start gap-0.5">
        <Link href={hrefLaiLo} className="inline-flex min-h-11 items-center text-[13px] text-[#1d4f91] underline underline-offset-2">
          Xem bảng Lãi/Lỗ ›
        </Link>
        <p className="m-0 text-xs text-tq-chu-phu">Cùng một con số với dòng cuối bảng Lãi/Lỗ.</p>
      </div>
    </div>
  );
}

export function CauNoiLoiNhuanRong({ cauNoi, kyThamSo, homNay, className }: { cauNoi: Promise<KetQuaKhoi<CauNoiLoiNhuanRong>>; kyThamSo: ThamSoKy; homNay: Date; className?: string }) {
  return (
    <section aria-label="Từ lợi nhuận các kênh đến lợi nhuận ròng của shop" className={cn(KHOI, className)}>
      <TieuDeKhoi>
        Từ lợi nhuận các kênh đến lợi nhuận ròng của shop
        <NhanMoi homNay={homNay} />
      </TieuDeKhoi>
      <Suspense fallback={<KhungChoKhoi nhan="cầu nối lợi nhuận" className="h-72" />}>
        <NoiDung khoi={cauNoi} kyThamSo={kyThamSo} />
      </Suspense>
    </section>
  );
}
