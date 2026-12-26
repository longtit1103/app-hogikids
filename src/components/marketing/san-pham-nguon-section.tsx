import { BANG_ND, Cot, DAU_ND, DONG_ND, ODong, OTen, THAN_ND } from "@/components/marketing/bang-noi-dung";
import { ChuThichDoTuoiVaThieu } from "@/components/marketing/canh-bao-do-tuoi-du-lieu";
import { CHUA_KET_NOI_ANALYTICS, KhuTrongMarketing } from "@/components/marketing/khu-trong-marketing";
import { CAU_SO_TIKTOK } from "@/components/marketing/nguon-shop/loi-nhan-so-san";
import { DONG_MOI_TRANG_MARKETING, PhanTrangMarketing } from "@/components/marketing/phan-trang-marketing";
import { KHOI } from "@/components/kenh/so-kenh/dinh-dang-kenh";
import { formatSoDem, formatVnd } from "@/lib/format";
import type { ChuThichDoTuoi } from "@/lib/reports/marketing/cau-do-tuoi-du-lieu";
import { KHOI_NGUON, type KhoiNguon } from "@/lib/reports/marketing/nguon-doanh-so-tiktok";
import type { SanPhamNguonTiktok } from "@/lib/reports/marketing/san-pham-nguon-tiktok";
import { cn } from "@/lib/utils";

/**
 * Bảng sản phẩm bán qua MỘT nguồn. `sp` nhận nguyên `searchParams` để đổi trang (`trang`) không làm mất tab, kỳ hay trang
 * của bảng danh sách phía trên. Không có cột ảnh; dòng hiện mã trần thay vì tên là bình thường (không khớp danh bạ).
 */
const TIEU_DE: Partial<Record<KhoiNguon, string>> = {
  seller_video: "Sản phẩm bán qua video của shop",
  seller_live: "Sản phẩm bán qua live của shop",
  seller_product_card: "Sản phẩm bán qua thẻ sản phẩm",
};

const so = (v: number | null) => (v === null ? "—" : formatSoDem(v));

export function SanPhamNguonSection({ duLieu, khoi, sp, trang, chuThichSanPham, loiTrong }: {
  duLieu: SanPhamNguonTiktok;
  khoi: KhoiNguon;
  sp: Record<string, string | undefined>;
  trang: number;
  /** Câu độ tươi tính sẵn ở server. */
  chuThichSanPham: ChuThichDoTuoi;
  /** Câu thay cho "không có sản phẩm nào" khi TikTok chưa có số của kỳ. */
  loiTrong?: string;
}) {
  const tieuDe = TIEU_DE[khoi] ?? `Sản phẩm bán qua ${KHOI_NGUON[khoi].nhan}`;
  if (duLieu.mocSanSang === null) return <KhuTrongMarketing tieuDe={tieuDe} loiNhan={CHUA_KET_NOI_ANALYTICS} />;
  const tong = duLieu.dong.length;
  const trang20 = duLieu.dong.slice((trang - 1) * DONG_MOI_TRANG_MARKETING, trang * DONG_MOI_TRANG_MARKETING);

  return (
    <section className={cn(KHOI, "@container")}>
      <h2 className="font-sans text-base font-semibold text-tq-chu-dam">{tieuDe}</h2>
      <p className="mt-1 text-xs text-muted-foreground">{CAU_SO_TIKTOK}</p>
      {tong === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">{loiTrong ?? "Không có sản phẩm nào phát sinh ở nguồn này trong kỳ."}</p>
      ) : (
        <table className={cn(BANG_ND, "mt-3")}>
          <thead className={DAU_ND}>
            <tr>
              <Cot trai>Sản phẩm</Cot>
              <Cot>Lượt hiện</Cot>
              <Cot>Lượt bấm</Cot>
              <Cot>Đơn</Cot>
              <Cot>Doanh số</Cot>
            </tr>
          </thead>
          <tbody className={THAN_ND}>
            {trang20.map((d) => (
              <tr key={d.id} className={DONG_ND}>
                <OTen title={d.ten}>{d.ten}</OTen>
                <ODong nhan="Lượt hiện">{so(d.hienThi)}</ODong>
                <ODong nhan="Lượt bấm">{so(d.click)}</ODong>
                <ODong nhan="Đơn">{so(d.donSan)}</ODong>
                <ODong nhan="Doanh số" rong>{d.gmvSan === null ? "—" : formatVnd(d.gmvSan)}</ODong>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <PhanTrangMarketing sp={sp} trang={trang} tong={tong} donVi="sản phẩm" />
      <ChuThichDoTuoiVaThieu cau1={chuThichSanPham.cau1} cau2={chuThichSanPham.cau2} />
    </section>
  );
}
