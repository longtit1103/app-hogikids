// @vitest-environment jsdom
/**
 * Chú thích dưới ô chọn file của modal "Phục hồi từ file" phải nói ĐÚNG trần thật mà file sẽ gặp.
 *
 * Trần thật theo từng tầng (đường public qua Cloudflare):
 *  - Cloudflare đứng trước app chặn thân request ~100MB ⇒ trần chung cho cả `.dump` lẫn `.sql.gz`.
 *  - Riêng `.sql.gz`: app bung toàn phần ra RAM để soi, có trần `TRAN_BUNG_NEN_BYTES` (số đo RAM của
 *    guard, `src/lib/backup/run-restore.ts`) tính trên SQL SAU KHI BUNG — một file nén vài MB đã có thể
 *    vượt, và bản `.sql.gz` của dữ liệu thật thì luôn vượt.
 *
 * Chú thích cũ chỉ nhắc ~100MB nên người chọn `.sql.gz` cỡ chục MB tưởng là được, tải lên xong mới bị
 * từ chối. Test neo con số trong chú thích vào chính hằng trần — ai đổi hằng mà quên chú thích là đỏ.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
}));
// Nút "Sao lưu ngay" kéo theo server action — không thuộc thứ cần đo ở đây.
vi.mock("@/components/settings/backup-button", () => ({ BackupButton: () => null }));

import { RestoreDialog } from "@/components/settings/restore-dialog";
import { TRAN_BUNG_NEN_BYTES } from "@/lib/backup/run-restore";

afterEach(() => {
  cleanup();
});

function chuThichChonFile(): string {
  render(<RestoreDialog shopName="HogiKids" />);
  fireEvent.click(screen.getByRole("button", { name: "Phục hồi từ file" }));
  const dong = screen.getByText((_, el) => el?.tagName === "P" && /backup-toàn-server/.test(el.textContent ?? ""));
  return (dong.textContent ?? "").replace(/\s+/g, " ");
}

describe("RestoreDialog — chú thích ghi đúng trần kích thước", () => {
  it("nêu trần bung nén của .sql.gz đúng bằng hằng TRAN_BUNG_NEN_BYTES (tính sau khi bung)", () => {
    const chuThich = chuThichChonFile();
    const tranMb = TRAN_BUNG_NEN_BYTES / 1024 / 1024;

    expect(Number.isInteger(tranMb)).toBe(true);
    // Cùng MỘT câu (không xuyên dấu chấm): nói về `.sql.gz`, về bước bung, và đúng con số trần.
    expect(chuThich).toMatch(new RegExp(`\\.sql\\.gz[^.]*bung[^.]*\\b${tranMb}MB\\b`));
  });

  it("vẫn nêu trần ~100MB của Cloudflare và lối thoát deploy/restore.sh", () => {
    const chuThich = chuThichChonFile();

    expect(chuThich).toContain("~100MB");
    expect(chuThich).toContain("deploy/restore.sh");
  });
});
