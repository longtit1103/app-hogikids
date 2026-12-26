/**
 * Doanh số TikTok theo nguồn ra đơn: ba nguồn của shop, ba nguồn KOC. Server component.
 *
 * Mọi số là số TikTok báo, không cộng hay so với đơn thật. Chưa biết thì "—", không phải 0: kỳ chưa ngày nào có số (thường
 * là "Hôm nay") mà in 0 là báo giảm 100% giả.
 */
import { ChuThichDoTuoiVaThieu } from "@/components/marketing/canh-bao-do-tuoi-du-lieu";
import { CHUA_KET_NOI_ANALYTICS, KhuTrongMarketing } from "@/components/marketing/khu-trong-marketing";
import { GHI_CHU, HoiKoc } from "@/components/marketing/koc/dinh-dang-koc";
import { ONguonDoanhSo, type ONguon } from "@/components/marketing/tong-quan/o-nguon-doanh-so";
import { formatPercent, formatSoDem, formatVnd } from "@/lib/format";
import { hrefMarketing } from "@/lib/marketing/koc/tham-so-marketing";
import type { KhoaTuDienKoc } from "@/lib/marketing/koc/tu-dien-koc";
import type { ChuThichDoTuoi } from "@/lib/reports/marketing/cau-do-tuoi-du-lieu";
import type { MaNguonDon, NguonDonTiktok } from "@/lib/reports/marketing/nguon-don/doc-nguon-don";

const O: readonly { ma: MaNguonDon; ten: string; doi: Record<string, string> }[] = [
  { ma: "shop-video", ten: "Video của shop", doi: { tab: "video-shop" } },
  { ma: "shop-live", ten: "Live của shop", doi: { tab: "live-shop" } },
  { ma: "shop-the", ten: "Thẻ sản phẩm", doi: { tab: "the-san-pham" } },
  { ma: "koc-video", ten: "Video của KOC", doi: { tab: "koc", xem: "video" } },
  { ma: "koc-live", ten: "Live của KOC", doi: { tab: "koc", xem: "live" } },
  { ma: "koc-khac", ten: "Gian hàng & link của KOC", doi: { tab: "koc" } },
];

const cong = (ds: (number | null)[]) => ds.reduce<number | null>((s, x) => (s === null || x === null ? null : s + x), 0);

function DauKhoi({ ten, hoi, tiTrong, chiTiet }: { ten: string; hoi: KhoaTuDienKoc; tiTrong: number | null; chiTiet: string }) {
  return (
    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h2 className="m-0 font-sans text-[15px] font-semibold text-tq-chu-dam">
        {ten}
        {tiTrong === null ? "" : ` · ${formatPercent(tiTrong * 100)}`}
        <HoiKoc khoa={hoi} nhan={ten} />
      </h2>
      <span className={GHI_CHU}>{chiTiet}</span>
    </div>
  );
}

export function DoanhSoTheoNguon({ nguon, truoc, chuaCoSo, nhanSoSanh, chuThich, sp }: {
  nguon: NguonDonTiktok;
  /** Kỳ so sánh đã chắc đủ ngày; `null` = không so. */
  truoc: NguonDonTiktok | null;
  /** Chưa ngày nào của kỳ có số của TikTok. */
  chuaCoSo: boolean;
  nhanSoSanh: string;
  chuThich: ChuThichDoTuoi;
  sp: Record<string, string | undefined>;
}) {
  if (nguon.mocSanSang === null) {
    return <KhuTrongMarketing tieuDe="Doanh số theo nguồn" loiNhan={CHUA_KET_NOI_ANALYTICS} />;
  }
  const biet = (x: number | null) => (chuaCoSo ? null : x);
  const tong = biet(nguon.tong.doanhSo);
  const tiTrong = (x: number | null) => (nguon.chongNhau || x === null || tong === null || tong <= 0 ? null : x / tong);
  const o: ONguon[] = O.map(({ ma, ten, doi }) => {
    const doanhSo = biet(nguon.nguon[ma].doanhSo);
    return {
      ma,
      ten,
      href: hrefMarketing(sp, doi),
      doanhSo,
      truoc: truoc?.nguon[ma].doanhSo ?? null,
      don: biet(nguon.nguon[ma].don),
      tiTrong: tiTrong(doanhSo),
    };
  });
  const shop = cong(o.slice(0, 3).map((x) => x.doanhSo));
  const koc = biet(nguon.koc.doanhSo);
  const donKoc = biet(nguon.koc.don);
  const chuaRo = biet(nguon.chuaRo);
  const tabCuaHang = biet(nguon.tabCuaHang);
  const chiTietKhoi = (so: number | null, don: number | null) =>
    `${so === null ? "—" : formatVnd(so)}${don === null ? "" : ` · ${formatSoDem(don)} đơn`}, số do TikTok báo`;
  const luoi = (ds: ONguon[]) => (
    <div className="grid grid-cols-1 gap-2.5 @min-[640px]:grid-cols-3 @min-[640px]:gap-3.5">
      {ds.map((x) => (
        <ONguonDoanhSo key={x.ma} {...x} />
      ))}
    </div>
  );

  return (
    <section aria-label="Doanh số theo nguồn TikTok báo" className="@container flex min-w-0 flex-col gap-4 tabular-nums">
      <div>
        <DauKhoi ten="Shop tự bán" hoi="koc-nguon-shop" tiTrong={tiTrong(shop)} chiTiet={chiTietKhoi(shop, null)} />
        {luoi(o.slice(0, 3))}
      </div>
      <div>
        <DauKhoi ten="KOC bán giúp" hoi="koc-nguon-koc" tiTrong={tiTrong(koc)} chiTiet={chiTietKhoi(koc, donKoc)} />
        {luoi(o.slice(3))}
      </div>
      <div className="flex flex-col gap-1">
        {chuaCoSo ? <p className={GHI_CHU}>TikTok chưa có số cho kỳ này. Không phải bằng 0.</p> : null}
        {nguon.chongNhau && !chuaCoSo ? <p className={GHI_CHU}>TikTok báo các nguồn chồng nhau nên không chia phần trăm.</p> : null}
        {chuaRo !== null && chuaRo !== 0 ? (
          <p className={GHI_CHU}>
            Chưa rõ nguồn: {formatVnd(chuaRo)}
            {tiTrong(chuaRo) === null ? "" : ` (${formatPercent(tiTrong(chuaRo)! * 100)} doanh số)`}.
          </p>
        ) : null}
        {tabCuaHang !== null ? <p className={GHI_CHU}>Tab Cửa hàng {formatVnd(tabCuaHang)}, đã nằm trong các nguồn trên nên không cộng.</p> : null}
        {tong !== null ? (
          <p className={GHI_CHU}>Tổng TikTok báo {formatVnd(tong)}, có thể lệch doanh thu ở trên vì TikTok tính cả đơn sau đó bị hủy, hoàn.</p>
        ) : null}
        {truoc ? <p className={GHI_CHU}>{nhanSoSanh}</p> : null}
        <ChuThichDoTuoiVaThieu {...chuThich} />
      </div>
    </section>
  );
}
