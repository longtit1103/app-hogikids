/** "Gợi ý lượng hàng": chỉ cho sản phẩm sắp/đã hết; liệt kê tối đa 5 mã cần thêm nhiều nhất. Việc nhập hàng nằm ở Pancake. */
import { HoiSanPham } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { formatSoDem } from "@/lib/format";
import type { ChiTietSanPhamTheoQuyen } from "@/lib/san-pham/kieu-du-lieu-san-pham";

export function GoiYLuongHang({ chiTiet }: { chiTiet: ChiTietSanPhamTheoQuyen }) {
  if (chiTiet.tongCanThem <= 0) return null;
  const top = chiTiet.ma.filter((m) => m.canThem > 0).sort((a, b) => b.canThem - a.canThem);
  const hien = top.slice(0, 5);
  const con = top.length - hien.length;
  return (
    <div className="rounded-[10px] bg-[#fff1d6] p-3 text-[13px] leading-normal text-[#7a4f01]" data-goi-y-luong-hang>
      <b>Gợi ý lượng hàng</b>
      <HoiSanPham khoa="goi-y-nhap" nhan="Gợi ý lượng hàng" />
      <div>Để đủ bán 30&nbsp;ngày theo tốc độ hiện tại cần thêm khoảng {formatSoDem(chiTiet.tongCanThem)} cái.</div>
      <ul className="mt-2 list-none p-0 text-[12.5px] text-tq-chu">
        {hien.map((m) => (
          <li key={m.variantId} className="flex justify-between gap-3 border-t border-[rgba(122,79,1,0.18)] py-[3px]">
            <span className="min-w-0 [overflow-wrap:anywhere]">{m.nhan}</span>
            <b className="whitespace-nowrap font-semibold">cần thêm {formatSoDem(m.canThem)}</b>
          </li>
        ))}
        {con > 0 ? <li className="border-t border-[rgba(122,79,1,0.18)] py-[3px] text-[#7a4f01]">và {con} cỡ / màu khác</li> : null}
      </ul>
      <div className="mt-1.5">Chỉ là gợi ý — nhập hàng thực hiện ở Pancake.</div>
    </div>
  );
}
