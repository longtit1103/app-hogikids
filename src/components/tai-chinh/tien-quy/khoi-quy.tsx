/**
 * Khối "Quỹ" của tab Tiền & quỹ: số lớn + lưới 4 ô + chip khoản nằm ngoài quỹ + CẢNH BÁO dữ liệu (NGUYÊN
 * `SoQuyCanhBao` — đủ 7 dòng) + câu ads TikTok trả bằng gì + thẻ chốt số dư. Thuần hiển thị: mọi số lấy từ
 * `DuLieuTienQuy`, không tự tính lại quỹ. Số lớn là TIỀN THẬT theo sổ quỹ, không phải lãi.
 */
import { SoDuChotThangCard } from "@/components/finance/so-du-chot-thang-card";
import { SoQuyCanhBao } from "@/components/finance/so-quy-canh-bao";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import { nhanCuoiKySoQuy } from "@/lib/so-quy/cong-thuc-so-quy";
import type { DuLieuTienQuy } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";
import { cauChipQuy, type LoaiChipQuy } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import type { ViTiktokConLaiHienThi } from "@/lib/vi-san/vi-tiktok-con-lai-toi-thieu";

import { NutMoForm } from "./nut-mo-form";

const HREF_KHOAN_VAY = "/tai-chinh?tab=vay-no#khoan-vay";

export type KhoiQuyProps = {
  quy: NonNullable<DuLieuTienQuy["quy"]>;
  chot: DuLieuTienQuy["chot"];
  /** Ô "Còn ở ví TikTok" — chỉ người có `dong-tien:xem` (null ⇒ không chip). */
  viTiktok: ViTiktokConLaiHienThi | null;
  laThangHienTai: boolean;
  quyen: Pick<QuyenTaiChinh, "suaDongTien">;
  /** Đã bật nợ phải trả VÀ TikTok Ads đang gắn thẻ ⇒ câu ads đổi sang "trả qua thẻ". */
  adsTiktokQuaThe: boolean;
  /** Tiền gửi bắt buộc theo hợp đồng vay đang giữ (null ⇒ không biết, ẩn chip). */
  tienGuiBatBuoc: number | null;
};

function soThang(d: Date): number {
  return Number(formatNgayVn(d, "MM/yyyy").slice(0, 2));
}

function Chip({ loai, soTien, nhan, testid }: { loai: LoaiChipQuy; soTien: number; nhan: string; testid: string }) {
  return (
    <span
      data-testid={testid}
      className="inline-flex max-w-full items-center gap-0.5 rounded-full bg-tq-nen py-1 pr-1.5 pl-3 text-[12.5px] text-tq-chu"
    >
      <span className="min-w-0">{nhan}</span>
      <DauHoiThuatNgu noiDung={cauChipQuy(loai, soTien)} nhan={nhan} />
    </span>
  );
}

function O({ nhan, khoa, giaTri, mau, testid }: { nhan: string; khoa?: "quy-dau-thang" | "quy-thu" | "quy-chi"; giaTri: string; mau?: string; testid?: string }) {
  return (
    <div className="min-w-0 rounded-[10px] bg-[#fafafa] px-3 py-2.5">
      <div className="text-xs text-tq-chu-phu">
        {nhan}
        {khoa && <DauHoiThuatNgu khoa={khoa} nhan={nhan} />}
      </div>
      <div className={`mt-0.5 text-[15px] font-semibold whitespace-nowrap tabular-nums ${mau ?? ""}`} data-testid={testid}>
        {giaTri}
      </div>
    </div>
  );
}

function CauAdsTiktok({ quy, thang, quaThe }: { quy: KhoiQuyProps["quy"]; thang: number | null; quaThe: boolean }) {
  const { soChiPhi, sanTruVi } = quy.soQuy.adsTiktok;
  if (soChiPhi === 0 && sanTruVi === 0) return null;
  return (
    <details className="border-t border-hairline px-4">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-[13.5px] font-semibold text-tq-chu-dam">
        Quảng cáo TikTok{thang ? ` tháng ${thang}` : ""} trả bằng gì
      </summary>
      <div className="pb-3 text-[13px] leading-relaxed text-tq-chu">
        {quaThe ? (
          <p data-testid="so-quy-ghi-chu-ads-tiktok">Ads TikTok sau mốc theo dõi nợ: trả qua thẻ, xem khối Thẻ tín dụng</p>
        ) : sanTruVi > soChiPhi ? (
          <p>
            Ads TikTok: Sổ chi phí {formatVnd(soChiPhi)} · sàn trừ ví {formatVnd(sanTruVi)} — sàn trừ ví nhiều hơn ads đã
            ghi sổ; có thể lượt đồng bộ ads còn thiếu; quỹ đang tính dư {formatVnd(sanTruVi - soChiPhi)}
          </p>
        ) : (
          <p>
            Ads TikTok: Sổ chi phí {formatVnd(soChiPhi)} · sàn trừ ví {formatVnd(sanTruVi)} · trả thẻ ≈{" "}
            {formatVnd(soChiPhi - sanTruVi)}
          </p>
        )}
      </div>
    </details>
  );
}

export function KhoiQuy({ quy, chot, viTiktok, laThangHienTai, quyen, adsTiktokQuaThe, tienGuiBatBuoc }: KhoiQuyProps) {
  const { soQuy, so, soKhoanVayCoKyCho, tongDangGui, duNoThauChi } = quy;
  const canhBao = <SoQuyCanhBao soQuy={soQuy} soKhoanVayCoKyCho={soKhoanVayCoKyCho} hrefKhoanVay={HREF_KHOAN_VAY} />;

  if (soQuy.d0 === null) {
    return (
      <div className="rounded-xl border border-hairline bg-white p-4" data-testid="khoi-quy">
        <p className="text-[13px] font-medium text-tq-chu-phu">Quỹ</p>
        <p className="mt-2 text-sm text-tq-chu">
          Chưa mở sổ quỹ. Ghi số tiền đang có (góp vốn) hoặc khoản vay — quỹ sẽ tính từ ngày đó.
        </p>
        <NutMoForm className="mt-3" nhanh yeuCau={{ loai: "tien", chieu: "VAO", kind: "CAPITAL_IN" }} nhan="+ Nhập quỹ" />
      </div>
    );
  }
  if (soQuy.truocMoSo) {
    return (
      <div className="rounded-xl border border-hairline bg-white p-4" data-testid="khoi-quy">
        <p className="text-[13px] font-medium text-tq-chu-phu">Quỹ</p>
        <p className="mt-2 text-sm text-tq-chu">Sổ quỹ mở từ {formatNgayVn(soQuy.d0, "dd/MM/yyyy")} — tháng này chưa có sổ.</p>
        {canhBao}
      </div>
    );
  }

  const thangXem = so.trangThai === "CO_SO" ? soThang(so.den) : chot ? soThang(chot.doiChieu.thang) : null;
  const cuoi = nhanCuoiKySoQuy(soQuy, laThangHienTai);
  const nhanQuy = laThangHienTai ? "Quỹ hôm nay" : `Quỹ cuối tháng${thangXem ? ` ${thangXem}` : ""}`;
  const soLon = laThangHienTai ? soQuy.quyHomNay : soQuy.cuoiKy;

  const hienThiThe =
    chot !== null && (chot.doiChieu.chot !== null || (chot.doiChieu.khaDung === "ok" && !laThangHienTai));
  const nhacThangTruoc = chot?.doiChieu.thangTruocChuaChot ?? null;

  return (
    <div className="flex flex-col gap-3" data-testid="khoi-quy">
      <div className="rounded-xl border border-hairline bg-white">
        <div className="grid gap-3.5 p-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] xl:items-center">
          <div>
            <div className="text-[13px] font-medium text-tq-chu-phu">
              {nhanQuy}
              <DauHoiThuatNgu khoa="quy" nhan="Quỹ" />
            </div>
            <div className="my-1 text-[30px] leading-tight font-bold tracking-[-0.6px] text-tq-chu-dam tabular-nums md:text-[32px]">
              {formatVnd(soLon)}
            </div>
            <div className="text-[12.5px] text-tq-chu-phu">
              {!laThangHienTai ? (
                `tổng hợp theo sổ quỹ${thangXem ? ` tháng ${thangXem}` : ""}`
              ) : cuoi.duKien ? (
                <>
                  cuối tháng dự kiến <span data-testid="so-quy-dong-chay-cuoi-ky">{formatVnd(soQuy.cuoiKy)}</span> (gồm khoản
                  đã ghi trước)
                  <DauHoiThuatNgu khoa="cuoi-thang-du-kien" nhan="Cuối tháng dự kiến" />
                </>
              ) : (
                `tính từ ${formatNgayVn(soQuy.d0, "dd/MM/yyyy")} — ngày nhập quỹ đầu tiên`
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            <O nhan="Đầu tháng" khoa="quy-dau-thang" giaTri={formatVnd(soQuy.dauKy)} />
            {/* Tháng đang chạy: Thu / Chi chỉ TỚI HÔM NAY để Đầu tháng + Thu − Chi = Hôm nay (chủ shop chốt 15/12);
                khoản ghi ngày sau hôm nay chỉ nằm trong "cuối tháng dự kiến" ở trên. */}
            <O nhan="Thu" khoa="quy-thu" giaTri={`+${formatVnd(laThangHienTai ? soQuy.thuToiHomNay : soQuy.thu)}`} mau="text-success" testid="quy-o-thu" />
            <O nhan="Chi" khoa="quy-chi" giaTri={`−${formatVnd(laThangHienTai ? soQuy.chiToiHomNay : soQuy.chi)}`} mau="text-error" testid="quy-o-chi" />
            <O
              nhan={laThangHienTai ? "Hôm nay" : "Cuối tháng"}
              giaTri={formatVnd(soLon)}
              testid={cuoi.duKien ? undefined : "so-quy-dong-chay-cuoi-ky"}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2 px-4 pb-3.5">
          {tongDangGui.tong > 0 && (
            <Chip
              loai="tiet-kiem"
              soTien={tongDangGui.tong}
              testid="quy-chip-tiet-kiem"
              nhan={
                `Đang gửi tiết kiệm ${formatVnd(tongDangGui.tong)}` +
                (tongDangGui.daoHanGanNhat
                  ? ` · đáo hạn gần nhất ${formatNgayVn(tongDangGui.daoHanGanNhat, "dd/MM")} nhận lại ${formatVnd(tongDangGui.gocDaoHanGanNhat)} + lãi ≈ ${formatVnd(tongDangGui.laiDaoHanGanNhat)}`
                  : "")
              }
            />
          )}
          {tienGuiBatBuoc !== null && tienGuiBatBuoc > 0 && (
            <Chip loai="tien-gui-vay" soTien={tienGuiBatBuoc} testid="quy-chip-tien-gui" nhan={`Tiền gửi NH giữ theo hợp đồng vay ${formatVnd(tienGuiBatBuoc)}`} />
          )}
          {viTiktok !== null && viTiktok.viHienTai >= 0 && (
            <Chip loai="vi-tiktok" soTien={viTiktok.viHienTai} testid="quy-chip-vi-tiktok" nhan={`Còn ở ví TikTok ≈ ${formatVnd(viTiktok.viHienTai)}`} />
          )}
          <Chip loai="thau-chi" soTien={duNoThauChi} testid="quy-chip-thau-chi" nhan={`Dư nợ thấu chi ${formatVnd(duNoThauChi)}`} />
        </div>

        <div className="px-4 pb-3 empty:hidden [&>div]:mt-0">{canhBao}</div>
        <CauAdsTiktok quy={quy} thang={thangXem} quaThe={adsTiktokQuaThe} />
      </div>

      {hienThiThe && chot !== null && (
        <SoDuChotThangCard
          doiChieu={chot.doiChieu}
          isCurrentMonth={laThangHienTai}
          choPhepSua={quyen.suaDongTien}
          nguCanhChot={chot.nguCanhChot}
        />
      )}
      {!hienThiThe && nhacThangTruoc !== null && (
        <div
          data-testid="dai-chua-chot-thang-truoc"
          className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg bg-[#fff1e6] px-3 py-2.5 text-[13px] text-[#7a3e00]"
        >
          <span>
            Chưa chốt số dư tháng {soThang(nhacThangTruoc)} — so số dư ngân hàng với sổ để bắt khoản ghi thiếu.
          </span>
          <NutMoForm yeuCau={{ loai: "chot-so-du" }} nhan="Chốt số dư" />
        </div>
      )}
    </div>
  );
}
