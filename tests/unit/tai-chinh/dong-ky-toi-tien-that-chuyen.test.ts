/**
 * Dòng "Kỳ tới" trên thẻ khoản vay in TIỀN THẬT chuyển của lịch (`tongChuyen`) — cùng số cột "Tiền thật chuyển"
 * của Lịch kỳ vay ngay dưới, không tự cộng lãi + gốc + tiền gửi.
 */
import { describe, expect, it } from "vitest";

import { dongKyToi } from "@/components/tai-chinh/vay-no/chu-vay-no";
import { formatVnd } from "@/lib/format";
import type { KyDuKien } from "@/lib/so-quy/lich-tra-no";

const vn = (k: string) => new Date(`${k}T00:00:00+07:00`);
const HOM_NAY = vn("2026-12-15");

const ky = (sua: Partial<KyDuKien>): KyDuKien => ({
  ky: 12,
  tuNgay: vn("2026-12-05"),
  denNgay: vn("2027-01-05"),
  soNgay: 31,
  duNoDauKy: 80_000_000,
  lai: 650_000,
  goc: 0,
  tienGui: 1_000_000,
  gocThuc: 0,
  duNoSauKy: 80_000_000,
  laiVaoGoc: 0,
  tongChuyen: 1_650_000,
  hoanTienGui: 0,
  quaHan: false,
  dangChoDuyet: false,
  ...sua,
});

describe("dongKyToi", () => {
  it("kỳ thường: in tongChuyen", () => {
    expect(dongKyToi(ky({}), false, HOM_NAY)).toBe(`Kỳ tới: 05/01 (${formatVnd(1_650_000)})`);
  });

  it("kỳ cuối có tiền gửi cấn: in số đã trừ phần cấn, không phải lãi + gốc + tiền gửi", () => {
    const k = ky({ goc: 80_000_000, gocThuc: 80_000_000, hoanTienGui: 12_000_000, tongChuyen: 650_000 + 80_000_000 + 1_000_000 - 12_000_000 });
    expect(dongKyToi(k, false, HOM_NAY)).toBe(`Kỳ tới: 05/01 (${formatVnd(69_650_000)})`);
  });

  it("tiền cấn lớn hơn số phải nộp ⇒ ngân hàng trả về", () => {
    expect(dongKyToi(ky({ tongChuyen: -5_000_000 }), false, HOM_NAY)).toBe(`Kỳ tới: 05/01 (ngân hàng trả về ${formatVnd(5_000_000)})`);
  });

  it("thấu chi lãi nhập gốc không có gốc ⇒ lãi cộng vào dư nợ", () => {
    expect(dongKyToi(ky({ tienGui: 0, laiVaoGoc: 650_000, tongChuyen: 0 }), true, HOM_NAY)).toBe("Kỳ lãi tới: 05/01 (lãi cộng vào dư nợ)");
  });
});
