"use client";

/**
 * B5 — "Sản phẩm trên kênh này": chip lọc/sắp THẬT ở client (Lãi nhiều nhất · Lỗ hoặc lãi mỏng · Bán chạy) trên
 * tập top-N loader đã gửi xuống, câu đầu khối khi có sản phẩm lỗ/lãi mỏng ở đây mà lãi tốt ở kênh khác. Bản che chỉ
 * nhận `BangSanPhamKenhChe` (không có lãi/giá vốn/"Ở kênh khác") nên chỉ có chip "Bán chạy" và 3 cột.
 * Bảng khi khung đủ rộng (`@container`), dưới đó thẻ 3 tầng. Tên sản phẩm link sang trang Sản phẩm (chỉ khi người xem vào được); tối đa 50 dòng.
 */
import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { pt0, pt1, soDem, tenNganKenh } from "@/components/kenh/mot-kenh/dinh-dang-kenh";
import { HoiKenh } from "@/components/kenh/mot-kenh/huy-hieu-kenh";
import { NhanMoi } from "@/components/tai-chinh/nhan-moi";
import type { BangSanPhamKenh, BangSanPhamKenhChe, ChipSanPham, DongSanPhamKenh, DongSanPhamKenhChe } from "@/lib/kenh/kieu-du-lieu-kenh";
import { cauSanPhamLaiTotKenhKhac, chipKenhKhacCoBan, loaiChipKenhKhac, sanPhamTheoChip, tiLeLaiSanPham } from "@/lib/kenh/san-pham-kenh";
import { formatVnd } from "@/lib/format";
import { UNMATCHED_PRODUCT_ID } from "@/lib/reports/san-pham-khong-khop-sku";
import { cn } from "@/lib/utils";

const CHIP_NEN = {
  tot: "bg-tq-tot-nen text-tq-tot-chu",
  mong: "bg-[#ffe8cc] text-[#7a3e00]",
  lo: "bg-tq-xau-nen text-tq-xau-chu",
  xam: "bg-[#ececec] text-[#4d4d4d]",
} as const;

/** Cột bảng khi khung đủ rộng; ~950px tổng bề rộng tối thiểu nên mốc 60rem (960px) không bao giờ cuộn ngang. */
const LUOI_DAY_DU = "@[60rem]:grid-cols-[minmax(190px,2.2fr)_84px_124px_156px_104px_minmax(200px,1.8fr)]";
const LUOI_CHE = "@[36rem]:grid-cols-[minmax(200px,3fr)_100px_150px]";

const HANG =
  "grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 border-b border-[#f0f0f0] px-4 py-[11px] text-[13px] last:border-b-0";

export type SanPhamTrenKenhProps = {
  tenKenh: string;
  homNay: Date;
} & ({ che: false; bang: BangSanPhamKenh } | { che: true; bang: BangSanPhamKenhChe });

function ChipLoc({ chu, so, dang, onClick, ngoac = false }: { chu: string; so: number; dang: boolean; onClick: () => void; ngoac?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={dang}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-11 flex-none items-center gap-1.5 rounded-full border px-3 text-[13px] whitespace-nowrap md:min-h-[34px]",
        dang ? "border-tq-chu-dam bg-tq-chu-dam text-white" : "border-[#d4d4d4] bg-white hover:bg-[#f7f7f7]",
      )}
    >
      {chu} <span className="text-xs opacity-85">{ngoac ? `(${so})` : so}</span>
    </button>
  );
}

function Khung({ homNay, children }: { homNay: Date; children: React.ReactNode }) {
  return (
    <section id="san-pham-tren-kenh" aria-labelledby="san-pham-tieu-de" className="scroll-mt-20 rounded-xl bg-tq-the px-4 py-3.5 shadow-tq-the">
      <h2 id="san-pham-tieu-de" className="font-sans mb-1 flex flex-wrap items-center gap-1 text-[15px] font-bold text-tq-chu-dam">
        Sản phẩm trên kênh này
        <NhanMoi homNay={homNay} />
      </h2>
      {children}
    </section>
  );
}

function TrongKenh() {
  return (
    <div className="px-4 py-9 text-center text-sm text-tq-chu-phu">
      <b className="mb-1 block text-[15px] font-semibold text-tq-chu-dam">Kênh chưa bán sản phẩm nào trong kỳ này</b>
      Danh sách sẽ hiện khi kênh có đơn hợp lệ.
    </div>
  );
}

function ChanBang({ href }: { href: string | null }) {
  return (
    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[13px] text-tq-chu-phu">
      <span>Hiện tối đa 50 sản phẩm mỗi mục.</span>
      {href ? (
        <Link href={href} className="inline-flex min-h-11 items-center text-[#1d4f91] underline underline-offset-2 md:min-h-8">
          Xem tất cả ở Sản phẩm ›
        </Link>
      ) : null}
    </div>
  );
}

/** Tên sản phẩm là link: điện thoại vùng chạm ≥ 44px (kéo bù lề dưới để thẻ không phình). */
const LINK_TEN =
  "inline-flex min-h-11 items-center font-semibold text-tq-chu-dam hover:underline hover:underline-offset-2 -mb-2.5 @[60rem]:min-h-0 @[60rem]:mb-0";

/** Tên sản phẩm: link mở ngăn kéo ở trang Sản phẩm (cùng kênh + kỳ), chữ thường khi người xem không vào được trang đó
 * hoặc dòng là nhóm "SKU không khớp" (không có sản phẩm nào để mở). */
function TenCoLink({ ten, goc, productId }: { ten: string; goc: string | null; productId: string }) {
  return goc && productId !== UNMATCHED_PRODUCT_ID ? (
    <Link href={`${goc}&sp=${encodeURIComponent(productId)}`} className={LINK_TEN}>
      {ten}
    </Link>
  ) : (
    <span className="font-semibold text-tq-chu-dam">{ten}</span>
  );
}

function TenSanPham({ ten, sku, goc, productId }: { ten: string; sku: string | null; goc: string | null; productId: string }) {
  return (
    <div className="min-w-0 @[60rem]:col-start-1 @[60rem]:row-start-1">
      <TenCoLink ten={ten} goc={goc} productId={productId} />
      {sku ? <div className="text-xs text-tq-chu-phu">{sku}</div> : null}
    </div>
  );
}

// ─── Bản chủ shop ────────────────────────────────────────────────────────────────────────────────────────

function DongChu({ r, kenhKhac, goc }: { r: DongSanPhamKenh; kenhKhac: BangSanPhamKenh["kenhKhac"]; goc: string | null }) {
  const lo = !r.chuaCoGiaVon && r.lai < 0;
  const tiLe = tiLeLaiSanPham(r);
  const coBan = chipKenhKhacCoBan(kenhKhac, r.oKenhKhac);
  return (
    <div data-san-pham={r.productId} className={cn(HANG, "@[60rem]:items-center @[60rem]:py-2.5", LUOI_DAY_DU)}>
      <TenSanPham ten={r.ten} sku={r.sku} goc={goc} productId={r.productId} />
      <div className="hidden text-right tabular-nums @[60rem]:col-start-2 @[60rem]:row-start-1 @[60rem]:block">{soDem(r.soLuong)}</div>
      <div className="hidden text-right whitespace-nowrap tabular-nums @[60rem]:col-start-3 @[60rem]:row-start-1 @[60rem]:block">{formatVnd(r.doanhThu)}</div>
      <div className="col-start-2 row-start-1 text-right whitespace-nowrap tabular-nums @[60rem]:col-start-4">
        {r.chuaCoGiaVon ? (
          <span className="text-xs font-medium text-[#7a4f01]">chưa có giá vốn</span>
        ) : (
          <>
            <span className="font-normal text-tq-chu-phu @[60rem]:hidden">lãi </span>
            <span className={cn("font-semibold", lo ? "text-tq-xau-chu" : "text-tq-chu-dam")}>{formatVnd(r.lai)}</span>
            {lo ? <span className="ml-1.5 inline-block rounded-md bg-tq-xau-nen px-1.5 text-[11px] leading-[1.6] font-bold text-tq-xau-chu">Lỗ</span> : null}
          </>
        )}
      </div>
      <div className="col-start-1 row-start-2 text-xs text-tq-chu-phu @[60rem]:hidden">
        {soDem(r.soLuong)} sản phẩm · {formatVnd(r.doanhThu)}
      </div>
      <div className={cn("col-start-2 row-start-2 text-right text-xs text-tq-chu-phu tabular-nums @[60rem]:col-start-5 @[60rem]:row-start-1 @[60rem]:text-[13px]", lo && "text-tq-xau-chu")}>
        {r.chuaCoGiaVon ? "—" : <><span className="@[60rem]:hidden">bằng </span>{pt1(tiLe)}<span className="@[60rem]:hidden"> doanh thu</span></>}
      </div>
      <div className="col-span-2 row-start-3 flex flex-wrap gap-1.5 @[60rem]:col-span-1 @[60rem]:col-start-6 @[60rem]:row-start-1">
        {coBan.length === 0 ? (
          <span className="text-xs text-tq-chu-phu">Chưa bán ở kênh khác</span>
        ) : (
          coBan.map(({ kenh: k, o }) => (
            <span
              key={k.id}
              className={cn("inline-flex items-center rounded-full px-[9px] py-px text-xs leading-[1.6] font-medium whitespace-nowrap", CHIP_NEN[loaiChipKenhKhac(o.tiLeLai)])}
            >
              {tenNganKenh(k.ten)} {o.tiLeLai == null ? "—" : pt0(o.tiLeLai)}
            </span>
          ))
        )}
      </div>
    </div>
  );
}

function KhoiChu({ tenKenh, homNay, bang }: { tenKenh: string; homNay: Date; bang: BangSanPhamKenh }) {
  const [chip, setChip] = useState<ChipSanPham>("lai");
  const ds = sanPhamTheoChip(bang.dong, chip);
  const cau = cauSanPhamLaiTotKenhKhac(bang.dong, tenKenh);
  const goc = bang.hrefXemTatCa;
  return (
    <Khung homNay={homNay}>
      {bang.demChip.chay === 0 ? (
        <TrongKenh />
      ) : (
        <>
          {cau ? (
            <div role="note" className="mt-0.5 mb-2.5 flex items-start gap-2 rounded-lg bg-[#fff1d6] px-3 py-2 text-[13px] leading-[1.45] text-[#7a4f01]">
              <AlertTriangle aria-hidden className="mt-0.5 size-[15px] flex-none" />
              <span>{cau}</span>
            </div>
          ) : null}
          <div role="group" aria-label="Lọc và sắp xếp sản phẩm" className="mb-2.5 flex flex-wrap gap-2">
            <ChipLoc chu="Lãi nhiều nhất" so={bang.demChip.lai} dang={chip === "lai"} onClick={() => setChip("lai")} />
            <ChipLoc chu="Lỗ hoặc lãi mỏng" so={bang.demChip.mong} dang={chip === "mong"} onClick={() => setChip("mong")} ngoac />
            <ChipLoc chu="Bán chạy" so={bang.demChip.chay} dang={chip === "chay"} onClick={() => setChip("chay")} />
          </div>
          <p className="mb-2.5 text-[13px] text-tq-chu-phu @[60rem]:hidden">
            Số bên phải mỗi sản phẩm là lãi trước quảng cáo
            <HoiKenh khoa="lai-truoc-qc" nhan="Lãi trước quảng cáo" />
          </p>
          {ds.length === 0 ? (
            <div className="px-4 py-9 text-center text-sm text-tq-chu-phu">
              <b className="mb-1 block text-[15px] font-semibold text-tq-chu-dam">
                {chip === "mong" ? "Không có sản phẩm nào lỗ hoặc lãi mỏng trên kênh này." : "Chưa có sản phẩm nào có giá vốn."}
              </b>
              {chip === "mong" ? "Mọi sản phẩm đang lãi từ 10% doanh thu trở lên (chưa trừ quảng cáo)." : "Điền giá vốn ở trang Sản phẩm để thấy lãi."}
            </div>
          ) : (
            <div className="@container -mx-4">
              <div className={cn("hidden border-y border-[#ebebeb] bg-[#f7f7f7] px-4 py-[9px] text-xs font-medium text-tq-chu-phu @[60rem]:grid @[60rem]:gap-x-3", LUOI_DAY_DU)}>
                <div>Sản phẩm</div>
                <div className="text-right">Số lượng</div>
                <div className="text-right">Doanh thu</div>
                <div className="text-right">
                  Lãi trước quảng cáo
                  <HoiKenh khoa="lai-truoc-qc" nhan="Lãi trước quảng cáo" />
                </div>
                <div className="text-right">Bằng % doanh thu</div>
                <div>Ở kênh khác</div>
              </div>
              {ds.map((r) => (
                <DongChu key={r.productId} r={r} kenhKhac={bang.kenhKhac} goc={goc} />
              ))}
            </div>
          )}
          <ChanBang href={goc} />
        </>
      )}
    </Khung>
  );
}

// ─── Bản che ─────────────────────────────────────────────────────────────────────────────────────────────

function DongChe({ r, goc }: { r: DongSanPhamKenhChe; goc: string | null }) {
  return (
    <div data-san-pham={r.productId} className={cn(HANG, "@[36rem]:items-center @[36rem]:py-2.5", LUOI_CHE)}>
      <div className="min-w-0 @[36rem]:col-start-1 @[36rem]:row-start-1">
        <TenCoLink ten={r.ten} goc={goc} productId={r.productId} />
        {r.sku ? <div className="text-xs text-tq-chu-phu">{r.sku}</div> : null}
      </div>
      <div className="hidden text-right tabular-nums @[36rem]:col-start-2 @[36rem]:row-start-1 @[36rem]:block">{soDem(r.soLuong)}</div>
      <div className="col-start-2 row-start-1 text-right whitespace-nowrap tabular-nums @[36rem]:col-start-3">{formatVnd(r.doanhThu)}</div>
      <div className="col-start-1 row-start-2 text-xs text-tq-chu-phu @[36rem]:hidden">{soDem(r.soLuong)} sản phẩm</div>
    </div>
  );
}

function KhoiChe({ homNay, bang }: { homNay: Date; bang: BangSanPhamKenhChe }) {
  const ds = sanPhamTheoChip(bang.dong, "chay");
  return (
    <Khung homNay={homNay}>
      {bang.demChip.chay === 0 ? (
        <TrongKenh />
      ) : (
        <>
          <div role="group" aria-label="Sắp xếp sản phẩm" className="mb-2.5 flex flex-wrap gap-2">
            <ChipLoc chu="Bán chạy" so={bang.demChip.chay} dang onClick={() => undefined} />
          </div>
          <div className="@container -mx-4">
            <div className={cn("hidden border-y border-[#ebebeb] bg-[#f7f7f7] px-4 py-[9px] text-xs font-medium text-tq-chu-phu @[36rem]:grid @[36rem]:gap-x-3", LUOI_CHE)}>
              <div>Sản phẩm</div>
              <div className="text-right">Số lượng</div>
              <div className="text-right">Doanh thu</div>
            </div>
            {ds.map((r) => (
              <DongChe key={r.productId} r={r} goc={bang.hrefXemTatCa} />
            ))}
          </div>
          <ChanBang href={bang.hrefXemTatCa} />
        </>
      )}
    </Khung>
  );
}

export function SanPhamTrenKenh(props: SanPhamTrenKenhProps) {
  return props.che ? (
    <KhoiChe homNay={props.homNay} bang={props.bang} />
  ) : (
    <KhoiChu tenKenh={props.tenKenh} homNay={props.homNay} bang={props.bang} />
  );
}
