import { describe, expect, it } from "vitest";

import { cauTinhTrangAdsTrongNgay, type DongLuotAds } from "@/lib/ads/tinh-trang-ads-trong-ngay";

const luc = (gio: string, ngay = "2026-12-28") => new Date(`${ngay}T${gio}:00+07:00`);
const ghi = (kind: DongLuotAds["kind"], gio: string, ngay?: string): DongLuotAds => ({ kind, ok: true, ghiSo: true, luc: luc(gio, ngay) });
const loi = (kind: DongLuotAds["kind"], gio: string): DongLuotAds => ({ kind, ok: false, ghiSo: false, luc: luc(gio) });

describe("câu tình trạng quảng cáo hôm nay", () => {
  it("chưa cài lượt trong ngày ⇒ không hiện gì", () => {
    expect(cauTinhTrangAdsTrongNgay([], luc("12:00"))).toBeNull();
  });

  it("hai nguồn đều tươi ⇒ số tạm, in giờ của nguồn cũ hơn", () => {
    expect(cauTinhTrangAdsTrongNgay([ghi("META_ADS", "14:15"), ghi("TIKTOK_ADS", "14:05")], luc("14:16"))).toEqual({
      cau: "Quảng cáo hôm nay là số tạm, cập nhật lúc 14:05. Đêm nay chốt lại.",
      canhBao: false,
    });
  });

  it("lưu bản thô OK không được tính là đã ghi sổ", () => {
    const tho: DongLuotAds = { kind: "META_ADS", ok: true, ghiSo: false, luc: luc("14:00") };
    expect(cauTinhTrangAdsTrongNgay([ghi("META_ADS", "10:00"), tho], luc("14:01"))?.canhBao).toBe(true);
  });

  it("quá 2 giờ không có lượt thành công ⇒ cảnh báo đúng nguồn; đúng 2 giờ thì chưa", () => {
    const dong = [ghi("META_ADS", "14:00"), ghi("TIKTOK_ADS", "12:00")];
    expect(cauTinhTrangAdsTrongNgay(dong, luc("14:00"))?.canhBao).toBe(false);
    const t = cauTinhTrangAdsTrongNgay(dong, luc("14:01"));
    expect(t?.canhBao).toBe(true);
    expect(t?.cau).toContain("TikTok từ 12:00");
    expect(t?.cau).not.toContain("Meta");
  });

  it("lỗi mới hơn lượt ghi sổ ⇒ cảnh báo; lượt sau thành công thì hết", () => {
    const dong = [ghi("TIKTOK_ADS", "14:05"), loi("TIKTOK_ADS", "14:06")];
    expect(cauTinhTrangAdsTrongNgay(dong, luc("14:10"))?.canhBao).toBe(true);
    expect(cauTinhTrangAdsTrongNgay([...dong, ghi("TIKTOK_ADS", "14:20")], luc("14:21"))?.canhBao).toBe(false);
  });

  it("rạng sáng: chỉ có lượt hôm qua ⇒ không nói gì tới 9 giờ, sau đó mới cảnh báo", () => {
    const dong = [ghi("META_ADS", "23:45", "2026-12-27")];
    expect(cauTinhTrangAdsTrongNgay(dong, luc("06:30"))).toBeNull();
    expect(cauTinhTrangAdsTrongNgay(dong, luc("09:00"))).toBeNull();
    expect(cauTinhTrangAdsTrongNgay(dong, luc("09:01"))?.cau).toContain("Meta từ đầu ngày");
  });
});
