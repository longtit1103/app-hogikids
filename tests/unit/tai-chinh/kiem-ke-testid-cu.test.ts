import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * Kiểm kê móc `data-testid` của các khối tài chính cũ đã gỡ (tab Dòng tiền, Sổ quỹ dòng chảy, thẻ Quỹ, khối
 * Khoản vay, lịch trả nợ dự kiến, tab Lãi/Lỗ cũ…). Mỗi móc là một cảnh báo / số mà test và e2e bám vào: móc biến
 * mất không lời = cảnh báo có thể đã rơi khi dời khối. Danh sách CỨNG, lấy từ mã cũ trước khi xoá; móc dạng
 * `tiền-tố-${id}` kiểm theo tiền tố.
 */
const MOC_CU = [
  "link-trang-no-phai-tra",
  "pnl-canh-bao-tin-dung-tiktok",
  "so-quy-dong-chay-lech",
  "so-quy-dong-chay-row",
  "so-quy-dong-chay-cuoi-ky",
  "so-quy-du-bao",
  "so-quy-du-bao-canh-bao",
  "so-quy-du-bao-khong-cham",
  "so-quy-du-bao-loi",
  "so-quy-ghi-chu-ads-tiktok",
  "so-quy-sau-khi-tra-het-no",
  "so-quy-vay-ky-han-tham-khao",
  "so-du-chot-card",
  "lich-tra-no-du-kien",
] as const;

const TIEN_TO_CU = [
  "lich-du-kien-khoan-",
  "lich-du-kien-tong-",
  "lich-du-kien-lai-vao-goc-",
  "lich-du-kien-giai-thich-nhap-goc-",
] as const;

const GOC = join(process.cwd(), "src/components");
const THU_MUC = ["tai-chinh", "finance", "no-phai-tra"];

function tatCaTep(thuMuc: string): string[] {
  return readdirSync(thuMuc).flatMap((ten) => {
    const p = join(thuMuc, ten);
    if (statSync(p).isDirectory()) return tatCaTep(p);
    return /\.tsx?$/.test(ten) ? [p] : [];
  });
}

const NGUON = THU_MUC.flatMap((d) => tatCaTep(join(GOC, d))).map((p) => readFileSync(p, "utf8"));

/** Móc xuất hiện dưới dạng chuỗi testid (dấu nháy kép hoặc mở template literal). */
const coMoc = (moc: string) => NGUON.some((s) => s.includes(`"${moc}"`));
const coTienTo = (tienTo: string) => NGUON.some((s) => s.includes(`\`${tienTo}\${`));

describe("kiểm kê testid khối tài chính cũ", () => {
  it("đọc được mã nguồn ba thư mục khối tài chính", () => {
    expect(NGUON.length).toBeGreaterThan(20);
  });

  it.each(MOC_CU)("móc %s còn trong mã khối tài chính mới", (moc) => {
    expect(coMoc(moc)).toBe(true);
  });

  it.each(TIEN_TO_CU)("móc tiền tố %s còn trong mã khối tài chính mới", (tienTo) => {
    expect(coTienTo(tienTo)).toBe(true);
  });
});
