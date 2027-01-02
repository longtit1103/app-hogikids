"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { LOP_CHAN_FORM, LOP_HOP_THOAI_FORM, LOP_NUT_FORM } from "@/components/tai-chinh/ghi-nhanh/lop-hop-thoai-form";
import { DoanChon, LuoiChip } from "@/components/tai-chinh/ghi-nhanh/nhom-chon-chip-doan";
import { TieuDeHopThoaiForm } from "@/components/tai-chinh/ghi-nhanh/tieu-de-hop-thoai-form";
import { XacNhanHopThoai } from "@/components/ui/xac-nhan-hop-thoai";
import { createExpense, stopRecurring, updateExpense } from "@/lib/actions/expenses";
import type { ExpenseRow } from "@/lib/expenses/expense-queries";
import { DINH_KY_TRUNG_MAU_DANG_CHAY as MA_DINH_KY_TRUNG } from "@/lib/expenses/mau-dinh-ky-trung";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import { formatAmountInput, loiVuotTranAmount, parseAmountInput } from "@/lib/format-amount-input";

const NONE = "__none__"; // sentinel: Select không nhận value="" cho "Không gắn kênh"
// Danh mục Lãi vay — server (`src/lib/actions/expenses.ts`) chặn MỌI dòng danh mục này mang kênh.
const DANH_MUC_LAI_VAY = "interest";
// Danh mục Nhập hàng — đã bật nợ phải trả thì server khoá mọi ngày (`chan-so-chi-phi-da-khoa.ts`).
const DANH_MUC_NHAP_HANG = "purchase";
const QUERY_DATE_FORMAT = "yyyy-MM-dd" as const;

const ADS_SOURCE_OPTIONS = [
  { value: "META", nhan: "Meta" },
  { value: "TIKTOK_ADS", nhan: "TikTok Ads" },
  { value: "SHOPEE_ADS", nhan: "Shopee Ads" },
] as const;

// Danh mục "ads" tự đề xuất kênh theo nguồn con — chỉ áp khi user chưa tự tay đổi Kênh.
const ADS_CHANNEL_SUGGESTION: Record<string, string> = {
  META: "facebook",
  TIKTOK_ADS: "tiktok",
  SHOPEE_ADS: "shopee",
};

export type ExpenseFormModalProps = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  categories: { id: string; name: string }[];
  channels: { id: string; name: string; color: string }[];
  expense?: ExpenseRow; // có = chế độ sửa (prefill)
  preset?: {
    categoryId?: string;
    channelId?: string;
    adsSource?: string;
    lockCategory?: boolean;
    lockChannel?: boolean;
  };
  /**
   * Ghi đè toast báo thành công khi TẠO MỚI (không áp dụng chế độ sửa — vẫn
   * "Đã cập nhật chi phí"). Optional, mặc định giữ nguyên toast chung
   * `Đã thêm chi phí {amount}`. Dùng bởi `/kenh/:id` ("+ Thêm chi phí ads cho
   * kênh này") để toast đúng ngữ cảnh kênh — thêm prop thay vì fork component,
   * giữ nguyên mọi hành vi cho các nơi gọi cũ (`/chi-phi`) không truyền prop này.
   */
  createSuccessMessage?: string;
  /**
   * Thẻ tín dụng cho ô "Trừ vào thẻ" — chỉ truyền ở nơi ghi chi phí chung (Sổ chi phí). `mocM` (`yyyy-MM-dd`)
   * null = chưa bật theo dõi nợ phải trả ⇒ KHÔNG hiện ô, form y như cũ. Không truyền ⇒ cũng không hiện.
   */
  theTinDung?: { mocM: string | null; the: { id: string; ten: string }[] };
  /**
   * Mốc M (`yyyy-MM-dd`) khi đã bật theo dõi nợ phải trả, null = chưa bật. TÁCH khỏi `theTinDung` (chỉ có khi được
   * quyền Sổ quỹ): người chỉ có quyền chi phí cũng phải thấy danh mục Nhập hàng đã khoá. Không truyền ⇒ như chưa bật.
   */
  mocKhoaSo?: string | null;
  /** Nơi không có ô "Trừ vào thẻ" (trang kênh): câu nhắc Shopee Ads chỉ sang Sổ chi phí để ghi lần nạp bằng thẻ. */
  ghiNapTheOSoChiPhi?: boolean;
  /**
   * Đã bật theo dõi nợ VÀ có hồ sơ Ví Shopee Ads: lần nạp đi "Nạp ví quảng cáo", khoản chi Shopee Ads do ví đó gánh và
   * server không nhận thẻ mới (`shopee-ads-mot-duong-nap-the.ts`) ⇒ form không mời chọn thẻ. Không truyền ⇒ như chưa có.
   */
  coHoSoViShopeeAds?: boolean;
};

type FormState = {
  date: string;
  categoryId: string;
  adsSource: string;
  amount: number;
  channelId: string | null;
  description: string;
  recurringMonthly: boolean;
  cardId: string;
};

function buildInitialState(expense: ExpenseRow | undefined, preset: ExpenseFormModalProps["preset"]): FormState {
  if (expense) {
    return {
      date: formatNgayVn(expense.date, QUERY_DATE_FORMAT),
      categoryId: expense.categoryId,
      adsSource: expense.adsSource ?? "",
      amount: expense.amount,
      channelId: expense.channelId,
      description: expense.description,
      recurringMonthly: false, // n/a ở chế độ sửa — toggle bị ẩn
      cardId: expense.cardId ?? "",
    };
  }
  return {
    date: formatNgayVn(new Date(), QUERY_DATE_FORMAT),
    categoryId: preset?.categoryId ?? "",
    adsSource: preset?.adsSource ?? "",
    amount: 0,
    channelId: preset?.channelId ?? null,
    description: "",
    recurringMonthly: false,
    cardId: "",
  };
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-muted-foreground">{label}</label>
      {children}
      {error && <p className="text-xs text-error">{error}</p>}
    </div>
  );
}

/**
 * Modal Thêm/Sửa khoản chi — dùng chung `/chi-phi` (Task 4) và phase 5 màn
 * 8.1 (qua `preset.lockCategory/lockChannel` khi mở từ trang Kênh). Ẩn toggle
 * "Lặp lại hàng tháng" khi danh mục `ads` (server đã chặn — đây là UX
 * complement) và ở chế độ sửa (thay bằng nút "Dừng lặp lại" nếu có `recurringId`).
 */
export function ExpenseFormModal({
  open,
  onOpenChange,
  categories,
  channels,
  expense,
  preset,
  createSuccessMessage,
  theTinDung,
  mocKhoaSo = null,
  ghiNapTheOSoChiPhi = false,
  coHoSoViShopeeAds = false,
}: ExpenseFormModalProps) {
  const router = useRouter();
  const isEdit = Boolean(expense);
  const todayStr = formatNgayVn(new Date(), QUERY_DATE_FORMAT);

  const [date, setDate] = useState(todayStr);
  const [categoryId, setCategoryId] = useState("");
  const [adsSource, setAdsSource] = useState("");
  const [amount, setAmount] = useState(0);
  const [channelId, setChannelId] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [recurringMonthly, setRecurringMonthly] = useState(false);
  const [cardId, setCardId] = useState("");
  const [channelTouched, setChannelTouched] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  // Cảnh báo "đang có khoản định kỳ trùng" của server, kèm ảnh chụp nội dung form LÚC GỬI. Chỉ còn hiệu
  // lực khi nội dung hiện tại vẫn khớp ảnh chụp (xem `canhBaoTrung` bên dưới).
  const [canhBaoDaNhan, setCanhBaoDaNhan] = useState<{ cau: string; anhChup: string } | null>(null);
  const [stoppingRecurring, setStoppingRecurring] = useState(false);
  const initialSnapshotRef = useRef("");

  // Reset toàn bộ field mỗi khi modal mở (mới hoặc đổi dòng đang sửa) — không
  // reset khi đóng để tránh nháy UI lúc animation đóng.
  useEffect(() => {
    if (!open) return;
    const initial = buildInitialState(expense, preset);
    setDate(initial.date);
    setCategoryId(initial.categoryId);
    setAdsSource(initial.adsSource);
    setAmount(initial.amount);
    setChannelId(initial.channelId);
    setDescription(initial.description);
    setRecurringMonthly(initial.recurringMonthly);
    setCardId(initial.cardId);
    setChannelTouched(Boolean(preset?.lockChannel));
    setFieldErrors({});
    setCanhBaoDaNhan(null);
    initialSnapshotRef.current = JSON.stringify(initial);
    // Chủ ý chỉ nạp lại khi mở hộp thoại / đổi bản ghi — không chạy theo các state còn lại.
  }, [open, expense?.id]);

  // Xác nhận chỉ có giá trị cho đúng nội dung đã được cảnh báo: sửa BẤT KỲ ô nào (kể cả trong lúc
  // request còn bay) ⇒ ảnh chụp lệch ⇒ cảnh báo biến mất và lần Lưu sau để server dò lại — cờ không
  // được "dính" sang nội dung khác.
  const anhChupHienTai = JSON.stringify({
    date,
    categoryId,
    adsSource,
    amount,
    channelId,
    description,
    recurringMonthly,
    cardId,
  });
  const canhBaoTrung = canhBaoDaNhan?.anhChup === anhChupHienTai ? canhBaoDaNhan.cau : null;

  const [hoiBoThayDoi, setHoiBoThayDoi] = useState(false);

  function isDirty(): boolean {
    const current: FormState = { date, categoryId, adsSource, amount, channelId, description, recurringMonthly, cardId };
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

  function handleCategoryChange(value: string | null) {
    setCategoryId(value ?? "");
    setFieldErrors((prev) => ({ ...prev, categoryId: "" }));
    if (value !== "ads") {
      setAdsSource("");
    } else {
      setRecurringMonthly(false); // "ads" không hỗ trợ lặp hàng tháng — force off
    }
  }

  function handleAdsSourceChange(value: string | null) {
    setAdsSource(value ?? "");
    setFieldErrors((prev) => ({ ...prev, adsSource: "" }));
    if (value && !channelTouched && !preset?.lockChannel) {
      const suggested = ADS_CHANNEL_SUGGESTION[value];
      if (suggested && channels.some((c) => c.id === suggested)) {
        setChannelId(suggested);
      }
    }
  }

  function handleChannelChange(value: string | null) {
    setChannelTouched(true);
    setChannelId(!value || value === NONE ? null : value);
  }

  async function handleStopRecurring() {
    if (!expense?.recurringId) return;
    setStoppingRecurring(true);
    try {
      const res = await stopRecurring(expense.recurringId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Đã dừng lặp lại");
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Lưu thất bại — kiểm tra kết nối");
    } finally {
      setStoppingRecurring(false);
    }
  }

  // Dòng lãi vay theo kỳ (`refId` `LOAN:…`): server khoá ngày + danh mục, mở số tiền. Khoá luôn 2 ô
  // ở đây để chủ shop thấy trước khi bấm Lưu, thay vì nhận câu lỗi đỏ sau khi đã gõ.
  const khoaTheoKyVay = isEdit && Boolean(expense?.refId?.startsWith("LOAN:"));
  // Lãi vay KHÔNG phân bổ kênh (bất biến #1): server chặn MỌI dòng danh mục này mang kênh, cả tạo
  // mới lẫn sửa — dòng theo kỳ ở trên đã khoá danh mục = Lãi vay nên cờ này bao trùm luôn nó. Chỉ
  // KHOÁ ô chứ không xoá state `channelId`: chủ shop lỡ chọn Lãi vay rồi đổi lại danh mục khác thì
  // kênh vừa chọn vẫn còn. Lúc gửi thì ép null — dòng lỡ mang kênh từ trước tự gỡ ở lượt Lưu này.
  const khoaKenhLaiVay = categoryId === DANH_MUC_LAI_VAY;

  // Ô "Trừ vào thẻ": sau khi bật theo dõi nợ, khoản chi tay (ngày ≥ M) có thể ghi nợ vào một thẻ thay vì trừ quỹ
  // ngay — quỹ chỉ giảm khi trả thẻ. Quảng cáo Meta/TikTok không có ô (thẻ suy từ nền tảng đã gắn); riêng Shopee Ads
  // có ô vì không gắn nền tảng được. Dòng tự động (định kỳ / import / API, kể cả ghi từ file ví) không chọn thẻ ở đây.
  const laShopeeAds = categoryId === "ads" && adsSource === "SHOPEE_ADS";
  // Có hồ sơ Ví Shopee Ads thì ví gánh khoản chi: chỉ dòng đã mang thẻ từ trước còn ô, để gỡ được thẻ.
  const viGanhShopee = laShopeeAds && coHoSoViShopeeAds;
  const mocM = theTinDung?.mocM ?? null;
  const hienTheTru =
    mocM !== null &&
    (theTinDung?.the.length ?? 0) > 0 &&
    categoryId !== "" &&
    (categoryId !== "ads" || laShopeeAds) &&
    (!viGanhShopee || Boolean(expense?.cardId)) &&
    (!isEdit || expense?.source === "MANUAL") &&
    date !== "" &&
    date >= mocM;

  const nhanKhongThe = viGanhShopee ? "Không trừ vào thẻ" : "Không — trừ quỹ ngay";

  // Dòng Shopee Ads đang trừ thẻ mà đổi sang Meta/TikTok: ô thẻ ẩn đi, phải gửi `null` — không gửi thì server giữ
  // nguyên thẻ cũ. Thẻ vừa chọn trên form (chưa lưu) thì đơn giản là không gửi.
  const goTheShopee =
    categoryId === "ads" && !laShopeeAds && expense?.adsSource === "SHOPEE_ADS" && Boolean(expense.cardId);

  // Câu nhắc Shopee Ads chỉ được nhắc tới ô thẻ khi người dùng thật sự tới được ô đó.
  const nhacNapShopee = viGanhShopee
    ? "Đã có hồ sơ Ví Shopee Ads: lần nạp ví ghi ở Nạp ví quảng cáo, không ghi ở đây. Nạp từ ví bán hàng Shopee thì nhập file ví, app tự ghi."
    : hienTheTru
      ? "Chỉ ghi tay lần nạp bằng thẻ, chọn thẻ ở ô Trừ vào thẻ. Nạp từ ví Shopee thì nhập file ví, app tự ghi."
      : ghiNapTheOSoChiPhi && mocKhoaSo !== null && date >= mocKhoaSo
        ? "Chỉ ghi tay lần nạp bằng thẻ, ghi ở Sổ chi phí để chọn thẻ. Nạp từ ví Shopee thì nhập file ví, app tự ghi."
        : "Chỉ ghi tay lần nạp bằng thẻ. Nạp từ ví Shopee thì nhập file ví, app tự ghi.";

  async function handleSubmit() {
    // Ô Ngày trống ⇒ Invalid Date ⇒ server nhận null. Nút Lưu đã khoá (canSave) nên bình thường không tới
    // đây; nếu ai đó nới canSave sau này thì vẫn chặn và NÓI RÕ thay vì im lặng.
    if (!date) {
      setFieldErrors({ date: "Chọn ngày" });
      return;
    }
    setFieldErrors({});
    setSaving(true);
    const anhChupLucGui = anhChupHienTai;
    const input = {
      date: new Date(`${date}T00:00:00+07:00`),
      categoryId,
      adsSource: categoryId === "ads" ? adsSource : undefined,
      amount,
      channelId: khoaKenhLaiVay ? null : channelId,
      description,
      ...(hienTheTru ? { cardId: cardId === "" ? null : cardId } : goTheShopee ? { cardId: null } : {}),
      ...(isEdit ? {} : { recurringMonthly, xacNhanTrung: canhBaoTrung !== null }),
    };
    try {
      const res = isEdit && expense ? await updateExpense(expense.id, input) : await createExpense(input);
      if (!res.ok) {
        if (res.code === MA_DINH_KY_TRUNG) {
          setCanhBaoDaNhan({ cau: res.error, anhChup: anhChupLucGui });
        } else if (res.field && (res.field !== "cardId" || hienTheTru)) {
          setFieldErrors({ [res.field]: res.error });
        } else {
          toast.error(res.error);
        }
        return;
      }
      setCanhBaoDaNhan(null);
      toast.success(isEdit ? "Đã cập nhật chi phí" : (createSuccessMessage ?? `Đã thêm chi phí ${formatVnd(amount)}`));
      onOpenChange(false);
      router.refresh();
    } catch {
      toast.error("Lưu thất bại — kiểm tra kết nối");
    } finally {
      setSaving(false);
    }
  }

  // Ô Ngày xoá trống ⇒ `date` rỗng ⇒ `new Date("T00:00:00+07:00")` là Invalid Date, React serialize
  // thành null và server coerce ra 01/01/1970: dòng ghi xong không hiện ở tháng nào mà toast vẫn xanh
  // (lúc SỬA thì dời luôn dòng thật về 1970). Server đã chặn bằng schema; đây là lớp UI, cùng điều kiện
  // `Boolean(date)` với cash-movement-form-modal.
  // Gõ quá trần KHÔNG bị kẹp im lặng: ô giữ số gõ, báo lỗi và khoá nút Lưu.
  const loiTran = loiVuotTranAmount(amount);
  const canSave =
    Boolean(date) &&
    Boolean(categoryId) &&
    amount > 0 &&
    !loiTran &&
    (categoryId !== "ads" || Boolean(adsSource)) &&
    !saving;
  const showRecurringToggle = !isEdit && categoryId !== "ads";
  const showStopRecurring = isEdit && Boolean(expense?.recurringId);

  // Đã bật nợ phải trả: không mời chọn Nhập hàng ở chỗ server chắc chắn từ chối (cổng thật vẫn ở server). Tạo mới ⇒ luôn
  // chặn. Sửa ⇒ chỉ dòng vốn là Nhập hàng (chip của chính nó), hoặc dòng trước mốc (đổi danh mục giữ nguyên tiền thì được).
  const choNhapHang =
    mocKhoaSo === null ||
    (expense !== undefined &&
      (expense.categoryId === DANH_MUC_NHAP_HANG || formatNgayVn(expense.date, QUERY_DATE_FORMAT) < mocKhoaSo));
  const danhMucChon = choNhapHang ? categories : categories.filter((c) => c.id !== DANH_MUC_NHAP_HANG);
  const nhacNhapHangSoNo = !isEdit && danhMucChon.length < categories.length && !preset?.lockCategory;

  // Chip danh mục. Dòng đang sửa mang danh mục không còn trong danh sách (đã ẩn) vẫn có chip của nó — không thì
  // mở form Sửa mà không chip nào sáng.
  const luaChonDanhMuc = [
    ...danhMucChon.map((c) => ({ value: c.id, nhan: c.name })),
    ...(expense && !categories.some((c) => c.id === expense.categoryId)
      ? [{ value: expense.categoryId, nhan: expense.categoryName || expense.categoryId }]
      : []),
  ];
  const luaChonKenh = [{ value: NONE, nhan: "Không gắn kênh" }, ...channels.map((c) => ({ value: c.id, nhan: c.name }))];

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent showCloseButton={false} className={LOP_HOP_THOAI_FORM}>
        <TieuDeHopThoaiForm>{isEdit ? "Sửa chi phí" : "Thêm chi phí"}</TieuDeHopThoaiForm>

        <div className="flex flex-col gap-4">
          <Field label="Ngày" error={fieldErrors.date}>
            <Input
              type="date"
              value={date}
              max={todayStr}
              disabled={khoaTheoKyVay}
              onChange={(e) => {
                setDate(e.target.value);
                setFieldErrors((prev) => ({ ...prev, date: "" }));
              }}
            />
            <p className="text-xs text-muted-foreground">
              {khoaTheoKyVay
                ? "Dòng lãi vay theo kỳ — ngày và danh mục khoá theo kỳ; sửa được số tiền. Muốn bỏ thì xoá dòng (vào Thùng rác, khôi phục được)."
                : "Ngày ghi = ngày tiền rời tài khoản (quỹ trừ theo ngày này)."}
            </p>
          </Field>

          <Field label="Danh mục" error={fieldErrors.categoryId}>
            <LuoiChip
              nhanNhom="Danh mục"
              lua={luaChonDanhMuc}
              value={categoryId}
              onChange={handleCategoryChange}
              tatCa={preset?.lockCategory || khoaTheoKyVay}
              thuocTinhGiaTri="danh-muc"
            />
            {nhacNhapHangSoNo && (
              <p className="text-xs text-muted-foreground" data-testid="expense-nhap-hang-di-so-no">
                Tiền nhập hàng ghi ở tab Vay &amp; nợ, mục Nhà cung cấp.
              </p>
            )}
          </Field>

          {categoryId === "ads" && (
            <Field label="Nguồn ads" error={fieldErrors.adsSource}>
              <DoanChon
                nhanNhom="Nguồn ads"
                lua={ADS_SOURCE_OPTIONS.map((o) => ({ value: o.value, nhan: o.nhan }))}
                value={adsSource}
                onChange={handleAdsSourceChange}
                thuocTinhGiaTri="nguon-ads"
              />
            </Field>
          )}

          {laShopeeAds && (
            // Shopee Ads có hai cách nạp. Lần trừ ví bán hàng đã được ghi từ file ví — ghi tay thêm là tính hai lần.
            <p className="rounded-lg bg-warning/10 px-2.5 py-2 text-xs text-warning" data-testid="expense-nhac-nap-shopee-ads">
              {nhacNapShopee}
            </p>
          )}

          {categoryId === "ads" && mocM !== null && (
            <p className="rounded-lg bg-warning/10 px-2.5 py-2 text-xs text-warning" data-testid="expense-canh-bao-tra-sao-ke">
              Trả sao kê thẻ ghi ở Sổ quỹ → Trả thẻ; KHÔNG ghi ở đây —{" "}
              {laShopeeAds
                ? "lần nạp đã ghi chi phí rồi, ghi thêm là tính hai lần."
                : "chi phí quảng cáo đã được ghi theo từng ngày chạy, ghi thêm là tính hai lần."}
            </p>
          )}

          {categoryId === "ads" && mocM === null && (
            // Ads trả bằng thẻ tín dụng đã vào sổ theo từng ngày chạy (Shopee: theo từng lần nạp) — ghi thêm
            // khoản THANH TOÁN SAO KÊ thẻ ở đây là chi phí quảng cáo bị tính HAI LẦN (lãi hụt, quỹ tụt đôi).
            <p className="rounded-lg bg-warning/10 px-2.5 py-2 text-xs text-warning" data-testid="expense-canh-bao-the-tin-dung">
              KHÔNG ghi khoản thanh toán sao kê thẻ tín dụng ở đây —{" "}
              {laShopeeAds
                ? "chi phí Shopee Ads đã được ghi theo từng lần nạp; ghi thêm là tính hai lần."
                : "chi phí quảng cáo đã được ghi theo từng ngày chạy; ghi thêm là tính hai lần."}
            </p>
          )}

          {categoryId === "shipping" && (
            <p className="rounded-lg bg-muted/60 px-2.5 py-2 text-xs text-muted-foreground" data-testid="expense-ghi-chu-van-chuyen">
              Nhập tổng phí ship shop chịu theo kỳ — app không theo dõi ship từng đơn
            </p>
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

          {hienTheTru && (
            <Field label="Trừ vào thẻ" error={fieldErrors.cardId}>
              {/* `items` cho Select biết nhãn từng giá trị — thiếu nó thì ô in thẳng mã thẻ (hoặc sentinel NONE). */}
              <Select
                items={[
                  { value: NONE, label: nhanKhongThe },
                  ...(theTinDung?.the ?? []).map((t) => ({ value: t.id, label: t.ten })),
                ]}
                value={cardId === "" ? NONE : cardId}
                onValueChange={(v) => setCardId(!v || v === NONE ? "" : v)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={nhanKhongThe} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{nhanKhongThe}</SelectItem>
                  {theTinDung?.the.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.ten}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {viGanhShopee
                  ? "Khoản này trừ vào thẻ từ trước khi có hồ sơ ví: giữ nguyên hoặc gỡ thẻ."
                  : laShopeeAds
                    ? "Chọn thẻ đã dùng để nạp: vẫn vào Lãi/Lỗ ngay, nhưng quỹ chỉ giảm khi bạn trả thẻ."
                    : "Chọn thẻ nếu khoản này (phí/lãi thẻ…) được tính vào dư nợ thẻ: vẫn vào Lãi/Lỗ ngay, nhưng quỹ chỉ giảm khi bạn trả thẻ."}
              </p>
              {laShopeeAds && !viGanhShopee && cardId === "" && (
                <p className="text-xs text-warning" data-testid="expense-nhac-chua-chon-the">
                  Chưa chọn thẻ: khoản này sẽ trừ quỹ ngay.
                </p>
              )}
            </Field>
          )}

          <Field label="Kênh" error={fieldErrors.channelId}>
            <DoanChon
              nhanNhom="Kênh"
              lua={luaChonKenh}
              value={khoaKenhLaiVay ? NONE : (channelId ?? NONE)}
              onChange={handleChannelChange}
              tatCa={preset?.lockChannel || khoaKenhLaiVay}
              thuocTinhGiaTri="kenh"
            />
            {khoaKenhLaiVay && (
              <p className="text-xs text-muted-foreground">
                Lãi vay không phân bổ theo kênh bán — luôn để trống kênh.
              </p>
            )}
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

          {showRecurringToggle && (
            <div className="flex items-center justify-between rounded-lg border border-hairline p-3">
              <div>
                <p className="text-sm text-ink">Lặp lại hàng tháng</p>
                {recurringMonthly && Boolean(date) && (
                  <p className="text-xs text-muted-foreground">
                    Tự ghi vào ngày {Number(formatNgayVn(new Date(`${date}T00:00:00+07:00`), "dd"))} hàng tháng
                  </p>
                )}
              </div>
              <Switch checked={recurringMonthly} onCheckedChange={setRecurringMonthly} />
            </div>
          )}

          {canhBaoTrung && (
            <p className="text-sm text-warning" data-testid="expense-canh-bao-dinh-ky-trung">
              {canhBaoTrung}
            </p>
          )}

          {showStopRecurring && (
            <Button type="button" variant="destructive" className={LOP_NUT_FORM} disabled={stoppingRecurring} onClick={handleStopRecurring}>
              {stoppingRecurring ? "Đang dừng…" : "Dừng lặp lại"}
            </Button>
          )}
        </div>

        <DialogFooter className={LOP_CHAN_FORM}>
          <Button type="button" variant="outline" className={LOP_NUT_FORM} onClick={() => handleOpenChange(false)}>
            Hủy
          </Button>
          <Button
            type="button"
            variant={canhBaoTrung ? "destructive" : "default"}
            className={LOP_NUT_FORM}
            disabled={!canSave}
            onClick={handleSubmit}
          >
            {saving ? "Đang lưu…" : canhBaoTrung ? "Vẫn lưu" : "Lưu"}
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
