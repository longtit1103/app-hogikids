/**
 * Sinh số bán từng ngày, từng mã, từng kênh cho bản xem thử trang Sản phẩm. Cùng thuật toán + cùng hạt giống
 * (mulberry32, 261218) + cùng THỨ TỰ gọi bộ sinh số ngẫu nhiên với bản mẫu đã duyệt ⇒ chạy lại luôn ra đúng một
 * bộ số, và số từng mã khớp bản mẫu (chỉ số ngày 0..59, 59 = hôm nay).
 *
 * Thứ tự gọi `rnd()` là hợp đồng: (1) trọng số mã nếu spec không ghi sẵn `w`, (2) mỗi ngày hoạt động một số nhân
 * 0,7–1,3, (3) mỗi kênh có trọng số > 0 một số làm tròn xác suất, (4) mỗi kênh một mức giảm giá. Đổi thứ tự hay bỏ
 * một lần gọi là mọi số phía sau lệch khỏi bản mẫu.
 */
import { HAT_GIONG, KENH_BAN, N_NGAY, NGUONG_MAC_DINH, SPEC_SAN_PHAM, TIEN_TO_DANH_MUC, TRAN_GIAM_GIA, type KenhBan, type SpecSanPham } from "./tham-so-san-pham-xem-thu";

/** Bộ sinh số ngẫu nhiên tất định (mulberry32). */
export function taoMulberry32(hat: number): () => number {
  let a = hat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type SoBanNgay = { soLuong: number; doanhThu: number };

export type MaXemThu = {
  sku: string;
  nhan: string;
  giaBan: number;
  ton: number;
  giaVon: number;
  nguong: number | null;
  /** Giá vốn bên Pancake (null = Pancake chưa khai). */
  giaVonPancake: number | null;
  /** Số bán theo kênh, mảng `N_NGAY` phần tử (chỉ số 0 = ngày xa nhất, `N_NGAY − 1` = hôm nay). */
  banTheoNgay: Record<KenhBan, SoBanNgay[]>;
};
export type SanPhamXemThu = { khoa: string; ten: string; danhMuc: string; ma: MaXemThu[] };

const ngayTheoKenhRong = (): Record<KenhBan, SoBanNgay[]> => ({ shopee: [], tiktok: [], direct: [] });

function sinhMa(spec: SpecSanPham, chiSoSp: number, rnd: () => number): MaXemThu[] {
  const soMa = spec.ma.length;
  const w = spec.w ?? spec.ma.map((_, i) => +(1.5 - 0.17 * (i % 6) + rnd() * 0.3).toFixed(2));
  const wTong = w.reduce((a, b) => a + b, 0) || 1;
  const tu = spec.tu ?? 0;
  const den = spec.den ?? N_NGAY - 1;
  const hsNay = spec.hsNay ?? 1;
  const hsTruoc = spec.hsTruoc ?? 1;
  const mas: MaXemThu[] = [];

  for (let i = 0; i < soMa; i++) {
    const gia = spec.giaMa ? spec.giaMa[i] : spec.gia;
    const von = spec.vonMa ? spec.vonMa[i] : Math.round((gia * spec.von) / 1000) * 1000;
    const pcDat = spec.vonPc ? spec.vonPc[i] : von > 0 ? von : null;
    const m: MaXemThu = {
      sku: `${TIEN_TO_DANH_MUC[spec.dm]}${String(chiSoSp + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`,
      nhan: spec.ma[i],
      giaBan: gia,
      ton: 0,
      giaVon: von,
      nguong: spec.nguong && spec.nguong[i] != null ? spec.nguong[i] : null,
      giaVonPancake: pcDat ?? null,
      banTheoNgay: ngayTheoKenhRong(),
    };
    for (let d = 0; d < N_NGAY; d++) {
      // Kỳ này = ngày 42..59 (1–18/12), cùng kỳ tháng trước = ngày 12..29; 11/11 và 12/12 có khuyến mãi.
      const heSo = d >= 42 ? hsNay : d >= 12 && d <= 29 ? hsTruoc : 1;
      const khuyenMai = d === 22 || d === 53 ? 1.6 : 1;
      const hoatDong = d >= tu && d <= den;
      const e = hoatDong ? spec.rate * (w[i] / wTong) * heSo * khuyenMai * (0.7 + rnd() * 0.6) : 0;
      KENH_BAN.forEach((k, ki) => {
        const kw = spec.kenh[ki];
        const q = kw > 0 && e > 0 ? Math.floor(e * kw + rnd()) : 0;
        const giam = rnd() * TRAN_GIAM_GIA[k];
        m.banTheoNgay[k].push({ soLuong: q, doanhThu: q ? Math.round((q * gia * (1 - giam)) / 1000) * 1000 : 0 });
      });
    }
    mas.push(m);
  }

  // Tồn: từ tốc độ bán 30 ngày gần nhất của từng mã (nếu spec không ghi sẵn).
  mas.forEach((m, i) => {
    let q30 = 0;
    for (const k of KENH_BAN) for (let d = 30; d < N_NGAY; d++) q30 += m.banTheoNgay[k][d].soLuong;
    const toc = q30 / 30;
    const ngMa = m.nguong == null ? NGUONG_MAC_DINH : m.nguong;
    if (spec.ton) m.ton = spec.ton[i];
    else if (spec.ngayHang === 0) m.ton = 0;
    else m.ton = Math.max(ngMa + 4, Math.round(toc * (spec.ngayHang ?? 0)));
    if (spec.tonGhi && spec.tonGhi[i] != null) m.ton = spec.tonGhi[i] as number;
  });
  return mas;
}

/** Toàn bộ sản phẩm xem thử (26 sản phẩm, khoá `sp01`…`sp26`). */
export function sinhSanPhamXemThu(): SanPhamXemThu[] {
  const rnd = taoMulberry32(HAT_GIONG);
  return SPEC_SAN_PHAM.map((s, idx) => ({
    khoa: `sp${String(idx + 1).padStart(2, "0")}`,
    ten: s.ten,
    danhMuc: s.dm,
    ma: sinhMa(s, idx, rnd),
  }));
}
