// @vitest-environment jsdom
/**
 * Toast của modal phục hồi theo mã lỗi: 422 (dump đời trước phân quyền) bị route từ chối TRƯỚC khi
 * đụng bất cứ thứ gì ⇒ phải nói dữ liệu còn nguyên, KHÔNG được gợi ý "khôi phục thủ công/bản lùi"
 * như 500 — câu đó làm chủ shop tưởng dữ liệu đã hỏng và đi lùi về `pre-restore-*.dump` vô cớ.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
}));
// Nút "Sao lưu ngay" kéo theo server action — không thuộc thứ cần đo ở đây.
vi.mock("@/components/settings/backup-button", () => ({ BackupButton: () => null }));

import { RestoreDialog } from "@/components/settings/restore-dialog";

const TEN_SHOP = "HogiKids";
const LOI_422 =
  "Bản backup chụp trước bản phân quyền (hoặc migration chưa hoàn tất) — phục hồi qua quy trình " +
  "trên host, mục 'Phục hồi dump đời trước phân quyền' của runbook";

async function bamPhucHoiVoiPhanHoi(status: number, body: unknown): Promise<string> {
  return bamPhucHoiVoiThan(
    status,
    JSON.stringify(body),
    "application/json",
  );
}

/** Như trên nhưng thân response là chuỗi THÔ — vd trang lỗi HTML của Cloudflare đứng trước app. */
async function bamPhucHoiVoiThan(status: number, than: string, contentType: string): Promise<string> {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(than, { status, headers: { "content-type": contentType } })),
  );
  render(<RestoreDialog shopName={TEN_SHOP} />);
  fireEvent.click(screen.getByRole("button", { name: "Phục hồi từ file" }));
  fireEvent.change(screen.getByLabelText("File backup"), {
    target: { files: [new File(["x"], "cu.dump")] },
  });
  fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
  fireEvent.change(screen.getByLabelText("Tên shop xác nhận"), { target: { value: TEN_SHOP } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Phục hồi" }));
  });
  expect(toast.error).toHaveBeenCalledTimes(1);
  return toast.error.mock.calls[0]![0] as string;
}

beforeEach(() => {
  toast.error.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("RestoreDialog — toast theo mã lỗi", () => {
  it("422 ⇒ hiện đúng câu server + 'không bị đụng tới', KHÔNG gợi ý bản lùi", async () => {
    const cau = await bamPhucHoiVoiPhanHoi(422, { error: LOI_422 });

    expect(cau).toContain(LOI_422);
    expect(cau).toContain("Dữ liệu hiện tại không bị đụng tới");
    expect(cau).not.toMatch(/bản lùi|khôi phục thủ công/i);
  });

  // 413 = file vượt trần kích thước, bị chặn TRƯỚC khi route đọc file hay đụng DB: hoặc chính route trả
  // (JSON, trần của route), hoặc Cloudflare đứng trước app chặn ở biên (~100MB, thân là trang HTML). Cả
  // hai ca dữ liệu còn nguyên ⇒ không được rơi vào nhánh 500 "khôi phục thủ công/bản lùi", và phải chỉ
  // đúng lối thoát cho file lớn là `deploy/restore.sh` trên máy chủ.
  it("413 từ route (JSON) ⇒ câu server + 'không bị đụng tới' + chỉ deploy/restore.sh, KHÔNG gợi ý bản lùi", async () => {
    const cauServer = "File backup quá lớn (tối đa 200MB) — từ chối phục hồi.";
    const cau = await bamPhucHoiVoiPhanHoi(413, { error: cauServer });

    expect(cau).toContain("File backup quá lớn (tối đa 200MB)");
    expect(cau).toContain("Dữ liệu hiện tại không bị đụng tới");
    expect(cau).toContain("deploy/restore.sh");
    expect(cau).not.toMatch(/bản lùi|khôi phục thủ công/i);
  });

  it("413 từ Cloudflare (thân HTML, không phải JSON) ⇒ nói file quá lớn + chỉ deploy/restore.sh, KHÔNG gợi ý bản lùi", async () => {
    const cau = await bamPhucHoiVoiThan(
      413,
      "<html><head><title>413 Request Entity Too Large</title></head><body>cloudflare</body></html>",
      "text/html",
    );

    expect(cau).toContain("quá lớn");
    expect(cau).toContain("Dữ liệu hiện tại không bị đụng tới");
    expect(cau).toContain("deploy/restore.sh");
    expect(cau).not.toMatch(/bản lùi|khôi phục thủ công/i);
  });

  it("500 ⇒ vẫn gợi ý khôi phục thủ công/bản lùi (không đổi)", async () => {
    const cau = await bamPhucHoiVoiPhanHoi(500, { error: "Phục hồi thất bại: pg_restore thất bại." });

    expect(cau).toContain("Khôi phục thủ công/bản lùi");
  });
});
