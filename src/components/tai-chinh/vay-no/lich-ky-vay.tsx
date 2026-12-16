/**
 * Bảng "Lịch N kỳ tới" của MỘT khoản vay — chỉ ĐỌC, mọi số lấy thẳng từ `duKienNKy` (`KyDuKien`), không tự cộng.
 * Là DỰ KIẾN: ngân hàng thu theo giấy báo; ghi sổ chỉ ở thẻ "Kỳ trả nợ chờ duyệt" (duyệt lần lượt từng kỳ).
 * Từ 1024px là bảng thật; dưới đó mỗi kỳ là một thẻ 2 dòng (không cuộn ngang).
 */
import { Badge } from "@/components/ui/badge";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { formatVnd } from "@/lib/format";
import type { KhoanVayRow } from "@/lib/so-quy/khoan-vay-queries";
import type { KyDuKien } from "@/lib/so-quy/lich-tra-no";

function NhanKy({ k }: { k: KyDuKien }) {
  if (k.dangChoDuyet) return <Badge variant="secondary" className="ml-1.5">đang chờ duyệt</Badge>;
  if (k.quaHan) return <Badge variant="outline" className="ml-1.5">quá hạn — chưa ghi</Badge>;
  return null;
}

/** Số tiền thật chuyển + dòng phụ khi kỳ cuối có phần sổ tiết kiệm ngân hàng cấn trừ. */
function TienChuyen({ k }: { k: KyDuKien }) {
  return (
    <>
      {formatVnd(k.tongChuyen)}
      {k.hoanTienGui > 0 && (
        <span className="block text-[11px] font-normal text-tq-chu-phu">đã trừ tiền gửi cấn {formatVnd(k.hoanTienGui)}</span>
      )}
    </>
  );
}

export function LichKyVay({ loan, ds }: { loan: KhoanVayRow; ds: readonly KyDuKien[] }) {
  const coTienGui = ds.some((k) => k.tienGui > 0);
  const coNhapGoc = ds.some((k) => k.laiVaoGoc > 0);
  const tong = ds.reduce((s, k) => s + k.tongChuyen, 0);
  const kyCuoiGocTron = loan.kind === "BULLET" && ds.some((k) => k.gocThuc > 0);

  return (
    <div data-testid={`lich-du-kien-khoan-${loan.id}`} className="pt-1">
      <p className="mb-1 text-xs text-tq-chu-phu">
        <span className="font-medium text-warning">DỰ KIẾN</span> — app ước theo lịch và dư nợ hiện tại; ngân hàng thu theo
        giấy báo. Ghi sổ ở thẻ &quot;Kỳ trả nợ chờ duyệt&quot;; các kỳ sau chỉ duyệt được lần lượt, mỗi lần một kỳ. Σ {ds.length}{" "}
        kỳ:{" "}
        <span className="tabular-nums text-tq-chu" data-testid={`lich-du-kien-tong-${loan.id}`}>
          {formatVnd(tong)}
        </span>
      </p>

      {/* >= 1024: bảng thật */}
      <table className="hidden w-full text-[13px] lg:table">
        <thead className="text-tq-chu-phu">
          <tr className="border-b border-hairline text-left">
            <th className="py-1.5 pr-2 font-normal">Kỳ</th>
            <th className="py-1.5 pr-2 font-normal">Đến hạn</th>
            <th className="py-1.5 pr-2 text-right font-normal">Lãi</th>
            <th className="py-1.5 pr-2 text-right font-normal">Gốc</th>
            {coTienGui && <th className="py-1.5 pr-2 text-right font-normal">Tiền gửi</th>}
            <th className="py-1.5 pr-2 text-right font-normal">Tiền thật chuyển</th>
            <th className="py-1.5 text-right font-normal">Dư nợ sau kỳ</th>
          </tr>
        </thead>
        <tbody className="text-tq-chu">
          {ds.map((k) => (
            <tr key={k.ky} className="border-b border-hairline/60 last:border-0">
              <td className="py-1.5 pr-2 tabular-nums">{k.ky}</td>
              <td className="py-1.5 pr-2 whitespace-nowrap">
                {formatNgayVn(k.denNgay, "dd/MM/yyyy")}
                <NhanKy k={k} />
              </td>
              <td className="py-1.5 pr-2 text-right tabular-nums">
                {formatVnd(k.lai)}
                {k.laiVaoGoc > 0 && (
                  <span className="block text-[11px] text-tq-chu-phu" data-testid={`lich-du-kien-lai-vao-goc-${k.ky}`}>
                    cộng vào dư nợ {formatVnd(k.laiVaoGoc)}
                  </span>
                )}
              </td>
              <td className="py-1.5 pr-2 text-right tabular-nums">{formatVnd(k.gocThuc)}</td>
              {coTienGui && <td className="py-1.5 pr-2 text-right tabular-nums">{formatVnd(k.tienGui)}</td>}
              <td className="py-1.5 pr-2 text-right font-medium tabular-nums">
                <TienChuyen k={k} />
              </td>
              <td className="py-1.5 text-right tabular-nums text-tq-chu-phu">{formatVnd(k.duNoSauKy)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* < 1024: mỗi kỳ một thẻ 2 dòng */}
      <ul className="flex flex-col lg:hidden">
        {ds.map((k) => (
          <li key={k.ky} className="border-b border-hairline/60 py-2 text-[13px] last:border-0">
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <b className="font-semibold">Kỳ {k.ky}</b> · {formatNgayVn(k.denNgay, "dd/MM/yyyy")}
                <NhanKy k={k} />
              </span>
              <b className="shrink-0 font-semibold tabular-nums">
                <TienChuyen k={k} />
              </b>
            </div>
            <div className="mt-0.5 flex items-start justify-between gap-3 text-xs text-tq-chu-phu">
              <span className="min-w-0">
                Lãi {formatVnd(k.lai)}
                {k.laiVaoGoc > 0 ? " (cộng vào dư nợ)" : ""} · Gốc {formatVnd(k.gocThuc)}
                {coTienGui ? ` · Tiền gửi ${formatVnd(k.tienGui)}` : ""}
              </span>
              <span className="shrink-0 tabular-nums">dư nợ sau {formatVnd(k.duNoSauKy)}</span>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-1 flex flex-col gap-0.5 text-xs text-tq-chu-phu">
        {coNhapGoc && (
          <p data-testid={`lich-du-kien-giai-thich-nhap-goc-${loan.id}`}>
            Lãi nhập gốc: ngân hàng cộng lãi vào dư nợ, không trừ tài khoản nên &quot;Tiền thật chuyển&quot; không gồm lãi;
            dư nợ tăng dần (lãi kép — kỳ sau tính trên dư nợ đã cộng).
          </p>
        )}
        {loan.kind === "OVERDRAFT" && (
          <p>
            Thấu chi không có lịch trả gốc — bảng chỉ là các kỳ THU LÃI; gốc trả khi tất toán
            {coNhapGoc ? " (dư nợ chỉ đổi do lãi nhập gốc)." : " nên dư nợ giữ nguyên."}
          </p>
        )}
        {loan.kind === "BULLET" && (
          <p>
            Trả gốc cuối kỳ — các kỳ trước chỉ nộp lãi (gốc 0, dư nợ phẳng), TRỌN gốc dồn vào kỳ cuối
            {kyCuoiGocTron ? " (đã nằm trong bảng này)" : " — chưa nằm trong các kỳ tới"}.
          </p>
        )}
        {coTienGui && (
          <p>
            Cột &quot;Tiền gửi&quot; là tiền tiết kiệm bắt buộc — tiền CỦA SHOP ngân hàng giữ hộ, cấn lại ở kỳ cuối.
            &quot;Tiền thật chuyển&quot; đã trừ phần cấn đó.
          </p>
        )}
      </div>
    </div>
  );
}
