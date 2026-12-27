"use client";
/**
 * Khung tương tác của trang Nhập – xuất kho: thẻ số, khối lọc, danh sách, phân trang, trạng thái rỗng. Dữ liệu đến hoàn
 * toàn qua props; đổi bộ lọc = ghi URL trong `startTransition` nên danh sách mờ + `aria-busy` đúng lúc server đang đọc.
 * Xem riêng một mã và sang trang được ghi vào lịch sử (Back quay lại đúng chỗ); đổi bộ lọc thì thay tại chỗ.
 */
import { useRouter } from "next/navigation";
import { useTransition, type MouseEvent } from "react";

import { useOTimKiemUrl } from "@/components/shell/use-o-tim-kiem-url";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatSoDem } from "@/lib/format";
import type { KetQuaNhapXuatKho } from "@/lib/nhap-xuat-kho/doc-nhap-xuat-kho";
import { coBoLoc, DO_DAI_TIM_TOI_DA, hrefNhapXuatKho, LOC_TRONG, SO_DONG_MOI_TRANG, type LocNhapXuatKho } from "@/lib/nhap-xuat-kho/tham-so-nhap-xuat-kho";
import { daySoTrang } from "@/lib/orders/day-so-trang";
import type { GiuKy } from "@/lib/san-pham/tham-so-san-pham";
import { cn } from "@/lib/utils";

import { DanhSachNhapXuatKho, type LienKet } from "./danh-sach-nhap-xuat-kho";
import { NutXoaLoc, ThanhLocNhapXuatKho } from "./thanh-loc-nhap-xuat-kho";
import { TheSoNhapXuatKho } from "./the-so-nhap-xuat-kho";

type Props = { kq: KetQuaNhapXuatKho; loc: LocNhapXuatKho; giuKy?: GiuKy; ky: { from: Date; to: Date }; now: Date };

export function KhungNhapXuatKho({ kq, loc, giuKy, ky, now }: Props) {
  const router = useRouter();
  const [dangChuyen, batDau] = useTransition();
  const { q: chuTim, setQ: datChuTim } = useOTimKiemUrl({ scroll: false });
  // Ô tìm ghi URL sau 300ms: từ lúc gõ tới lúc server trả đúng chữ đó, danh sách đang hiện là của chữ cũ.
  const dangCho = dangChuyen || chuTim.trim().slice(0, DO_DAI_TIM_TOI_DA) !== loc.q;

  const doi = (them: Partial<LocNhapXuatKho>) =>
    batDau(() => router.replace(hrefNhapXuatKho({ ...loc, q: chuTim.trim(), trang: 1, ...them }, giuKy), { scroll: false }));
  const xoaLoc = () => {
    datChuTim("");
    batDau(() => router.replace(hrefNhapXuatKho(LOC_TRONG, giuKy), { scroll: false }));
  };
  const lienKet: LienKet = (href) => ({
    href,
    onClick: (e: MouseEvent<HTMLAnchorElement>) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      batDau(() => router.push(href));
    },
  });

  return (
    <>
      <TheSoNhapXuatKho kq={{ ...kq, loai: loc.loai }} />
      <section aria-label="Danh sách nhập, xuất" aria-busy={dangCho} className="rounded-xl bg-tq-the font-sans shadow-tq-the">
        <ThanhLocNhapXuatKho loc={loc} kq={kq} chuTim={chuTim} datChuTim={datChuTim} doi={doi} xoaLoc={xoaLoc} />
        <p role="status" className="sr-only">
          {dangCho ? "Đang tải" : `${formatSoDem(kq.tong)} lần`}
        </p>
        <div className={cn("transition-opacity", dangCho && "opacity-60")}>
          {kq.tong === 0 ? (
            <Rong kq={kq} loc={loc} ky={ky} xoaLoc={xoaLoc} />
          ) : (
            <>
              {/* Xem riêng: bỏ các lọc khác để thấy TRỌN đường đi của mã; đang xem đúng mã đó thì tên không còn là link. */}
              <DanhSachNhapXuatKho dong={kq.dong} now={now} lienKet={lienKet} hrefMa={(ma) => (ma === loc.ma ? null : hrefNhapXuatKho({ ma }, giuKy))} />
              <PhanTrang kq={kq} hrefTrang={(trang) => hrefNhapXuatKho({ ...loc, trang }, giuKy)} lienKet={lienKet} />
            </>
          )}
        </div>
      </section>
    </>
  );
}

function Rong({ kq, loc, ky, xoaLoc }: Pick<Props, "kq" | "loc" | "ky"> & { xoaLoc: () => void }) {
  const coLoc = coBoLoc(loc);
  const khoang = [ky.from, ky.to].map((d) => formatNgayVn(d, "dd/MM/yyyy"));
  const kyChu = khoang[0] === khoang[1] ? `ngày ${khoang[0]}` : `${khoang[0]}–${khoang[1]}`;
  const chiXemRieng = kq.xemRieng && !coBoLoc({ ...loc, ma: null, sp: null });
  // Kỳ còn chạm những ngày kho thô chưa nhận gì ⇒ trống có thể chỉ vì chưa tới lượt lấy dữ liệu đêm.
  const chuaToi = !kq.dongBoLuc || kq.dongBoLuc < ky.to;
  return (
    <div data-trong className="px-4 py-10 text-center text-[13px] text-tq-chu-phu">
      <b className="mb-1 block text-sm font-semibold text-tq-chu-dam">
        {chiXemRieng ? "Mã này không vào, ra lần nào trong kỳ" : coLoc ? "Không có lần nào khớp bộ lọc" : "Chưa có lần nhập, xuất nào trong kỳ"}
      </b>
      <p>
        Đang xem {kyChu}. {chuaToi ? "Pancake được lấy mỗi đêm nên việc trong ngày chưa hiện ở đây." : "Thử chọn kỳ dài hơn."}
      </p>
      {coLoc ? <NutXoaLoc onClick={xoaLoc} nhan={chiXemRieng ? "Xem mọi sản phẩm" : "Xoá lọc"} /> : null}
    </div>
  );
}

const NUT_TRANG = "grid h-9 min-w-9 place-items-center rounded-lg border border-transparent px-1 text-[13px] max-md:h-11 max-md:min-w-11";

function PhanTrang({ kq, hrefTrang, lienKet }: { kq: KetQuaNhapXuatKho; hrefTrang: (t: number) => string; lienKet: LienKet }) {
  const dau = (kq.trang - 1) * SO_DONG_MOI_TRANG + 1;
  const nut = (t: number, chu: string, nhan: string, duoc: boolean) =>
    duoc ? (
      <a {...lienKet(hrefTrang(t))} aria-label={nhan} className={cn(NUT_TRANG, "text-tq-chu hover:bg-[#f7f7f7]")}>{chu}</a>
    ) : (
      <span aria-hidden className={cn(NUT_TRANG, "text-[#b5b5b5]")}>{chu}</span>
    );
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-[13px] text-tq-chu-phu md:px-4">
      <span data-tom-tat-trang>
        {formatSoDem(dau)}–{formatSoDem(dau + kq.dong.length - 1)} / {formatSoDem(kq.tong)} lần
      </span>
      {kq.tongTrang > 1 ? (
        <nav aria-label="Phân trang" className="flex items-center gap-1 print:hidden">
          {nut(kq.trang - 1, "‹", "Trang trước", kq.trang > 1)}
          {daySoTrang(kq.trang, kq.tongTrang).map((t, i) =>
            t === "…" ? (
              <span key={`cham-${i}`} aria-hidden>…</span>
            ) : (
              <a
                key={t}
                {...lienKet(hrefTrang(t))}
                aria-label={`Trang ${t}`}
                aria-current={t === kq.trang ? "page" : undefined}
                className={cn(NUT_TRANG, t === kq.trang ? "border-tq-chu-dam font-semibold text-tq-chu-dam" : "text-tq-chu hover:bg-[#f7f7f7]")}
              >
                {formatSoDem(t)}
              </a>
            ),
          )}
          {nut(kq.trang + 1, "›", "Trang sau", kq.trang < kq.tongTrang)}
        </nav>
      ) : null}
    </div>
  );
}
