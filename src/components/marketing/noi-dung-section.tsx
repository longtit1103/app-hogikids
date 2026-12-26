import { format, parseISO } from "date-fns";

import { BANG_ND, Cot, DAU_ND, DONG_ND, ODong, OTen, THAN_ND } from "@/components/marketing/bang-noi-dung";
import { ChuThichDoTuoiVaThieu } from "@/components/marketing/canh-bao-do-tuoi-du-lieu";
import { CHUA_KET_NOI_ANALYTICS, KhuTrongMarketing } from "@/components/marketing/khu-trong-marketing";
import { CAU_LECH_TONG, CAU_SO_TIKTOK } from "@/components/marketing/nguon-shop/loi-nhan-so-san";
import { DONG_MOI_TRANG_MARKETING, PhanTrangMarketing } from "@/components/marketing/phan-trang-marketing";
import { KHOI } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import { formatSoDem, formatVnd } from "@/lib/format";
import type { ChuThichDoTuoi } from "@/lib/reports/marketing/cau-do-tuoi-du-lieu";
import type { LiveTiktok } from "@/lib/reports/marketing/live-tiktok";
import type { CuaAi, VideoTiktok } from "@/lib/reports/marketing/video-tiktok";
import { cn } from "@/lib/utils";

/**
 * Bảng video và bảng buổi live, của shop hoặc của KOC (`cua`). Mọi số là số TikTok báo.
 *
 * Hai bảng dùng HAI tham số trang riêng (`trangvideo`/`tranglive`): dài ngắn khác nhau, chung một tham số thì bảng ngắn
 * rơi vào trang rỗng theo bảng dài. `sp` nhận nguyên `searchParams` để đổi trang không rụng tab, kỳ hay trang bảng khác.
 */
type Chung = {
  cua: CuaAi;
  sp: Record<string, string | undefined>;
  trang: number;
  /** Câu độ tươi tính sẵn ở server; component không tự tính theo giờ máy người xem. */
  chuThich: ChuThichDoTuoi;
  /** Câu thay cho "không có dòng nào" khi nói thế là sai (chưa có số, chưa nhận ra phiên). */
  loiTrong?: string;
};

const GIOI_HAN_TIEU_DE = 60;
const TEN_CUA: Record<CuaAi, string> = { shop: "shop", koc: "KOC" };

const so = (v: number | null) => (v === null ? "—" : formatSoDem(v));
const tien = (v: number | null) => (v === null ? "—" : formatVnd(v));
const catTrang = <T,>(ds: T[], trang: number) => ds.slice((trang - 1) * DONG_MOI_TRANG_MARKETING, trang * DONG_MOI_TRANG_MARKETING);

function tieuDeHienThi(v: string | null): string {
  if (v === null) return "(không rõ video)";
  return v.length > GIOI_HAN_TIEU_DE ? `${v.slice(0, GIOI_HAN_TIEU_DE)}…` : v;
}

/** `video_post_time` là chuỗi giờ VN không múi giờ: cắt chuỗi, không đưa qua `Date`. */
function ngayDang(v: string | null): string {
  const khop = /^(\d{4})-(\d{2})-(\d{2}) /.exec(v ?? "");
  return khop ? `${khop[3]}/${khop[2]}/${khop[1]}` : (v ?? "—");
}

function batDau(iso: string): string {
  try {
    return format(parseISO(iso), "dd/MM · HH:mm");
  } catch {
    return iso;
  }
}

function keoDai(giay: number | null): string {
  if (giay === null) return "—";
  if (giay < 60) return `${giay} giây`;
  const phut = Math.floor(giay / 60);
  return phut < 60 ? `${phut} phút` : `${Math.floor(phut / 60)} giờ ${phut % 60} phút`;
}

function Khung({ tieuDe, cua, sp, trang, tong, chuThich, loiTrong, trongMacDinh, donVi, thamSo, cot, ghiChu, children }: Omit<Chung, "loiTrong"> & {
  tieuDe: string;
  tong: number;
  /** Dòng bị bỏ khỏi bảng: hiện cả khi bảng rỗng. */
  ghiChu?: string;
  loiTrong: string | undefined;
  trongMacDinh: string;
  donVi: string;
  thamSo: "trangvideo" | "tranglive";
  cot: readonly [ten: string, chu?: boolean][];
  children: React.ReactNode;
}) {
  return (
    <section className={cn(KHOI, "@container")}>
      <h2 className="font-sans text-base font-semibold text-tq-chu-dam">{tieuDe}</h2>
      <p className="mt-1 text-xs text-muted-foreground">{CAU_SO_TIKTOK}</p>
      {tong === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">{loiTrong ?? trongMacDinh}</p>
      ) : (
        <table className={cn(BANG_ND, "mt-3")}>
          <thead className={DAU_ND}>
            <tr>
              {cot.map(([ten, chu]) => (
                <Cot key={ten} trai={chu}>{ten}</Cot>
              ))}
            </tr>
          </thead>
          <tbody className={THAN_ND}>{children}</tbody>
        </table>
      )}
      <PhanTrangMarketing sp={sp} trang={trang} tong={tong} donVi={donVi} thamSo={thamSo} />
      {ghiChu ? <p className="mt-2 text-xs text-muted-foreground">{ghiChu}</p> : null}
      {cua === "shop" && tong > 0 ? <p className="mt-2 text-xs text-muted-foreground">{CAU_LECH_TONG}</p> : null}
      <ChuThichDoTuoiVaThieu cau1={chuThich.cau1} cau2={chuThich.cau2} />
    </section>
  );
}

export function BangVideo({ video, ...chung }: Chung & { video: VideoTiktok }) {
  const tieuDe = `Video của ${TEN_CUA[chung.cua]}`;
  if (video.mocSanSang === null) return <KhuTrongMarketing tieuDe={tieuDe} loiNhan={CHUA_KET_NOI_ANALYTICS} />;
  const cotHai = chung.cua === "shop" ? "Ngày đăng" : "KOC";
  return (
    <Khung
      {...chung}
      tieuDe={tieuDe}
      tong={video.video.length}
      loiTrong={chung.loiTrong}
      trongMacDinh="Không có video nào trong kỳ này."
      donVi="video"
      thamSo="trangvideo"
      cot={[["Video", true], [cotHai, true], ["Lượt xem"], ["Đơn"], ["Doanh số"]]}
    >
      {catTrang(video.video, chung.trang).map((v) => (
        <tr key={v.id} className={DONG_ND}>
          <OTen title={v.tieuDe ?? "(không rõ video)"}>{tieuDeHienThi(v.tieuDe)}</OTen>
          <ODong nhan={cotHai} chu rong>{chung.cua === "shop" ? ngayDang(v.dangLuc) : (v.taiKhoan ?? "—")}</ODong>
          <ODong nhan="Lượt xem">{so(v.luotXem)}</ODong>
          <ODong nhan="Đơn">{so(v.donSku)}</ODong>
          <ODong nhan="Doanh số" rong>{tien(v.gmvSan)}</ODong>
        </tr>
      ))}
    </Khung>
  );
}

export function BangLive({ live, ...chung }: Chung & { live: LiveTiktok }) {
  const shop = chung.cua === "shop";
  const cotDau = shop ? "Buổi live" : "Phiên live";
  const cotHai = shop ? "Kéo dài" : "KOC";
  return (
    <Khung
      {...chung}
      tieuDe={`Các buổi live của ${TEN_CUA[chung.cua]}`}
      tong={live.phien.length}
      loiTrong={chung.loiTrong}
      trongMacDinh="Không có phiên live nào trong kỳ này."
      donVi="phiên live"
      thamSo="tranglive"
      ghiChu={
        live.soPhienKhongRoNgay > 0
          ? `Có ${formatSoDem(live.soPhienKhongRoNgay)} phiên live TikTok gửi thiếu hoặc sai giờ bắt đầu. Có thể thuộc kỳ này nhưng chưa nằm trong bảng.`
          : undefined
      }
      cot={[[cotDau, true], [cotHai, true], ["Khách mua"], ["Đơn"], ["Doanh số"]]}
    >
      {catTrang(live.phien, chung.trang).map((p) => (
        <tr key={p.id} className={DONG_ND}>
          <OTen title={p.tieuDe ?? undefined}>{batDau(p.batDau)}</OTen>
          <ODong nhan={cotHai} chu rong>{shop ? keoDai(p.thoiLuongGiay) : (p.taiKhoan ?? "—")}</ODong>
          <ODong nhan="Khách mua">{so(p.khach)}</ODong>
          <ODong nhan="Đơn">{so(p.donSku)}</ODong>
          <ODong nhan="Doanh số" rong>{tien(p.gmvSan)}</ODong>
        </tr>
      ))}
    </Khung>
  );
}
