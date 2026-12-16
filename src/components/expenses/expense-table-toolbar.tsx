"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Filter, Search, X } from "lucide-react";

import { useOTimKiemUrl } from "@/components/shell/use-o-tim-kiem-url";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { NHAN_NGUON, type NguonHienThi } from "@/lib/expenses/nhan-nguon-chi-phi";
import { cn } from "@/lib/utils";

/** Slug `?nguon=` → nhãn. Ba nguồn có slug riêng ở URL; "Kỳ vay" là nhãn hiển thị của dòng, không lọc được. */
const SOURCE_OPTIONS: { slug: string; nhan: keyof typeof NHAN_NGUON }[] = [
  { slug: "nhap_tay", nhan: "nhap-tay" },
  { slug: "dinh_ky", nhan: "dinh-ky" },
  { slug: "import", nhan: "import" },
  { slug: "ads_api", nhan: "ads-api" },
];

const nhanNguon = (n: NguonHienThi) => NHAN_NGUON[n];

/** Nút mở popover lọc — cao ≥44px trên cảm ứng, gọn từ 768. */
const NUT_LOC =
  "hidden min-h-11 items-center gap-1.5 rounded-lg border border-hairline bg-white px-3 text-[13px] text-tq-chu hover:bg-surface-soft md:inline-flex md:min-h-9";

type ExpenseTableToolbarProps = {
  categories: { id: string; name: string }[];
  channels: { id: string; name: string; color: string }[];
  /** Nút bên phải thanh lọc: "+ Thêm chi phí" và menu ⋯ (server dựng, quyền do server quyết). */
  hanhDong?: React.ReactNode;
};

/**
 * Thanh lọc của `ExpenseTable`: ô tìm + Danh mục/Kênh/Nguồn (popover từ 768; dưới đó gom "Lọc · N" vào
 * bottom-sheet) + hàng chip lọc đang bật. Đọc/ghi trực tiếp query string `?q=&danh_muc=&kenh=&nguon=` — cùng
 * nguồn sự thật với bảng và thanh tỉ lệ danh mục, không truyền props qua lại. Đổi bộ lọc luôn xóa `trang` (về
 * trang 1) và ghi `tab=chi-phi`; KHÔNG đụng `sap_xep`/kỳ.
 */
export function ExpenseTableToolbar({ categories, channels, hanhDong }: ExpenseTableToolbarProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const { q, setQ } = useOTimKiemUrl();
  const [mobileOpen, setMobileOpen] = useState(false);

  const selectedCategoryIds = (searchParams.get("danh_muc") ?? "").split(",").filter(Boolean);
  const selectedChannel = searchParams.get("kenh") ?? undefined;
  const selectedSources = (searchParams.get("nguon") ?? "").split(",").filter(Boolean);
  const hasAnyFilter = Boolean(q || selectedCategoryIds.length || selectedChannel || selectedSources.length);
  const activeFilterCount = [selectedCategoryIds.length > 0, Boolean(selectedChannel), selectedSources.length > 0].filter(
    Boolean,
  ).length;

  function setParams(updates: Record<string, string | undefined>) {
    const params = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(updates)) {
      if (v) params.set(k, v);
      else params.delete(k);
    }
    params.delete("trang");
    params.set("tab", "chi-phi");
    router.replace(`${pathname}?${params.toString()}`);
  }

  function toggleCategory(id: string) {
    const next = selectedCategoryIds.includes(id)
      ? selectedCategoryIds.filter((c) => c !== id)
      : [...selectedCategoryIds, id];
    setParams({ danh_muc: next.length ? next.join(",") : undefined });
  }

  function selectChannel(id: string) {
    setParams({ kenh: selectedChannel === id ? undefined : id });
  }

  function toggleSource(slug: string) {
    const next = selectedSources.includes(slug) ? selectedSources.filter((s) => s !== slug) : [...selectedSources, slug];
    setParams({ nguon: next.length ? next.join(",") : undefined });
  }

  function clearFilters() {
    setQ("");
    setParams({ q: undefined, danh_muc: undefined, kenh: undefined, nguon: undefined });
    setMobileOpen(false);
  }

  const categoryLabel = selectedCategoryIds.length ? `Danh mục · ${selectedCategoryIds.length}` : "Danh mục";
  const tenKenh =
    selectedChannel === "none" ? "Không gắn kênh" : (channels.find((c) => c.id === selectedChannel)?.name ?? "Kênh");
  const channelLabel = selectedChannel ? tenKenh : "Kênh";
  const sourceLabel = selectedSources.length ? `Nguồn · ${selectedSources.length}` : "Nguồn";

  // Chip lọc đang bật. Danh mục ẩn (id từ link drill của bảng Lãi/Lỗ) không có trong `categories` ⇒ nói thẳng.
  const tenDanhMucDangLoc = selectedCategoryIds.map(
    (id) => categories.find((c) => c.id === id)?.name ?? "danh mục ẩn",
  );
  const chipLoc: { khoa: string; nhan: string; bo: () => void }[] = [];
  if (selectedCategoryIds.length > 0) {
    chipLoc.push({
      khoa: "danh_muc",
      nhan: `Danh mục: ${tenDanhMucDangLoc.join(", ")}`,
      bo: () => setParams({ danh_muc: undefined }),
    });
  }
  if (selectedChannel) {
    chipLoc.push({ khoa: "kenh", nhan: `Kênh: ${tenKenh}`, bo: () => setParams({ kenh: undefined }) });
  }
  if (selectedSources.length > 0) {
    const ten = selectedSources.map((slug) => {
      const o = SOURCE_OPTIONS.find((s) => s.slug === slug);
      return o ? nhanNguon(o.nhan) : slug;
    });
    chipLoc.push({ khoa: "nguon", nhan: `Nguồn: ${ten.join(", ")}`, bo: () => setParams({ nguon: undefined }) });
  }

  // Gọi như hàm thường (`{renderX()}`) — KHÔNG dùng thẻ JSX `<RenderX />` — để không remount cả cây mỗi lần
  // gõ phím tìm kiếm (hàm khai báo trong thân component là "kiểu component mới" ở mỗi lần render).
  function renderCategoryFilterList() {
    return (
      <div className="flex max-h-64 flex-col gap-1 overflow-y-auto">
        {categories.map((c) => (
          <label key={c.id} className="flex min-h-11 items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-surface-soft md:min-h-9">
            <Checkbox checked={selectedCategoryIds.includes(c.id)} onCheckedChange={() => toggleCategory(c.id)} />
            {c.name}
          </label>
        ))}
      </div>
    );
  }

  function renderChannelFilterList() {
    const lop = "flex min-h-11 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-surface-soft md:min-h-9";
    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          onClick={() => selectChannel("none")}
          className={cn(lop, selectedChannel === "none" && "bg-surface-soft font-medium")}
        >
          Không gắn kênh
        </button>
        {channels.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => selectChannel(c.id)}
            className={cn(lop, selectedChannel === c.id && "bg-surface-soft font-medium")}
          >
            <span className="size-2 rounded-full" style={{ backgroundColor: c.color }} />
            {c.name}
          </button>
        ))}
      </div>
    );
  }

  function renderSourceFilterList() {
    return (
      <div className="flex flex-col gap-1">
        {SOURCE_OPTIONS.map((s) => (
          <label key={s.slug} className="flex min-h-11 items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-surface-soft md:min-h-9">
            <Checkbox checked={selectedSources.includes(s.slug)} onCheckedChange={() => toggleSource(s.slug)} />
            {nhanNguon(s.nhan)}
          </label>
        ))}
      </div>
    );
  }

  function renderOTim(className: string) {
    return (
      <div className={cn("relative", className)}>
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tq-chu-phu" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm mô tả…"
          aria-label="Tìm theo mô tả"
          className="h-11 w-full pl-9 md:h-9"
        />
      </div>
    );
  }

  return (
    <>
      {/* MỘT hàng flex-wrap dùng chung mọi cỡ (hành động chỉ dựng một lần): dưới 768 ô tìm chiếm riêng một
          hàng rồi tới "Lọc · N" + hành động; từ 768 ô tìm + ba popover + hành động nằm cùng hàng. */}
      <div className="flex flex-wrap items-center gap-2">
        {renderOTim("w-full md:w-auto md:max-w-sm md:min-w-[220px] md:flex-1")}
        <Button type="button" variant="outline" className="h-11 px-3 md:hidden" onClick={() => setMobileOpen(true)}>
          <Filter className="size-4" />
          Lọc{activeFilterCount > 0 ? ` · ${activeFilterCount}` : ""}
        </Button>
        <Popover>
          <PopoverTrigger className={NUT_LOC}>
            {categoryLabel}
            <ChevronDown aria-hidden="true" className="size-3.5" />
          </PopoverTrigger>
          <PopoverContent className="w-56">{renderCategoryFilterList()}</PopoverContent>
        </Popover>
        <Popover>
          <PopoverTrigger className={NUT_LOC}>
            {channelLabel}
            <ChevronDown aria-hidden="true" className="size-3.5" />
          </PopoverTrigger>
          <PopoverContent className="w-56">{renderChannelFilterList()}</PopoverContent>
        </Popover>
        <Popover>
          <PopoverTrigger className={NUT_LOC}>
            {sourceLabel}
            <ChevronDown aria-hidden="true" className="size-3.5" />
          </PopoverTrigger>
          <PopoverContent className="w-48">{renderSourceFilterList()}</PopoverContent>
        </Popover>
        {hanhDong && <div className="ml-auto flex items-center gap-2">{hanhDong}</div>}
      </div>

      {hasAnyFilter && (
        <div className="flex flex-wrap items-center gap-2" data-testid="chip-loc-dang-bat">
          {chipLoc.map((c) => (
            <span
              key={c.khoa}
              className="inline-flex min-h-8 items-center gap-1 rounded-full border border-hairline bg-surface-soft pr-1 pl-3 text-[13px] text-tq-chu"
            >
              {c.nhan}
              <button
                type="button"
                aria-label={`Bỏ lọc ${c.nhan}`}
                onClick={c.bo}
                className="inline-grid size-8 place-items-center rounded-full hover:bg-white md:size-6"
              >
                <X className="size-3.5" />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex min-h-11 items-center px-1 text-[13px] text-primary underline md:min-h-8"
          >
            Xóa lọc
          </button>
        </div>
      )}

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Bộ lọc</SheetTitle>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4">
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Danh mục</p>
              {renderCategoryFilterList()}
            </div>
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Kênh</p>
              {renderChannelFilterList()}
            </div>
            <div>
              <p className="mb-1 text-xs font-medium text-muted-foreground">Nguồn</p>
              {renderSourceFilterList()}
            </div>
          </div>
          <SheetFooter>
            {hasAnyFilter && (
              <Button type="button" variant="ghost" className="h-11" onClick={clearFilters}>
                Xóa lọc
              </Button>
            )}
            <Button type="button" className="h-11" onClick={() => setMobileOpen(false)}>
              Xong
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
}
