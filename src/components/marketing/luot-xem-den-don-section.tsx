/**
 * Mục "Lượt xem → đơn" của tab Nội dung & sản phẩm: phễu TikTok, xu hướng theo ngày, khách mới/quay lại.
 *
 * Số phễu là số sàn tự báo ⇒ bọc `<SoSanBao>`; "Đơn hợp lệ" là số thật từ Pancake, cộng từ chính chuỗi ngày của biểu đồ.
 * Câu độ tươi tính sẵn ở trang (server), ở đây chỉ in.
 */
import { ChuThichDoTuoiVaThieu } from "@/components/marketing/canh-bao-do-tuoi-du-lieu";
import { KhoiKhach } from "@/components/marketing/khoi-khach";
import { SoSanBao } from "@/components/marketing/so-san-bao";
import { XuHuongNgayChart } from "@/components/marketing/xu-huong-ngay-chart";
import { KHOI } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { HuyHieuSoSanh } from "@/components/tai-chinh/lai-lo/the-so-lai-lo";
import { formatPercent, formatSoDem } from "@/lib/format";
import { huyHieuDiem } from "@/lib/kenh/chenh-diem-va-mau-kenh";
import type { ChuThichDoTuoi } from "@/lib/reports/marketing/cau-do-tuoi-du-lieu";
import type { KhachTheoKy } from "@/lib/reports/marketing/khach-tiktok";
import type { PheuTiktok } from "@/lib/reports/marketing/pheu-tiktok";
import { huyHieuSoSanh, type HuyHieu } from "@/lib/tai-chinh/huy-hieu-so-sanh";

/** Số kỳ trước đã chắc đủ ngày (trang lo phần đó) và câu nói đang so với gì. */
export type SoSanhPheu = { truoc: Pick<PheuTiktok, "luotTruyCap" | "luotXemTrang" | "tiLeChuyenDoi">; nhan: string };

const KHONG_SO: HuyHieu = { chu: "—", tone: "trung" };

function OPheu({ khoa, nhan, hoi, huyHieu, children }: { khoa: string; nhan: string; hoi: string; huyHieu?: HuyHieu; children: React.ReactNode }) {
  return (
    <div data-chi-so={khoa} className="flex min-w-0 flex-col gap-1 rounded-lg bg-tq-nen p-3">
      <div className="flex items-center text-xs font-medium text-tq-chu-phu">
        <span>{nhan}</span>
        <DauHoiThuatNgu noiDung={hoi} nhan={nhan} />
      </div>
      <div className="text-xl font-semibold text-tq-chu-dam tabular-nums [&>span]:flex-wrap">{children}</div>
      {huyHieu ? <HuyHieuSoSanh huyHieu={huyHieu} /> : null}
    </div>
  );
}

/** Số sàn: thiếu thì "—" trơn, có thì gắn nhãn "sàn báo". */
function soSan(n: number | null, viet: (n: number) => string): React.ReactNode {
  return n === null ? "—" : <SoSanBao>{viet(n)}</SoSanBao>;
}

export function LuotXemDenDonSection({
  pheu,
  khach,
  donTheoNgay,
  chuThich,
  soSanh,
}: {
  pheu: PheuTiktok;
  khach: KhachTheoKy;
  donTheoNgay: { date: string; orderCount: number }[];
  chuThich: ChuThichDoTuoi;
  /** Vắng hoặc `null` ⇒ kỳ trước chưa đủ số để so: mọi huy hiệu là "—". */
  soSanh?: SoSanhPheu | null;
}) {
  const luotTheoNgay = new Map(pheu.chuoiNgay.map((p) => [p.ngay, p.luotTruyCap]));
  const diem = donTheoNgay.map((d) => ({
    date: d.date,
    luotTruyCap: luotTheoNgay.get(d.date) ?? null,
    donPancake: d.orderCount,
  }));
  const donPancake = donTheoNgay.reduce((s, d) => s + d.orderCount, 0);
  const soPhanTram = (khoa: "luotTruyCap" | "luotXemTrang"): HuyHieu => {
    const nay = pheu[khoa];
    const truoc = soSanh?.truoc[khoa] ?? null;
    return nay === null || truoc === null ? KHONG_SO : huyHieuSoSanh(nay, truoc, true);
  };
  const tiLeTruoc = soSanh?.truoc.tiLeChuyenDoi ?? null;
  const huyHieuTiLe: HuyHieu =
    pheu.tiLeChuyenDoi === null || tiLeTruoc === null
      ? KHONG_SO
      : (huyHieuDiem((pheu.tiLeChuyenDoi - tiLeTruoc) * 100, false) ?? { chu: "không đổi", tone: "trung" });

  return (
    <div className="flex flex-col gap-4">
      <section className={KHOI}>
        <h2 className="font-sans text-base font-semibold text-tq-chu-dam">Phễu TikTok</h2>
        <div className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-3">
          <OPheu khoa="luotTruyCap" huyHieu={soPhanTram("luotTruyCap")} nhan="Lượt truy cập" hoi="Số khách vào gian hàng trên TikTok, cộng theo từng ngày. TikTok báo.">
            {soSan(pheu.luotTruyCap, formatSoDem)}
          </OPheu>
          <OPheu khoa="luotXemTrang" huyHieu={soPhanTram("luotXemTrang")} nhan="Lượt xem trang" hoi="Số lượt xem các trang của gian hàng, cộng theo từng ngày. TikTok báo.">
            {soSan(pheu.luotXemTrang, formatSoDem)}
          </OPheu>
          <OPheu
            khoa="tiLeChuyenDoi"
            huyHieu={huyHieuTiLe}
            nhan="Tỉ lệ chuyển đổi"
            hoi="Đơn TikTok báo chia cho lượt truy cập. App tính từ hai số đó, TikTok không báo sẵn cho cả kỳ."
          >
            {soSan(pheu.tiLeChuyenDoi, (n) => formatPercent(n * 100))}
          </OPheu>
          <OPheu khoa="donPancake" nhan="Đơn hợp lệ (không tính hoàn, hủy)" hoi="Đơn TikTok hợp lệ trong kỳ, đếm từ Pancake. Không tính đơn hoàn và đơn hủy.">
            {formatSoDem(donPancake)} đơn
          </OPheu>
        </div>
        <p className="m-0 mt-2 text-xs text-tq-chu-phu">{soSanh ? soSanh.nhan : "Chưa đủ số kỳ trước để so."}</p>
        <ChuThichDoTuoiVaThieu cau1={chuThich.cau1} cau2={chuThich.cau2} />
      </section>

      <XuHuongNgayChart diem={diem} />

      <KhoiKhach d={khach} />
    </div>
  );
}
