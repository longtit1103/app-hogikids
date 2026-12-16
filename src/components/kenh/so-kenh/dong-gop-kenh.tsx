/**
 * A5 trái — "Đóng góp của từng kênh": hai thanh xếp chồng căn thẳng lề (phần DOANH THU và phần LỢI NHUẬN của mỗi
 * kênh) + bảng nhỏ + câu kết luận khi một kênh mang nhiều doanh thu mà ít lợi nhuận. Kênh LỖ không có đoạn trên thanh
 * lợi nhuận (thanh chỉ gồm kênh lãi), bảng ghi "lỗ <số>". Bản che: chỉ thanh Doanh thu + cột "% doanh thu".
 */
import { HoiKenh, KHOI, le1, pt, TenCoDiemNgat, Tien, TieuDeKhoi } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import { laDongDay, type DongHienThi } from "@/components/kenh/so-kenh/kieu-xem";
import { NhanMoi } from "@/components/tai-chinh/nhan-moi";
import { chuTren } from "@/lib/kenh/chenh-diem-va-mau-kenh";
import { dongGopDoanhThu, dongGopKenh, type DongGopDoanhThu, type DongGopKenh } from "@/lib/kenh/chi-so-kenh";
import type { DongKenh } from "@/lib/kenh/kieu-du-lieu-kenh";
import { NGUONG_SO_TRONG_DOAN } from "@/lib/kenh/nguong-kenh";
import { cn } from "@/lib/utils";

function ThanhDongGop({ nhan, dong, truong }: { nhan: string; dong: readonly DongGopDoanhThu[]; truong: "phanDoanhThu" | "phanLoiNhuan" }) {
  const gt = (d: DongGopDoanhThu) => (truong === "phanDoanhThu" ? d.phanDoanhThu : (d as DongGopKenh).phanLoiNhuan);
  const moTa = dong.map((d) => `${d.ten} ${pt(gt(d))}`).join(", ");
  return (
    <div className="mb-2 grid grid-cols-1 items-center gap-1 min-[481px]:grid-cols-[78px_minmax(0,1fr)] min-[481px]:gap-2.5">
      <div className="text-[13px] font-semibold text-tq-chu-dam">{nhan}</div>
      <div role="img" aria-label={`${nhan}: ${moTa}`} className="flex h-7 gap-px overflow-hidden rounded-full bg-white">
        {dong
          .filter((d) => gt(d) > 0)
          .map((d) => (
            <span
              key={d.id}
              title={`${d.ten}: ${pt(gt(d))}`}
              style={{ flex: `${gt(d)} 1 0`, background: d.mau, color: chuTren(d.mau) }}
              className="@container flex min-w-0 items-center justify-center overflow-hidden text-[12.5px] font-bold whitespace-nowrap"
            >
              {/* Đoạn hẹp hơn chữ số (khung hẹp) thì ẩn hẳn số, không để bị cắt thành ",3%". */}
              {gt(d) >= NGUONG_SO_TRONG_DOAN ? <span className="hidden @min-[40px]:inline">{pt(gt(d))}</span> : ""}
            </span>
          ))}
      </div>
    </div>
  );
}

export function DongGopCacKenh({ nay, che, homNay, className }: { nay: readonly DongHienThi[]; che: boolean; homNay: Date; className?: string }) {
  const kq = che ? null : dongGopKenh(nay.filter(laDongDay) as DongKenh[]);
  const dong: readonly DongGopDoanhThu[] = kq ? kq.dong : dongGopDoanhThu(nay);
  const lat = kq?.ketLuan ?? null;
  const cot = che ? "grid-cols-[minmax(0,1fr)_120px]" : "grid-cols-[minmax(6.5rem,1.5fr)_minmax(48px,.6fr)_minmax(48px,.6fr)_minmax(84px,1fr)]";

  return (
    <section aria-label="Đóng góp của từng kênh" className={cn(KHOI, className)}>
      <TieuDeKhoi>
        Đóng góp của từng kênh
        <HoiKenh khoa="dong-gop" nhan="Đóng góp của từng kênh" />
        <NhanMoi homNay={homNay} />
      </TieuDeKhoi>
      {dong.length === 0 ? (
        <p className="m-0 py-6 text-center text-[13.5px] text-tq-chu-phu">Chưa có số liệu trong kỳ này.</p>
      ) : (
        <>
          {lat ? (
            <p className="mb-3 flex items-start gap-2 rounded-lg bg-tq-xau-nen px-3 py-2 text-[13.5px] leading-snug font-semibold text-tq-xau-chu">
              <svg aria-hidden viewBox="0 0 24 24" className="mt-0.5 size-4 flex-none fill-none stroke-current stroke-[1.8]" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
                <path d="M12 9v4M12 17h.01" />
              </svg>
              <span>
                {lat.ten} mang {pt(lat.phanDoanhThu)} doanh thu nhưng {lat.lo ? "đang lỗ" : `chỉ ${pt(lat.phanLoiNhuan)} lợi nhuận`}.
              </span>
            </p>
          ) : null}
          <ThanhDongGop nhan="Doanh thu" dong={dong} truong="phanDoanhThu" />
          {kq ? <ThanhDongGop nhan="Lợi nhuận" dong={kq.dong} truong="phanLoiNhuan" /> : null}
          {kq?.coKenhLo ? <p className="mb-1 text-xs text-tq-chu-phu">Thanh chỉ gồm kênh có lãi.</p> : null}
          <div className="mt-3.5 text-[13px]">
            <div className={cn("grid items-end gap-x-2 border-b border-[#ebebeb] pb-1 text-xs font-medium text-tq-chu-phu", cot)}>
              <div>Kênh</div>
              <div className="text-right">% doanh thu</div>
              {kq ? <div className="text-right">% lợi nhuận</div> : null}
              {kq ? <div className="text-right">Chênh</div> : null}
            </div>
            {dong.map((d) => {
              const k = kq ? (d as DongGopKenh) : null;
              return (
                <div key={d.id} className={cn("grid items-center gap-x-2 border-t border-[#f0f0f0] py-[9px] first:border-t-0", cot)}>
                  <div className="flex min-w-0 items-center gap-2 font-medium text-tq-chu-dam">
                    <i aria-hidden className="inline-block size-2.5 flex-none rounded-full" style={{ background: d.mau }} />
                    {/* Tên dài (Facebook/Instagram) chỉ xuống dòng sau dấu "/", không bẻ giữa chữ. */}
                    <span className="min-w-0 break-words">
                      <TenCoDiemNgat ten={d.ten} />
                    </span>
                  </div>
                  <div className="text-right">{pt(d.phanDoanhThu)}</div>
                  {k ? (
                    <div className="text-right whitespace-nowrap">{k.lo ? <>lỗ <Tien v={-k.loiNhuan} /></> : pt(k.phanLoiNhuan)}</div>
                  ) : null}
                  {k ? (
                    <div className={cn("text-right text-[12.5px] font-medium", k.lo ? "text-tq-chu-phu" : k.chenh < 0 ? "text-tq-xau-chu" : "text-tq-tot-chu")}>
                      {k.lo ? "—" : `${k.chenh < 0 ? "−" : "+"}${le1(Math.abs(k.chenh)).replace("−", "")} điểm`}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
