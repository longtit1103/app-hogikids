/**
 * "Gợi ý lượng hàng": chỉ cho sản phẩm sắp/đã hết; liệt kê ĐỦ mọi mã cần thêm, gom theo màu và xếp theo cỡ để dò khi lập
 * phiếu nhập. Tồn âm làm số cần thêm lớn hơn số bán nên ghi rõ phần bù ở khối, nhóm và dòng. Việc nhập hàng nằm ở Pancake.
 */
import { HoiSanPham } from "@/components/san-pham/danh-sach/dinh-dang-san-pham";
import { formatSoDem } from "@/lib/format";
import type { ChiTietSanPhamTheoQuyen } from "@/lib/san-pham/kieu-du-lieu-san-pham";
import { nhomGoiYNhap } from "@/lib/san-pham/nhom-goi-y-nhap";

const KE = "border-t border-[rgba(122,79,1,0.18)]";
const O_SO = "py-1 pl-2 text-right whitespace-nowrap tabular-nums";

const BuTonAm = ({ so }: { so: number }) =>
  so > 0 ? <span className="block text-[11.5px] font-normal text-[#7a4f01]">gồm {formatSoDem(so)} cái bù tồn âm</span> : null;

export function GoiYLuongHang({ chiTiet }: { chiTiet: ChiTietSanPhamTheoQuyen }) {
  if (chiTiet.tongCanThem <= 0) return null;
  const nhom = nhomGoiYNhap(chiTiet.ma);
  const conDu = chiTiet.ma.length - nhom.reduce((a, n) => a + n.dong.length, 0);
  const buTonAm = nhom.reduce((a, n) => a + n.buTonAm, 0);
  return (
    <div className="rounded-[10px] bg-[#fff1d6] p-3 text-[13px] leading-normal text-[#7a4f01]" data-goi-y-luong-hang>
      <b>Gợi ý lượng hàng</b>
      <HoiSanPham khoa="goi-y-nhap" nhan="Gợi ý lượng hàng" />
      <div>
        Để đủ bán 30&nbsp;ngày theo tốc độ hiện tại cần thêm khoảng {formatSoDem(chiTiet.tongCanThem)} cái
        {buTonAm > 0 ? `, trong đó ${formatSoDem(buTonAm)} cái để bù tồn âm` : ""}.
      </div>
      <table className="mt-2 w-full border-collapse text-tq-chu">
        <thead>
          <tr className="align-bottom text-[11.5px] text-[#7a4f01]">
            <th scope="col" className="py-1 text-left font-medium">Cỡ / màu</th>
            <th scope="col" className="py-1 pl-2 text-right font-medium">Bán 30&nbsp;ngày</th>
            <th scope="col" className="py-1 pl-2 text-right font-medium">Tồn</th>
            <th scope="col" className="py-1 pl-2 text-right font-medium">Cần thêm</th>
          </tr>
        </thead>
        {nhom.map((n) => (
          <tbody key={n.ten ?? ""}>
            {n.ten !== null ? (
              <tr className={`${KE} bg-[rgba(122,79,1,0.08)]`}>
                <th scope="rowgroup" colSpan={3} className="px-1.5 py-1 text-left font-semibold [overflow-wrap:anywhere]">{n.ten}<BuTonAm so={n.buTonAm} /></th>
                <td className={`${O_SO} font-semibold`}>{formatSoDem(n.tong)}</td>
              </tr>
            ) : null}
            {n.dong.map((d) => (
              <tr key={d.variantId} className={KE} data-ma-can-them={d.variantId}>
                <th scope="row" className={`py-1 text-left font-normal [overflow-wrap:anywhere] ${n.ten !== null ? "pl-4" : ""}`}>{d.nhan}<BuTonAm so={d.buTonAm} /></th>
                <td className={O_SO}>{formatSoDem(d.ban30)}</td>
                <td className={O_SO}>{formatSoDem(d.ton)}</td>
                <td className={`${O_SO} font-semibold`}>{formatSoDem(d.canThem)}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      {conDu > 0 ? <div className="mt-1.5">{formatSoDem(conDu)} cỡ / màu còn lại chưa cần thêm.</div> : null}
      <div className="mt-1.5">Chỉ là gợi ý — nhập hàng thực hiện ở Pancake.</div>
    </div>
  );
}
