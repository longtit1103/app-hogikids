/**
 * Kỳ Lãi/Lỗ: TRỌN tháng chứa `range.to` (gồm khoản ghi trước), so bằng `kySoSanh` của trang chủ, nhãn nói
 * đúng khoảng thật đang so; chú thích khi kỳ chung không trọn tháng.
 */
import { describe, expect, it } from "vitest";

import type { DateRange } from "@/lib/date-range";
import {
  chuThichKyKhongTronThang,
  dongPhuTheoTab,
  khoangThangChua,
  kyLaiLo,
  nhanCot,
} from "@/lib/tai-chinh/tham-so-tai-chinh";
import { kySoSanh } from "@/lib/trang-chu/so-sanh-ky";

const vn = (s: string) => new Date(`${s}+07:00`);
const thang = (dau: string, cuoi: string): DateRange => ({ from: vn(`${dau}T00:00:00`), to: vn(`${cuoi}T23:59:59.999`) });
const NOW = vn("2026-12-15T10:00:00");

describe("kyLaiLo", () => {
  it("tháng đang chạy: tính TRỌN tháng, so cùng kỳ 1–15/11", () => {
    const ky = kyLaiLo(thang("2026-12-01", "2026-12-31"), NOW);
    expect(ky.tinh.from.getTime()).toBe(vn("2026-12-01T00:00:00").getTime());
    // Trọn tới hết 31/12 — gồm khoản đã ghi trước (vd mặt bằng 25/12), không kẹp về hôm nay.
    expect(ky.tinh.to.getTime()).toBe(vn("2026-12-31T23:59:59.999").getTime());
    expect(ky.soSanh.from.getTime()).toBe(vn("2026-11-01T00:00:00").getTime());
    expect(ky.soSanh.to.getTime()).toBe(vn("2026-11-15T23:59:59.999").getTime());
    expect(ky.soSanh).toEqual(kySoSanh(ky.tinh, NOW));
    expect(ky.dangChay).toBe(true);
    expect(ky.nhanKy).toBe("Tháng 12/2026 · tạm tính, gồm khoản đã ghi trước");
    expect(ky.nhanSoSanh).toBe("so cùng kỳ 1–15/11");
    expect(ky.cungKy).toBe("1–15/11");
  });

  it("tháng đã qua: trọn tháng 11 so trọn tháng 10", () => {
    const ky = kyLaiLo(thang("2026-11-01", "2026-11-30"), NOW);
    expect(ky.soSanh).toEqual(thang("2026-10-01", "2026-10-31"));
    expect(ky.dangChay).toBe(false);
    expect(ky.nhanKy).toBe("Tháng 11/2026 · đủ tháng");
    expect(ky.nhanSoSanh).toBe("so tháng 10");
    expect(ky.cungKy).toBeNull();
  });

  it("31/03 tháng 3 ⇒ so 01/02 → 28/02, đúng bằng kySoSanh (không tự viết phép so)", () => {
    const now = vn("2026-03-31T10:00:00");
    const ky = kyLaiLo(thang("2026-03-01", "2026-03-31"), now);
    expect(ky.soSanh).toEqual(thang("2026-02-01", "2026-02-28"));
    expect(ky.soSanh).toEqual(kySoSanh(ky.tinh, now));
    expect(ky.nhanSoSanh).toBe("so cùng kỳ 1–28/02");
  });

  it("00:30 giờ VN ngày 15/12 vẫn là ngày 15 ⇒ cùng kỳ tới hết 15/11 (neo VN, không UTC)", () => {
    const ky = kyLaiLo(thang("2026-12-01", "2026-12-31"), vn("2026-12-15T00:30:00"));
    expect(ky.soSanh.to.getTime()).toBe(vn("2026-11-15T23:59:59.999").getTime());
    expect(ky.cungKy).toBe("1–15/11");
  });

  it("ngày 01 của tháng ⇒ cùng kỳ là đúng một ngày 1/11", () => {
    const ky = kyLaiLo(thang("2026-12-01", "2026-12-31"), vn("2026-12-01T09:00:00"));
    expect(ky.cungKy).toBe("1/11");
  });
});

describe("nhanCot + dongPhuTheoTab", () => {
  it("nhãn cột tháng đang chạy và tháng đã qua", () => {
    expect(nhanCot(kyLaiLo(thang("2026-12-01", "2026-12-31"), NOW))).toEqual({
      hienTai: "Tháng 12 (tạm tính)",
      soSanh: "Cùng kỳ T11",
    });
    expect(nhanCot(kyLaiLo(thang("2026-11-01", "2026-11-30"), NOW))).toEqual({ hienTai: "Tháng 11", soSanh: "Tháng 10" });
  });

  it("dòng phụ Lãi/Lỗ có bản dài + bản ngắn ≤ 40 ký tự", () => {
    for (const ky of [kyLaiLo(thang("2026-12-01", "2026-12-31"), NOW), kyLaiLo(thang("2026-11-01", "2026-11-30"), NOW)]) {
      const { dai, ngan } = dongPhuTheoTab("loi-lo", ky, NOW);
      expect(dai).not.toBe(ngan);
      expect(dai).toContain(ky.nhanSoSanh);
      expect(ngan.length).toBeLessThanOrEqual(40);
    }
    expect(dongPhuTheoTab("loi-lo", kyLaiLo(thang("2026-12-01", "2026-12-31"), NOW), NOW)).toEqual({
      dai: "Tháng 12/2026 · tạm tính, gồm khoản đã ghi trước · so cùng kỳ 1–15/11",
      ngan: "T12/2026 · tạm tính · so 1–15/11",
    });
  });

  it("dòng phụ các tab khác", () => {
    const ky = kyLaiLo(thang("2026-12-01", "2026-12-31"), NOW);
    expect(dongPhuTheoTab("tong-quan", ky, NOW).ngan).toBe("Hôm nay, 15/12/2026");
    expect(dongPhuTheoTab("tien", ky, NOW).dai).toBe("Tiền thật theo sổ quỹ · tháng 12/2026");
    expect(dongPhuTheoTab("vay-no", ky, NOW).dai).toBe("Số tại hôm nay, 15/12/2026");
    expect(dongPhuTheoTab("chi-phi", ky, NOW).dai).toBe("Tháng 12/2026 · 01/12 – 31/12");
    // Sổ chi phí theo NGUYÊN kỳ chung (7 ngày), không quy về tháng.
    expect(dongPhuTheoTab("chi-phi", ky, NOW, thang("2026-12-09", "2026-12-15")).dai).toBe("09/12/2026 – 15/12/2026");
  });
});

describe("chuThichKyKhongTronThang", () => {
  it("trọn tháng ⇒ null", () => {
    expect(chuThichKyKhongTronThang(thang("2026-12-01", "2026-12-31"))).toBeNull();
  });

  it("7 ngày / Hôm nay ⇒ câu nhắc tháng chứa ngày cuối", () => {
    expect(chuThichKyKhongTronThang(thang("2026-12-09", "2026-12-15"))).toContain("15/12");
    expect(chuThichKyKhongTronThang(thang("2026-12-15", "2026-12-15"))).toContain("15/12");
  });

  it("kỳ vắt hai tháng 20/11–05/12 ⇒ nhắc 05/12 và Lãi/Lỗ tính tháng 12", () => {
    const r = thang("2026-11-20", "2026-12-05");
    expect(chuThichKyKhongTronThang(r)).toContain("05/12");
    expect(kyLaiLo(khoangThangChua(r), NOW).tinh).toEqual(thang("2026-12-01", "2026-12-31"));
  });
});
