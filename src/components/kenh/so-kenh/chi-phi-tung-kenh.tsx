"use client";

/**
 * A4 — "Chi phí từng kênh": số TIỀN thật từng khoản (giá vốn · phí sàn · quảng cáo · chi phí khác · tổng) và hai
 * cột voucher bên phải vạch dọc. Mỗi ô: số tiền + "X% doanh thu" (voucher: "X% giá bán") + huy hiệu điểm khi lệch
 * cùng kỳ ≥ 0,5; ô tăng mạnh nhất trong hàng tô nền đỏ nhạt (không xét Tổng, không xét voucher sàn). Bảng khi khung
 * chứa ≥ 860px; dưới đó mỗi kênh một thẻ "nhãn trái · số phải". Bản che: chỉ 4 cột (phí sàn, quảng cáo, 2 voucher).
 */
import { HoiKenh, HuyHieuDiem, pt, Tien } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import { chiSoHienThi, chiSoTruocCua, laChiSoDay, tongHienThi, type ChiSoHienThi, type DongHienThi } from "@/components/kenh/so-kenh/kieu-xem";
import { TieuDeKhoi } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import {
  chenhDiem,
  COT_CHI_PHI,
  COT_CHI_PHI_CHE,
  oTangManhNhat,
  PHAN_100,
  tiLeCotChiPhi,
  type KhoaCotChiPhi,
} from "@/lib/kenh/chenh-diem-va-mau-kenh";
import { NGUONG_DIEM_HIEN_HUY_HIEU } from "@/lib/kenh/nguong-kenh";
import type { KhoaTuDienKenh } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

type KhoaCot = KhoaCotChiPhi | "tong";

type Cot = {
  khoa: KhoaCot;
  nhan: string;
  mau: string | null;
  hoi: KhoaTuDienKenh | null;
  /** Hai cột voucher: tách sau vạch dọc, chia GIÁ BÁN trước voucher. */
  vc?: boolean;
  /** Voucher sàn hỗ trợ: không phải chi phí ⇒ chữ nghiêng, huy hiệu trung tính. */
  san?: boolean;
  phu?: string;
};

const mauPhan = (k: string) => PHAN_100.find((p) => p.khoa === k)?.mau ?? null;

const CAC_COT: Record<KhoaCot, Cot> = {
  giaVon: { khoa: "giaVon", nhan: "Giá vốn", mau: mauPhan("giaVon"), hoi: "kenh-gia-von" },
  phiSan: { khoa: "phiSan", nhan: "Phí sàn", mau: mauPhan("phiSan"), hoi: "kenh-phi-san" },
  quangCao: { khoa: "quangCao", nhan: "Quảng cáo", mau: mauPhan("quangCao"), hoi: "kenh-quang-cao" },
  khac: { khoa: "khac", nhan: "Chi phí khác", mau: mauPhan("khac"), hoi: "chi-phi-khac" },
  tong: { khoa: "tong", nhan: "Tổng chi phí", mau: null, hoi: null },
  voucher: { khoa: "voucher", nhan: "Voucher shop chịu", mau: null, hoi: "kenh-voucher-shop", vc: true, phu: "đã trừ trước doanh thu" },
  voucherSan: { khoa: "voucherSan", nhan: "Voucher sàn hỗ trợ", mau: null, hoi: "voucher-san", vc: true, san: true, phu: "sàn trả thay, không trừ doanh thu" },
};

function soTien(c: ChiSoHienThi, k: KhoaCot): number {
  const day = laChiSoDay(c);
  switch (k) {
    case "giaVon":
      return day ? c.giaVon : 0;
    case "khac":
      return day ? c.khac : 0;
    case "tong":
      return day ? c.giaVon + c.phiSan + c.quangCao + c.khac : 0;
    default:
      return c[k];
  }
}

const tiLeO = (c: ChiSoHienThi, k: KhoaCot) => tiLeCotChiPhi(k, soTien(c, k), { doanhThu: c.doanhThu, voucher: c.voucher });

type Hang = { id: string | null; ten: string; mau: string; a: ChiSoHienThi; b: ChiSoHienThi };

const COT_BANG_CHU = "@min-[860px]:grid-cols-[150px_repeat(5,minmax(0,1fr))_repeat(2,minmax(0,1.3fr))]";
const COT_BANG_CHE = "@min-[860px]:grid-cols-[150px_repeat(2,minmax(0,1fr))_repeat(2,minmax(0,1.3fr))]";

function HangChiPhi({ h, cacCot, coHoi }: { h: Hang; cacCot: readonly Cot[]; coHoi: boolean }) {
  const tong = h.id === null;
  const manh = tong
    ? null
    : oTangManhNhat(cacCot.map((c) => ({ khoa: c.khoa, tiLeNay: tiLeO(h.a, c.khoa), tiLeTruoc: tiLeO(h.b, c.khoa) })));
  return (
    <div
      data-hang-chi-phi={h.id ?? "tong"}
      className={cn(
        "flex flex-col gap-0.5 border-t border-[#f0f0f0] p-3 @min-[860px]:grid @min-[860px]:items-start @min-[860px]:gap-x-1.5 @min-[860px]:px-3 @min-[860px]:py-2.5",
        cacCot.length === 4 ? COT_BANG_CHE : COT_BANG_CHU,
        tong && "border-t-[#d4d4d4] bg-[#fafafa]",
      )}
    >
      <div className={cn("flex items-center gap-2 py-0.5 pb-1.5 text-sm text-tq-chu-dam @min-[860px]:p-2", tong ? "font-bold" : "font-semibold")}>
        {h.id ? <i aria-hidden className="inline-block size-2.5 flex-none rounded-full" style={{ background: h.mau }} /> : null}
        {h.ten}
      </div>
      {cacCot.map((c) => {
        const v = soTien(h.a, c.khoa);
        const pn = tiLeO(h.a, c.khoa);
        const d = chenhDiem(pn, tiLeO(h.b, c.khoa), false);
        return (
          <div
            key={c.khoa}
            data-o-chi-phi={c.khoa}
            className={cn(
              "flex min-w-0 items-start justify-between gap-2.5 rounded-lg px-2 py-1.5 @min-[860px]:block",
              c.vc && "@min-[860px]:rounded-l-none @min-[860px]:border-l @min-[860px]:border-[#ebebeb]",
              c.san && "@min-[860px]:border-l-0",
              manh === c.khoa && "bg-tq-xau-nen",
            )}
          >
            <span className="flex min-w-0 flex-wrap items-center gap-1.5 pt-px text-[13px] text-tq-chu @min-[860px]:hidden">
              {c.mau ? <i aria-hidden className="inline-block size-2.5 flex-none rounded-[3px]" style={{ background: c.mau }} /> : null}
              {c.nhan}
              {c.hoi && coHoi ? <HoiKenh khoa={c.hoi} nhan={c.nhan} /> : null}
              {c.phu ? <small className="ml-4 -mt-1 basis-full text-[11px] text-tq-chu-phu">{c.phu}</small> : null}
            </span>
            <div className="flex min-w-0 flex-col items-end text-right">
              {v ? (
                <>
                  <Tien v={v} className={cn("text-sm font-semibold text-tq-chu-dam", tong && "font-bold", c.san && "font-medium italic")} />
                  {pn != null ? (
                    <span className="text-xs whitespace-nowrap text-tq-chu-phu">
                      {pt(pn)} {c.vc ? "giá bán" : "doanh thu"}
                    </span>
                  ) : null}
                  <HuyHieuDiem d={d} tangLaXau={c.san ? null : true} chiHienTu={NGUONG_DIEM_HIEN_HUY_HIEU} className="mt-0.5 px-[7px] py-px text-[11.5px]" />
                </>
              ) : (
                <span className="text-sm font-medium text-tq-chu-phu">—</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ChiPhiTungKenh({ nay, truoc, che }: { nay: readonly DongHienThi[]; truoc: readonly DongHienThi[]; che: boolean }) {
  const cacCot = (che ? COT_CHI_PHI_CHE : [...COT_CHI_PHI.slice(0, 4), "tong" as const, ...COT_CHI_PHI.slice(4)]).map((k) => CAC_COT[k]);
  const hang: Hang[] = nay.map((d) => ({ id: d.id, ten: d.ten, mau: d.mau, a: chiSoHienThi(d), b: chiSoTruocCua(truoc, d) }));
  return (
    <section aria-label="Chi phí từng kênh" className="@container min-w-0 overflow-hidden rounded-xl bg-tq-the shadow-tq-the">
      <div className="px-3 pt-3.5 pb-2.5 md:px-4">
        <TieuDeKhoi>Chi phí từng kênh</TieuDeKhoi>
      </div>
      {hang.length === 0 ? (
        <p className="m-0 border-t border-[#f0f0f0] px-4 py-8 text-center text-[13.5px] text-tq-chu-phu">Chưa có số liệu trong kỳ này.</p>
      ) : (
        <>
          <div
            className={cn(
              "hidden items-end gap-x-1.5 border-y border-[#ebebeb] bg-[#f7f7f7] px-3 py-[9px] text-xs font-medium text-tq-chu-phu @min-[860px]:grid",
              che ? COT_BANG_CHE : COT_BANG_CHU,
            )}
          >
            <div className="px-2">Kênh</div>
            {cacCot.map((c) => (
              <div key={c.khoa} className={cn("flex flex-wrap items-center justify-end gap-[5px] px-2 text-right", c.vc && !c.san && "border-l border-[#d4d4d4]")}>
                {c.mau ? <i aria-hidden className="inline-block size-2.5 flex-none rounded-[3px]" style={{ background: c.mau }} /> : null}
                {c.nhan}
                {c.hoi ? <HoiKenh khoa={c.hoi} nhan={c.nhan} /> : null}
                {c.phu ? <small className="-mt-0.5 basis-full text-[11px] font-normal">{c.phu}</small> : null}
              </div>
            ))}
          </div>
          {hang.map((h, i) => (
            <HangChiPhi key={h.id} h={h} cacCot={cacCot} coHoi={i === 0} />
          ))}
          <HangChiPhi h={{ id: null, ten: "Tổng các kênh", mau: "", a: tongHienThi(nay, che), b: tongHienThi(truoc, che) }} cacCot={cacCot} coHoi={false} />
        </>
      )}
    </section>
  );
}
