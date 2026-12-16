/**
 * Đầu trang IN của tab Lãi/Lỗ: chỉ hiện khi in (topbar bị ẩn khi in) nên trang in tự giới thiệu ngữ cảnh — tên
 * shop, tháng, và khoảng so sánh đúng như trên màn hình.
 */
export function DauTrangIn({ ky }: { ky: { nhanKy: string; nhanSoSanh: string } }) {
  return (
    <div className="hidden print:block">
      <p className="font-serif text-xl text-tq-chu-dam">HogiKids</p>
      <p className="text-sm text-tq-chu-phu">
        Lãi/Lỗ — {ky.nhanKy} · {ky.nhanSoSanh}
      </p>
    </div>
  );
}
