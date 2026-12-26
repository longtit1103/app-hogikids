/**
 * Cộng tập đơn thành tổng, bảng nhóm nguồn và bảng KOC; lọc và xếp bảng KOC. Hàm thuần.
 *
 * Bất biến: cả ba bảng cộng từ CÙNG một tập đơn, mỗi đơn đúng một nhóm ⇒ Σ nhóm = tổng và Σ KOC = Σ năm nhóm KOC,
 * từng đồng. Không có công thức lãi ở đây: lãi từng đơn đã tính sẵn ở `DonNguon.tien`.
 */
import type { DongKoc, DongNhom, DonNguon, NhomNguon, SoKoc, TongHopKoc, XepKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";

/** Thứ tự hiện bảng nhóm, cũng là thứ tự phân xử khi hai kênh của một KOC bằng số đơn. */
const THU_TU_NHOM: readonly NhomNguon[] = ["koc-video", "koc-live", "koc-gian-hang", "koc-link", "koc-khac", "khong-koc", "chua-ro"];
/** Ba nhóm ít gặp: chỉ hiện khi có đơn. Bốn nhóm còn lại luôn hiện, kể cả số 0. */
const NHOM_AN_KHI_RONG: ReadonlySet<NhomNguon> = new Set<NhomNguon>(["koc-link", "koc-khac", "chua-ro"]);

/** `coTien` xét trên TOÀN tập đơn: nhóm không có đơn cũng phải che, không hiện "lãi 0 đ" cho người thiếu quyền. */
function cong(ds: readonly DonNguon[], coTien: boolean): SoKoc {
  const tien = { lai: 0, phiSan: 0, giaVon: 0, matViHoan: 0, donChuaChotPhi: 0, donThieuGiaVon: 0 };
  const so = { don: ds.length, donHopLe: 0, doanhThu: 0, hoaHong: 0, hoan: 0, huy: 0, khongRo: 0 };
  for (const d of ds) {
    if (d.ketCuc === "hop-le") {
      so.donHopLe += 1;
      so.doanhThu += d.doanhThu;
      so.hoaHong += d.hoaHong;
    } else if (d.ketCuc === "hoan") {
      so.hoan += 1;
    } else {
      so.huy += 1;
      if (d.ketCuc === "khong-ro") so.khongRo += 1;
    }
    if (!d.tien) continue;
    tien.lai += d.tien.lai;
    tien.phiSan += d.tien.phiSan;
    tien.giaVon += d.tien.giaVon;
    tien.matViHoan += d.tien.matViHoan;
    if (d.tien.chuaChotPhi) tien.donChuaChotPhi += 1;
    if (d.tien.thieuGiaVon) tien.donThieuGiaVon += 1;
  }
  return { ...so, tien: coTien ? tien : null };
}

function gomTheo<K>(ds: readonly DonNguon[], khoa: (d: DonNguon) => K): Map<K, DonNguon[]> {
  const ra = new Map<K, DonNguon[]>();
  for (const d of ds) {
    const k = khoa(d);
    const co = ra.get(k);
    if (co) co.push(d);
    else ra.set(k, [d]);
  }
  return ra;
}

/** Đếm theo ĐƠN: một đơn có hai dòng cùng sản phẩm chỉ tính một lần. Hoà ⇒ tên nhỏ hơn. */
function mauHayHoan(ds: readonly DonNguon[]): string | null {
  const dem = new Map<string, number>();
  for (const d of ds) {
    if (d.ketCuc !== "hoan") continue;
    for (const ten of new Set(d.sanPham.map((s) => s.ten))) dem.set(ten, (dem.get(ten) ?? 0) + 1);
  }
  let nhat: string | null = null;
  for (const [ten, n] of dem) {
    const max = nhat === null ? 0 : dem.get(nhat)!;
    if (n > max || (n === max && nhat !== null && ten < nhat)) nhat = ten;
  }
  return nhat;
}

function kenhChinh(ds: readonly DonNguon[]): NhomNguon {
  const theoNhom = gomTheo(ds, (d) => d.nhom);
  const soDon = (n: NhomNguon) => theoNhom.get(n)?.length ?? 0;
  return THU_TU_NHOM.reduce((a, b) => (soDon(b) > soDon(a) ? b : a));
}

/** Nhiều đơn trước, rồi tên nhỏ hơn: thứ tự phân xử chung để trang và phân trang không nhảy dòng. */
function soDonRoiTen(a: DongKoc, b: DongKoc): number {
  return b.don - a.don || (a.koc < b.koc ? -1 : a.koc > b.koc ? 1 : 0);
}

export function tongHopKoc(ds: readonly DonNguon[]): TongHopKoc {
  const coTien = ds.every((d) => d.tien !== null);
  const theoNhom = gomTheo(ds, (d) => d.nhom);
  const nhom: DongNhom[] = THU_TU_NHOM.filter((n) => theoNhom.has(n) || !NHOM_AN_KHI_RONG.has(n)).map((n) => ({
    nhom: n,
    ...cong(theoNhom.get(n) ?? [], coTien),
  }));
  const koc: DongKoc[] = [];
  for (const [ten, don] of gomTheo(ds, (d) => d.koc)) {
    if (ten !== null) koc.push({ koc: ten, kenhChinh: kenhChinh(don), mauHayHoan: mauHayHoan(don), ...cong(don, coTien) });
  }
  return { tong: cong(ds, coTien), nhom, koc: koc.sort(soDonRoiTen), donNhieuKoc: ds.filter((d) => d.nhieuKoc).length };
}

/** Lọc theo tên rồi xếp giảm dần. Dòng bị che tiền mà xin xếp theo tiền thì xếp theo doanh thu. */
export function locVaXepKoc(ds: readonly DongKoc[], q: string, xep: XepKoc): DongKoc[] {
  const tim = q.trim().toLowerCase();
  const giaTri = (k: DongKoc): number => {
    if (xep === "so-don") return k.don;
    if (xep === "doanh-thu" || !k.tien) return k.doanhThu;
    return xep === "lai" ? k.tien.lai : k.tien.matViHoan;
  };
  return ds.filter((k) => k.koc.toLowerCase().includes(tim)).sort((a, b) => giaTri(b) - giaTri(a) || soDonRoiTen(a, b));
}
