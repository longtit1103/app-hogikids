/**
 * Khối "Khách mua hàng" của mục Lượt xem → đơn: khách mới/quay lại trong kỳ và tỉ lệ khách từng mua từ 2 lần.
 *
 * Số từ Pancake nên không bọc `<SoSanBao>`. Tiêu đề ghi "TikTok" và phải khớp kênh mà trang truyền cho bộ đọc.
 */
import { formatPercent, formatSoDem as soGon } from "@/lib/format";
import type { KhachTheoKy } from "@/lib/reports/marketing/khach-tiktok";

/** Chia an toàn: mẫu 0 ⇒ null (KHÔNG trả 0 — "0%" đọc ra là "đo được và bằng 0"). */
function tiLe(tu: number, mau: number): number | null {
  return mau === 0 ? null : (tu / mau) * 100;
}

function OChiSo({ nhan, giaTri, phu }: { nhan: string; giaTri: string; phu?: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-surface-card p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{nhan}</p>
      <p className="mt-1 font-serif text-2xl tabular-nums text-ink">{giaTri}</p>
      {phu && <p className="mt-1 text-[11px] text-muted-foreground">{phu}</p>}
    </div>
  );
}

export function KhoiKhach({ d }: { d: KhachTheoKy }) {
  const pctMoi = tiLe(d.khachMoiTrongKy, d.khachTrongKy);
  const pctLifetime = tiLe(d.khachLifetimeQuayLai, d.khachCoSoLieuLifetime);
  return (
    <section className="rounded-xl bg-tq-the p-3 shadow-tq-the md:px-4 md:py-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-sans text-base font-semibold text-tq-chu-dam">Khách mua hàng — TikTok</h2>
        <span className="text-[11px] uppercase tracking-wide text-muted-foreground">Pancake</span>
      </div>

      {/*
        HAI Ô, HAI NHÃN TÁCH BẠCH — không được gộp thành một tỉ lệ "khách quay lại": ô trái cắt đúng
        kỳ nhưng chỉ thấy phần lịch sử app giữ, ô phải là snapshot lifetime của sàn KHÔNG cắt kỳ được.
        Gộp hai định nghĩa vào một nhãn là bịa một con số không có thật.
      */}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <OChiSo
          nhan="Mới / quay lại trong kỳ (theo dữ liệu app)"
          giaTri={`${soGon(d.khachMoiTrongKy)} mới / ${soGon(d.khachQuayLaiTrongKy)} quay lại`}
          phu={
            pctMoi === null
              ? "Kỳ này chưa đọc được khách nào."
              : `${soGon(d.khachTrongKy)} khách trong kỳ · ${formatPercent(pctMoi)} là khách mới`
          }
        />
        <OChiSo
          nhan="Tỉ lệ khách đã mua ≥ 2 lần (theo số lần mua trọn đời Pancake ghi nhận, không cắt theo kỳ)"
          giaTri={pctLifetime === null ? "—" : formatPercent(pctLifetime)}
          phu={
            pctLifetime === null
              ? "Kỳ này không khách nào có số lần mua lifetime để tính."
              : `${soGon(d.khachLifetimeQuayLai)} / ${soGon(d.khachCoSoLieuLifetime)} khách đọc được số lần mua`
          }
        />
      </div>

      <div className="mt-3 flex flex-col gap-1 border-t border-hairline pt-2 text-xs text-muted-foreground">
        {d.donThieuKhoaKhach > 0 && (
          <p>
            {soGon(d.donThieuKhoaKhach)} đơn không đọc được khoá khách (trên {soGon(d.donHopLeTrongKy)} đơn hợp
            lệ trong kỳ) — những đơn đó không vào số khách ở trên.
          </p>
        )}
        <p>
          Hai ô là HAI cách đếm khác nhau, không cộng/so với nhau được: bên trái tính theo lịch sử đơn app
          đang giữ, bên phải là số lần mua trọn đời do sàn báo tại thời điểm đồng bộ đơn.
        </p>
      </div>
    </section>
  );
}
