/**
 * Tab "Vay & nợ" của /tai-chinh: mọi nghĩa vụ + tiết kiệm, số TẠI HÔM NAY (không theo kỳ chung). Bốn ô tóm tắt →
 * thanh mục con (`#khoan-vay #the-tin-dung #no-phieu-nhap #vi-ads #tiet-kiem`, Ví quảng cáo chỉ chủ shop) → từng
 * khối. Thứ bấm được nằm trên thứ chỉ để xem: kỳ trả nợ chờ duyệt nổi lên ĐẦU khối Khoản vay.
 *
 * Mọi nút ghi gọi action/form ĐANG CÓ; quyền theo cổng thật: nút thêm/sửa theo `quyen.suaSoQuy`, Ví quảng cáo +
 * link trang Nợ phải trả + "Nhập sao kê PDF" chỉ chủ shop. Số không tính lại ở đây (`tomTatVayNo` + dữ liệu loader).
 */
import Link from "next/link";

import { KhoanVayAddButton } from "@/components/finance/khoan-vay-add-button";
import { KyTraNoCard } from "@/components/finance/ky-tra-no-card";
import { sosDenHan } from "@/components/finance/so-tiet-kiem-section";
import { SoDaoHanCard } from "@/components/finance/so-dao-han-card";
import { SoTietKiemAddButton } from "@/components/finance/so-tiet-kiem-add-button";
import { CanhBaoTheDongConNo } from "@/components/no-phai-tra/canh-bao-the-dong-con-no";
import { TheTinDungAddButton } from "@/components/no-phai-tra/the-tin-dung-add-button";
import { ViAdsSection } from "@/components/no-phai-tra/vi-ads-section";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { ThanhMucCon } from "@/components/tai-chinh/thanh-muc-con";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import type { DuLieuVayNo } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";
import { tomTatVayNo } from "@/lib/tai-chinh/tom-tat-vay-no";
import { CAU_VI_ADS } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { locTheDongConNo } from "@/lib/no-phai-tra/the-da-dong-con-no";

import { CanhBaoHoaDonTiktokTre } from "./canh-bao-hoa-don-tiktok-tre";
import { KhoiNhaCungCap } from "./khoi-nha-cung-cap";
import { OTomTatVayNo } from "./o-tom-tat-vay-no";
import { TheKhoanVay } from "./the-khoan-vay";
import { DongSoDaTatToan, TheSoTietKiem, TongSoTietKiem } from "./the-so-tiet-kiem";
import { TheTheTinDung } from "./the-the-tin-dung";

export type TabVayNoProps = {
  du: DuLieuVayNo;
  quyen: QuyenTaiChinh;
  /** Đã bật theo dõi nợ phải trả. */
  daBat: boolean;
  homNay: Date;
  /** Ngày mở sổ quỹ; null = chưa mở sổ. */
  d0: Date | null;
};

const NEN_TANG_TIKTOK = "TIKTOK_ADS";
const LOP_LUOI = "grid gap-3 lg:grid-cols-2";
/** Nút thêm dùng nút `size="sm"` có sẵn — nâng vùng chạm lên 44px bằng lớp bọc. */
const LOP_NUT_THEM = "[&_button]:min-h-11";

function DauMuc({ tieu, hoi, children }: { tieu: string; hoi?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h2 className="text-lg font-semibold text-tq-chu-dam">
        {tieu}
        {hoi}
      </h2>
      {children}
    </div>
  );
}

export function TabVayNo({ du, quyen, daBat, homNay, d0 }: TabVayNoProps) {
  const choPhepSua = quyen.suaSoQuy;
  const mocM = du.khoi.mocM;
  const tomTat = tomTatVayNo(du, homNay);

  const loanMo = du.loans.filter((l) => l.closedAt === null);
  const loanDong = du.loans.filter((l) => l.closedAt !== null);
  const kyCho = loanMo.flatMap((l) => (l.kyCho === null ? [] : [{ loan: l, ky: l.kyCho }]));
  const theMo = du.khoi.the.filter((t) => t.closedAt === null);
  const theDong = du.khoi.the.filter((t) => t.closedAt !== null);
  const coTheGanhTiktok = theMo.some((t) => t.nenTangDangGan.includes(NEN_TANG_TIKTOK));
  const canhBaoTiktok = du.khoi.canhBaoHoaDonTiktok;
  const sosMo = du.sos.filter((s) => s.closedAt === null);
  const sosDong = du.sos.filter((s) => s.closedAt !== null);
  const hienNcc = mocM !== null || du.khoi.phieu.length > 0;
  const hienViAds = quyen.laChuShop && du.viAds !== null;

  const muc = [
    { id: "khoan-vay", nhan: "Khoản vay" },
    { id: "the-tin-dung", nhan: "Thẻ tín dụng" },
    ...(hienNcc ? [{ id: "no-phieu-nhap", nhan: "Nhà cung cấp" }] : []),
    ...(hienViAds ? [{ id: "vi-ads", nhan: "Ví quảng cáo" }] : []),
    { id: "tiet-kiem", nhan: "Tiết kiệm" },
  ];

  const theThe = (t: (typeof du.khoi.the)[number]) => (
    <TheTheTinDung
      key={t.id}
      the={t}
      quyen={quyen}
      daBat={daBat}
      mocM={mocM}
      goiYChot={du.khoi.goiYChot[t.id]}
      canhBaoHoaDonTiktok={t.nenTangDangGan.includes(NEN_TANG_TIKTOK) ? canhBaoTiktok : null}
      homNay={homNay}
    />
  );
  const theKhoan = (l: (typeof du.loans)[number]) => (
    <TheKhoanVay key={l.id} loan={l} d0={d0} choPhepSua={choPhepSua} homNay={homNay} />
  );

  return (
    <div className="flex flex-col gap-3" data-testid="tab-vay-no">
      <OTomTatVayNo tomTat={tomTat} soSoDangGui={du.tongDangGui.soSoDangGui} homNay={homNay} />
      <ThanhMucCon muc={muc} />

      {/* `lich-tra-no-du-kien`: móc của thẻ lịch dự kiến cũ — lịch từng khoản (`lich-du-kien-khoan-<id>`) nay nằm trong
          thẻ khoản vay của khối này, giữ móc để tìm theo khối như trước. */}
      <section id="khoan-vay" className="scroll-mt-28" data-testid="lich-tra-no-du-kien">
        <DauMuc tieu="Khoản vay">
          {choPhepSua && (
            <div className={LOP_NUT_THEM}>
              <KhoanVayAddButton d0={d0} />
            </div>
          )}
        </DauMuc>
        {choPhepSua && kyCho.length > 0 && (
          <div className="mb-3 flex flex-col gap-3" data-testid="ky-cho-duyet">
            {/* Key gồm CẢ ngày đến hạn: duyệt xong kỳ này là kỳ kế hiện ngay tại chỗ — key chỉ theo `loan.id` thì thẻ
                giữ lại hai ô Lãi/Gốc của kỳ trước và bấm tiếp sẽ ghi sai tiền. */}
            {kyCho.map(({ loan, ky }) => (
              <div
                key={`${loan.id}:${formatNgayVn(ky.denNgay, "yyyy-MM-dd")}`}
                className="[&>div]:mt-0 [&>div]:border-error [&>div]:bg-[#fff8f7]"
              >
                <KyTraNoCard loan={{ ...loan, kyCho: ky }} />
              </div>
            ))}
          </div>
        )}
        {du.loans.length === 0 ? (
          <p className="rounded-xl bg-tq-the p-4 text-sm text-tq-chu-phu shadow-tq-the">Chưa có khoản vay nào.</p>
        ) : (
          <div className={LOP_LUOI}>{loanMo.map(theKhoan)}</div>
        )}
        {loanDong.length > 0 && (
          <details className="mt-3 rounded-xl bg-tq-the shadow-tq-the">
            <summary className="flex min-h-11 cursor-pointer items-center px-4 text-[13px] font-semibold text-tq-chu-dam">
              Đã tất toán ({loanDong.length})
            </summary>
            <div className={`${LOP_LUOI} p-3 pt-0`}>{loanDong.map(theKhoan)}</div>
          </details>
        )}
        {quyen.laChuShop && (
          <p className="mt-3">
            <Link
              href="/tai-chinh/no-phai-tra"
              className="inline-flex min-h-11 items-center text-sm text-tq-chu underline underline-offset-2"
              data-testid="link-trang-no-phai-tra"
            >
              {mocM === null ? "Chuẩn bị bật theo dõi nợ phải trả →" : "Nợ phải trả: ngày bật, điều chỉnh, ví quảng cáo →"}
            </Link>
          </p>
        )}
      </section>

      <section id="the-tin-dung" className="scroll-mt-28">
        <DauMuc tieu="Thẻ tín dụng">
          {choPhepSua && (
            <div className={LOP_NUT_THEM}>
              <TheTinDungAddButton mocM={mocM} />
            </div>
          )}
        </DauMuc>
        {canhBaoTiktok !== null && !coTheGanhTiktok && (
          <CanhBaoHoaDonTiktokTre tuNgay={canhBaoTiktok.tuNgay} className="mb-3" />
        )}
        <CanhBaoTheDongConNo the={locTheDongConNo(du.khoi.the)} />
        {du.khoi.the.length === 0 ? (
          <p className="rounded-xl bg-tq-the p-4 text-sm text-tq-chu-phu shadow-tq-the">Chưa có thẻ tín dụng nào.</p>
        ) : (
          <div className={`${LOP_LUOI} mt-3`}>{theMo.map(theThe)}</div>
        )}
        {theDong.length > 0 && (
          <details className="mt-3 rounded-xl bg-tq-the shadow-tq-the">
            <summary className="flex min-h-11 cursor-pointer items-center px-4 text-[13px] font-semibold text-tq-chu-dam">
              Thẻ đã đóng ({theDong.length})
            </summary>
            <div className={`${LOP_LUOI} p-3 pt-0`}>{theDong.map(theThe)}</div>
          </details>
        )}
      </section>

      {hienNcc && (
        <section id="no-phieu-nhap" className="scroll-mt-28">
          <DauMuc tieu="Nhà cung cấp" />
          <KhoiNhaCungCap
            phieu={du.khoi.phieu}
            vanTay={du.khoi.vanTay}
            mocM={mocM}
            nhaCungCap={du.nhaCungCap}
            quyen={quyen}
            daBat={daBat}
            homNay={homNay}
          />
        </section>
      )}

      {hienViAds && du.viAds !== null && (
        <section id="vi-ads" className="scroll-mt-28">
          <DauMuc
            tieu="Ví quảng cáo trả trước"
            hoi={<DauHoiThuatNgu noiDung={CAU_VI_ADS} nhan="Ví quảng cáo trả trước" />}
          />
          <ViAdsSection vis={du.viAds} daBat={daBat} />
        </section>
      )}

      <section id="tiet-kiem" className="scroll-mt-28">
        <DauMuc tieu="Tiết kiệm">
          {choPhepSua && (
            <div className={LOP_NUT_THEM}>
              <SoTietKiemAddButton loans={du.loans} d0={d0} />
            </div>
          )}
        </DauMuc>
        {choPhepSua && sosDenHan(du.sos, homNay).map((so) => <SoDaoHanCard key={so.id} so={so} />)}
        {sosMo.length === 0 ? (
          <p className="rounded-xl bg-tq-the p-4 text-sm text-tq-chu-phu shadow-tq-the">Chưa có sổ tiết kiệm nào đang gửi.</p>
        ) : (
          <div className={`${LOP_LUOI} mt-3`}>
            {sosMo.map((so) => (
              <TheSoTietKiem key={so.id} so={so} loans={du.loans} d0={d0} choPhepSua={choPhepSua} homNay={homNay} />
            ))}
          </div>
        )}
        {sosDong.length > 0 && (
          <details className="mt-3 rounded-xl bg-tq-the shadow-tq-the">
            <summary className="flex min-h-11 cursor-pointer items-center px-4 text-[13px] font-semibold text-tq-chu-dam">
              Đã tất toán ({sosDong.length})
            </summary>
            <ul className="divide-y divide-hairline px-4 pb-2">
              {sosDong.map((so) => (
                <DongSoDaTatToan key={so.id} so={so} loans={du.loans} d0={d0} choPhepSua={choPhepSua} />
              ))}
            </ul>
          </details>
        )}
        <TongSoTietKiem sos={du.sos} laiNhanTrongKy={du.laiNhanTrongKy} />
      </section>
    </div>
  );
}
