/**
 * Thanh mục con của một tab (vd Tiền & quỹ: Quỹ · Lịch tiền · Sổ quỹ…): chip neo `#id`, dính ngay dưới thanh
 * tab (`top-12` = chiều cao thanh tab), cuộn ngang khi chật, chạm ≥ 44px. Mục đích của neo tự đặt
 * `scroll-margin-top` để không bị hai thanh dính che.
 */
export function ThanhMucCon({ muc }: { muc: readonly { id: string; nhan: string }[] }) {
  if (muc.length === 0) return null;
  return (
    <nav
      aria-label="Mục trong tab"
      className="sticky top-12 z-[9] -mx-4 -mt-1 mb-3 flex gap-2 overflow-x-auto bg-tq-nen px-4 py-1.5 [scrollbar-width:none] md:-mx-6 md:px-6 md:py-2 [&::-webkit-scrollbar]:hidden print:hidden"
    >
      {muc.map((m) => (
        <a
          key={m.id}
          href={`#${m.id}`}
          className="inline-flex min-h-11 flex-none items-center rounded-full border border-hairline bg-white px-3.5 text-[13px] whitespace-nowrap text-tq-chu hover:text-tq-chu-dam md:min-h-9"
        >
          {m.nhan}
        </a>
      ))}
    </nav>
  );
}
