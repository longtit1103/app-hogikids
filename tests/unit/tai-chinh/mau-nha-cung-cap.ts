/**
 * Dữ liệu mẫu khối "Nhà cung cấp" — bộ số bản mẫu đã duyệt: bốn nơi, #230 (40tr) + #236 (30tr) chưa rõ nợ ai,
 * #243 (20tr) đã chia 9 / 3,5 / 1,5 / 6 và đã trả Thảo 2tr. Còn nợ 88tr; nợ cũ chưa rõ 70tr.
 */
import { conNoPhieu, nhanTrangThaiPhieu } from "@/lib/no-phai-tra/con-no-phieu";
import type { PhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import { conNoDong, phanChuaTach } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import type { DuLieuNhaCungCap, PhieuMoiChoGhiNo } from "@/lib/no-phai-tra/tach-no/kieu-nha-cung-cap";
import type { NhaCungCapGon } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";

export const HOM_NAY_NCC = new Date("2026-12-25T10:00:00+07:00");
export const ngayVnMau = (n: string) => new Date(`${n}T00:00:00+07:00`);

export const NOI: NhaCungCapGon[] = [
  { id: "ha", ten: "Thảo", moTa: "Gia công" },
  { id: "lb", ten: "Sáu Cò", moTa: "Vải" },
  { id: "ml", ten: "An Bình", moTa: "Vải" },
  { id: "pl", ten: "Phụ liệu", moTa: "" },
];

export function phieuNcc(
  ma: string,
  o: {
    ngay?: string;
    tong: number;
    daTra?: number;
    daTraTruoc?: number;
    daHuy?: boolean;
    soDongTien?: number;
    dong?: [noiId: string, soTien: number, daTra?: number][];
  },
): PhieuConNo {
  const daTra = o.daTra ?? (o.dong ?? []).reduce((s, d) => s + (d[2] ?? 0), 0);
  const daHuy = o.daHuy ?? false;
  const daTraTruoc = o.daTraTruoc ?? 0;
  const conNo = conNoPhieu({ tongTien: o.tong, daTraTruoc, daTra, daHoan: 0, daHuy });
  const dong = (o.dong ?? []).map(([nhaCungCapId, soTien, tra = 0]) => ({
    nhaCungCapId,
    soTien,
    daTra: tra,
    daHoan: 0,
    conNo: conNoDong({ soTien, daHuy, daTra: tra, daHoan: 0 }),
  }));
  return {
    id: `p${ma}`,
    refId: `PANCAKE_PURCHASE:${ma}`,
    shopId: "kho",
    maPhieu: `#${ma}`,
    ngayPhieu: ngayVnMau(o.ngay ?? "2026-12-01"),
    tongTien: o.tong,
    daTraTruoc,
    daHuy,
    lechDaGiaiThich: false,
    lechDaGiaiThichSo: null,
    note: "",
    daTra,
    daHoan: 0,
    conNo,
    trangThai: nhanTrangThaiPhieu(conNo, daHuy),
    soDongTien: o.soDongTien ?? (daTra > 0 ? 1 : 0),
    dong,
    chuaTach: phanChuaTach(conNo, dong),
  };
}

export const PHIEU: PhieuConNo[] = [
  phieuNcc("230", { ngay: "2026-12-02", tong: 40_000_000 }),
  phieuNcc("236", { ngay: "2026-12-14", tong: 30_000_000 }),
  phieuNcc("243", {
    ngay: "2026-12-22",
    tong: 20_000_000,
    dong: [
      ["ml", 9_000_000],
      ["lb", 3_500_000],
      ["pl", 1_500_000],
      ["ha", 6_000_000, 2_000_000],
    ],
  }),
];

export function phieuMoi(over: Partial<PhieuMoiChoGhiNo> = {}): PhieuMoiChoGhiNo {
  return {
    uuid: "u246",
    maPhieu: "#246",
    ngay: ngayVnMau("2026-12-25"),
    soLuong: 200,
    tongTien: 28_000_000,
    canChia: 28_000_000,
    ghiChu: "Vải An Bình 14.000.000 | Phụ liệu 2.000.000 | May Thảo 12.000.000",
    ...over,
  };
}

export function duLieuNcc(over: Partial<DuLieuNhaCungCap> = {}): DuLieuNhaCungCap {
  return {
    noi: NOI,
    phieuMoi: [phieuMoi()],
    lanTra: [{ id: "t1", nhaCungCapId: "ha", ngay: ngayVnMau("2026-12-23"), soTien: 2_000_000, hoan: false }],
    ...over,
  };
}
