/**
 * LÕI THUẦN chia nợ nhập hàng theo từng nơi — không DB, không React; client xem trước và server ghi dùng CÙNG hàm.
 *
 * Nguyên tắc: phần theo nơi chỉ CHIA số còn nợ của phiếu. `Σ còn nợ mọi nơi + Σ chưa tách = Σ còn nợ mọi phiếu` đúng
 * theo cách dựng (`chuaTach` là HIỆU). Chia nợ không ghi dòng tiền nào nên quỹ, Lãi/Lỗ không đổi; tổng còn nợ đọc bằng
 * `tongConNoPhieu`.
 */
import { formatVnd } from "@/lib/format";

export type DongTach = {
  nhaCungCapId: string;
  /** Phần nghĩa vụ giao cho nơi này trong phiếu. */
  soTien: number;
  /** Σ SUPPLIER_PAY / SUPPLIER_REFUND gắn đúng (phiếu, nơi). */
  daTra: number;
  daHoan: number;
  /** Âm = đã trả dư (hoặc phiếu huỷ, cần thu hồi). */
  conNo: number;
};

/** Phần của một phiếu mà lõi này cần — `PhieuConNo` thoả sẵn. */
export type PhieuDeChia = {
  id: string;
  maPhieu: string;
  ngayPhieu: Date;
  daHuy: boolean;
  /** Còn nợ cả phiếu (`conNoPhieu`). */
  conNo: number;
  dong: readonly DongTach[];
  /** `conNo` phiếu − Σ `conNo` các dòng. */
  chuaTach: number;
};

/** Còn nợ của một nơi trong một phiếu — cùng khuôn `conNoPhieu`: phiếu huỷ ⇒ hết nghĩa vụ, tiền đã trả thành âm. */
export function conNoDong(p: { soTien: number; daHuy: boolean; daTra: number; daHoan: number }): number {
  return (p.daHuy ? 0 : p.soTien) - p.daTra + p.daHoan;
}

export function phanChuaTach(conNoPhieu: number, dong: readonly Pick<DongTach, "conNo">[]): number {
  return conNoPhieu - dong.reduce((s, d) => s + d.conNo, 0);
}

const tongPhanChia = (p: Pick<PhieuDeChia, "dong">) => p.dong.reduce((s, d) => s + d.soTien, 0);

/** Số phải chia hết khi sửa phần chia của một phiếu (= Σ phần đang chia + phần chưa tách). Phiếu huỷ, phiếu trả quá tổng ⇒ 0. */
export function soCanChia(p: Pick<PhieuDeChia, "daHuy" | "dong" | "chuaTach">): number {
  return p.daHuy ? 0 : Math.max(0, tongPhanChia(p) + p.chuaTach);
}

/** Phần chia vượt số phải chia của phiếu (0 = không thừa). */
function chiaThua(p: PhieuDeChia): number {
  return p.daHuy ? 0 : Math.max(0, tongPhanChia(p) - soCanChia(p));
}

/** Phần còn giao được cho một nơi: phiếu huỷ hoặc phần âm (trả thừa cũ) không giao cho ai. */
function giaoDuoc(p: PhieuDeChia): number {
  return p.daHuy ? 0 : Math.max(0, p.chuaTach);
}

export function tongChuaTach(phieu: readonly PhieuDeChia[]): number {
  return phieu.reduce((s, p) => s + p.chuaTach, 0);
}

export function tongGiaoDuoc(phieu: readonly PhieuDeChia[]): number {
  return phieu.reduce((s, p) => s + giaoDuoc(p), 0);
}

/**
 * Phần âm chưa ghi tên nơi nào: phiếu huỷ đã trả tiền, hoặc phiếu trả quá tổng. Không phải nợ nên không gộp vào "Nợ cũ chưa
 * rõ của ai"; phần âm do chia thừa thì tách ra (`phieuChiaThua`).
 */
export function phanAmChuaTen(phieu: readonly PhieuDeChia[]): number {
  return phieu.reduce((s, p) => s + Math.max(0, -p.chuaTach - chiaThua(p)), 0);
}

/**
 * Phiếu chưa huỷ mà các phần đã chia cộng lại lớn hơn số thật của phiếu (tổng phiếu giảm, đã-trả-trước tăng, khôi phục dòng
 * trả không ghi tên). Trả theo phần chia đó là trả quá ⇒ phải sửa phần chia trước. `noiId` ⇒ chỉ phiếu có phần của nơi đó.
 */
export function phieuChiaThua<P extends PhieuDeChia>(phieu: readonly P[], noiId?: string): (P & { thua: number })[] {
  return phieu
    .map((p) => ({ ...p, thua: chiaThua(p) }))
    .filter((p) => p.thua > 0 && (noiId === undefined || p.dong.some((d) => d.nhaCungCapId === noiId && d.soTien > 0)));
}

export function cauChiaThua(p: { maPhieu: string; thua: number }): string {
  return `Phiếu ${p.maPhieu} đang chia thừa ${formatVnd(p.thua)}, sửa phần chia trước khi trả`;
}

export function conNoCuaNoi(phieu: readonly PhieuDeChia[], nhaCungCapId: string): number {
  let s = 0;
  for (const p of phieu) for (const d of p.dong) if (d.nhaCungCapId === nhaCungCapId) s += d.conNo;
  return s;
}

const phanConNo = (p: Pick<PhieuDeChia, "dong">) => p.dong.reduce((s, d) => s + Math.max(0, d.conNo), 0);

/**
 * TỔNG CÒN NỢ NHÀ CUNG CẤP — nguồn duy nhất cho mọi chỗ hiện hay trừ tổng nợ phiếu nhập.
 *
 * = Σ nợ ròng (> 0) của từng nơi trên MỌI phiếu + phần chưa rõ của ai − phần chia thừa; tức các dòng "Đang nợ ai" cộng "Nợ cũ
 * chưa rõ của ai". Trả dư cho một nơi chỉ bù vào nợ của chính nơi đó, không bù cho nơi khác. Phần chia thừa trừ tối đa bằng số
 * các nơi còn được ghi nợ trong chính phiếu ấy: phiếu trả quá tổng bằng tiền không ghi tên không làm giảm nợ phiếu khác. Chưa
 * phiếu nào chia, hoặc không nơi nào trả dư ⇒ đúng bằng Σ phần dương của còn nợ từng phiếu.
 */
export function tongConNoPhieu(phieu: readonly Pick<PhieuDeChia, "daHuy" | "conNo" | "dong" | "chuaTach">[]): number {
  const rong = new Map<string, number>();
  let tong = 0;
  for (const p of phieu) {
    for (const d of p.dong) rong.set(d.nhaCungCapId, (rong.get(d.nhaCungCapId) ?? 0) + d.conNo);
    if (p.dong.length === 0) tong += Math.max(0, p.conNo);
    else if (!p.daHuy) tong += Math.max(p.chuaTach, -phanConNo(p));
  }
  for (const no of rong.values()) tong += Math.max(0, no);
  return Math.max(0, tong);
}

/** Phiếu còn khoản để trả: còn phần chưa rõ của ai, hoặc còn nợ một nơi mà nợ ròng của nơi đó cũng còn. */
export function phieuConPhaiTra<P extends PhieuDeChia>(phieu: readonly P[]): P[] {
  return phieu.filter(
    (p) => !p.daHuy && (p.chuaTach > 0 || p.dong.some((d) => d.conNo > 0 && conNoCuaNoi(phieu, d.nhaCungCapId) > 0)),
  );
}

/** Có gì để bấm "Trả tiền" không: nơi nào nợ ròng > 0, hoặc còn nợ cũ chưa rõ của ai. */
export function coNoDeTra(phieu: readonly PhieuDeChia[]): boolean {
  return phieuConPhaiTra(phieu).length > 0;
}

/** Phiếu đã xong: hết phần chưa rõ, và nơi nào còn số khác 0 trong phiếu thì nợ ròng của nơi đó đã về 0. */
export function phieuDaXong(p: PhieuDeChia, tatCa: readonly PhieuDeChia[]): boolean {
  return p.chuaTach === 0 && p.dong.every((d) => d.conNo === 0 || conNoCuaNoi(tatCa, d.nhaCungCapId) === 0);
}

/** Thêm phần cho một nơi trong một phiếu (server: upsert cộng dồn `PhieuNhapNoDong.soTien`). */
export type ThemPhan = { phieuNhapId: string; nhaCungCapId: string; soTien: number };

/** Lấy `can` đồng từ phần chưa tách, phiếu CŨ trước. `daLay` = số đã lấy của lượt này theo phiếu (sửa tại chỗ). */
function layTuChuaTach(
  phieu: readonly PhieuDeChia[],
  nhaCungCapId: string,
  can: number,
  daLay: Map<string, number>,
): ThemPhan[] {
  const ra: ThemPhan[] = [];
  let con = can;
  for (const p of phieu) {
    if (con <= 0) break;
    const lay = Math.min(con, giaoDuoc(p) - (daLay.get(p.id) ?? 0));
    if (lay <= 0) continue;
    ra.push({ phieuNhapId: p.id, nhaCungCapId, soTien: lay });
    daLay.set(p.id, (daLay.get(p.id) ?? 0) + lay);
    con -= lay;
  }
  return ra;
}

/** Tiền đã trả (gồm "đã trả trước") trừ đã hoàn của phiếu mà KHÔNG ghi tên nơi nào. */
export function traChuaGhiTen(p: {
  daTraTruoc: number;
  daTra: number;
  daHoan: number;
  dong: readonly Pick<DongTach, "daTra" | "daHoan">[];
}): number {
  return p.daTraTruoc + p.daTra - p.daHoan - p.dong.reduce((s, d) => s + d.daTra - d.daHoan, 0);
}

/**
 * Số tối đa một dòng tiền KHÔNG ghi tên nơi được mang vào phiếu đã chia — form và server dùng chung. Trả: không quá phần
 * chưa rõ của ai; hoàn: không quá số đã trả mà chưa ghi tên. Vượt là tiền mồ côi: nợ phiếu đổi mà không nơi nào đổi theo.
 * `dongCu` = dòng đang sửa, khi nó vốn không ghi tên và ở cùng phiếu: gỡ phần nó đã góp ra khỏi số liệu rồi mới tính (dòng
 * hoàn tự làm phần chưa rõ phồng lên), nhưng giữ nguyên loại thì luôn được giữ tới đúng số cũ.
 */
export function tranKhongGhiTen(
  kind: "SUPPLIER_PAY" | "SUPPLIER_REFUND",
  p: { chuaTach: number; traChuaTen: number },
  dongCu: { kind: string; amount: number } | null,
): number {
  const gop = dongCu?.kind === "SUPPLIER_PAY" ? dongCu.amount : dongCu?.kind === "SUPPLIER_REFUND" ? -dongCu.amount : 0;
  const con = kind === "SUPPLIER_PAY" ? p.chuaTach + gop : p.traChuaTen - gop;
  return Math.max(0, con, dongCu?.kind === kind ? dongCu.amount : 0);
}

export type PhanBoTra = {
  /** Mỗi phần tử = một dòng `SUPPLIER_PAY`. Σ = số tiền trả. */
  tra: { phieuNhapId: string; maPhieu: string; soTien: number; het: boolean }[];
  /** Phần nợ cũ chưa rõ của ai được giao cho nơi này vì vừa trả cho họ (trước khi ghi `tra`). */
  themPhan: ThemPhan[];
  /** Số ròng nơi đó đang trả dư SAU lượt này (0 = còn nợ hoặc vừa hết) — bù vào nợ sau của chính nơi đó. */
  traDu: number;
};

/** Còn nợ RÒNG của nơi sau lượt trả (âm = trả dư) — màn hình xem trước và server cùng dùng. */
export function conNoSauTra(dangNo: number, phanBo: Pick<PhanBoTra, "themPhan">, tong: number): number {
  return dangNo + phanBo.themPhan.reduce((s, t) => s + t.soTien, 0) - tong;
}

/**
 * Phân bổ MỘT lượt trả cho MỘT nơi, phiếu cũ trước (`phieu` đã sắp cũ → mới).
 *
 * Trả nhiều hơn số app đang ghi cho nơi đó mà còn nợ cũ chưa rõ của ai ⇒ phần vượt chính là nợ cũ của họ: giao thêm
 * phần đó cho nơi này rồi mới trừ. Hết nợ cũ mà vẫn dư ⇒ "trả dư", gắn vào phiếu mới nhất của
 * nơi. `null` = không có phiếu nào để gắn tiền.
 */
export function phanBoTraTien(phieu: readonly PhieuDeChia[], nhaCungCapId: string, tong: number): PhanBoTra | null {
  if (tong <= 0) return null;
  const dangNo = conNoCuaNoi(phieu, nhaCungCapId);
  const themPhan = layTuChuaTach(phieu, nhaCungCapId, tong - dangNo, new Map());
  const them = new Map(themPhan.map((t) => [t.phieuNhapId, t.soTien]));

  const tra: PhanBoTra["tra"] = [];
  let con = tong;
  let cuoi: PhieuDeChia | null = null;
  for (const p of phieu) {
    if (p.daHuy) continue;
    const dong = p.dong.find((d) => d.nhaCungCapId === nhaCungCapId);
    if (dong === undefined && !them.has(p.id)) continue;
    cuoi = p;
    const no = (dong?.conNo ?? 0) + (them.get(p.id) ?? 0);
    if (no <= 0 || con <= 0) continue;
    const soTien = Math.min(no, con);
    tra.push({ phieuNhapId: p.id, maPhieu: p.maPhieu, soTien, het: soTien === no });
    con -= soTien;
  }
  if (cuoi === null) return null;
  if (con > 0) {
    const co = tra.find((t) => t.phieuNhapId === cuoi.id);
    if (co) co.soTien += con;
    else tra.push({ phieuNhapId: cuoi.id, maPhieu: cuoi.maPhieu, soTien: con, het: true });
  }
  return { tra, themPhan, traDu: Math.max(0, -conNoSauTra(dangNo, { themPhan }, tong)) };
}

export type KetQuaNoCu =
  | { ok: true; themPhan: ThemPhan[]; conLai: number }
  | { ok: false; loai: "THAP_HON"; nhaCungCapId: string; dangGhi: number }
  | { ok: false; loai: "VUOT"; vuot: number };

/**
 * "Nhập nợ cũ": `conNo` = TỔNG nơi đó nói mình còn nợ hôm nay. Phần chênh so với số app đang ghi được rải vào phần chưa
 * tách, phiếu cũ trước. Khai thấp hơn số đang ghi, hoặc tổng chênh vượt nợ cũ ⇒ từ chối: app đang sai/thiếu phiếu, phải
 * tìm nguyên nhân chứ không tự chỉnh.
 */
export function raiNoCu(
  phieu: readonly PhieuDeChia[],
  muc: readonly { nhaCungCapId: string; conNo: number }[],
): KetQuaNoCu {
  const can = muc.map((m) => ({ ...m, them: m.conNo - conNoCuaNoi(phieu, m.nhaCungCapId) }));
  const thap = can.find((m) => m.them < 0);
  if (thap) return { ok: false, loai: "THAP_HON", nhaCungCapId: thap.nhaCungCapId, dangGhi: thap.conNo - thap.them };
  const tong = can.reduce((s, m) => s + m.them, 0);
  const co = tongGiaoDuoc(phieu);
  if (tong > co) return { ok: false, loai: "VUOT", vuot: tong - co };
  const daLay = new Map<string, number>();
  return {
    ok: true,
    themPhan: can.flatMap((m) => layTuChuaTach(phieu, m.nhaCungCapId, m.them, daLay)),
    conLai: co - tong,
  };
}

/** Lệch do chia tổng tiền cho số lượng rồi làm tròn giá — app tự dồn vào phần lớn nhất. */
export const NGUONG_LAM_TRON = 50_000;

export type KiemChia = { kieu: "KHOP" | "LAM_TRON" | "LECH"; /** > 0 = còn thiếu so với phiếu. */ lech: number };

export function kiemChiaPhieu(canChia: number, soTien: readonly number[]): KiemChia {
  const lech = canChia - soTien.reduce((s, v) => s + v, 0);
  if (lech === 0) return { kieu: "KHOP", lech };
  return { kieu: Math.abs(lech) <= NGUONG_LAM_TRON ? "LAM_TRON" : "LECH", lech };
}

/** Vị trí phần lớn nhất (bằng nhau ⇒ dòng đầu) — nơi nhận phần lệch làm tròn. */
export function viTriLonNhat(soTien: readonly number[]): number {
  return soTien.reduce((i, v, k) => (v > soTien[i] ? k : i), 0);
}

export type NoCuaNoi = {
  id: string;
  ten: string;
  moTa: string;
  conNo: number;
  /** Phần của nơi này trong từng phiếu, cũ → mới. */
  phieu: { phieuNhapId: string; maPhieu: string; ngayPhieu: Date; daHuy: boolean; soTien: number; conNo: number }[];
};

/** Bảng "Đang nợ ai": nợ nhiều trước, bằng nhau thì theo tên. Nơi chưa có phiếu nào vẫn hiện với 0đ. */
export function gomTheoNoi(
  phieu: readonly PhieuDeChia[],
  noi: readonly { id: string; ten: string; moTa: string }[],
): NoCuaNoi[] {
  return noi
    .map((n) => {
      const cua = phieu.flatMap((p) =>
        p.dong
          .filter((d) => d.nhaCungCapId === n.id)
          .map((d) => ({
            phieuNhapId: p.id,
            maPhieu: p.maPhieu,
            ngayPhieu: p.ngayPhieu,
            daHuy: p.daHuy,
            soTien: d.soTien,
            conNo: d.conNo,
          })),
      );
      return { id: n.id, ten: n.ten, moTa: n.moTa, conNo: cua.reduce((s, c) => s + c.conNo, 0), phieu: cua };
    })
    .sort((a, b) => b.conNo - a.conNo || a.ten.localeCompare(b.ten, "vi"));
}
