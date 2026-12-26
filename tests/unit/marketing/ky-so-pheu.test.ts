/** Kỳ so của phễu TikTok: kỳ này mới có số k ngày thì chỉ so với k ngày đầu của kỳ trước. */
import { endOfDay, format } from "date-fns";
import { describe, expect, it } from "vitest";

import { kySoPheu } from "@/app/(app)/marketing/ky-so-pheu";

const ngay = (s: string) => new Date(`${s}T00:00:00+07:00`);
const NOW = new Date("2026-12-24T10:00:00+07:00");
const BA_MUOI_NGAY = { from: ngay("2026-11-25"), to: endOfDay(ngay("2026-12-24")) };
const chu = (r: ReturnType<typeof kySoPheu>) => r && [format(r.ky.from, "dd/MM"), format(r.ky.to, "dd/MM HH:mm"), r.soNgayRutGon];

describe("kySoPheu", () => {
  it("hôm nay chưa có số ⇒ kỳ trước cũng bớt một ngày ở cuối", () => {
    expect(chu(kySoPheu(BA_MUOI_NGAY, BA_MUOI_NGAY, NOW, 1))).toEqual(["26/10", "23/11 23:59", 29]);
  });

  it("đủ mọi ngày ⇒ so trọn kỳ trước", () => {
    expect(chu(kySoPheu(BA_MUOI_NGAY, BA_MUOI_NGAY, NOW, 0))).toEqual(["26/10", "24/11 23:59", null]);
  });

  it("kỳ trước ngắn hơn số ngày đã có số ⇒ so trọn kỳ trước, không ghi số ngày nó không có", () => {
    const thang3 = { from: ngay("2026-03-01"), to: endOfDay(ngay("2026-03-31")) };
    expect(chu(kySoPheu(thang3, thang3, new Date("2026-03-31T10:00:00+07:00"), 1))).toEqual(["01/02", "28/02 23:59", null]);
  });

  it("chưa ngày nào có số (chỉ hôm nay) ⇒ không so", () => {
    const homNay = { from: ngay("2026-12-24"), to: endOfDay(ngay("2026-12-24")) };
    expect(kySoPheu(homNay, homNay, NOW, 1)).toBeNull();
  });
});
