import type { SyncKind } from "@/generated/prisma/client";

import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { BUOC_GHI_SO_ADS, LA_LUOT_TRONG_NGAY } from "@/lib/ingest/lich-trong-ngay";
import { prisma } from "@/lib/prisma";
import { khoaNgayVn } from "@/lib/so-quy/dong-chay-so-quy";

/** Khung chạy của hai workflow trong ngày: 07:00–23:50 giờ VN. */
const GIO_BAT_DAU = 7;
/** Quá ngần này không có lượt thành công thì nói thẳng là số đang cũ. */
const TRE_MS = 2 * 3600_000;
/** Không có lượt nào trong khoảng này ⇒ workflow chưa cài hoặc đã tắt: không hiện gì, app chạy như trước khi có lượt trong ngày. */
const CUA_SO_MS = 48 * 3600_000;
const KIND_ADS: SyncKind[] = ["META_ADS", "TIKTOK_ADS"];
const TEN: Partial<Record<SyncKind, string>> = { META_ADS: "Meta", TIKTOK_ADS: "TikTok" };

export type DongLuotAds = { kind: SyncKind; ok: boolean; ghiSo: boolean; luc: Date };
export type TinhTrangAdsTrongNgay = { cau: string; canhBao: boolean };

/**
 * Câu nói về độ tươi của chi tiêu quảng cáo HÔM NAY. THUẦN. `null` = không có gì để nói (chưa cài lượt trong ngày, hoặc
 * ngoài khung chạy khi hôm nay chưa có số).
 *
 * Mỗi nguồn chỉ được xét khi có lượt trong 48 giờ. Giờ in ra là của nguồn CŨ nhất: hai nguồn lệch nhau thì con số chung chỉ
 * mới tới mốc đó. Nguồn trễ quá 2 giờ, hoặc có lỗi mới hơn lượt ghi sổ gần nhất (vd một tài khoản quảng cáo hỏng), thì nêu
 * đích danh nguồn thiếu số.
 */
export function cauTinhTrangAdsTrongNgay(dong: readonly DongLuotAds[], bayGio: Date): TinhTrangAdsTrongNgay | null {
  const homNay = khoaNgayVn(bayGio);
  const moiNhat = (ds: readonly DongLuotAds[]) => ds.reduce((m, d) => Math.max(m, d.luc.getTime()), Number.NEGATIVE_INFINITY);
  const nguon = KIND_ADS.filter((k) => dong.some((d) => d.kind === k));
  if (nguon.length === 0) return null;

  const dauKhung = new Date(`${homNay}T0${GIO_BAT_DAU}:00:00+07:00`).getTime();
  const tinh = nguon.map((kind) => {
    const cua = dong.filter((d) => d.kind === kind && khoaNgayVn(d.luc) === homNay);
    const ghi = moiNhat(cua.filter((d) => d.ok && d.ghiSo));
    const loi = moiNhat(cua.filter((d) => !d.ok));
    return { kind, ghi, thieu: loi > ghi || bayGio.getTime() - Math.max(ghi, dauKhung) > TRE_MS };
  });
  const thieu = tinh.filter((t) => t.thieu);
  if (thieu.length > 0) {
    const phan = thieu.map((t) =>
      Number.isFinite(t.ghi) ? `${TEN[t.kind]} từ ${formatNgayVn(new Date(t.ghi), "HH:mm")}` : `${TEN[t.kind]} từ đầu ngày`,
    );
    return { cau: `Quảng cáo hôm nay chưa cập nhật đủ (${phan.join(", ")}), lãi hôm nay có thể đang cao hơn thật.`, canhBao: true };
  }
  const daCo = tinh.filter((t) => Number.isFinite(t.ghi));
  if (daCo.length === 0) return null;
  const luc = formatNgayVn(new Date(Math.min(...daCo.map((t) => t.ghi))), "HH:mm");
  return { cau: `Quảng cáo hôm nay là số tạm, cập nhật lúc ${luc}. Đêm nay chốt lại.`, canhBao: false };
}

export async function docTinhTrangAdsTrongNgay(bayGio: Date = new Date()): Promise<TinhTrangAdsTrongNgay | null> {
  const chung = { kind: { in: KIND_ADS }, ...LA_LUOT_TRONG_NGAY };
  const dauHomNay = new Date(`${khoaNgayVn(bayGio)}T00:00:00+07:00`);
  // Hai câu hẹp thay cho nạp cả nghìn dòng nhật ký: nguồn nào có mặt, và lượt ghi sổ / lượt lỗi mới nhất HÔM NAY của nó.
  const [coMat, ghi, loi] = await Promise.all([
    prisma.syncLog.groupBy({
      by: ["kind"],
      where: { ...chung, startedAt: { gte: new Date(bayGio.getTime() - CUA_SO_MS) } },
      _max: { startedAt: true },
    }),
    prisma.syncLog.groupBy({
      by: ["kind"],
      where: {
        AND: [chung, { stats: { path: ["buoc"], equals: BUOC_GHI_SO_ADS } }],
        status: "OK",
        startedAt: { gte: dauHomNay },
      },
      _max: { startedAt: true },
    }),
    prisma.syncLog.groupBy({
      by: ["kind"],
      where: { ...chung, status: "ERROR", startedAt: { gte: dauHomNay } },
      _max: { startedAt: true },
    }),
  ]);
  const sang = (ds: typeof ghi, ok: boolean, ghiSo: boolean): DongLuotAds[] =>
    ds.flatMap((d) => (d._max.startedAt ? [{ kind: d.kind, ok, ghiSo, luc: d._max.startedAt }] : []));
  // `coMat` chỉ để biết nguồn đang dùng lượt trong ngày: đưa vào như dòng không phải ghi sổ, không phải lỗi.
  return cauTinhTrangAdsTrongNgay([...sang(coMat, true, false), ...sang(ghi, true, true), ...sang(loi, false, false)], bayGio);
}
