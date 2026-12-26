/** Thác "Từ doanh thu đến lợi nhuận" một kênh: số từng dòng khớp bộ số bản mẫu, cộng trừ đúng, ca biên không NaN. */
import { describe, expect, it } from "vitest";

import { dongThacKenh } from "@/components/kenh/mot-kenh/dong-thac";
import { duLieuMotKenhMau } from "../../../fixtures/kenh/du-lieu-trang-kenh-mau";

const dong = (kenh: "shopee" | "tiktok" | "direct" | "website") => {
  const d = duLieuMotKenhMau(kenh);
  return dongThacKenh(d.nay, d.truoc);
};
const theoKhoa = (ds: ReturnType<typeof dong>, k: string) => ds.find((x) => x.khoa === k);

describe("dongThacKenh", () => {
  it("Shopee: số tiền từng bước khớp bản mẫu và trừ ra đúng lợi nhuận", () => {
    const ds = dong("shopee");
    expect(theoKhoa(ds, "gia-ban")?.so).toBe(103_580_000);
    expect(theoKhoa(ds, "doanh-thu")?.so).toBe(98_400_000);
    expect(theoKhoa(ds, "gia-von")?.so).toBe(44_280_000);
    expect(theoKhoa(ds, "phi-san")?.so).toBe(15_252_000);
    expect(theoKhoa(ds, "quang-cao")?.so).toBe(6_888_000);
    expect(theoKhoa(ds, "chi-phi-khac")?.so).toBe(1_968_000);
    expect(theoKhoa(ds, "phi-don-hoan")?.so).toBe(492_000);
    expect(theoKhoa(ds, "loi-nhuan")?.so).toBe(29_520_000);
    const tru = ["gia-von", "phi-san", "quang-cao", "chi-phi-khac", "phi-don-hoan"].reduce((s, k) => s + (theoKhoa(ds, k)?.so ?? 0), 0);
    expect(98_400_000 - tru).toBe(29_520_000);
  });

  it("tỉ lệ trên mỗi 100 đ doanh thu làm tròn một lẻ, doanh thu = 100", () => {
    const ds = dong("shopee");
    expect(theoKhoa(ds, "doanh-thu")?.m100).toBe("100");
    expect(theoKhoa(ds, "gia-von")?.m100).toBe("45,0");
    expect(theoKhoa(ds, "phi-san")?.m100).toBe("15,5");
    expect(theoKhoa(ds, "loi-nhuan")?.m100).toBe("30,0");
  });

  it("voucher sàn hỗ trợ là hàng ghi chú (không cộng trừ, không thanh) và chỉ có khi sàn có voucher", () => {
    const shopee = theoKhoa(dong("shopee"), "voucher-san");
    expect(shopee?.ghiChu).toBe(true);
    expect(shopee?.so).toBe(3_940_000);
    const truc = dong("direct").find((x) => x.khoa === "voucher-san");
    expect(truc).toBeUndefined();
  });

  it("Phí sàn có số ⇒ có liên kết xem từng khoản; Bán trực tiếp không mất phí sàn ⇒ không", () => {
    expect(theoKhoa(dong("shopee"), "phi-san")?.lienKetPhiSan).toBe(true);
    expect(theoKhoa(dong("direct"), "phi-san")?.lienKetPhiSan ?? false).toBe(false);
  });

  it("kênh doanh thu 0: không NaN/Infinity ở bất kỳ ô nào", () => {
    const ds = dong("website");
    expect(JSON.stringify(ds)).not.toMatch(/NaN|Infinity|undefined/);
  });
});
