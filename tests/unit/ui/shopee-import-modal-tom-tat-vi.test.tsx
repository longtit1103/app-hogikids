// @vitest-environment jsdom
/**
 * Nhập file ví Shopee. Xem trước: tóm tắt phần MỚI (nạp quảng cáo vào chi phí, rút ví cộng vào Sổ quỹ) tách khỏi phần đã
 * nhập, cảnh báo cắt bớt thì nói còn bao nhiêu. Nhập xong: cảnh báo server trả về phải ở lại màn hình tới khi người dùng
 * bấm, kể cả khi nút mở modal biến mất cùng dòng nhắc "ví Shopee mới nhập tới …".
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ShopeeImportModal } from "@/components/finance/shopee-import-modal";
import { XacNhanHost } from "@/components/ui/xac-nhan-hop-thoai";
import { importShopeeWallet, previewShopeeWalletImport } from "@/lib/actions/shopee-wallet-import";
import { formatVnd } from "@/lib/format";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/actions/shopee-wallet-import", () => ({
  previewShopeeWalletImport: vi.fn(),
  importShopeeWallet: vi.fn(),
}));

afterEach(cleanup);

type Nhom = { soDong: number; tong: number; daCo: number };
const KHONG: Nhom = { soDong: 0, tong: 0, daCo: 0 };

/** Nơi chứa nút mở modal — gỡ hẳn khi modal đóng, như dòng nhắc "ví Shopee cũ" biến mất sau khi nhập. */
function NoiChua() {
  const [mo, setMo] = useState(true);
  return mo ? <ShopeeImportModal open onOpenChange={setMo} /> : null;
}

async function moBuocXemTruoc(o: { napAds?: Nhom; rutVi?: Nhom; warnings?: string[] } = {}) {
  const tongKet = { totalIn: 0, totalOut: 0, countIn: 0, countOut: 0 };
  vi.mocked(previewShopeeWalletImport).mockResolvedValue({
    ok: true,
    data: {
      summary: tongKet,
      computed: tongKet,
      checksumOk: true,
      checksumDetail: null,
      rowCount: 3,
      invalid: [],
      warnings: o.warnings ?? [],
      napAds: o.napAds ?? KHONG,
      rutVi: o.rutVi ?? KHONG,
    },
  });
  render(
    <>
      <NoiChua />
      <XacNhanHost />
    </>,
  );
  fireEvent.change(document.querySelector('input[type="file"]')!, {
    target: { files: [new File(["x"], "vi.xlsx")] },
  });
  await screen.findByText(/Bước 2\/2/);
}

const nutNhap = () => screen.getByRole("button", { name: "Import 3 dòng" }) as HTMLButtonElement;
const khoiNap = () => screen.queryByTestId("vi-shopee-nap-ads")?.textContent ?? null;
const khoiRut = () => screen.queryByTestId("vi-shopee-rut-vi")?.textContent ?? null;

describe("xem trước file ví Shopee — nạp quảng cáo và rút ví", () => {
  it("có phần mới lẫn phần đã nhập ⇒ tách hai câu, nút nhập vẫn bật", async () => {
    await moBuocXemTruoc({
      napAds: { soDong: 12, tong: 6_150_000, daCo: 4 },
      rutVi: { soDong: 3, tong: 21_300_000, daCo: 2 },
    });
    expect(khoiNap()).toContain(`Nạp quảng cáo Shopee: 12 lần mới, ${formatVnd(6_150_000)}.`);
    expect(khoiNap()).toContain("Ghi vào chi phí quảng cáo, không trừ quỹ.");
    expect(khoiNap()).toContain("4 lần nạp quảng cáo đã ghi trước đó, không ghi lại.");

    expect(khoiRut()).toContain(`Rút ví: 3 lần mới, ${formatVnd(21_300_000)}.`);
    expect(khoiRut()).toContain("Sẽ cộng vào Sổ quỹ.");
    expect(khoiRut()).toContain("ghi thêm khoản tiền ra tương ứng");
    expect(khoiRut()).toContain("2 lần đã nhập trước đó, không cộng lại.");
    expect(nutNhap().disabled).toBe(false);
  });

  it("toàn phần cũ ⇒ chỉ nói đã nhập, không cảnh báo quỹ, không hứa ghi chi phí", async () => {
    await moBuocXemTruoc({ napAds: { soDong: 0, tong: 0, daCo: 6 }, rutVi: { soDong: 0, tong: 0, daCo: 5 } });
    expect(khoiNap()).toBe("6 lần nạp quảng cáo đã ghi trước đó, không ghi lại.");
    expect(khoiRut()).toBe("5 lần đã nhập trước đó, không cộng lại.");
  });

  it("chỉ có lệnh rút bị đảo là mới ⇒ nói quỹ giảm, không nói cộng", async () => {
    await moBuocXemTruoc({ rutVi: { soDong: 1, tong: -1_200_000, daCo: 0 } });
    expect(khoiRut()).toContain("Sổ quỹ sẽ giảm");
    expect(khoiRut()).not.toContain("Sẽ cộng vào Sổ quỹ");
  });

  it("không có lần nạp, không có lần rút ⇒ không hiện khối nào", async () => {
    await moBuocXemTruoc();
    expect(khoiNap()).toBeNull();
    expect(khoiRut()).toBeNull();
    expect(nutNhap().disabled).toBe(false);
  });
});

describe("cảnh báo không được mất", () => {
  const canhBao = (n: number) => Array.from({ length: n }, (_, i) => `Cảnh báo số ${i + 1}`);

  it("xem trước có 8 cảnh báo ⇒ hiện 5 và nói còn 3; đúng 5 thì không có câu đó", async () => {
    await moBuocXemTruoc({ warnings: canhBao(8) });
    expect(screen.getByText("Cảnh báo số 5")).toBeTruthy();
    expect(screen.queryByText("Cảnh báo số 6")).toBeNull();
    expect(screen.getByText("còn 3 cảnh báo")).toBeTruthy();
    cleanup();
    await moBuocXemTruoc({ warnings: canhBao(5) });
    expect(screen.queryByText(/^còn \d+ cảnh báo$/)).toBeNull();
  });

  const nhapXong = (warnings: string[]) =>
    vi.mocked(importShopeeWallet).mockResolvedValue({
      ok: true,
      data: { landed: 3, transformed: 3, rowCount: 3, skipped: 0, recovered: 0, warnings },
    });
  const bamNhap = () => act(async () => void fireEvent.click(nutNhap()));

  it("nhập xong còn cảnh báo ⇒ hiện ĐỦ ở hộp thông báo chờ bấm, dù modal và nút mở nó đã bị gỡ", async () => {
    await moBuocXemTruoc();
    const ds = [...canhBao(7), "Nghi trùng ngày 15/12/2026: sổ có khoản ghi tay"];
    nhapXong(ds);
    await bamNhap();

    const hop = await screen.findByTestId("xac-nhan-hop-thoai");
    expect(screen.queryByText(/Bước 2\/2/)).toBeNull();
    for (const c of ds) expect(hop.textContent).toContain(c);
    expect(hop.textContent).toContain("có 8 cảnh báo cần xem");
    expect(screen.queryByTestId("xac-nhan-huy"), "hộp thông báo chỉ có một nút").toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Đã xem" }));
    await waitFor(() => expect(screen.queryByTestId("xac-nhan-hop-thoai")).toBeNull());
  });

  it("nhập xong không có cảnh báo ⇒ đóng luôn, không bật hộp nào", async () => {
    await moBuocXemTruoc();
    nhapXong([]);
    await bamNhap();
    expect(screen.queryByText(/Bước 2\/2/)).toBeNull();
    expect(screen.queryByTestId("xac-nhan-hop-thoai")).toBeNull();
  });
});
