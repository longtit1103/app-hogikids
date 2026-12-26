"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { XacNhanHopThoai } from "@/components/ui/xac-nhan-hop-thoai";
import { LOP_CHAN_FORM, LOP_HOP_THOAI_FORM, LOP_NUT_FORM } from "@/components/tai-chinh/ghi-nhanh/lop-hop-thoai-form";
import { TieuDeHopThoaiForm } from "@/components/tai-chinh/ghi-nhanh/tieu-de-hop-thoai-form";
import { createCashMovement, suaDieuChinhChuyenDoi, updateCashMovement } from "@/lib/actions/cash-movements";
import {
  CASH_MOVEMENT_KIND_META,
  CASH_MOVEMENT_KINDS,
  chieuTien,
  isCashMovementKindGhiTay,
  KIND_CUTOVER,
  KIND_NO_PHAI_TRA_GHI_TAY,
  kindGanSoQuy,
  type CashMovementKindGhiTay,
} from "@/lib/cash-movements/cash-movement-kinds";
import type { CashMovementRow, CashMovementRowCoBan } from "@/lib/cash-movements/cash-movement-queries";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import { formatAmountInput, loiVuotTranAmount, parseAmountInput } from "@/lib/format-amount-input";
import type { LuaChonDongTienNo } from "@/lib/no-phai-tra/lua-chon-dong-tien-no";
import type { KhoanVayRow } from "@/lib/so-quy/khoan-vay-queries";
import { ngayTruocMoSo } from "@/lib/so-quy/ngay-truoc-mo-so";
import type { GoiYTheTra } from "@/lib/tai-chinh/dong-phu-ghi-nhanh";
import type { SoTietKiemRow } from "@/lib/tiet-kiem/so-tiet-kiem-queries";

import { CashMovementChonLoai, chieuCuaLoai, type ChieuTienForm, type LoaiTheoChieu } from "./cash-movement-chon-loai";
import { HoSoNoSelect } from "./ho-so-no-select";
import { KhoanVaySelect } from "./khoan-vay-select";
import { locNoiChoForm, locPhieuChoForm, locTheChoForm, locViChoForm } from "./loc-ho-so-no-cho-form";
import { SoTietKiemSelect, type SoTietKiemChon } from "./so-tiet-kiem-select";

const QUERY_DATE_FORMAT = "yyyy-MM-dd" as const;

/** Mục đầu ô nguồn nạp của `ADS_TOPUP` = `cardId` null (tiền rời quỹ ngay, không cộng nợ thẻ). */
const MUC_NAP_TU_NGAN_HANG = "Nạp từ ngân hàng (không qua thẻ)";

/** Mục đầu ô "Trả cho" = không ghi tên nơi: tiền vào phần nợ chưa rõ của ai trong phiếu. */
const MUC_CHUA_RO_NOI = "Chưa rõ của nơi nào";

/**
 * Loại khoản hiện trong ô chọn. Thiếu `tai-chinh-so-quy:sua` ⇒ bỏ loại gắn khoản vay / sổ tiết kiệm —
 * CÙNG `kindGanSoQuy` mà action (`kiemQuyenDongGanSoQuy`) dùng để đòi quyền Sổ quỹ, nên form không bao
 * giờ mời chọn một loại server chắc chắn từ chối.
 */
function loaiChoChon(
  choPhepLoaiSoQuy: boolean,
  daBatNoPhaiTra: boolean
): LoaiTheoChieu {
  const cu = choPhepLoaiSoQuy ? CASH_MOVEMENT_KINDS : CASH_MOVEMENT_KINDS.filter((k) => !kindGanSoQuy(k));
  // 4 loại nợ phải trả CHỈ khi đã bật (server truyền `noPhaiTra`) VÀ có quyền Sổ quỹ — action đòi đúng hai
  // điều đó. `CUTOVER_*` KHÔNG BAO GIỜ ở đây: chỉ bước xác nhận bật tạo.
  const ds: CashMovementKindGhiTay[] = [...cu, ...(choPhepLoaiSoQuy && daBatNoPhaiTra ? KIND_NO_PHAI_TRA_GHI_TAY : [])];
  // `ADS_TOPUP` không chiều cố định: nạp từ ngân hàng là RA nên nằm nhóm Tiền ra.
  const vao = ds.filter((k) => chieuTien(k, { coCard: false }) === "IN");
  return { vao, ra: ds.filter((k) => !vao.includes(k)) };
}

/** Câu nhắc thêm dưới ô loại cho kind nợ phải trả (spec §5.7) — ngoài câu gợi ý chung của META. */
const NHAC_THEM_NO: Partial<Record<CashMovementKindGhiTay, string>> = {
  SUPPLIER_PAY: 'Trả nhiều phiếu một lần: dùng nút "Trả tiền" ở tab Vay & nợ, mục Nhà cung cấp.',
  CARD_PAY: "Chỉ ghi lần trả sao kê. Quảng cáo/chi đã cà thẻ KHÔNG ghi lại ở đây.",
  ADS_TOPUP: "Nạp bằng thẻ: chọn thẻ bên dưới — dòng không trừ quỹ mà cộng vào nợ thẻ.",
};

type FormState = {
  date: string;
  kind: CashMovementKindGhiTay | "";
  amount: number;
  description: string;
  loanId: string;
  savingsId: string;
  cardId: string;
  phieuNhapId: string;
  viAdsId: string;
  nhaCungCapId: string;
};

/** Dòng đem sửa — bản cơ bản (người thiếu quyền Sổ quỹ) không có liên kết khoản vay/sổ để prefill. */
type DongSua = CashMovementRow | CashMovementRowCoBan;

type LienKet = {
  loanId: string | null;
  savingsId: string | null;
  cardId: string | null;
  phieuNhapId: string | null;
  viAdsId: string | null;
  nhaCungCapId: string | null;
};

function lienKet(row: DongSua | undefined): LienKet {
  if (row && "loanId" in row) {
    return {
      loanId: row.loanId,
      savingsId: row.savingsId,
      cardId: row.cardId,
      phieuNhapId: row.phieuNhapId,
      viAdsId: row.viAdsId,
      nhaCungCapId: row.nhaCungCapId,
    };
  }
  return { loanId: null, savingsId: null, cardId: null, phieuNhapId: null, viAdsId: null, nhaCungCapId: null };
}

/**
 * Điền sẵn khi mở từ "+ Ghi" (không áp dụng khi sửa dòng). `kind` chỉ nhận khi nó nằm trong danh sách loại
 * chọn được của form lúc này — không thì bỏ cả thẻ/số tiền kèm theo (loại bị cổng quyền / cổng nợ phải trả
 * chặn thì dữ liệu điền kèm cũng vô nghĩa).
 */
export type MacDinhKhoanTien = {
  chieu: "VAO" | "RA";
  kind?: CashMovementKindGhiTay;
  cardId?: string;
  soTien?: number;
};

function buildInitialState(row: DongSua | undefined, macDinh: MacDinhKhoanTien | undefined, loai: LoaiTheoChieu): FormState {
  if (row) {
    return {
      date: formatNgayVn(row.date, QUERY_DATE_FORMAT),
      // `CUTOVER_*` đi chế độ "điều chỉnh mở sổ" (chỉ số + mô tả) — ô loại không dùng nên để trống.
      kind: isCashMovementKindGhiTay(row.kind) ? row.kind : "",
      amount: row.amount,
      description: row.description,
      loanId: lienKet(row).loanId ?? "",
      savingsId: lienKet(row).savingsId ?? "",
      cardId: lienKet(row).cardId ?? "",
      phieuNhapId: lienKet(row).phieuNhapId ?? "",
      viAdsId: lienKet(row).viAdsId ?? "",
      nhaCungCapId: lienKet(row).nhaCungCapId ?? "",
    };
  }
  const kindHopLe = macDinh?.kind && [...loai.vao, ...loai.ra].includes(macDinh.kind) ? macDinh.kind : "";
  return {
    date: formatNgayVn(new Date(), QUERY_DATE_FORMAT),
    kind: kindHopLe,
    amount: kindHopLe ? (macDinh?.soTien ?? 0) : 0,
    description: "",
    loanId: "",
    savingsId: "",
    cardId: kindHopLe ? (macDinh?.cardId ?? "") : "",
    phieuNhapId: "",
    viAdsId: "",
    nhaCungCapId: "",
  };
}

/**
 * Khoản chọn được, cùng luật với action để chủ shop không chọn xong mới bị từ chối:
 *  - `LOAN_IN` chỉ nhận khoản CHƯA giải ngân;
 *  - `DEPOSIT_OUT`/`DEPOSIT_IN` chỉ nhận khoản BULLET — sổ tiết kiệm bắt buộc là thuộc tính của
 *    riêng loại vay đó (đường tất toán của loại khác KHÔNG hoàn tiền gửi, tiền mất dấu khỏi quỹ);
 *  - `LOAN_REPAY` chỉ cần khoản còn hiệu lực.
 * Khoản của chính dòng đang sửa luôn giữ lại, nếu không nó biến mất khỏi ô ngay lúc mở form Sửa.
 */
function locKhoanVay(loans: KhoanVayRow[], kind: CashMovementKindGhiTay | "", loanIdDangSua: string | null) {
  const laTienGui = kind === "DEPOSIT_OUT" || kind === "DEPOSIT_IN";
  return loans.filter(
    (l) =>
      l.id === loanIdDangSua ||
      (l.closedAt === null &&
        (kind !== "LOAN_IN" || (l.duNoMoSo === 0 && l.giaiNgan === 0)) &&
        (!laTienGui || l.kind === "BULLET"))
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      {label ? <label className="text-xs text-muted-foreground">{label}</label> : null}
      {children}
      {error && <p className="text-xs text-error">{error}</p>}
    </div>
  );
}

export type CashMovementFormModalProps = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Có = chế độ sửa (prefill). */
  row?: DongSua;
  /** Khoản vay để chọn khi loại là Vay vốn / Trả nợ gốc (page đọc `listKhoanVay()`). */
  loans: KhoanVayRow[];
  /** Sổ tiết kiệm cho ô chọn khi loại dòng là `SAVINGS_OUT`/`SAVINGS_IN` (cửa 6). */
  soTietKiem: SoTietKiemRow[];
  /** Ngày mở sổ quỹ (`soQuy.d0`); null = chưa mở sổ. */
  d0: Date | null;
  /**
   * Có `tai-chinh-so-quy:sua` (server tính)? `false` ⇒ ô "Loại khoản" bỏ các loại gắn khoản vay / sổ
   * tiết kiệm. Bắt buộc truyền — quên truyền không được phép rơi về "hiện hết".
   */
  choPhepLoaiSoQuy: boolean;
  /**
   * Đã bật theo dõi nợ phải trả ⇒ mốc M + thẻ / phiếu / ví để chọn (server đọc `docLuaChonDongTienNo`).
   * Không truyền / null ⇒ form KHÔNG liệt kê 4 loại nợ (action cũng từ chối khi chưa bật).
   */
  noPhaiTra?: LuaChonDongTienNo | null;
  /** Điền sẵn khi mở từ "+ Ghi" (chiều/loại/thẻ/số tiền). Mỗi lần mở lại với giá trị khác là một form mới. */
  macDinh?: MacDinhKhoanTien;
  /**
   * Có ⇒ chọn chip "Trả tiền hàng" (khi THÊM mới) KHÔNG đổi loại mà gọi hàm này để host mở form trả tiền hàng
   * gộp (cùng cổng `so-quy:sua` + đã bật). Host chịu trách nhiệm đóng form này. Không có ⇒ chọn phiếu đơn như cũ.
   */
  onChuyenTraTienHang?: () => void;
  /** Dư nợ + số phải trả kỳ của từng thẻ — hiện dưới ô thẻ của "Trả thẻ tín dụng", kèm nút "Điền số này". */
  goiYThe?: readonly GoiYTheTra[];
};

/**
 * Modal Thêm/Sửa "khoản tiền khác" (vay/góp/rút vốn, trả nợ gốc, bán trực tiếp, thu khác) — tab Dòng
 * tiền. Rút gọn từ `expense-form-modal.tsx`: không danh mục động, không kênh, không lặp tháng. Loại
 * khoản chia 2 nhóm Tiền vào / Tiền ra; câu gợi ý theo loại lấy từ MỘT định nghĩa
 * (`cash-movement-kinds.ts`) — gợi ý "Bán trực tiếp" nhắc thẳng: chỉ dòng tiền, không vào Lãi/Lỗ.
 */
/**
 * Sổ còn chọn được cho loại dòng đang ghi — PHẢI khớp đúng luật server (`kiemSoTietKiem` ở
 * `src/lib/cash-movements/kiem-dong-tien-ghi-tay-trong-transaction.ts`), nếu không chủ shop chọn
 * được rồi bấm Lưu mới ăn lỗi:
 *  - sổ đã tất toán: không nhận dòng mới (`kiemSoTietKiemConHieuLuc`);
 *  - `SAVINGS_OUT`: sổ đã có dòng gửi thì thôi — "1 sổ = ĐÚNG 1 dòng gửi", gửi thêm là tạo sổ mới.
 *    Lọc theo SỐ DÒNG (`soDongGui`) chứ không theo số TIỀN (`dangGui`): server đếm dòng, nên sổ đã
 *    nhận lại hết gốc bằng dòng ghi tay có `dangGui = 0` mà vẫn bị server từ chối — lọc bằng tiền là
 *    client và server nói hai luật khác nhau (review đối kháng 17/09).
 * Luôn giữ lại sổ ĐANG SỬA (`savingsIdDangSua`) kẻo mở form sửa mà ô chọn trống trơn.
 */
function locSoTietKiem(
  sos: SoTietKiemRow[],
  kind: CashMovementKindGhiTay | "",
  savingsIdDangSua: string | null
): SoTietKiemChon[] {
  return sos
    .filter(
      (s) =>
        s.id === savingsIdDangSua ||
        (s.closedAt === null && (kind !== "SAVINGS_OUT" || s.soDongGui === 0))
    )
    .map((s) => ({ id: s.id, name: s.name, dangGui: s.dangGui }));
}

/**
 * Đóng form rồi đưa mắt về khối Khoản vay / Sổ tiết kiệm. Khối nằm ở tab Vay & nợ của `/tai-chinh`: đang ở đúng tab
 * thì cuộn tới, ở tab khác (form mở từ "+ Ghi" / Sổ quỹ) thì chuyển sang `?tab=vay-no#neo` — neo trần là ngõ cụt.
 */
function denKhoiVayNo(neo: "khoan-vay" | "tiet-kiem"): void {
  const el = document.getElementById(neo);
  if (el) el.scrollIntoView({ behavior: "smooth" });
  else window.location.assign(`/tai-chinh?tab=vay-no#${neo}`);
}

export function CashMovementFormModal({
  open,
  onOpenChange,
  row,
  loans,
  soTietKiem,
  d0,
  choPhepLoaiSoQuy,
  noPhaiTra = null,
  macDinh,
  onChuyenTraTienHang,
  goiYThe,
}: CashMovementFormModalProps) {
  const router = useRouter();
  const isEdit = Boolean(row);
  // Dòng điều chỉnh mở sổ nợ: chỉ sửa số tiền + mô tả (chủ shop) qua action riêng — spec §5.8.
  const laDieuChinh = row !== undefined && (KIND_CUTOVER as readonly string[]).includes(row.kind);
  const loai = loaiChoChon(choPhepLoaiSoQuy, noPhaiTra !== null);
  const todayStr = formatNgayVn(new Date(), QUERY_DATE_FORMAT);
  // Khoá đổi theo NỘI DUNG điền sẵn (không theo tham chiếu object): host dựng `macDinh` mới mỗi lần render
  // cũng không làm form tự nạp lại giữa chừng.
  const macDinhKey = JSON.stringify(macDinh ?? null);

  const [date, setDate] = useState(todayStr);
  const [kind, setKind] = useState<CashMovementKindGhiTay | "">("");
  const [chieu, setChieu] = useState<ChieuTienForm>("VAO");
  const [amount, setAmount] = useState(0);
  const [description, setDescription] = useState("");
  const [loanId, setLoanId] = useState("");
  const [savingsId, setSavingsId] = useState("");
  const [cardId, setCardId] = useState("");
  const [phieuNhapId, setPhieuNhapId] = useState("");
  const [viAdsId, setViAdsId] = useState("");
  const [nhaCungCapId, setNhaCungCapId] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  // Đã bấm Lưu một lần trên một ngày sớm hơn D0 ⇒ lượt bấm sau mới thật sự gửi (xem `handleSubmit`).
  const [hoiTruocD0, setHoiTruocD0] = useState(false);
  const initialSnapshotRef = useRef("");

  // Reset field mỗi khi mở (mới hoặc đổi dòng đang sửa) — không reset khi đóng để tránh nháy lúc animation.
  useEffect(() => {
    if (!open) return;
    const initial = buildInitialState(row, macDinh, loai);
    setDate(initial.date);
    setKind(initial.kind);
    setChieu(chieuCuaLoai(initial.kind, loai, macDinh?.chieu ?? "VAO"));
    setAmount(initial.amount);
    setDescription(initial.description);
    setLoanId(initial.loanId);
    setSavingsId(initial.savingsId);
    setCardId(initial.cardId);
    setPhieuNhapId(initial.phieuNhapId);
    setViAdsId(initial.viAdsId);
    setNhaCungCapId(initial.nhaCungCapId);
    setFieldErrors({});
    setHoiTruocD0(false);
    initialSnapshotRef.current = JSON.stringify(initial);
    // Chủ ý chỉ nạp lại khi mở hộp thoại / đổi bản ghi — không chạy theo các state còn lại.
  }, [open, row?.id, macDinhKey]);

  const [hoiBoThayDoi, setHoiBoThayDoi] = useState(false);

  function isDirty(): boolean {
    const current: FormState = {
      date,
      kind,
      amount,
      description,
      loanId,
      savingsId,
      cardId,
      phieuNhapId,
      viAdsId,
      nhaCungCapId,
    };
    return JSON.stringify(current) !== initialSnapshotRef.current;
  }

  function handleOpenChange(next: boolean) {
    // Hộp "Bỏ thay đổi?" đang hiện: yêu cầu đóng form lúc này là Esc/bấm ngoài đi lên từ hộp con — hộp tự
    // xử lý lần đóng của nó. Hỏi lại ở đây sẽ bật lại hộp ngay sau khi người dùng vừa chọn "Tiếp tục sửa".
    if (!next && hoiBoThayDoi) return;
    if (!next && isDirty()) {
      setHoiBoThayDoi(true);
      return;
    }
    onOpenChange(next);
  }

  function handleKindChange(value: string | null) {
    // Trả tiền hàng NCC khi THÊM mới và host có form gộp ⇒ chuyển sang đó, không submit gì ở đây.
    if (!isEdit && value === "SUPPLIER_PAY" && onChuyenTraTienHang) {
      onChuyenTraTienHang();
      return;
    }
    setKind(isCashMovementKindGhiTay(value) ? value : "");
    setFieldErrors((prev) => ({ ...prev, kind: "" }));
  }

  function handleChieuChange(c: ChieuTienForm) {
    setChieu(c);
    // Đổi chiều mà loại đang chọn thuộc chiều kia ⇒ bỏ chọn (chip của nó không còn trên màn hình).
    if (kind && !(c === "VAO" ? loai.vao : loai.ra).includes(kind)) setKind("");
    setFieldErrors((prev) => ({ ...prev, kind: "" }));
  }

  // Ô Ngày xoá trống ⇒ `date` rỗng ⇒ `new Date("T00:00:00+07:00")` là Invalid Date, React serialize
  // thành null và server coerce ra 01/01/1970: dòng ghi xong không hiện ở tháng nào mà toast vẫn xanh.
  //
  // Cả 4 loại đều BẮT BUỘC `loanId` (CHECK `CashMovement_loan_bat_buoc` ở DB) — thiếu nhánh nào ở
  // đây thì ô chọn khoản vay không hiện ra, chủ shop bấm Lưu mới thấy lỗi thô từ DB.
  const laLoaiVay =
    kind === "LOAN_IN" || kind === "LOAN_REPAY" || kind === "DEPOSIT_OUT" || kind === "DEPOSIT_IN";
  const laTienGui = kind === "DEPOSIT_OUT" || kind === "DEPOSIT_IN";
  const dsKhoanVay = locKhoanVay(loans, kind, lienKet(row).loanId);
  // Hai loại gắn SỔ TIẾT KIỆM (CHECK `CashMovement_savings_bat_buoc` ở DB) — cùng lý do với
  // `laLoaiVay`: thiếu nhánh này thì ô chọn sổ không hiện, bấm Lưu mới thấy lỗi thô từ DB.
  const laSoTietKiem = kind === "SAVINGS_OUT" || kind === "SAVINGS_IN";
  const dsSoTietKiem = locSoTietKiem(soTietKiem, kind, lienKet(row).savingsId);
  // Bốn loại nợ phải trả (CHECK `CashMovement_kind_khoa_bat_buoc`): thẻ / phiếu / ví bắt buộc theo loại;
  // `ADS_TOPUP` thêm ô thẻ TUỲ CHỌN (nạp bằng thẻ). Cùng lý do với `laLoaiVay`: thiếu ô thì lỗi thô từ DB.
  const dangSuaNo = row ? { kind: row.kind, amount: row.amount, ...lienKet(row) } : null;
  const canThe = kind === "CARD_PAY";
  const coOThe = canThe || kind === "ADS_TOPUP";
  const canPhieu = kind === "SUPPLIER_PAY" || kind === "SUPPLIER_REFUND";
  const canVi = kind === "ADS_TOPUP";
  // Phiếu đã chia nợ theo từng nơi ⇒ hỏi thêm trả cho ai (null = phiếu chưa chia, không có ô này).
  const oNoi = canPhieu && noPhaiTra ? locNoiChoForm(noPhaiTra, kind, phieuNhapId, dangSuaNo, amount) : null;
  const laNo = coOThe || canPhieu;
  const nhanMocM = noPhaiTra ? formatNgayVn(noPhaiTra.mocM, "dd/MM/yyyy") : "";
  // Gõ quá trần KHÔNG bị kẹp im lặng: ô giữ số gõ, báo lỗi và khoá nút Lưu.
  const loiTran = loiVuotTranAmount(amount);
  const canSave = laDieuChinh
    ? amount > 0 && !loiTran && description.trim().length > 0 && !saving
    : Boolean(date) &&
      Boolean(kind) &&
      amount > 0 &&
      !loiTran &&
      (!laLoaiVay || Boolean(loanId)) &&
      (!laSoTietKiem || Boolean(savingsId)) &&
      (!canThe || Boolean(cardId)) &&
      (!canPhieu || Boolean(phieuNhapId)) &&
      (!oNoi?.batBuoc || Boolean(nhaCungCapId)) &&
      (!canVi || Boolean(viAdsId)) &&
      !saving;
  const ngayTruocD0 = ngayTruocMoSo(date, d0);
  const goiYTheDangChon = canThe && cardId ? (goiYThe?.find((g) => g.id === cardId) ?? null) : null;

  /** Ô đang hiện trên form — lỗi của ô khác mà gắn vào `fieldErrors` thì không ai thấy, phải báo toast. */
  const oDangHien = new Set(
    laDieuChinh
      ? ["amount", "description"]
      : [
          ...["kind", "date", "amount", "description"],
          ...(noPhaiTra && coOThe ? ["cardId"] : []),
          ...(noPhaiTra && canPhieu ? ["phieuNhapId"] : []),
          ...(oNoi ? ["nhaCungCapId"] : []),
          ...(noPhaiTra && canVi ? ["viAdsId"] : []),
          ...(laLoaiVay ? ["loanId"] : []),
          ...(laSoTietKiem ? ["savingsId"] : []),
        ],
  );

  function hienLoi(res: { error: string; field?: string }) {
    if (res.field && oDangHien.has(res.field)) setFieldErrors({ [res.field]: res.error });
    else toast.error(res.error);
  }

  async function luuDieuChinh() {
    if (!row) return;
    setFieldErrors({});
    setSaving(true);
    try {
      const res = await suaDieuChinhChuyenDoi(row.id, { amount, description });
      if (!res.ok) {
        hienLoi(res);
        return;
      }
      toast.success("Đã cập nhật dòng điều chỉnh mở sổ nợ");
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Lưu thất bại — kiểm tra kết nối");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit() {
    if (laDieuChinh) return luuDieuChinh();
    if (!kind || !date) return;
    // D0 = MIN(CashMovement.date) toàn bảng, KHÔNG cấu hình ở Cài đặt: một dòng ghi lùi ngày kéo D0
    // lùi theo và MỌI số Đầu kỳ/Cuối kỳ của các tháng đã xem đổi im lặng. Hỏi lại bằng chính nút Lưu
    // (bấm lần hai mới gửi) — hộp confirm gốc của trình duyệt bị trình duyệt chặn/nuốt và không dịch được.
    if (ngayTruocD0 && !hoiTruocD0) {
      setHoiTruocD0(true);
      return;
    }
    setFieldErrors({});
    setSaving(true);
    // Neo +07:00 như expense-form-modal — server parse cùng một cách với Expense.
    const input = {
      date: new Date(`${date}T00:00:00+07:00`),
      kind,
      amount,
      description,
      loanId: loanId || null,
      savingsId: savingsId || null,
      cardId: coOThe ? cardId || null : null,
      phieuNhapId: canPhieu ? phieuNhapId || null : null,
      viAdsId: canVi ? viAdsId || null : null,
      // Theo state, không theo `oNoi`: danh sách phiếu tải hỏng thì ô ẩn đi nhưng nơi của dòng đang sửa vẫn phải giữ.
      nhaCungCapId: canPhieu ? nhaCungCapId || null : null,
    };
    try {
      const res = isEdit && row ? await updateCashMovement(row.id, input) : await createCashMovement(input);
      if (!res.ok) {
        hienLoi(res);
        return;
      }
      toast.success(
        isEdit ? "Đã cập nhật khoản tiền" : `Đã ghi ${CASH_MOVEMENT_KIND_META[kind].label} ${formatVnd(amount)}`,
      );
      if (res.data?.nhac) toast.info(res.data.nhac, { duration: 12_000 });
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Lưu thất bại — kiểm tra kết nối");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent showCloseButton={false} className={LOP_HOP_THOAI_FORM}>
        <TieuDeHopThoaiForm>
          {laDieuChinh ? "Sửa điều chỉnh mở sổ nợ" : isEdit ? "Sửa khoản tiền" : "Ghi khoản tiền"}
        </TieuDeHopThoaiForm>

        <div className="flex flex-col gap-4">
          {laDieuChinh && (
            <p className="rounded-lg bg-warning/10 px-2 py-1.5 text-xs text-warning">
              Điều chỉnh MỘT LẦN lúc bật theo dõi nợ ({row && formatNgayVn(row.date, "dd/MM/yyyy")}) — chỉ sửa được số tiền
              và lý do. Quỹ mọi ngày từ đó đổi theo.
            </p>
          )}
          {!laDieuChinh && (
          <>
          <Field label="" error={fieldErrors.kind}>
            <CashMovementChonLoai
              loai={loai}
              chieu={chieu}
              onChieuChange={handleChieuChange}
              value={kind}
              onChange={handleKindChange}
            />
            <p className="text-xs text-muted-foreground">Chỉ vào quỹ — không vào Lãi/Lỗ.</p>
            {kind && (
              <p
                className={
                  kind === "DIRECT_SALE"
                    ? "rounded-lg bg-warning/10 px-2.5 py-2 text-xs text-warning"
                    : "text-xs text-muted-foreground"
                }
                data-testid="cash-movement-goi-y-loai"
              >
                {CASH_MOVEMENT_KIND_META[kind].hint}
              </p>
            )}
            {kind && NHAC_THEM_NO[kind] && <p className="text-xs text-warning">{NHAC_THEM_NO[kind]}</p>}
          </Field>

          <Field label="Ngày" error={fieldErrors.date}>
            <Input
              type="date"
              value={date}
              max={todayStr}
              min={laNo && noPhaiTra ? formatNgayVn(noPhaiTra.mocM, QUERY_DATE_FORMAT) : undefined}
              onChange={(e) => {
                setDate(e.target.value);
                setFieldErrors((prev) => ({ ...prev, date: "" }));
                // Đổi ngày ⇒ câu hỏi cũ hết hiệu lực, bắt xác nhận lại từ đầu.
                setHoiTruocD0(false);
              }}
            />
            {laNo && noPhaiTra && (
              <p className="text-xs text-muted-foreground">Từ {nhanMocM} (ngày bật theo dõi nợ) tới hôm nay.</p>
            )}
            {d0 === null && (
              <p className="text-xs text-muted-foreground">
                Đây là khoản đầu tiên — quỹ sẽ tính từ ngày này.
              </p>
            )}
            {hoiTruocD0 && d0 !== null && (
              <p className="rounded-lg bg-warning/10 px-2 py-1.5 text-xs text-warning">
                Ngày này sớm hơn ngày mở sổ ({formatNgayVn(d0, "dd/MM/yyyy")}). Quỹ sẽ tính lại từ ngày
                mới; dòng số dư mở sổ có thể phải sửa lại.
              </p>
            )}
          </Field>
          </>
          )}

          {!laDieuChinh && noPhaiTra && coOThe && (
            <HoSoNoSelect
              label={canThe ? "Thẻ" : "Nguồn nạp"}
              placeholder="Chọn thẻ"
              mucKhongChon={canThe ? undefined : MUC_NAP_TU_NGAN_HANG}
              options={locTheChoForm(noPhaiTra, dangSuaNo, kind)}
              value={cardId}
              onChange={(id) => {
                setCardId(id);
                setFieldErrors((prev) => ({ ...prev, cardId: "" }));
              }}
              error={fieldErrors.cardId}
              emptyMessage="Chưa có thẻ nào đang mở — thêm thẻ ở khối Thẻ tín dụng (tab Sổ quỹ) trước."
            />
          )}
          {!laDieuChinh && canThe && goiYTheDangChon && (
            <p className="-mt-2 text-xs text-muted-foreground" data-testid="cash-movement-goi-y-the">
              {goiYTheDangChon.duNo === null
                ? "Chưa có dư nợ ước tính cho thẻ này."
                : `Dư nợ ước tính ${formatVnd(goiYTheDangChon.duNo)}`}
              {goiYTheDangChon.phaiTraKy !== null && goiYTheDangChon.phaiTraKy > 0 && (
                <>
                  {` · kỳ sao kê gần nhất phải trả ${formatVnd(goiYTheDangChon.phaiTraKy)} `}
                  <button
                    type="button"
                    className="inline-flex items-center px-1 text-primary underline underline-offset-2 max-md:min-h-11"
                    onClick={() => setAmount(goiYTheDangChon.phaiTraKy ?? 0)}
                  >
                    Điền số này
                  </button>
                </>
              )}
            </p>
          )}
          {!laDieuChinh && noPhaiTra && canPhieu && (
            <HoSoNoSelect
              label="Phiếu nhập"
              placeholder="Chọn phiếu"
              options={locPhieuChoForm(noPhaiTra, kind, dangSuaNo)}
              value={phieuNhapId}
              onChange={(id) => {
                setPhieuNhapId(id);
                // Nơi thuộc phần chia của phiếu cũ — giữ lại là gửi một nơi không có trong phiếu mới.
                setNhaCungCapId("");
                setFieldErrors((prev) => ({ ...prev, phieuNhapId: "", nhaCungCapId: "" }));
              }}
              error={fieldErrors.phieuNhapId}
              emptyMessage="Chưa có phiếu nào trong sổ nợ — ghi nhận phiếu ở màn Chi phí nhập hàng trước."
            />
          )}
          {!laDieuChinh && oNoi && (
            <HoSoNoSelect
              label={kind === "SUPPLIER_REFUND" ? "Nơi hoàn tiền" : "Trả cho"}
              placeholder="Chọn nơi"
              mucKhongChon={oNoi.batBuoc ? undefined : MUC_CHUA_RO_NOI}
              options={oNoi.noi}
              value={nhaCungCapId}
              onChange={(id) => {
                setNhaCungCapId(id);
                setFieldErrors((prev) => ({ ...prev, nhaCungCapId: "" }));
              }}
              error={fieldErrors.nhaCungCapId}
              emptyMessage="Phiếu này chưa chia cho nơi nào."
            />
          )}
          {!laDieuChinh && noPhaiTra && canVi && (
            <HoSoNoSelect
              label="Ví quảng cáo"
              placeholder="Chọn ví"
              options={locViChoForm(noPhaiTra)}
              value={viAdsId}
              onChange={(id) => {
                setViAdsId(id);
                setFieldErrors((prev) => ({ ...prev, viAdsId: "" }));
              }}
              error={fieldErrors.viAdsId}
              emptyMessage="Chưa có hồ sơ ví quảng cáo trả trước — ví được khai ở bước bật theo dõi nợ."
            />
          )}

          {!laDieuChinh && laLoaiVay && (
            <KhoanVaySelect
              loans={dsKhoanVay}
              coKhoanVay={loans.length > 0}
              laTienGui={laTienGui}
              // Lý do rỗng thứ tư của ô: khoản trả gốc cuối kỳ CÓ, nhưng đã tất toán nên `locKhoanVay`
              // lọc hết. Bảng Khoản vay ngay trên vẫn in nó kèm dấu "Đã tất toán" — đường đi đúng là
              // Mở lại, không phải tạo khoản mới.
              coBulletDaTatToan={loans.some((l) => l.kind === "BULLET" && l.closedAt !== null)}
              value={loanId}
              onChange={(id) => {
                setLoanId(id);
                setFieldErrors((prev) => ({ ...prev, loanId: "" }));
              }}
              error={fieldErrors.loanId}
              onTaoMoi={() => {
                onOpenChange(false);
                denKhoiVayNo("khoan-vay");
              }}
            />
          )}

          {!laDieuChinh && laSoTietKiem && (
            <SoTietKiemSelect
              sos={dsSoTietKiem}
              value={savingsId}
              onChange={(id) => {
                setSavingsId(id);
                setFieldErrors((prev) => ({ ...prev, savingsId: "" }));
              }}
              error={fieldErrors.savingsId}
              // Ba lý do rỗng KHÁC NHAU, nói thẳng cái đang đúng — câu chung chung thì chủ shop
              // không biết phải làm gì tiếp.
              emptyMessage={
                soTietKiem.length === 0
                  ? "Chưa có sổ tiết kiệm nào — tạo sổ ở khối Sổ tiết kiệm bên dưới trước."
                  : kind === "SAVINGS_OUT"
                    ? "Mọi sổ đang mở đều đã có dòng gửi rồi — gửi thêm thì tạo sổ tiết kiệm MỚI."
                    : "Không còn sổ nào đang gửi — sổ đã tất toán phải Mở lại trước khi ghi thêm dòng."
              }
              onTaoMoi={() => {
                onOpenChange(false);
                denKhoiVayNo("tiet-kiem");
              }}
            />
          )}

          <Field label="Số tiền" error={fieldErrors.amount ?? loiTran ?? undefined}>
            <div className="relative">
              <Input
                inputMode="numeric"
                value={formatAmountInput(amount)}
                onChange={(e) => setAmount(parseAmountInput(e.target.value))}
                placeholder="0"
                className="h-12 pr-9 text-right text-xl font-semibold tabular-nums"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-base text-muted-foreground">
                ₫
              </span>
            </div>
          </Field>

          <Field label="Ghi chú" error={fieldErrors.description}>
            <textarea
              value={description}
              maxLength={200}
              rows={3}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            <p className="text-right text-xs text-muted-foreground">{description.length}/200</p>
          </Field>
        </div>

        <DialogFooter className={LOP_CHAN_FORM}>
          <Button type="button" variant="outline" className={LOP_NUT_FORM} onClick={() => handleOpenChange(false)}>
            Hủy
          </Button>
          <Button type="button" className={LOP_NUT_FORM} disabled={!canSave} onClick={handleSubmit}>
            {saving ? "Đang lưu…" : hoiTruocD0 ? "Xác nhận ghi trước ngày mở sổ" : "Lưu"}
          </Button>
        </DialogFooter>
        {/* Hộp xác nhận LỒNG trong DialogContent: Base UI nhận dialog con theo cây React nên bấm vào nó
            không bị form coi là "bấm ra ngoài" (khác `xacNhan()` toàn cục, chỉ hợp khi không có dialog cha). */}
        <XacNhanHopThoai
          open={hoiBoThayDoi}
          onOpenChange={setHoiBoThayDoi}
          onDongY={() => onOpenChange(false)}
          tieuDe="Bỏ thay đổi?"
          noiDung="Bạn có thay đổi chưa lưu. Đóng form sẽ mất các thay đổi đó."
          nhanDongY="Bỏ thay đổi"
          nhanHuy="Tiếp tục sửa"
        />
      </DialogContent>
    </Dialog>
  );
}
