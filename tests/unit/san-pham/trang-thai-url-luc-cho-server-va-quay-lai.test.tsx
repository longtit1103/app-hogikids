// @vitest-environment jsdom
/**
 * Hook trạng thái URL trang Sản phẩm trong hai lúc dễ lệch: (1) đang chờ server sau khi đổi kênh / cách xem — ghi URL
 * bằng History API lúc đó làm Next huỷ lượt chờ, để lại số của kênh cũ dưới nhãn kênh mới; (2) trang gắn lại sau khi đi
 * trang khác rồi Lùi — server còn trạng thái cũ, URL mới là đúng.
 */
import { act, cleanup, render } from "@testing-library/react";
import { Suspense, use, useLayoutEffect, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ganDauKhongTraSku } from "@/components/san-pham/danh-sach/tinh-trang-thai-moi";
import { useTrangThaiSanPhamUrl } from "@/components/san-pham/danh-sach/use-trang-thai-san-pham-url";
import { TRANG_THAI_MAC_DINH } from "@/lib/san-pham/tham-so-san-pham";

const nav = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => nav }));

const ID_KENH: readonly string[] = ["shopee", "tiktok"];
let hook: ReturnType<typeof useTrangThaiSanPhamUrl>;

/** Giả lập điều hướng của Next: `replace` làm cây chờ (suspend) tới khi server "trả lời". */
function TrangGia() {
  const [cho, setCho] = useState<Promise<void> | null>(null);
  nav.replace.mockImplementation(() => setCho(cuaServer.hua));
  const kq = useTrangThaiSanPhamUrl({ thamSo: TRANG_THAI_MAC_DINH, coQuyenGiaVon: true, idKenh: ID_KENH });
  // Chỉ lấy kết quả của lượt vẽ ĐÃ hiện ra màn hình, không lấy lượt vẽ nền còn đang chờ.
  useLayoutEffect(() => {
    hook = kq;
  });
  if (cho) use(cho);
  return null;
}
let cuaServer: { hua: Promise<void>; traLoi: () => void };
const dung = (url: string) => {
  window.history.replaceState(null, "", url);
  render(
    <Suspense fallback={null}>
      <TrangGia />
    </Suspense>,
  );
};
const lanCuoi = () => new URL(String(nav.replace.mock.lastCall?.[0]), "http://x").searchParams;

beforeEach(() => {
  let traLoi = () => {};
  const hua = new Promise<void>((r) => (traLoi = r));
  cuaServer = { hua, traLoi };
  nav.replace.mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/san-pham");
});

describe("đang chờ server", () => {
  it.each([
    ["đổi cách xem", { xem: "ma" }, "xem", "ma"],
    ["đổi kênh", { kenh: "tiktok" }, "kenh", "tiktok"],
  ] as const)("%s rồi gõ tìm ngay: đi qua router, không ghi History API, giữ cả hai thay đổi", async (_ten, doi, khoa, giaTri) => {
    dung("/san-pham");
    const ghi = vi.spyOn(window.history, "replaceState");
    await act(async () => hook.dat(doi));
    expect(hook.dangDoiKenh).toBe(true);
    await act(async () => hook.dat({ q: "kem" }));
    expect(ghi).not.toHaveBeenCalled();
    expect(nav.replace).toHaveBeenCalledTimes(2);
    expect(lanCuoi().get(khoa)).toBe(giaTri);
    expect(lanCuoi().get("q")).toBe("kem");
  });

  it("mở ngăn kéo / Điền nhanh lúc chờ bị bỏ qua; server trả lời xong thì mở được", async () => {
    dung("/san-pham");
    const day = vi.spyOn(window.history, "pushState");
    await act(async () => hook.dat({ xem: "ma" }));
    await act(async () => hook.moSanPham("p1"));
    await act(async () => hook.dat({ dien: true }));
    expect(day).not.toHaveBeenCalled();
    expect(hook.tt).toMatchObject({ sp: null, dien: false, xem: "ma" });
    await act(async () => cuaServer.traLoi());
    expect(hook.dangDoiKenh).toBe(false);
    await act(async () => hook.moSanPham("p1"));
    expect(day).toHaveBeenCalledTimes(1);
  });
});

describe("ô tìm do người dùng gõ không bị coi là tra SKU khi về server", () => {
  it("đổi cách xem khi đang tìm ⇒ URL về server mang tra=khong; không tìm gì thì không có dấu", async () => {
    dung("/san-pham");
    await act(async () => hook.dat({ q: "AKH09-02" }));
    await act(async () => hook.dat({ xem: "ma" }));
    expect(lanCuoi().get("tra")).toBe("khong");
    expect(ganDauKhongTraSku("/san-pham?xem=ma")).toBe("/san-pham?xem=ma");
  });
});

describe("trang gắn lại dưới URL đã có bộ lọc (Lùi về từ trang khác)", () => {
  it("lấy trạng thái theo URL chứ không theo dữ liệu cũ của server", () => {
    dung("/san-pham?xem=ma&loc=duoi-nguong&q=kem&sp=p1");
    expect(hook.tt).toMatchObject({ xem: "ma", tinhTrangMa: "duoi-nguong", q: "kem", sp: "p1" });
  });
});
