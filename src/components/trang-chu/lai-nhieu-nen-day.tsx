import { LinkNeuDuocVao } from "@/components/dashboard/link-neu-duoc-vao";
import { coTheVaoHref } from "@/components/shell/nav-config";
import { LOP_VUNG_CUON_DANH_SACH, TheKhoi } from "@/components/trang-chu/the-khoi";
import { formatPercent, formatSoDem, formatVnd } from "@/lib/format";
import {
  hrefDaBanThieuGiaVon,
  hrefMotSanPham,
  hrefSanPham,
  TRANG_THAI_MAC_DINH,
  type GiuKy,
} from "@/lib/san-pham/tham-so-san-pham";
import type { DongLaiSanPham } from "@/lib/trang-chu/xep-hang-lai-san-pham";

/**
 * Bố cục theo BỀ RỘNG CỦA KHỐI (container query), không theo khổ màn hình: ở 1024–1440px khối chỉ rộng ~195–333px
 * (3 khối chia một hàng, còn trừ thanh bên) nên ba cột số cố định (~160px + khe) ăn hết chỗ, cột tên co về 0 và tên
 * sản phẩm biến mất. Dưới ngưỡng 24rem (384px) mỗi dòng xếp CHỒNG — tên đủ bề rộng khối, số xuống dòng dưới có nhãn;
 * từ ngưỡng trở lên mới là bảng 4 cột có hàng tiêu đề. 24rem nằm giữa bề rộng khối đo được ở 1440px (~333px, bảng
 * chỉ còn ~133px cho tên) và ở 768px (~440px, tên ~240px) — đổi lưới trang chủ/thanh bên thì đo lại; test e2e
 * `trang-chu-tuong-tac` chạy đủ 390/768/1024/1280/1440.
 */
/** Phần CỘT của bảng — tách khỏi `display` để hàng tiêu đề tự chọn `hidden`/`grid` mà không đè nhau. */
const COT_BANG = "gap-x-2 @[24rem]:grid-cols-[minmax(0,1fr)_4.75rem_3rem_2.25rem] @[24rem]:items-center";
const LUOI_DONG = `grid grid-cols-[minmax(0,1fr)] gap-y-1 ${COT_BANG}`;
const NHAN_CHONG = "text-[12px] text-tq-chu-phu @[24rem]:hidden";

/**
 * Khối "Lãi nhiều – nên đẩy" (spec trang chủ §4.6): top sản phẩm CHA theo tổng lãi gộp kỳ, đã xếp và đã loại
 * sản phẩm thiếu giá vốn bởi `xepHangLaiSanPham`. Component chỉ trình bày; caller phải ẩn hẳn khối khi thiếu
 * quyền giá vốn (`laiNenDay === null`). Link dòng → ngăn kéo sản phẩm, “Xem tất cả” → danh sách, dòng đếm thiếu giá
 * vốn → bộ lọc: đều ở `/san-pham` (cần quyền vào trang đó), không thì chữ tĩnh.
 * `giuKy` = KỲ của trang chủ: số trong khối tính theo kỳ đang xem, link trần sẽ mở `/san-pham` theo kỳ cookie — khác kỳ khi trang chủ mở bằng `?tu=&den=`/`?range=` ⇒ số bên đó lệch số vừa bấm.
 */
export function LaiNhieuNenDay({
  du,
  hrefDuocPhep,
  giuKy,
}: {
  du: { top: DongLaiSanPham[]; soThieuGiaVon: number };
  hrefDuocPhep: readonly string[];
  giuKy?: GiuKy;
}) {
  const { top, soThieuGiaVon } = du;
  // Danh sách xếp theo lãi giảm dần — đúng thứ tự khối này đang xếp.
  const hrefTatCa = hrefSanPham({ ...TRANG_THAI_MAC_DINH, xep: "lai", chieu: "giam" }, giuKy);
  const xemTatCa = coTheVaoHref(hrefDuocPhep, hrefTatCa) ? (
    <LinkNeuDuocVao
      href={hrefTatCa}
      hrefDuocPhep={hrefDuocPhep}
      className="text-primary hover:underline"
    >
      Xem tất cả
    </LinkNeuDuocVao>
  ) : undefined;

  return (
    <TheKhoi
      tieuDe="Lãi nhiều – nên đẩy"
      phu="xếp theo tổng lãi trong kỳ"
      hanhDong={xemTatCa}
      data-testid="khoi-lai-nhieu-nen-day"
    >
      {top.length === 0 ? (
        <p className="py-6 text-center text-sm text-tq-chu-phu">
          Chưa có sản phẩm đủ giá vốn để xếp hạng.
        </p>
      ) : (
        <div className="@container">
          <div className={`hidden @[24rem]:grid ${COT_BANG} px-2 pb-1 text-[11px] text-tq-chu-phu`}>
            <span>Sản phẩm</span>
            <span className="text-right">Lãi/cái</span>
            <span className="text-right">Biên</span>
            <span className="text-right">Tồn</span>
          </div>
          <ul className={`flex flex-col ${LOP_VUNG_CUON_DANH_SACH}`} data-testid="danh-sach-lai-nhieu">
            {top.map((r) => (
              <li key={r.productId}>
                <LinkNeuDuocVao
                  href={hrefMotSanPham(r.productId, giuKy)}
                  hrefDuocPhep={hrefDuocPhep}
                  khoi
                  className={`${LUOI_DONG} rounded-lg px-2 py-2 transition-colors hover:bg-tq-nen`}
                  classNameTinh={`${LUOI_DONG} rounded-lg px-2 py-2`}
                >
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-sm font-semibold text-tq-chu-dam" title={r.ten}>
                      {r.ten}
                    </span>
                    <span className="block truncate text-[12px] tabular-nums text-tq-chu-phu">
                      lãi {formatVnd(r.loiNhuan)} · {formatSoDem(r.soLuong)} cái
                    </span>
                  </span>
                  {/* Khối hẹp: ba số xếp một hàng có nhãn dưới tên; khối rộng: `contents` bỏ khung để ba số vào 3 cột bảng. */}
                  <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 @[24rem]:contents">
                    <span
                      className={`whitespace-nowrap text-sm font-semibold tabular-nums @[24rem]:text-right ${
                        r.laiMoiCai !== null && r.laiMoiCai < 0
                          ? "text-tq-xau-chu"
                          : "text-tq-loi-nhuan-chu"
                      }`}
                    >
                      <span className={`${NHAN_CHONG} font-normal`}>Lãi/cái </span>
                      {r.laiMoiCai === null ? "—" : formatVnd(r.laiMoiCai)}
                    </span>
                    <span className="whitespace-nowrap text-sm tabular-nums text-tq-chu @[24rem]:text-right">
                      <span className={NHAN_CHONG}>Biên </span>
                      {r.bienLai === null ? "—" : formatPercent(r.bienLai)}
                    </span>
                    <span className="whitespace-nowrap text-sm tabular-nums text-tq-chu @[24rem]:text-right">
                      <span className={NHAN_CHONG}>Tồn </span>
                      {r.tonThap ? (
                        <span
                          className="inline-block rounded-full bg-tq-xau-nen px-2 py-0.5 text-[12px] font-semibold text-tq-xau-chu"
                          title="Có size sắp hết — nhập thêm trước khi đẩy"
                        >
                          {formatSoDem(r.tonKho)}
                        </span>
                      ) : (
                        formatSoDem(r.tonKho)
                      )}
                    </span>
                  </span>
                </LinkNeuDuocVao>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Chú thích dính đáy thẻ để đáy các khối cùng hàng thẳng nhau. */}
      <div className="mt-auto">
        {soThieuGiaVon > 0 && (
          <p className="mt-3 text-[12px] text-tq-chu-phu">
            <LinkNeuDuocVao
              href={hrefDaBanThieuGiaVon(giuKy)}
              hrefDuocPhep={hrefDuocPhep}
              className="text-primary hover:underline"
            >
              {formatSoDem(soThieuGiaVon)} sản phẩm thiếu giá vốn chưa xếp hạng
            </LinkNeuDuocVao>
          </p>
        )}

        <p className="mt-3 text-[12px] text-tq-chu-phu">
          Lãi tính trước phí sàn, voucher, quảng cáo. Tồn đỏ = có size sắp hết.
        </p>
      </div>
    </TheKhoi>
  );
}
