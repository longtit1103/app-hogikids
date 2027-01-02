"use client";

import { useState } from "react";

import { ExpenseFormModal, type ExpenseFormModalProps } from "@/components/expenses/expense-form-modal";
import { useGhiNhanh } from "@/components/tai-chinh/ghi-nhanh-ngu-canh";
import { Button } from "@/components/ui/button";

type ExpenseAddButtonProps = {
  categories: { id: string; name: string }[];
  channels: { id: string; name: string; color: string }[];
  label?: string;
  variant?: "default" | "outline" | "secondary" | "ghost" | "destructive" | "link";
  className?: string;
  /** Thẻ cho ô "Trừ vào thẻ" (chỉ có sau khi bật theo dõi nợ phải trả). */
  theTinDung?: ExpenseFormModalProps["theTinDung"];
  /** Mốc khoá danh mục Nhập hàng — xem `ExpenseFormModalProps.mocKhoaSo`. */
  mocKhoaSo?: ExpenseFormModalProps["mocKhoaSo"];
  /** Xem `ExpenseFormModalProps.coHoSoViShopeeAds`. */
  coHoSoViShopeeAds?: boolean;
};

/**
 * Nút "+ Thêm chi phí" của tab Sổ chi phí (thanh lọc + trạng thái rỗng). Trong trang Tài chính có "+ Ghi"
 * (`NguCanhGhiNhanh`) và form chi phí được phép mở ⇒ mở form dùng chung của "+ Ghi" (một form duy nhất cho mọi
 * nơi ghi chi phí). Thiếu provider (hoặc provider không cho mở chi phí) ⇒ giữ cách cũ: mỗi nút tự giữ một
 * `ExpenseFormModal` ở chế độ tạo mới, nên các nút độc lập nhau.
 */
export function ExpenseAddButton({ categories, channels, label = "+ Thêm chi phí", variant, className, theTinDung, mocKhoaSo, coHoSoViShopeeAds }: ExpenseAddButtonProps) {
  const [open, setOpen] = useState(false);
  const { moForm, duocMo } = useGhiNhanh();
  const dungFormChung = duocMo("chi-phi");

  return (
    <>
      <Button
        type="button"
        variant={variant}
        className={className}
        onClick={() => (dungFormChung ? moForm({ loai: "chi-phi" }) : setOpen(true))}
      >
        {label}
      </Button>
      {!dungFormChung && (
        <ExpenseFormModal
          open={open}
          onOpenChange={setOpen}
          categories={categories}
          channels={channels}
          theTinDung={theTinDung}
          mocKhoaSo={mocKhoaSo}
          coHoSoViShopeeAds={coHoSoViShopeeAds}
        />
      )}
    </>
  );
}
