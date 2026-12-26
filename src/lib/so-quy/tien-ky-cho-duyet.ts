/**
 * Tiền của MỘT kỳ trả nợ CHỜ DUYỆT, đọc từ dòng khoản vay đã tính sẵn — THUẦN (không React, không Prisma).
 *
 * Đúng các phép thẻ duyệt kỳ (`ky-tra-no-card.tsx` + `ky-tra-no-inputs.tsx`) dùng cho giá trị khởi tạo:
 * gốc kẹp về dư nợ thật (`gocDeXuatKep`), tiền gửi ngân hàng cấn ở kỳ cuối (`tienGuiSeNhanLai`), lãi nhập gốc
 * không nằm trong tiền chuyển (`laLaiNhapGoc`), và tổng qua `tongChuyenNganHang`. Nơi nào hiện "tổng kỳ" của
 * kỳ chờ duyệt ngoài thẻ đó (Việc cần làm, tóm tắt Vay & nợ) PHẢI đi qua hàm này — tự cộng `lãi + gốc + tiền gửi`
 * là in thừa đúng phần tiền gửi ngân hàng cấn ở kỳ cuối, và in "phải chuyển" cho kỳ lãi nhập gốc vốn không trừ
 * tài khoản đồng nào.
 */
import type { KhoanVayRow } from "@/lib/so-quy/khoan-vay-queries";
import { laLaiNhapGoc, type DeXuatKy } from "@/lib/so-quy/lich-tra-no";
import { gocDeXuatKep, tienGuiSeNhanLai, tongChuyenNganHang } from "@/lib/so-quy/tien-ky-tra-no";

/** Dòng khoản vay có kỳ chờ — đủ trường cho các phép của thẻ duyệt kỳ. */
export type KhoanCoKyCho = Pick<KhoanVayRow, "kind" | "laiNhapGoc" | "termMonths" | "duNo" | "tienGuiDangGiu"> & {
  kyCho: DeXuatKy;
};

export type TienKyChoDuyet = {
  lai: number;
  /** Gốc đã kẹp về dư nợ thật. */
  goc: number;
  tienGui: number;
  /** Phần tiền gửi ngân hàng cấn vào số phải nộp (chỉ kỳ cuối). */
  hoanTienGui: number;
  /** Lãi kỳ này ngân hàng cộng vào dư nợ, không trừ tài khoản. */
  laiNhapGoc: boolean;
  /** TIỀN THẬT chuyển ngân hàng — có thể ÂM (kỳ cuối ngân hàng trả ròng về). */
  tongChuyen: number;
};

export function tienKyChoDuyet(l: KhoanCoKyCho): TienKyChoDuyet {
  const { lai, tienGui, ky } = l.kyCho;
  const goc = gocDeXuatKep({ gocDeXuat: l.kyCho.goc, duNoHienTai: l.duNo });
  const hoanTienGui = tienGuiSeNhanLai({
    termMonths: l.termMonths,
    tienGuiDangGiu: l.tienGuiDangGiu,
    kyThuMay: ky,
    tienGuiKyNay: tienGui,
  });
  const nhapGoc = laLaiNhapGoc(l);
  return {
    lai,
    goc,
    tienGui,
    hoanTienGui,
    laiNhapGoc: nhapGoc,
    tongChuyen: tongChuyenNganHang({ lai, goc, tienGui, tienGuiSeNhanLai: hoanTienGui, laiNhapGoc: nhapGoc }),
  };
}
