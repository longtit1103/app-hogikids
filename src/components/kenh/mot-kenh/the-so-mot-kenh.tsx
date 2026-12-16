/**
 * B2 — bốn thẻ số của một kênh (không bấm): Doanh thu (hai dòng voucher) · Lợi nhuận kênh (chỉ chủ shop) · Số đơn ·
 * Quảng cáo. Mọi tỉ lệ lấy từ `chiSoChung`/`chiSoKenh` (không tính lại ở đây). Bản che KHÔNG nhận trường lợi nhuận
 * nên thẻ Lợi nhuận không có trong DOM, không chỉ ẩn bằng CSS.
 */
import { HoiKenh, HuyHieuPhanTram } from "@/components/kenh/mot-kenh/huy-hieu-kenh";
import { le1, pt1 } from "@/components/kenh/mot-kenh/dinh-dang-kenh";
import { SoTienRutGon } from "@/components/tai-chinh/lai-lo/so-tien-rut-gon";
import { chiSoChung, chiSoKenh } from "@/lib/kenh/chi-so-kenh";
import type { DongKenh, DongKenhChe } from "@/lib/kenh/kieu-du-lieu-kenh";
import { formatVnd } from "@/lib/format";
import { cn } from "@/lib/utils";

const laDayDu = (d: DongKenh | DongKenhChe): d is DongKenh => "loiNhuan" in d;

function The({ nhan, hoi, children, className }: { nhan: string; hoi: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5 rounded-xl bg-tq-the p-3 shadow-tq-the sm:p-4", className)}>
      <span className="flex flex-wrap items-center text-xs font-medium text-tq-chu-phu">
        {nhan}
        {hoi}
      </span>
      {children}
    </div>
  );
}

/**
 * "(4,9% giá bán)" + dấu "?" dính liền một cụm không xuống dòng (tránh "?" mồ côi một dòng). Không có tỉ lệ (kênh chưa
 * có giá bán) ⇒ chỉ còn dấu "?", không in "(— giá bán)". Ở điện thoại bỏ chữ "giá bán" cho gọn.
 */
function TyLeVaHoi({ tiLe, children }: { tiLe: number | null; children: React.ReactNode }) {
  return (
    <span className="whitespace-nowrap">
      {tiLe == null ? null : (
        <>
          ({pt1(tiLe)}
          <span className="hidden md:inline"> giá bán</span>)
        </>
      )}
      {children}
    </span>
  );
}

const SO_TO = "text-xl leading-tight font-semibold tracking-[-0.4px] whitespace-nowrap tabular-nums text-tq-chu-dam md:text-2xl";
const DONG_PHU = "text-xs leading-snug text-tq-chu-phu";

export function TheSoMotKenh({
  nay,
  truoc,
}: {
  nay: DongKenh | DongKenhChe;
  truoc: DongKenh | DongKenhChe;
}) {
  const a = chiSoChung(nay);
  const b = chiSoChung(truoc);
  const day = laDayDu(nay) && laDayDu(truoc) ? { a: chiSoKenh(nay), b: chiSoKenh(truoc) } : null;
  const coQuangCao = a.quangCao > 0;
  const chiTinDung = !coQuangCao && a.quangCaoSanBao > 0;
  // Dòng voucher sàn hiện khi kỳ này có; kỳ trước có mà kỳ này không ⇒ hàng thác vẫn ghi chú, thẻ không cần.
  const coVoucherSan = a.voucherSan > 0;
  const lan = day ? 4 : 3;

  return (
    <section
      aria-label="Số liệu chính của kênh"
      className={cn("grid grid-cols-2 gap-2.5 lg:gap-3.5", lan === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3")}
    >
      <The nhan="Doanh thu" hoi={<HoiKenh khoa="kenh-doanh-thu" nhan="Doanh thu" />}>
        <span className={SO_TO}>
          <SoTienRutGon vnd={a.doanhThu} />
        </span>
        <HuyHieuPhanTram nay={a.doanhThu} truoc={b.doanhThu} tangLaTot />
        <div className={DONG_PHU}>
          <span className="hidden md:inline">voucher shop chịu {formatVnd(a.voucher)} </span>
          <span className="md:hidden">
            voucher shop chịu <SoTienRutGon vnd={a.voucher} />{" "}
          </span>
          <TyLeVaHoi tiLe={a.tiLeVoucher}>
            <HoiKenh khoa="kenh-voucher-shop" nhan="Voucher shop chịu" />
          </TyLeVaHoi>
        </div>
        {coVoucherSan ? (
          <div className={DONG_PHU}>
            <span className="hidden md:inline">voucher sàn hỗ trợ {formatVnd(a.voucherSan)} </span>
            <span className="md:hidden">
              voucher sàn hỗ trợ <SoTienRutGon vnd={a.voucherSan} />{" "}
            </span>
            <TyLeVaHoi tiLe={a.tiLeVoucherSan}>
              <HoiKenh khoa="voucher-san" nhan="Voucher sàn hỗ trợ" />
            </TyLeVaHoi>
          </div>
        ) : null}
      </The>

      {day ? (
        <The nhan="Lợi nhuận kênh" hoi={<HoiKenh khoa="loi-nhuan-kenh" nhan="Lợi nhuận kênh" />}>
          <span className={cn(SO_TO, day.a.loiNhuan < 0 ? "text-tq-xau-chu" : "text-tq-loi-nhuan-chu")}>
            <SoTienRutGon vnd={day.a.loiNhuan} />
          </span>
          <HuyHieuPhanTram nay={day.a.loiNhuan} truoc={day.b.loiNhuan} tangLaTot />
          <div className={DONG_PHU}>{day.a.tiLeLoiNhuan == null ? "—" : `bằng ${pt1(day.a.tiLeLoiNhuan)} doanh thu`}</div>
        </The>
      ) : null}

      <The nhan="Số đơn" hoi={<HoiKenh khoa="so-don" nhan="Số đơn" />}>
        <span className={SO_TO}>{a.soDon.toLocaleString("vi-VN")}</span>
        <HuyHieuPhanTram nay={a.soDon} truoc={b.soDon} tangLaTot />
        <div className={DONG_PHU}>
          giá trị đơn trung bình{" "}
          <span className="whitespace-nowrap">
            {a.giaTriDon == null ? "—" : formatVnd(Math.round(a.giaTriDon))}
            <HoiKenh khoa="gia-tri-don" nhan="Giá trị đơn trung bình" />
          </span>
        </div>
      </The>

      <The
        nhan="Quảng cáo"
        hoi={<HoiKenh khoa="kenh-quang-cao" nhan="Quảng cáo" />}
        className={lan === 3 ? "max-xl:col-span-2" : undefined}
      >
        <span className={SO_TO}>
          <SoTienRutGon vnd={a.quangCao} />
        </span>
        {coQuangCao ? (
          <>
            <HuyHieuPhanTram nay={a.quangCao} truoc={b.quangCao} tangLaTot={false} />
            <div className={DONG_PHU}>
              mỗi 1 đ quảng cáo đi kèm {le1(a.doanhThuTrenQc)} đ{" "}
              <span className="whitespace-nowrap">
                doanh thu
                <HoiKenh khoa="doanh-thu-tren-qc" nhan="Doanh thu trên mỗi đồng quảng cáo" />
              </span>
            </div>
          </>
        ) : (
          <div className={DONG_PHU}>
            {chiTinDung ? "Quảng cáo trả hết bằng tín dụng TikTok tặng" : "Kênh này không chạy quảng cáo"}
          </div>
        )}
      </The>
    </section>
  );
}
