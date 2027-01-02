"use client";

import { useState } from "react";

import { Plus } from "lucide-react";

import { ExpenseFormModal } from "@/components/expenses/expense-form-modal";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Đề xuất nguồn ads theo kênh (khớp `ADS_CHANNEL_SUGGESTION` ngược của `expense-form-modal.tsx`); Shopee/Website chưa có nguồn thật → bắt chọn tay. */
const ADS_SOURCE_BY_CHANNEL: Record<string, string | undefined> = {
  facebook: "META",
  tiktok: "TIKTOK_ADS",
};

/**
 * "+ Ghi chi phí quảng cáo" — mở `ExpenseFormModal` khóa sẵn danh
 * mục "ads" + kênh hiện tại (design spec 8.1). Kênh tắt → disabled + tooltip.
 */
export function AddChannelAdsButton({
  channelId,
  channelName,
  isActive,
  categories,
  channels,
  className,
  mocKhoaSo,
  coHoSoViShopeeAds,
}: {
  channelId: string;
  channelName: string;
  isActive: boolean;
  categories: { id: string; name: string }[];
  channels: { id: string; name: string; color: string }[];
  /** Điện thoại: trang đầu kênh cho nút này full rộng + cao ≥ 44px (`w-full min-h-11 md:w-auto md:min-h-0`). */
  className?: string;
  /** Xem `ExpenseFormModalProps.mocKhoaSo`. */
  mocKhoaSo: string | null;
  /** Xem `ExpenseFormModalProps.coHoSoViShopeeAds`. */
  coHoSoViShopeeAds: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        disabled={!isActive}
        className={cn("min-h-11 md:min-h-8", className)}
        title={!isActive ? "Kênh đã tắt — bật lại trong Cài đặt" : undefined}
        onClick={() => setOpen(true)}
      >
        <Plus aria-hidden />
        Ghi chi phí quảng cáo
      </Button>
      <ExpenseFormModal
        ghiNapTheOSoChiPhi
        open={open}
        onOpenChange={setOpen}
        categories={categories}
        channels={channels}
        mocKhoaSo={mocKhoaSo}
        coHoSoViShopeeAds={coHoSoViShopeeAds}
        preset={{
          categoryId: "ads",
          channelId,
          adsSource: ADS_SOURCE_BY_CHANNEL[channelId],
          lockCategory: true,
          lockChannel: true,
        }}
        createSuccessMessage={`Đã ghi chi phí quảng cáo cho ${channelName}`}
      />
    </>
  );
}
