import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { docTextPdf, LoiDocPdf, TRAN_KICH_THUOC_PDF, TRAN_KY_TU_PDF } from "@/lib/sao-ke-the/doc-text-pdf";
import { parseSaoKeTechcombank, type SaoKeThe } from "@/lib/sao-ke-the/techcombank-sao-ke-parser";

import { THU_MUC_FIXTURE_SAO_KE } from "./doc-fixture-sao-ke-the";

const ma = (s: string) => new TextEncoder().encode(s);

/** PDF hợp lệ tối giản: 1 trang trắng, KHÔNG có lớp chữ (giống ảnh scan). */
const PDF_TRANG_TRONG = ma(`%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj
trailer<</Root 1 0 R>>
%%EOF`);

describe("docTextPdf — chặn file lạ trước khi đụng pdfjs", () => {
  it("file rỗng", async () => {
    await expect(docTextPdf(new Uint8Array())).rejects.toThrow(new LoiDocPdf("File rỗng."));
  });

  it("không phải PDF (thiếu magic %PDF-)", async () => {
    await expect(docTextPdf(ma("SAO KÊ TÀI KHOẢN THẺ TÍN DỤNG"))).rejects.toThrow("File không phải PDF.");
  });

  it("quá 3 MB — kể cả khi mở đầu đúng %PDF-", async () => {
    const lon = new Uint8Array(TRAN_KICH_THUOC_PDF + 1);
    lon.set(ma("%PDF-1.7\n"));
    await expect(docTextPdf(lon)).rejects.toThrow(/quá 3 MB/);
  });

  it("PDF hỏng ⇒ lỗi tiếng Việt, không lộ lỗi pdfjs", async () => {
    await expect(docTextPdf(ma("%PDF-1.7\nrac rac\n%%EOF"))).rejects.toThrow("File PDF hỏng hoặc không đọc được.");
  });

  it("PDF không có lớp chữ ⇒ từ chối như ảnh scan", async () => {
    await expect(docTextPdf(PDF_TRANG_TRONG)).rejects.toThrow(/không có lớp chữ \(ảnh scan\)/);
  });

  it("không đụng buffer của bên gọi", async () => {
    const buf = PDF_TRANG_TRONG.slice();
    await docTextPdf(buf).catch(() => {});
    expect(buf).toEqual(PDF_TRANG_TRONG);
  });
});

/**
 * Tích hợp với PDF sao kê THẬT — file chứa thông tin cá nhân nên KHÔNG commit (gitignore); chủ shop
 * đặt ở `tests/fixtures/sao-ke-the/*.pdf` trên máy mình thì test chạy, thiếu thì bỏ qua.
 */
const PDF_1020 = path.join(THU_MUC_FIXTURE_SAO_KE, "techcombank-2026-10-20.pdf");
const PDF_0918 = path.join(THU_MUC_FIXTURE_SAO_KE, "techcombank-2026-09-18.pdf");

/** Đọc sót hay đọc lố một dòng, hoặc đọc lệch một ô Tóm tắt, là ít nhất một đẳng thức dưới đây gãy. */
function kiemKhepKin(sk: SaoKeThe): void {
  expect(sk.dong.length).toBeGreaterThan(0);
  expect(sk.dong.reduce((s, d) => s + d.ghiNo, 0)).toBe(sk.tongGhiNo);
  expect(sk.dong.reduce((s, d) => s + d.ghiCo, 0)).toBe(sk.tongGhiCo);
  expect(sk.duNoKyTruoc + sk.tongGhiNo - sk.tongGhiCo).toBe(sk.duNoCuoiKy);
}

describe("docTextPdf + parser trên PDF sao kê thật", () => {
  // Kiểm NHẤT QUÁN NỘI TẠI của sao kê (Σ dòng = tổng in ở khối Tóm tắt, dư nợ khép kín), KHÔNG chép số thật
  // vào repo. Ca đối chiếu với bill chạy trên fixture text + bill tổng hợp ở `doi-chieu-sao-ke-the.test.ts`.
  it.skipIf(!existsSync(PDF_1020))("sao kê 20/10: text pdfjs ⇒ parser đọc đủ dòng, khớp tổng in trên sao kê", async () => {
    const text = await docTextPdf(new Uint8Array(readFileSync(PDF_1020)));
    const r = parseSaoKeTechcombank(text);
    if (!r.ok) throw new Error(r.loi);
    kiemKhepKin(r.saoKe);
  });

  it.skipIf(!existsSync(PDF_0918))("sao kê 18/09: đọc đủ dòng, khớp tổng in trên sao kê", async () => {
    const text = await docTextPdf(new Uint8Array(readFileSync(PDF_0918)));
    const r = parseSaoKeTechcombank(text);
    if (!r.ok) throw new Error(r.loi);
    kiemKhepKin(r.saoKe);
  });
});

/**
 * PDF một trang chữ thật (Helvetica, mỗi dòng một toán tử `Tj`) — dựng ở runtime để có đủ chữ vượt trần ký tự.
 * Trang 100.000 × 100.000 để mọi dòng nằm trong khung trang (pdfjs bỏ chữ ngoài khung).
 */
function pdfNhieuChu(soDong: number, kyTuMoiDong: number): Uint8Array {
  const noiDung = [
    "BT /F1 12 Tf 10 99990 Td",
    ...Array.from({ length: soDong }, () => `0 -14 Td (${"x".repeat(kyTuMoiDong)}) Tj`),
    "ET",
  ].join("\n");
  const doiTuong = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100000 100000] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    `<< /Length ${noiDung.length} >>\nstream\n${noiDung}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const viTri = doiTuong.map((d, i) => {
    const o = pdf.length;
    pdf += `${i + 1} 0 obj\n${d}\nendobj\n`;
    return o;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${doiTuong.length + 1}\n0000000000 65535 f \n`;
  pdf += viTri.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${doiTuong.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return ma(pdf);
}

describe("docTextPdf — vượt trần ký tự trên pdfjs THẬT", () => {
  it("PDF ít chữ đọc được (đối chứng: PDF dựng tay có lớp chữ thật)", async () => {
    expect(await docTextPdf(pdfNhieuChu(3, 10))).toBe("xxxxxxxxxx\nxxxxxxxxxx\nxxxxxxxxxx");
  });

  it(`vượt ${TRAN_KY_TU_PDF} ký tự ⇒ báo "quá nhiều chữ" NGAY, không treo tới hết giờ rồi báo nhầm "quá lâu"`, async () => {
    // 3.000 dòng × 200 = 600.000 ký tự. pdfjs từ chối huỷ luồng không kèm lý do ⇒ luồng không dừng,
    // giải phóng tài liệu treo ⇒ hết giờ. Hạn 8 giây ở đây (thật 20 giây) chỉ để test không chờ lâu khi hỏng.
    const batDau = Date.now();
    await expect(docTextPdf(pdfNhieuChu(3000, 200), { hetGioMs: 8_000 })).rejects.toThrow(/quá nhiều chữ/);
    expect(Date.now() - batDau).toBeLessThan(5_000);
  }, 15_000);
});
