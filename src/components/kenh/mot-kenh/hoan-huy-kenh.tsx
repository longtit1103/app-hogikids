/**
 * B4 phải — "Hoàn và huỷ": ba ô (đơn hoàn · đơn huỷ · tỉ lệ hoàn/huỷ; thêm ô "Chưa rõ hoàn hay huỷ" khi > 0),
 * thanh xếp chồng hợp lệ/hoàn/huỷ, phí sàn vẫn giữ của đơn hoàn/huỷ (CHỈ chủ shop — bản che không có trường đó),
 * link sang tab Đơn hàng đã lọc. Tỉ lệ = `chiSoChung` (không tính lại).
 */
import Link from "next/link";

import { HoiKenh, HuyHieuDiem } from "@/components/kenh/mot-kenh/huy-hieu-kenh";
import { pt1, soDem } from "@/components/kenh/mot-kenh/dinh-dang-kenh";
import { NhanMoi } from "@/components/tai-chinh/nhan-moi";
import { chiSoChung } from "@/lib/kenh/chi-so-kenh";
import { chenhDiem } from "@/lib/kenh/chenh-diem-va-mau-kenh";
import type { DongKenh, DongKenhChe, HoanHuyKenh } from "@/lib/kenh/kieu-du-lieu-kenh";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";

const MAU = { hopLe: "#29845a", hoan: "#e8a55a", huy: "#8c8c8c", khongRo: "#bdbdbd" } as const;

function O({ nhan, so, phu, hoi, children }: { nhan: string; so: string; phu: string; hoi?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-[10px] bg-[#fafafa] px-3 py-2.5">
      <div className="text-xs text-tq-chu-phu">
        {hoi ? (
          // Chỉ chữ CUỐI + dấu "?" dính liền một cụm để "?" không rớt xuống dòng riêng;
          // phần đầu nhãn vẫn được xuống dòng, nếu không nhãn dài tràn ô hẹp (3 ô ở 768px).
          <>
            {nhan.slice(0, nhan.lastIndexOf(" ") + 1)}
            <span className="whitespace-nowrap">
              {nhan.slice(nhan.lastIndexOf(" ") + 1)}
              {hoi}
            </span>
          </>
        ) : (
          nhan
        )}
      </div>
      <div className="mt-0.5 text-xl font-semibold tracking-[-0.3px] text-tq-chu-dam max-[420px]:text-lg">{so}</div>
      <div className="mt-0.5 text-xs leading-snug text-tq-chu-phu">{phu}</div>
      {children ? <div className="mt-1">{children}</div> : null}
    </div>
  );
}

export function HoanHuyKenh({
  kenhId,
  nay,
  truoc,
  hoanHuy,
  hrefXem,
  homNay,
}: {
  kenhId: string;
  nay: DongKenh | DongKenhChe;
  truoc: DongKenh | DongKenhChe;
  hoanHuy: HoanHuyKenh;
  hrefXem: string;
  homNay: Date;
}) {
  const a = chiSoChung(nay);
  const b = chiSoChung(truoc);
  const { hoan, huy, khongRo } = hoanHuy;
  const tong = a.tongDonDat;
  const dT = chenhDiem(a.tiLeHoanHuy, b.tiLeHoanHuy, true);
  const phiGiu = "phiDonHoan" in nay ? nay.phiDonHoan : null;
  const gia = (n: number, t: number): string => (n > 0 ? `giá trị ${formatVnd(t)}` : "chưa có đơn nào");
  const doan = [
    { ten: "Hợp lệ", n: a.soDon, mau: MAU.hopLe },
    { ten: "Hoàn", n: hoan.soDon, mau: MAU.hoan },
    { ten: "Huỷ", n: huy.soDon, mau: MAU.huy },
    ...(khongRo.soDon > 0 ? [{ ten: "Chưa rõ", n: khongRo.soDon, mau: MAU.khongRo }] : []),
  ];

  return (
    <section
      id="hoan-huy"
      aria-labelledby="hoan-huy-tieu-de"
      data-kenh={kenhId}
      className="flex scroll-mt-20 flex-col rounded-xl bg-tq-the px-4 py-3.5 shadow-tq-the"
    >
      <h2 id="hoan-huy-tieu-de" className="font-sans flex flex-wrap items-center gap-1 text-[15px] font-bold text-tq-chu-dam">
        Hoàn và huỷ
        <NhanMoi homNay={homNay} />
      </h2>
      {tong <= 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-4 py-7 text-center text-sm text-tq-chu-phu">
          <b className="text-[15px] font-semibold text-tq-chu-dam">Chưa có đơn nào trong kỳ này</b>
          Chưa có gì để tính tỉ lệ hoàn và huỷ.
        </div>
      ) : (
        <>
          <p className="mt-0.5 mb-2.5 text-[12.5px] text-tq-chu-phu">Trên {soDem(tong)} đơn đặt trong kỳ.</p>
          <div className={cn("mt-2 mb-3 grid gap-2", khongRo.soDon > 0 ? "grid-cols-2 md:grid-cols-4" : "grid-cols-3")}>
            <O nhan="Đơn hoàn" so={soDem(hoan.soDon)} phu={gia(hoan.soDon, hoan.tien)} />
            <O nhan="Đơn huỷ" so={soDem(huy.soDon)} phu={gia(huy.soDon, huy.tien)} />
            {khongRo.soDon > 0 ? (
              <O nhan="Chưa rõ hoàn hay huỷ" so={soDem(khongRo.soDon)} phu={gia(khongRo.soDon, khongRo.tien)} />
            ) : null}
            <O
              nhan="Tỉ lệ hoàn/huỷ"
              so={pt1(a.tiLeHoanHuy)}
              phu={`cùng kỳ ${pt1(b.tiLeHoanHuy)}`}
              hoi={<HoiKenh khoa="ti-le-hoan-huy" nhan="Tỉ lệ hoàn/huỷ" />}
            >
              <HuyHieuDiem d={dT} tangLaXau kieu="vien" khongDoi="không đổi" />
            </O>
          </div>
          <div
            role="img"
            aria-label={`${doan.map((s) => `${s.ten} ${s.n}`).join(", ")} trên ${tong} đơn đặt`}
            className="mt-0.5 mb-2 flex h-3.5 gap-0.5 overflow-hidden rounded-full bg-white"
          >
            {doan
              .filter((s) => s.n > 0)
              .map((s) => (
                <i key={s.ten} className="block h-full min-w-[3px]" style={{ width: `${(s.n / tong) * 100}%`, background: s.mau }} />
              ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-tq-chu">
            {doan.map((s) => (
              <span key={s.ten} className="inline-flex items-center gap-1.5">
                <i aria-hidden className="size-[9px] rounded-[3px]" style={{ background: s.mau }} />
                {s.ten} <b className="font-semibold">{soDem(s.n)}</b>
              </span>
            ))}
          </div>
          {phiGiu != null ? (
            <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-[#ebebeb] pt-2.5 text-[13.5px]">
              {phiGiu > 0 ? (
                <span>
                  Phí sàn vẫn giữ của các đơn này: <b className="font-semibold text-tq-chu-dam">{formatVnd(phiGiu)}</b>
                </span>
              ) : (
                <span>Không mất phí cho đơn hoàn/huỷ</span>
              )}
              <HoiKenh khoa="phi-don-hoan" nhan="Phí sàn đơn hoàn/huỷ" />
            </div>
          ) : null}
          <div className="pt-2">
            <Link
              href={hrefXem}
              className="inline-flex min-h-11 items-center text-[13px] text-[#1d4f91] underline underline-offset-2 md:min-h-8"
            >
              Xem các đơn hoàn/huỷ ↓
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
