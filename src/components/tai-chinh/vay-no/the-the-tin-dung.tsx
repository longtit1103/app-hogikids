"use client";

/**
 * Thẻ MỘT thẻ tín dụng của tab Vay & nợ: tên + "chốt ngày X, hạn ngày Y" · "Dư nợ ước tính" (số lớn) + "?" động
 * (`cauDuNoThe`) · trạng thái kỳ sao kê (xanh đủ / cam phải trả / đỏ quá hạn) · "Gắn: … từ …" · cảnh báo hoá
 * đơn TikTok trễ · nút "Trả thẻ" (mở form ghi tiền qua `useGhiNhanh`, điền sẵn thẻ + số phải trả) và "Nhập sao
 * kê PDF" (chủ shop) · menu ⋯ (`TheTinDungRowActions`). Dư nợ là số ƯỚC TÍNH, không phải số ngân hàng; quỹ chỉ
 * giảm khi trả thẻ thật.
 */
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { useGhiNhanh } from "@/components/tai-chinh/ghi-nhanh-ngu-canh";
import { MocGanNenTang } from "@/components/no-phai-tra/moc-gan-nen-tang";
import { NhapSaoKeTheButton } from "@/components/no-phai-tra/nhap-sao-ke-the-button";
import { TheTinDungRowActions } from "@/components/no-phai-tra/the-tin-dung-row-actions";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import type { CanhBaoHoaDonTiktok } from "@/lib/no-phai-tra/canh-bao-hoa-don-tiktok-tre";
import type { GoiYChotSaoKe } from "@/lib/no-phai-tra/doc-khoi-no-phai-tra";
import type { TheKemTrangThai } from "@/lib/no-phai-tra/the-tin-dung-queries";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";
import { cauDuNoThe } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

import { CanhBaoHoaDonTiktokTre } from "./canh-bao-hoa-don-tiktok-tre";
import { trangThaiKyThe, type TrangThaiKyThe } from "./chu-vay-no";

/** Nhãn nền tảng ads gắn thẻ mà dư nợ thẻ tính theo hoá đơn TikTok thật. */
const NEN_TANG_TIKTOK = "TIKTOK_ADS";

const LOP_TRANG_THAI: Record<TrangThaiKyThe["tone"], string> = {
  xanh: "bg-tq-tot-nen text-tq-tot-chu",
  cam: "bg-warning/15 text-warning",
  do: "bg-error/15 text-error",
  xam: "bg-hairline/60 text-tq-chu-phu",
};

export type TheTheTinDungProps = {
  the: TheKemTrangThai;
  quyen: Pick<QuyenTaiChinh, "suaSoQuy" | "laChuShop">;
  /** Đã bật theo dõi nợ phải trả (nút ghi tiền mới có nghĩa). */
  daBat: boolean;
  /** Mốc M `yyyy-MM-dd` của form thẻ; null = chưa bật. */
  mocM: string | null;
  goiYChot?: GoiYChotSaoKe;
  /** Chỉ truyền cho thẻ đang gánh TikTok Ads — hoá đơn trừ thẻ ngừng về thì dư nợ ước tính đang THIẾU. */
  canhBaoHoaDonTiktok?: CanhBaoHoaDonTiktok | null;
  homNay: Date;
};

/** Thẻ đã đóng vẫn nhận "Trả thẻ" khi còn dư nợ > 0 (ads về muộn); thẻ mở thì luôn. */
function coTheTraThe(the: TheKemTrangThai): boolean {
  return the.closedAt === null || (the.duNo !== null && the.duNo > 0);
}

export function TheTheTinDung({
  the,
  quyen,
  daBat,
  mocM,
  goiYChot,
  canhBaoHoaDonTiktok = null,
  homNay,
}: TheTheTinDungProps) {
  const { moForm, duocMo } = useGhiNhanh();
  const trangThai = trangThaiKyThe(the, homNay);
  const coHoaDonTiktok = the.nenTangDangGan.includes(NEN_TANG_TIKTOK);
  const phaiTra = the.phaiTra !== null && the.phaiTra.nghiaVuKy > 0 ? the.phaiTra.nghiaVuKy : undefined;
  const hienTraThe = quyen.suaSoQuy && daBat && duocMo("tien") && coTheTraThe(the);
  const hienNhapSaoKe = quyen.laChuShop && daBat && the.closedAt === null;

  return (
    <article data-testid={`the-tin-dung-${the.id}`} className="min-w-0 rounded-xl bg-tq-the p-4 shadow-tq-the">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[15px] leading-snug font-semibold text-tq-chu-dam">
            {the.ten}
            {the.closedAt !== null && (
              <Badge variant="outline" className="ml-1.5">
                Đã đóng
              </Badge>
            )}
          </h3>
          <p className="text-xs text-tq-chu-phu">
            {the.nganHang ? `${the.nganHang} · ` : ""}chốt ngày {the.ngayChotSaoKe}, hạn ngày {the.ngayHanTra}
            <DauHoiThuatNgu khoa="chot-han" nhan="Ngày chốt và ngày hạn" />
          </p>
        </div>
        {quyen.suaSoQuy && (
          <TheTinDungRowActions
            the={the}
            mocM={mocM}
            laChuShop={quyen.laChuShop}
            ngayChotMacDinh={goiYChot?.ngayChot ?? ""}
            hanTraGoiY={goiYChot?.hanTra ?? ""}
          />
        )}
      </header>

      <p className="mt-3 text-xs text-tq-chu-phu">
        Dư nợ ước tính
        <DauHoiThuatNgu noiDung={cauDuNoThe(the, coHoaDonTiktok)} nhan="Dư nợ ước tính của thẻ" />
      </p>
      {the.duNo === null ? (
        <p className="text-sm text-tq-chu-phu">chưa có neo</p>
      ) : (
        <p className="text-[26px] leading-tight font-semibold tracking-[-0.3px] text-tq-chu-dam tabular-nums">
          {formatVnd(the.duNo)}
        </p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-1">
        <span
          data-testid="the-trang-thai-ky"
          className={cn("inline-block rounded-full px-2.5 py-1 text-xs font-medium", LOP_TRANG_THAI[trangThai.tone])}
        >
          {trangThai.chu}
        </span>
        {the.phaiTra !== null && the.phaiTra.nghiaVuKy > 0 && (
          <DauHoiThuatNgu
            noiDung="Phải trả = số sao kê ngân hàng; dư nợ ước tính còn gồm bill ghi sổ trễ"
            nhan="Số phải trả theo sao kê"
          />
        )}
      </div>
      {trangThai.phanPhu.length > 0 && (
        <ul className="mt-1 text-xs text-tq-chu-phu">
          {trangThai.phanPhu.map((dong) => (
            <li key={dong}>{dong}</li>
          ))}
        </ul>
      )}
      {the.chuaChotKyGanNhat && (
        <p className="mt-1 text-[13px] text-warning" data-testid="the-nhac-chot-sao-ke">
          Chưa chốt sao kê kỳ gần nhất
        </p>
      )}

      <div className="mt-2 flex items-start gap-1 text-xs text-tq-chu-phu">
        <span className="shrink-0">Gắn:</span>
        <MocGanNenTang gan={the.gan} choPhepSua={quyen.suaSoQuy} daBat={daBat} homNay={homNay} />
        <DauHoiThuatNgu khoa="gan-nen-tang" nhan="Gắn nền tảng quảng cáo" />
      </div>

      {canhBaoHoaDonTiktok !== null && (
        <CanhBaoHoaDonTiktokTre tuNgay={canhBaoHoaDonTiktok.tuNgay} className="mt-2" />
      )}

      {(hienTraThe || hienNhapSaoKe) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {hienTraThe && (
            <Button
              type="button"
              variant="secondary"
              className="min-h-11"
              onClick={() =>
                moForm({
                  loai: "tien",
                  chieu: "RA",
                  kind: "CARD_PAY",
                  cardId: the.id,
                  ...(phaiTra !== undefined ? { soTien: phaiTra } : {}),
                })
              }
            >
              Trả thẻ
            </Button>
          )}
          {hienNhapSaoKe && <NhapSaoKeTheButton the={[{ id: the.id, ten: the.ten }]} />}
        </div>
      )}
    </article>
  );
}
