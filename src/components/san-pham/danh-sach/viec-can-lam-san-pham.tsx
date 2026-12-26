/**
 * D3 — "Việc cần làm": thẻ bấm được để lọc bảng. Đủ quyền có 4 nhóm (sắp hết · đã bán mà chưa có giá vốn · giá vốn
 * lệch Pancake · tồn đọng); bản che chỉ có 2 nhóm kho (sắp hết · tồn đọng) và không có dòng nào nhắc vốn.
 *
 * Nhóm "Giá vốn lệch Pancake" và "lãi dư" cần số Pancake nạp trễ (Promise) ⇒ bọc `KhoiStream`/`Suspense`, một khối lỗi
 * không làm hỏng cả hàng. Cả thẻ là MỘT nút trong suốt phủ kín (`aria-pressed`); dấu "?" và nút con nằm TRÊN nút phủ.
 * Việc cần làm luôn tính trên mọi kênh ⇒ khi đang lọc kênh có chữ nhỏ "mọi kênh".
 */
import { AlertTriangle, Info, Package } from "lucide-react";
import Link from "next/link";
import { Suspense, use, type ReactNode } from "react";

import { ChuMoiKenh, HoiSanPham, Tien } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { laViecDay, type ViecHienThi } from "@/components/san-pham/danh-sach/kieu-xem-san-pham";
import { KhoiStream } from "@/components/kenh/mot-kenh/khoi-cho-stream";
import { formatSoDem } from "@/lib/format";
import type { KetQuaKhoi, KhoaViec, LechPancake } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import type { KhoaTuDienSanPham } from "@/lib/san-pham/tu-dien-san-pham";
import { TEN_VIEC } from "@/lib/san-pham/xep-loc-san-pham";
import { cn } from "@/lib/utils";

const DON_VI: Record<KhoaViec, string> = { sapHet: "sản phẩm", tonDong: "sản phẩm", daBanThieuGiaVon: "mã", lechPancake: "mã" };
const HOI_VIEC: Record<KhoaViec, KhoaTuDienSanPham> = {
  sapHet: "sap-het",
  tonDong: "ton-dong",
  lechPancake: "lech-pancake",
  daBanThieuGiaVon: "da-ban-thieu-gia-von",
};
const ICON: Record<KhoaViec, typeof Info> = { sapHet: AlertTriangle, daBanThieuGiaVon: Package, lechPancake: Info, tonDong: Package };

const NUT_NHO =
  "relative z-[2] inline-flex min-h-9 items-center rounded-lg border border-[#d4d4d4] bg-white px-3 text-[13px] font-medium hover:bg-[#f7f7f7] max-md:min-h-11 max-md:min-w-11";

type TheViecProps = {
  khoa: KhoaViec;
  soLuong: number;
  chon: boolean;
  onChon: (k: KhoaViec) => void;
  moiKenh: boolean;
  phu?: ReactNode;
  hanhDong?: ReactNode;
};

function TheViec({ khoa, soLuong, chon, onChon, moiKenh, phu, hanhDong }: TheViecProps) {
  const trong = soLuong === 0;
  const Icon = ICON[khoa];
  const ten = TEN_VIEC[khoa];
  const doc = `${ten}: ${trong ? "không có" : `${soLuong} ${DON_VI[khoa]}`}. Bấm để lọc bảng`;
  return (
    <div
      data-viec={khoa}
      className={cn(
        "relative row-span-3 grid min-w-0 grid-rows-subgrid content-start gap-y-1 rounded-xl p-3 shadow-tq-the sm:px-4 sm:py-3.5 [&:nth-child(n+3)]:mt-2.5 lg:[&:nth-child(n+3)]:mt-0",
        trong ? "bg-[#fafafa]" : "bg-tq-the hover:bg-[#f7f7f7]",
        chon && "shadow-[0_0_0_2px_var(--tq-chu-dam)]",
      )}
    >
      <button
        type="button"
        aria-pressed={chon}
        aria-label={doc}
        onClick={() => onChon(khoa)}
        className="absolute inset-0 z-[1] size-full cursor-pointer rounded-xl border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tq-chu-dam"
      />
      <div className={cn("flex items-start gap-1.5 text-[13px] font-semibold", trong ? "text-tq-chu-phu" : "text-tq-chu-dam")}>
        <Icon aria-hidden className="mt-px size-4 flex-none text-tq-chu-phu" />
        <span className="min-w-0 flex-1">
          {ten}
          <HoiSanPham khoa={HOI_VIEC[khoa]} nhan={ten} className="relative z-[2]" />
          {moiKenh ? <ChuMoiKenh className="ml-1.5 align-[1px]" /> : null}
        </span>
      </div>
      <div className={cn("text-[26px] leading-[1.1] font-bold tracking-[-0.4px]", trong ? "text-tq-chu-phu" : "text-tq-chu-dam")}>
        {formatSoDem(soLuong)}
        <small className="ml-1 text-xs font-medium tracking-normal text-tq-chu-phu">{DON_VI[khoa]}</small>
      </div>
      <div className="flex min-w-0 flex-col items-start gap-1.5">
        {trong ? <div className="text-xs leading-[1.4] text-tq-chu-phu">Không có — ổn</div> : phu ? <div className="text-xs leading-[1.4] text-tq-chu-phu">{phu}</div> : null}
        {!trong ? hanhDong : null}
      </div>
    </div>
  );
}

/** Đọc Promise lãi dư; lỗi/thiếu số Pancake ⇒ không hiện gì (không chặn thẻ). */
function DocLaiDu({ p }: { p: Promise<KetQuaKhoi<LechPancake>> }) {
  const kq = use(p);
  if (!kq.ok || kq.duLieu.laiDuItNhat <= 0) return null;
  return <LaiDu v={kq.duLieu.laiDuItNhat} />;
}
const LaiDu = ({ v }: { v: number }) => (
  <>
    lãi kỳ này đang bị tính dư ít nhất <Tien v={v} />
  </>
);

type Props = {
  viec: ViecHienThi;
  dang: KhoaViec | null;
  onChon: (k: KhoaViec) => void;
  /** Đang lọc một kênh cụ thể ⇒ gắn chữ "mọi kênh". */
  dangLocKenh: boolean;
  /** Chỉ bản đủ quyền: khối nạp trễ (số Pancake). */
  lechPancake?: Promise<KetQuaKhoi<LechPancake>>;
  /** Chỉ hiện nút "Điền nhanh" khi có người nhận (ngăn kéo chỉnh giá vốn nối ở bước sau). */
  onDienNhanh?: () => void;
};

export function ViecCanLamSanPham({ viec, dang, onChon, dangLocKenh, lechPancake, onDienNhanh }: Props) {
  const day = laViecDay(viec) ? viec : null;
  const chung = { onChon, moiKenh: dangLocKenh };
  const sapHet = viec.sapHet;
  return (
    <div className="min-w-0 @container">
      <div role="group" aria-label="Việc cần làm" className={cn("grid grid-cols-2 gap-x-2.5 gap-y-0 lg:gap-x-3.5", day && "lg:grid-cols-4")}>
        <TheViec
          {...chung}
          khoa="sapHet"
          soLuong={sapHet.soLuong}
          chon={dang === "sapHet"}
          phu={
            <>
              {sapHet.soSapHet} sắp hết · {sapHet.soDaHet} đã hết
              {sapHet.soPhu > 0 ? (
                <>
                  {" "}
                  — mỗi ngày hết hàng mất khoảng <Tien v={sapHet.soPhu} /> doanh thu
                </>
              ) : null}
            </>
          }
        />
        {day ? (
          <>
            <TheViec
              {...chung}
              khoa="daBanThieuGiaVon"
              soLuong={day.daBanThieuGiaVon.soLuong}
              chon={dang === "daBanThieuGiaVon"}
              phu={
                day.daBanThieuGiaVon.laiDuItNhat != null ? (
                  day.daBanThieuGiaVon.laiDuItNhat > 0 ? (
                    <LaiDu v={day.daBanThieuGiaVon.laiDuItNhat} />
                  ) : null
                ) : lechPancake ? (
                  <Suspense fallback={null}>
                    <DocLaiDu p={lechPancake} />
                  </Suspense>
                ) : null
              }
              hanhDong={
                onDienNhanh ? (
                  <button type="button" onClick={onDienNhanh} className={NUT_NHO}>
                    Điền nhanh
                  </button>
                ) : null
              }
            />
            {lechPancake ? (
              <KhoiStream
                p={lechPancake}
                ten="Giá vốn lệch Pancake"
                caoCho="row-span-3 min-h-[132px]"
                ve={(lp) => (
                  <TheViec
                    {...chung}
                    khoa="lechPancake"
                    soLuong={lp.nhom.soLuong}
                    chon={dang === "lechPancake"}
                    hanhDong={
                      <Link href="/san-pham/dong-bo-gia-von" className="relative z-[2] inline-flex min-h-6 items-center text-[13px] font-medium text-[#2c6ecb] underline max-md:min-h-11">
                        Mở màn đồng bộ giá vốn →
                      </Link>
                    }
                  />
                )}
              />
            ) : null}
          </>
        ) : null}
        <TheViec
          {...chung}
          khoa="tonDong"
          soLuong={viec.tonDong.soLuong}
          chon={dang === "tonDong"}
          phu={day ? <>vốn đang nằm trong đó <Tien v={day.tonDong.vonNam} /></> : undefined}
        />
      </div>
    </div>
  );
}
