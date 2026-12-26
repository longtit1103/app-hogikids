"use client";

import { cn } from "@/lib/utils";

export type LuaChonNhom<T extends string> = { value: T; nhan: string; tatChon?: boolean };

type NhomChonProps<T extends string> = {
  /** Nhãn đọc cho trình đọc màn hình (nhóm không có nhãn hiển thị riêng). */
  nhanNhom: string;
  lua: readonly LuaChonNhom<T>[];
  /** Giá trị đang chọn; `null`/`""` = chưa chọn. */
  value: T | "" | null;
  onChange: (v: T) => void;
  /** Khoá cả nhóm (vd danh mục bị khoá theo trang Kênh). */
  tatCa?: boolean;
  /** Gắn vào mỗi nút để test/lưới tìm — `data-<tenThuocTinh>="<value>"`. */
  thuocTinhGiaTri?: string;
};

/**
 * Nhóm lựa chọn một-trong-nhiều dạng nút bấm (aria-pressed), mọi nút cao ≥44px ở điện thoại. Hai kiểu hiện:
 * `LuoiChip` (chip xuống dòng, cho danh mục / loại khoản) và `DoanChon` (đoạn chia đều, cho 2–5 lựa chọn
 * ngắn như kênh, chiều tiền). Không tự giữ state — form cha quyết định.
 */
export function LuoiChip<T extends string>({ nhanNhom, lua, value, onChange, tatCa, thuocTinhGiaTri }: NhomChonProps<T>) {
  return (
    <div role="group" aria-label={nhanNhom} className="flex flex-wrap gap-2">
      {lua.map((o) => {
        const chon = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={chon}
            disabled={tatCa || o.tatChon}
            {...(thuocTinhGiaTri ? { [`data-${thuocTinhGiaTri}`]: o.value } : {})}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex min-h-11 items-center rounded-full border px-3.5 text-[13.5px] leading-tight transition-colors md:min-h-9",
              "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
              chon
                ? "border-[#1a1a1a] bg-[#1a1a1a] font-semibold text-white"
                : "border-input bg-background text-foreground hover:bg-muted",
            )}
          >
            {o.nhan}
          </button>
        );
      })}
    </div>
  );
}

export function DoanChon<T extends string>({ nhanNhom, lua, value, onChange, tatCa, thuocTinhGiaTri }: NhomChonProps<T>) {
  return (
    <div role="group" aria-label={nhanNhom} className="flex w-full flex-wrap gap-0.5 rounded-lg border border-input bg-muted/40 p-0.5">
      {lua.map((o) => {
        const chon = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={chon}
            disabled={tatCa || o.tatChon}
            {...(thuocTinhGiaTri ? { [`data-${thuocTinhGiaTri}`]: o.value } : {})}
            onClick={() => onChange(o.value)}
            className={cn(
              // `flex-auto` + không xuống dòng trong nhãn: đủ chỗ thì một hàng đều nhau, nhiều lựa chọn (Kênh 6 mục) thì
              // xuống hàng thay vì đè chữ lên nhau.
              "min-h-11 flex-auto rounded-md px-2 text-[13.5px] leading-tight whitespace-nowrap transition-colors md:min-h-9",
              "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
              chon ? "bg-[#1a1a1a] font-semibold text-white" : "text-foreground hover:bg-muted",
            )}
          >
            {o.nhan}
          </button>
        );
      })}
    </div>
  );
}
