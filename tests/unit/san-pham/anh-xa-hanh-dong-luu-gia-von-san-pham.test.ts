import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ANH_XA_ACTION_HANH_DONG, HANH_DONG } from "@/lib/nhat-ky/hanh-dong";

/**
 * Nút Lưu của ngăn kéo sản phẩm ghi giá vốn + ngưỡng qua MỘT action; nhật ký truy ngược theo hành động. Bảng ánh xạ
 * chỉ cho một hành động mỗi action nên giá trị phải là `GIA_VON_SUA` (lượt chỉ đổi ngưỡng ghi thêm `NGUONG_TON_SUA`
 * ngay trong action). Đổi sang hành động khác ⇒ bộ lọc nhật ký "sửa giá vốn" bỏ sót lượt lưu từ ngăn kéo.
 */
describe("nhật ký của action lưu giá vốn + ngưỡng ở ngăn kéo sản phẩm", () => {
  it("ánh xạ về đúng hành động sửa giá vốn", () => {
    expect(ANH_XA_ACTION_HANH_DONG.luuGiaVonVaNguongSanPham).toBe(HANH_DONG.GIA_VON_SUA);
    expect(ANH_XA_ACTION_HANH_DONG.luuGiaVonVaNguongSanPham).not.toBe(HANH_DONG.NGUONG_TON_SUA);
  });

  it("action thật ghi cả hai hành động (giá vốn và ngưỡng) tách riêng, không gộp một dòng", () => {
    const ma = readFileSync(join(process.cwd(), "src/lib/actions/luu-gia-von-nguong-san-pham.ts"), "utf8");
    expect(ma).toContain("HANH_DONG.GIA_VON_SUA");
    expect(ma).toContain("HANH_DONG.NGUONG_TON_SUA");
  });
});
