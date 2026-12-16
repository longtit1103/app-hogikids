/**
 * Ba thẻ "Tiền thật · theo sổ quỹ" của tab Tổng quan: Quỹ hôm nay, Nợ cần trả, Sau khi trả hết nợ. Tách khỏi
 * `tab-tong-quan.tsx` để file tab chỉ lo bố cục. Mỗi thẻ là stretched link sang tab đích (xem `the-so-tong-quan`).
 * Không đọc truy vấn: số do loader đưa vào (`SoQuyThang`, `SauKhiTraHetNo`).
 */
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { SoTienRutGon } from "@/components/tai-chinh/lai-lo/so-tien-rut-gon";
import {
  LOP_BAM_DUOC,
  NhanNhomTrongThe,
  TheSoTongQuan,
} from "@/components/tai-chinh/tong-quan/the-so-tong-quan";
import { formatVnd } from "@/lib/format";
import type { SauKhiTraHetNo } from "@/lib/no-phai-tra/sau-khi-tra-het-no";
import { rutTrieu } from "@/lib/tai-chinh/rut-gon-so";
import { cauNoCanTra } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import type { SoQuyThang } from "@/lib/so-quy/cong-thuc-so-quy";
import { cn } from "@/lib/utils";

/** "?" của thẻ nợ khi chưa bật theo dõi nợ phải trả (chưa có số để nói). */
const CAU_NO_CHUA_BAT =
  "Chưa bật theo dõi nợ phải trả nên chưa tính được số này.";

/** Đọc khối nợ phải trả lỗi: thẻ nói thẳng là lỗi — tuyệt đối không hiện như 0 đồng / không nợ. */
const CAU_NO_LOI = "Không đọc được số nợ (thẻ, phiếu nhập) — tải lại trang; còn lỗi thì xem tab Vay & nợ.";

function PhuTheLoi() {
  return (
    <span data-testid="the-no-tong-quan-loi" className="text-[12.5px] leading-snug text-tq-xau-chu">
      {CAU_NO_LOI}
    </span>
  );
}

/** Nhãn nhóm trên lưới (chỉ từ 1024; dưới đó nhãn nằm trong thẻ). */
export function NhanNhomTrenLuoi({
  day,
  khoa,
  className,
}: {
  day: string;
  khoa: "truc-lai-lo" | "truc-tien-that";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "hidden items-center pl-0.5 text-[11px] font-semibold tracking-[0.4px] text-tq-chu-phu uppercase lg:flex",
        className,
      )}
    >
      {day}
      <DauHoiThuatNgu khoa={khoa} nhan={day} />
    </div>
  );
}

function GiaTriThe({
  children,
  tone,
  testId,
}: {
  children: React.ReactNode;
  tone?: "duong" | "am";
  testId?: string;
}) {
  return (
    <span
      data-testid={testId}
      className={cn(
        "text-xl leading-tight font-semibold tracking-[-0.4px] whitespace-nowrap tabular-nums md:text-2xl",
        tone === "duong"
          ? "text-tq-loi-nhuan-chu"
          : tone === "am"
            ? "text-tq-xau-chu"
            : "text-tq-chu-dam",
      )}
    >
      {children}
    </span>
  );
}

function PhuThe({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[12.5px] leading-snug text-tq-chu-phu">
      {children}
    </span>
  );
}

export function TheQuyTongQuan({
  soQuy,
  className,
}: {
  soQuy: SoQuyThang;
  className?: string;
}) {
  return (
    <TheSoTongQuan
      tab="tien"
      ariaLabel="Quỹ hôm nay, mở tab Tiền & quỹ"
      className={className}
    >
      <NhanNhomTrongThe
        day="Tiền thật · theo sổ quỹ"
        ngan="Tiền thật"
        khoa="truc-tien-that"
      />
      <span className="text-[13px] font-medium text-tq-chu-phu">
        Quỹ hôm nay
        <DauHoiThuatNgu
          khoa="quy"
          nhan="Quỹ hôm nay"
          className={LOP_BAM_DUOC}
        />
      </span>
      {soQuy.d0 === null ? (
        <>
          <GiaTriThe>—</GiaTriThe>
          <PhuThe>chưa mở sổ quỹ</PhuThe>
        </>
      ) : (
        <>
          <GiaTriThe testId="tong-quan-quy-hom-nay">
            <SoTienRutGon vnd={soQuy.quyHomNay} />
          </GiaTriThe>
          <PhuThe>
            {`đầu tháng ${formatVnd(soQuy.dauKy)} · ${soQuy.quyHomNay >= soQuy.dauKy ? "▲" : "▼"} ${formatVnd(Math.abs(soQuy.quyHomNay - soQuy.dauKy))}`}
          </PhuThe>
        </>
      )}
    </TheSoTongQuan>
  );
}

export function TheNoTongQuan({
  sauTraNo,
  className,
}: {
  sauTraNo: SauKhiTraHetNo | null | "LOI";
  className?: string;
}) {
  if (sauTraNo === "LOI") {
    return (
      <TheSoTongQuan tab="vay-no" ariaLabel="Nợ cần trả (lỗi đọc số), mở tab Vay & nợ" className={className}>
        <NhanNhomTrongThe day="Tiền thật · theo sổ quỹ" ngan="Tiền thật" />
        <span className="text-[13px] font-medium text-tq-chu-phu">Nợ cần trả</span>
        <GiaTriThe>Lỗi</GiaTriThe>
        <PhuTheLoi />
      </TheSoTongQuan>
    );
  }
  const noCanTra = sauTraNo
    ? sauTraNo.noThe + sauTraNo.noPhieu + sauTraNo.noThauChi
    : null;
  return (
    <TheSoTongQuan
      tab="vay-no"
      ariaLabel="Nợ cần trả, mở tab Vay & nợ"
      className={className}
    >
      <NhanNhomTrongThe day="Tiền thật · theo sổ quỹ" ngan="Tiền thật" />
      <span className="text-[13px] font-medium text-tq-chu-phu">
        Nợ cần trả
        <DauHoiThuatNgu
          noiDung={sauTraNo ? cauNoCanTra(sauTraNo.vayKyHan) : CAU_NO_CHUA_BAT}
          nhan="Nợ cần trả"
          className={LOP_BAM_DUOC}
        />
      </span>
      <GiaTriThe>
        {noCanTra === null ? "—" : <SoTienRutGon vnd={noCanTra} />}
      </GiaTriThe>
      {sauTraNo ? (
        <PhuThe>
          <span className="hidden md:inline">
            {`Thẻ ${formatVnd(sauTraNo.noThe)} · NCC ${formatVnd(sauTraNo.noPhieu)} · Thấu chi ${formatVnd(sauTraNo.noThauChi)}`}
          </span>
          <span className="md:hidden">{`thẻ ${rutTrieu(sauTraNo.noThe)} · NCC ${rutTrieu(sauTraNo.noPhieu)}`}</span>
        </PhuThe>
      ) : null}
    </TheSoTongQuan>
  );
}

export function TheSauTraNoTongQuan({
  sauTraNo,
  className,
}: {
  sauTraNo: SauKhiTraHetNo | null | "LOI";
  className?: string;
}) {
  if (sauTraNo === "LOI") {
    return (
      <TheSoTongQuan tab="tien" ariaLabel="Sau khi trả hết nợ (lỗi đọc số nợ), mở tab Tiền & quỹ" className={className}>
        <NhanNhomTrongThe day="Tiền thật · theo sổ quỹ" ngan="Tiền thật" />
        <span className="text-[13px] font-medium text-tq-chu-phu">Sau khi trả hết nợ</span>
        <GiaTriThe>Lỗi</GiaTriThe>
        <PhuTheLoi />
      </TheSoTongQuan>
    );
  }
  return (
    <TheSoTongQuan
      tab="tien"
      ariaLabel="Sau khi trả hết nợ, mở tab Tiền & quỹ"
      className={className}
    >
      <NhanNhomTrongThe day="Tiền thật · theo sổ quỹ" ngan="Tiền thật" />
      <span className="text-[13px] font-medium text-tq-chu-phu">
        Sau khi trả hết nợ
        <DauHoiThuatNgu
          khoa="sau-tra-no"
          nhan="Sau khi trả hết nợ"
          className={LOP_BAM_DUOC}
        />
      </span>
      <GiaTriThe
        testId={sauTraNo ? "so-quy-sau-khi-tra-het-no" : undefined}
        tone={sauTraNo ? (sauTraNo.conLai >= 0 ? "duong" : "am") : undefined}
      >
        {sauTraNo ? <SoTienRutGon vnd={sauTraNo.conLai} /> : "—"}
      </GiaTriThe>
      <PhuThe>= quỹ hôm nay − nợ cần trả</PhuThe>
    </TheSoTongQuan>
  );
}
