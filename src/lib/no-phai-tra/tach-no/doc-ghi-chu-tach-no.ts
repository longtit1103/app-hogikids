import { chuanHoaTen, TEN_NOI_TOI_DA, type NhaCungCapGon } from "./ten-nha-cung-cap";

/**
 * Đọc ghi chú phiếu Pancake thành các dòng "nợ ai, bao nhiêu" để ĐIỀN SẴN form Ghi nợ — chỉ là gợi ý, người dùng xem rồi
 * mới bấm ghi. Mẫu: `Vải An Bình 14.000.000 | Phụ liệu 2.000.000 | May Thảo 12.000.000` (dấu `|` không bắt buộc).
 *
 * Số chỉ nhận khi KHÔNG mơ hồ: `14.000.000`, `14000000`, `14tr`, `1,5tr`, `14.000k`. `32640` (nghìn hay đồng?) hay
 * `9.840.00` (gõ thiếu số) ⇒ để 0 cho người điền: đoán sai đơn vị là sai nghìn lần.
 */
export type GoiYDongTach = {
  /** Khớp đúng một nơi đã có; `null` ⇒ nơi mới tên `ten`. */
  nhaCungCapId: string | null;
  ten: string;
  moTa: string;
  /** 0 = có tên mà không đọc chắc được số tiền. */
  soTien: number;
};

const KHOAN = /([^\d|\n]+)(\d[\d.,]*)\s*(tr(?:iệu)?|k)?(?=$|[^\p{L}\d])/giu;
/** Không đơn vị mà nhỏ hơn mức này ⇒ gần như chắc đang viết tắt nghìn đồng — không đoán. */
const TOI_THIEU_KHONG_DON_VI = 100_000;

function docSo(chu: string, donVi: string | undefined): number {
  const s = chu.replace(/[.,]+$/, "");
  const nhom = /^\d{1,3}([.,]\d{3})+$/.test(s) ? Number(s.replace(/[.,]/g, "")) : /^\d+$/.test(s) ? Number(s) : null;
  const dv = donVi?.toLowerCase();
  let ra: number;
  if (dv === undefined) ra = nhom !== null && nhom >= TOI_THIEU_KHONG_DON_VI ? nhom : 0;
  else if (dv === "k") ra = nhom === null ? 0 : nhom * 1_000;
  else ra = /^\d+([.,]\d{1,2})?$/.test(s) ? Math.round(Number(s.replace(",", ".")) * 1_000_000) : 0;
  return ra <= 2_000_000_000 ? ra : 0;
}

/** Chữ đầu nói LOẠI hàng, phần sau là tên nơi: "Vải An Bình" ⇒ An Bình (Vải). */
const LOAI: readonly [RegExp, string][] = [
  [/^vải\s+/iu, "Vải"],
  [/^(?:may|gia công)\s+/iu, "Gia công"],
  [/^phụ liệu\s+/iu, "Phụ liệu"],
];

function tachLoai(nhan: string): { ten: string; moTa: string } {
  for (const [mau, moTa] of LOAI) {
    const ten = nhan.replace(mau, "");
    if (ten !== nhan && ten !== "") return { ten, moTa };
  }
  return { ten: nhan, moTa: "" };
}

function khopNoi(nhan: string, noi: readonly NhaCungCapGon[]): NhaCungCapGon | null {
  const trong = ` ${chuanHoaTen(nhan).replace(/[^\p{L}\d]+/gu, " ")} `;
  const hop = noi
    .map((n) => ({ n, chuan: chuanHoaTen(n.ten) }))
    .filter((x) => x.chuan !== "" && trong.includes(` ${x.chuan} `))
    .sort((a, b) => b.chuan.length - a.chuan.length);
  if (hop.length === 0) return null;
  // "An Bình" thắng "Linh"; hai tên rời nhau cùng khớp ⇒ mơ hồ, không chọn hộ.
  return hop.every((x) => ` ${hop[0].chuan} `.includes(` ${x.chuan} `)) ? hop[0].n : null;
}

export function docGhiChuTachNo(ghiChu: string | null, noi: readonly NhaCungCapGon[]): GoiYDongTach[] {
  if (ghiChu === null) return [];
  const ra: GoiYDongTach[] = [];
  for (const m of ghiChu.normalize("NFC").matchAll(KHOAN)) {
    const nhan = m[1].replace(/^[^\p{L}]+|[^\p{L})]+$/gu, "").replace(/\s+/g, " ");
    if (nhan === "") continue;
    const soTien = docSo(m[2], m[3]);
    const co = khopNoi(nhan, noi);
    // Cùng một nơi viết hai khoản ("Vải An Bình … Khuy An Bình …") ⇒ cộng vào một dòng.
    const cu = co === null ? undefined : ra.find((d) => d.nhaCungCapId === co.id);
    if (cu) {
      cu.soTien = cu.soTien === 0 || soTien === 0 ? 0 : cu.soTien + soTien;
      continue;
    }
    if (co !== null) ra.push({ nhaCungCapId: co.id, ten: co.ten, moTa: co.moTa, soTien });
    else {
      const { ten, moTa } = tachLoai(nhan);
      ra.push({ nhaCungCapId: null, ten: ten.slice(0, TEN_NOI_TOI_DA).trim(), moTa, soTien });
    }
  }
  return ra;
}
