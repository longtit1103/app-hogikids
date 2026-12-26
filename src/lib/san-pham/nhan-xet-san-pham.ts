/**
 * Nhận xét tự động (1–3 câu) trên đầu trang Sản phẩm. Hàm THUẦN, hai vai:
 *  - đầy đủ: câu bán hàng + câu vốn tồn đọng + câu tập trung lãi;
 *  - che (thiếu quyền giá vốn): chỉ loại `ban`/`kho`, KHÔNG câu nào nhắc lãi/vốn/giá vốn.
 *
 * Số BÁN (doanh thu, lãi, số cái) theo kênh đang chọn; số KHO (tồn, tồn đọng, còn bán được) luôn mọi kênh — câu loại
 * `kho` được giao diện gắn chữ nhỏ "mọi kênh" khi đang lọc một kênh.
 */
import { formatVnd } from "@/lib/format";
import {
  TAT_CA_KENH,
  type BoViec,
  type BoViecCheTruong,
  type KenhLoc,
  type NhanXet,
  type NhanXetDayDu,
  type SanPhamDauVao,
  type SanPhamDayDu,
} from "@/lib/san-pham/kieu-du-lieu-san-pham";
import {
  conBanDuoc,
  giaTriTonSanPham,
  tinhChiSoBan,
  tinhChiSoSanPham,
  tonSanPham,
  type ChiMucBan,
} from "@/lib/san-pham/tinh-chi-so-san-pham";
import { tongBanKy, tongQuanKy } from "@/lib/san-pham/tong-quan-san-pham";
import type { NhanTheoSanPham } from "@/lib/san-pham/viec-can-lam-san-pham";

/** Id kênh bán trực tiếp ở bảng `Channel` — nhận xét nói "ở kênh bán trực tiếp" cho kênh này. */
export const ID_KENH_BAN_TRUC_TIEP = "direct";

/** Tỉ lệ (0,115) → "11,5%"; `null` → "—". Luôn một chữ số thập phân, dấu phẩy. */
export function phanTramTiLe(f: number | null): string {
  if (f == null) return "—";
  const p = f * 100;
  return `${p < 0 ? "−" : ""}${Math.abs(p).toFixed(1).replace(".", ",")}%`;
}

type DauVaoChung = {
  chiMuc: ChiMucBan;
  /** `TAT_CA_KENH` hoặc `Channel.id`. */
  kenh: string;
  kenhLoc: readonly KenhLoc[];
  nhan: NhanTheoSanPham;
};

const tenKenh = (kenhLoc: readonly KenhLoc[], id: string): string => kenhLoc.find((k) => k.id === id)?.ten ?? id;

function oKenh(kenh: string, kenhLoc: readonly KenhLoc[]): string {
  if (kenh === TAT_CA_KENH) return "";
  return kenh === ID_KENH_BAN_TRUC_TIEP ? " ở kênh bán trực tiếp" : ` ở ${tenKenh(kenhLoc, kenh)}`;
}

/** Câu 1: sản phẩm đầu bảng doanh thu — cảnh báo nếu nó (trong top 5) sắp/đã hết hàng. Chỉ dùng số bán, không giá vốn. */
function cauBanHang(sanPham: readonly SanPhamDauVao[], d: DauVaoChung): NhanXet | null {
  const ds = sanPham.map((s) => ({ s, doanhThu: tinhChiSoBan(s, d.chiMuc, d.kenh, "nay").doanhThu }));
  if (ds.length === 0) return null;
  const tongDoanhThu = ds.reduce((a, x) => a + x.doanhThu, 0);
  const tiLe = (x: number) => phanTramTiLe(tongDoanhThu > 0 ? x / tongDoanhThu : null);
  const xep = ds.slice().sort((a, b) => b.doanhThu - a.doanhThu);
  const o = oKenh(d.kenh, d.kenhLoc);
  const canhBao = xep.slice(0, 5).find((x) => x.doanhThu > 0 && (d.nhan.get(x.s.id)?.includes("het-hang") || d.nhan.get(x.s.id)?.includes("sap-het")));
  if (canhBao) {
    const hang = xep.indexOf(canhBao) + 1;
    const het = tonSanPham(canhBao.s) <= 0;
    const con = conBanDuoc(canhBao.s, d.chiMuc);
    return {
      loai: "ban",
      mucDo: "canh-bao",
      chu: `«${canhBao.s.ten}» đứng thứ ${hang} về doanh thu${o} (${tiLe(canhBao.doanhThu)} kỳ này) mà ${het ? "đã hết hàng" : `chỉ còn bán được khoảng ${con}\u00A0ngày`}.`,
      locLienQuan: { tinhTrang: "sap-het" },
    };
  }
  if (tongDoanhThu <= 0) {
    return { loai: "ban", mucDo: "thong-tin", chu: `Chưa có doanh thu nào${o} trong kỳ này.`, locLienQuan: { xep: "doanhThu" } };
  }
  const dau = xep[0];
  // Xem kỳ cũ: sản phẩm dẫn đầu có thể không bán cái nào trong 30 ngày gần nhất ⇒ không có "còn bán được" để nói.
  const con = conBanDuoc(dau.s, d.chiMuc);
  const veKho = con === null ? "nhưng 30\u00A0ngày gần nhất chưa bán được cái nào" : `và còn hàng đủ bán khoảng ${con}\u00A0ngày`;
  return {
    loai: "ban",
    mucDo: "tot",
    chu: `«${dau.s.ten}» dẫn đầu doanh thu${o}, chiếm ${tiLe(dau.doanhThu)} kỳ này ${veKho}.`,
    locLienQuan: { xep: "doanhThu" },
  };
}

/** Kênh chiếm nhiều số cái nhất (hoà ⇒ kênh đứng trước); khi đang lọc một kênh thì chính kênh đó. */
function kenhNoiBat(sanPham: readonly SanPhamDauVao[], d: DauVaoChung): { id: string; ten: string; q: number } {
  const soCai = (id: string) => sanPham.reduce((a, s) => a + tinhChiSoBan(s, d.chiMuc, id, "nay").soLuong, 0);
  if (d.kenh !== TAT_CA_KENH) return { id: d.kenh, ten: tenKenh(d.kenhLoc, d.kenh), q: soCai(d.kenh) };
  let tot = { id: "", ten: "", q: -1 };
  for (const k of d.kenhLoc) {
    const q = soCai(k.id);
    if (q > tot.q) tot = { id: k.id, ten: k.ten, q };
  }
  return tot;
}

/** Nhận xét đầy đủ (có lãi và vốn). Danh sách rỗng ⇒ không có câu nào. */
export function tinhNhanXetDayDu(sanPham: readonly SanPhamDayDu[], d: DauVaoChung & { viec: BoViec }): NhanXetDayDu[] {
  const cau1 = cauBanHang(sanPham, d);
  if (!cau1) return [];
  const ra: NhanXetDayDu[] = [{ ...cau1, nhayCam: false }];
  const giaTriTon = sanPham.reduce((a, s) => a + giaTriTonSanPham(s), 0);
  const ti = giaTriTon > 0 ? d.viec.tonDong.vonNam / giaTriTon : 0;
  ra.push({
    loai: "kho",
    mucDo: ti >= 0.1 ? "canh-bao" : "thong-tin",
    chu: `${phanTramTiLe(ti)} giá trị tồn (${formatVnd(d.viec.tonDong.vonNam)}) đang nằm ở ${d.viec.tonDong.soLuong} sản phẩm tồn đọng.`,
    locLienQuan: { viec: "tonDong" },
    nhayCam: true,
  });
  const tong = tongQuanKy(sanPham, d.chiMuc, d.kenh, "nay");
  if (tong.lai <= 0) return ra;
  const lai = sanPham.map((s) => tinhChiSoSanPham(s, d.chiMuc, d.kenh, "nay").lai).sort((a, b) => b - a);
  const top3 = lai.slice(0, 3).reduce((a, b) => a + b, 0);
  ra.push({
    loai: "ban",
    mucDo: "thong-tin",
    chu: `3 sản phẩm đứng đầu chiếm ${phanTramTiLe(tong.lai > 0 ? top3 / tong.lai : null)} lãi trước phí sàn và voucher${oKenh(d.kenh, d.kenhLoc)} kỳ này${tong.laiChuaDu ? " (số này chưa đủ giá vốn)" : ""}.`,
    locLienQuan: { xep: "lai" },
    nhayCam: true,
  });
  return ra;
}

/** Nhận xét bản che: không câu nào nhắc lãi/vốn/giá vốn. */
export function tinhNhanXetChe(sanPham: readonly SanPhamDauVao[], d: DauVaoChung & { viec: BoViecCheTruong }): NhanXet[] {
  const cau1 = cauBanHang(sanPham, d);
  if (!cau1) return [];
  const soTonDong = d.viec.tonDong.soLuong;
  const ra: NhanXet[] = [cau1];
  ra.push({
    loai: "kho",
    mucDo: soTonDong ? "canh-bao" : "thong-tin",
    chu: soTonDong ? `${soTonDong} sản phẩm đang tồn đọng: còn hàng mà 60\u00A0ngày qua không bán được cái nào.` : "Không có sản phẩm nào tồn đọng.",
    locLienQuan: { viec: "tonDong" },
  });
  const tongCai = tongBanKy(sanPham, d.chiMuc, TAT_CA_KENH, "nay").daBan;
  const k = kenhNoiBat(sanPham, d);
  if (tongCai <= 0 || k.q <= 0) return ra;
  ra.push({
    loai: "ban",
    mucDo: "thong-tin",
    chu: `${k.ten} chiếm ${phanTramTiLe(tongCai > 0 ? k.q / tongCai : null)} số cái bán của cả shop kỳ này.`,
    locLienQuan: { kenh: k.id },
  });
  return ra;
}
