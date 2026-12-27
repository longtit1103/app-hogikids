"use client";
/**
 * "Hàng bán chưa có mã": ghi chú tổng của kỳ, bấm mở ra danh sách từng dòng (đọc qua `/api/san-pham/chua-co-ma` khi mở,
 * 20 dòng mỗi trang). Mặc định thu gọn. Người dựng trang đặt `key` theo kỳ + kênh + số tổng để đổi bộ lọc là đóng lại.
 */
import { ChevronDown, Link2, Wrench, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useState } from "react";

import { PhanTrangSanPham } from "@/components/san-pham/danh-sach/phan-trang-san-pham";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatSoDem, formatVnd } from "@/lib/format";
import type { DongKhongKhopSku } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import type { DongHangChuaCoMa, TrangHangChuaCoMa } from "@/lib/san-pham/kieu-hang-ban-chua-co-ma";
import { cn } from "@/lib/utils";

type TrangThai = { tinh: "cho" } | { tinh: "loi" } | { tinh: "xong"; kq: TrangHangChuaCoMa };

/** Cột máy tính: có thêm cột Mã đơn khi người xem được xem đơn. */
const LUOI = {
  coDon: "md:grid-cols-[8.5rem_7rem_9rem_minmax(0,1fr)_4rem_7.5rem]",
  khongDon: "md:grid-cols-[8.5rem_7rem_minmax(0,1fr)_4rem_7.5rem]",
} as const;

const CAU_CHE = "Đơn gửi sang app không kèm mã nên các dòng này không gắn được với sản phẩm nào trong bảng.";

const VIEC_PHAI_LAM: readonly { Icon: LucideIcon; tieuDe: string; cau: string }[] = [
  {
    Icon: Link2,
    tieuDe: "Đơn mới: nối mã bên Pancake",
    cau: "Nối sản phẩm trên sàn với sản phẩm trong Pancake. Đơn đặt sau lúc nối sẽ tự có mã.",
  },
  {
    Icon: Wrench,
    tieuDe: "Đơn cũ: phải ghép tay",
    cau: "Nối mã bên Pancake thường không sửa được đơn đã đặt. Gửi mã đơn, tên sản phẩm và cỡ/màu cho người phụ trách app để ghép.",
  },
];

/** Ghi chú nhắc việc trên danh sách — chỉ cho người có quyền giá vốn (nhắc giá vốn, lãi, Pancake). */
function GhiChuPhaiLamGi() {
  return (
    <div className="px-4 pb-4 text-[13px] text-tq-chu">
      <p className="m-0">Đơn về không kèm mã sản phẩm, nên giá vốn đang tính bằng 0 và lãi cao hơn thực tế.</p>
      <ul className="m-0 mt-2.5 grid list-none gap-2.5 p-0 md:grid-cols-2">
        {VIEC_PHAI_LAM.map(({ Icon, tieuDe, cau }) => (
          <li key={tieuDe} className="flex min-w-0 items-start gap-2.5 rounded-lg bg-tq-nen p-3">
            <Icon aria-hidden className="mt-px size-[18px] flex-none text-tq-chu-dam" strokeWidth={1.75} />
            <div className="min-w-0">
              <b className="block font-semibold text-tq-chu-dam">{tieuDe}</b>
              <span className="mt-0.5 block">{cau}</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Dong({ d, luoi }: { d: DongHangChuaCoMa; luoi: string }) {
  return (
    <li
      data-hang-chua-co-ma
      className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#ececec] px-4 py-2.5 text-[13px] text-tq-chu md:grid", luoi)}
    >
      <span className="tabular-nums text-tq-chu-phu">{formatNgayVn(new Date(d.luc), "dd/MM/yyyy HH:mm")}</span>
      <span className="flex min-w-0 items-center gap-1.5">
        <span aria-hidden className="size-2 flex-none rounded-full" style={{ background: d.kenh.mau }} />
        <span className="truncate">{d.kenh.ten}</span>
      </span>
      {d.don ? (
        <Link
          href={d.don.href}
          prefetch={false}
          className="inline-flex min-h-11 min-w-0 items-center break-all text-[#1d4f91] underline underline-offset-2 md:min-h-0"
        >
          {d.don.ma}
        </Link>
      ) : null}
      <span className="min-w-0 basis-full break-words font-medium text-tq-chu-dam md:basis-auto">{d.tenHang}</span>
      <span className="tabular-nums md:text-right">
        <span className="text-tq-chu-phu md:sr-only">Số lượng </span>
        {formatSoDem(d.soLuong)}
      </span>
      <span className="ml-auto font-medium tabular-nums md:ml-0 md:text-right">{formatVnd(d.doanhThu)}</span>
    </li>
  );
}

type Props = {
  tong: DongKhongKhopSku;
  ky: { tu: string; den: string };
  kenh: string;
  /** Thiếu quyền giá vốn ⇒ câu giải thích riêng, không nhắc giá vốn, lãi hay đối chiếu Pancake (lưới bản che). */
  coQuyenGiaVon: boolean;
};

export function HangBanChuaCoMa({ tong, ky, kenh, coQuyenGiaVon }: Props) {
  const [mo, setMo] = useState(false);
  const [trang, setTrang] = useState(1);
  const [lan, setLan] = useState(0);
  const [tt, setTt] = useState<TrangThai>({ tinh: "cho" });
  const idNoiDung = useId();
  const { tu, den } = ky;

  useEffect(() => {
    if (!mo) return;
    const huy = new AbortController();
    const q = new URLSearchParams({ tu, den, kenh, trang: String(trang) });
    fetch(`/api/san-pham/chua-co-ma?${q}`, { cache: "no-store", signal: huy.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`chua-co-ma ${res.status}`);
        const kq = (await res.json()) as TrangHangChuaCoMa;
        if (!huy.signal.aborted) setTt({ tinh: "xong", kq });
      })
      .catch(() => {
        if (!huy.signal.aborted) setTt({ tinh: "loi" });
      });
    return () => huy.abort();
  }, [mo, tu, den, kenh, trang, lan]);

  const kq = tt.tinh === "xong" ? tt.kq : null;
  const luoi = kq?.coXemDon ? LUOI.coDon : LUOI.khongDon;
  const dangDoiTrang = kq !== null && kq.trang !== trang && trang <= kq.tongTrang;

  return (
    <section aria-label="Hàng bán chưa có mã" data-testid="hang-ban-chua-co-ma" className="rounded-xl bg-tq-the shadow-tq-the print:hidden">
      <h2 className="m-0 font-sans text-[13px] font-normal tracking-normal">
        <button
          type="button"
          aria-expanded={mo}
          aria-controls={idNoiDung}
          onClick={() => setMo((x) => !x)}
          className="flex min-h-11 w-full items-center gap-2 rounded-xl px-4 py-2.5 text-left text-tq-chu hover:bg-[#f7f7f7]"
        >
          <ChevronDown aria-hidden className={cn("size-4 flex-none transition-transform", !mo && "-rotate-90")} />
          <span>
            <b className="font-semibold text-tq-chu-dam">Hàng bán chưa có mã</b>: {formatSoDem(tong.soDong)} dòng ({formatSoDem(tong.soCai)} cái,{" "}
            {formatVnd(tong.doanhThu)}) trong kỳ, không nằm trong bảng trên
          </span>
        </button>
      </h2>
      <div id={idNoiDung} hidden={!mo}>
        {coQuyenGiaVon ? <GhiChuPhaiLamGi /> : <p className="m-0 px-4 pb-3 text-[13px] text-tq-chu-phu">{CAU_CHE}</p>}
        {tt.tinh === "cho" ? <p role="status" className="m-0 border-t border-[#ececec] px-4 py-3 text-[13px] text-tq-chu-phu">Đang tải…</p> : null}
        {tt.tinh === "loi" ? (
          <p role="alert" className="m-0 flex flex-wrap items-center gap-x-3 border-t border-[#ececec] px-4 py-2 text-[13px] text-tq-chu">
            Không tải được danh sách.
            <button
              type="button"
              onClick={() => {
                setTt({ tinh: "cho" });
                setLan((x) => x + 1);
              }}
              className="min-h-11 text-[#1d4f91] underline underline-offset-2 md:min-h-9"
            >
              Thử lại
            </button>
          </p>
        ) : null}
        {kq ? (
          kq.dong.length === 0 ? (
            <p className="m-0 border-t border-[#ececec] px-4 py-3 text-[13px] text-tq-chu-phu">Không còn dòng nào chưa có mã trong kỳ này.</p>
          ) : (
            <div aria-busy={dangDoiTrang} className={cn("transition-opacity", dangDoiTrang && "opacity-60")}>
              <div aria-hidden className={cn("hidden gap-x-3 border-t border-[#ececec] bg-[#fafafa] px-4 py-2 text-xs text-tq-chu-phu md:grid", luoi)}>
                <span>Ngày đặt</span>
                <span>Kênh</span>
                {kq.coXemDon ? <span>Mã đơn</span> : null}
                <span>Tên hàng</span>
                <span className="text-right">Số lượng</span>
                <span className="text-right">Doanh thu</span>
              </div>
              <ul className="m-0 list-none p-0">
                {kq.dong.map((d, i) => (
                  <Dong key={`${kq.trang}-${i}`} d={d} luoi={luoi} />
                ))}
              </ul>
              <PhanTrangSanPham trang={kq.trang} tongTrang={kq.tongTrang} tong={kq.tong.soDong} soDongTrang={kq.dong.length} donVi="dòng" onDoi={setTrang} />
            </div>
          )
        ) : null}
      </div>
    </section>
  );
}
