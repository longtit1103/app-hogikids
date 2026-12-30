/**
 * Xếp các mã cần nhập thêm thành nhóm để đọc và chép sang phiếu nhập: mỗi nhóm là một màu, trong nhóm xếp theo cỡ tăng
 * dần. Thuần, không đổi số: `canThem` lấy nguyên từ `goiYNhap`; `buTonAm` chỉ nói trong đó bao nhiêu cái là do tồn âm.
 *
 * Nhãn Pancake dạng "Đỏ / 140" hoặc "140 / Đỏ" tuỳ sản phẩm ⇒ phần có nhiều nhãn trông giống cỡ hơn (có số, S/M/L,
 * freesize) là cỡ, gom theo phần kia; không phân biệt được thì gom theo phần có ÍT giá trị khác nhau hơn. Xét trên MỌI mã
 * của sản phẩm, không chỉ mã đang thiếu, để cách gom không đổi theo tồn kho từng hôm. Có mã không tách được hai phần thì
 * không gom, giữ nguyên nhãn.
 */
import type { MaChiTietChung } from "@/lib/san-pham/kieu-du-lieu-san-pham";

type MaGoiY = Pick<MaChiTietChung, "variantId" | "nhan" | "ton" | "tocDo" | "canThem">;
export type DongGoiYNhap = { variantId: string; nhan: string; ban30: number; ton: number; canThem: number; buTonAm: number };
/** `ten` = `null` khi không gom được. */
export type NhomGoiYNhap = { ten: string | null; tong: number; buTonAm: number; dong: DongGoiYNhap[] };

const NGAN = " / ";
const soSanhNhan = (a: string, b: string) => a.localeCompare(b, "vi", { numeric: true });

/**
 * Khoá xếp cỡ: [freesize, người mặc (con · mẹ · bố), thang (tháng · tuổi · số · chữ), số đầu, số cuối]; `null` = không
 * nhận ra. Phần trong ngoặc ("90 (8-11kg)") không tính. "M" đứng một mình là cỡ M, có số đi trước ("6M") là tháng.
 */
function khoaCo(doan: string): number[] | null {
  let s = doan.normalize("NFC").toLowerCase().replace(/\([^)]*\)/g, "").trim().replace(/\.+$/, "").replace(/[–—]/g, "-");
  const nguoi = /^mẹ\s+/.test(s) ? 1 : /^(bố|ba)\s+/.test(s) ? 2 : 0;
  s = s.replace(/^(mẹ|bố|ba)\s+/, "").replace(/^(size|cỡ)\s*/, "");
  if (/^free\s*size$/.test(s)) return [1, nguoi, 0, 0, 0];

  const so = (thang: number, m: RegExpExecArray) => [0, nguoi, thang, Number(m[1]), Number(m[2] ?? m[1])];
  const thangTuoi = /^(\d+)\s*(?:m|th|tháng)?\s*(?:-\s*(\d+)\s*)?(?:m|th|tháng(?:\s*tuổi)?)$/.exec(s);
  if (thangTuoi) return so(0, thangTuoi);
  const tuoi = /^(\d+)\s*(?:t|y|tuổi)?\s*(?:-\s*(\d+)\s*)?(?:t|y|tuổi)$/.exec(s);
  if (tuoi) return so(1, tuoi);
  const soTron = /^(\d+)\s*(?:-\s*(\d+)\s*)?(?:cm)?$/.exec(s);
  if (soTron) return so(2, soTron);

  if (s === "m") return [0, nguoi, 3, 0, 0];
  const chu = /^(?:(\d)x|(x*))([sl])$/.exec(s);
  if (!chu) return null;
  const soX = chu[1] ? Number(chu[1]) : chu[2].length;
  const bac = chu[3] === "l" ? 1 + soX : -1 - soX;
  return [0, nguoi, 3, bac, bac];
}

/** Đoạn nhận ra là cỡ đứng trước đoạn không nhận ra; hai đoạn cùng không nhận ra thì so như chữ thường. */
function soSanhDoan(a: string, b: string): number {
  const x = khoaCo(a);
  const y = khoaCo(b);
  if (x === null || y === null) return x ? -1 : y ? 1 : soSanhNhan(a, b);
  const i = x.findIndex((v, j) => v !== y[j]);
  return i < 0 ? soSanhNhan(a, b) : x[i] - y[i];
}

/** So từng đoạn của nhãn ("Đỏ / M", "90 / Dài tay") để thứ tự vẫn nhất quán khi trộn nhiều dạng. */
export function soSanhCo(a: string, b: string): number {
  const x = a.split(NGAN);
  const y = b.split(NGAN);
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const c = soSanhDoan(x[i], y[i]);
    if (c !== 0) return c;
  }
  return x.length - y.length;
}

const giongCo = (s: string) => /\d|free\s*size/i.test(s) || khoaCo(s) !== null;

export function nhomGoiYNhap(ma: readonly MaGoiY[]): NhomGoiYNhap[] {
  const phan = ma.map((m): [string, string] | null => {
    const i = m.nhan.indexOf(NGAN);
    return i < 0 ? null : [m.nhan.slice(0, i).trim(), m.nhan.slice(i + NGAN.length).trim()];
  });
  const gomDuoc = phan.every((p) => p !== null && p[0] !== "" && p[1] !== "");
  const soKhac = (viTri: 0 | 1) => new Set(phan.map((p) => p?.[viTri])).size;
  const soGiongCo = (viTri: 0 | 1) => phan.filter((p) => p && giongCo(p[viTri])).length;
  const lechCo = soGiongCo(1) - soGiongCo(0);
  const viTriNhom = lechCo > 0 || (lechCo === 0 && soKhac(0) <= soKhac(1)) ? 0 : 1;

  const nhom = new Map<string | null, NhomGoiYNhap>();
  ma.forEach((m, i) => {
    if (m.canThem <= 0) return;
    const p = gomDuoc ? phan[i] : null;
    const ten = p ? p[viTriNhom] : null;
    const n = nhom.get(ten) ?? { ten, tong: 0, buTonAm: 0, dong: [] };
    const buTonAm = Math.max(0, -m.ton);
    n.tong += m.canThem;
    n.buTonAm += buTonAm;
    n.dong.push({ variantId: m.variantId, nhan: p ? p[1 - viTriNhom] : m.nhan, ban30: Math.round(m.tocDo * 30), ton: m.ton, canThem: m.canThem, buTonAm });
    nhom.set(ten, n);
  });
  for (const n of nhom.values()) n.dong.sort((a, b) => soSanhCo(a.nhan, b.nhan));
  return [...nhom.values()].sort((a, b) => b.tong - a.tong || soSanhNhan(a.ten ?? "", b.ten ?? ""));
}
