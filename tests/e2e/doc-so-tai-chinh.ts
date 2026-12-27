import { expect, type Locator, type Page } from "./fixture-cho-trang-stream-xong";

/**
 * Đọc số / chọn chip trên trang Tài chính (bố cục 5 tab) — dùng chung cho các spec e2e cũ đã chuyển sang giao diện
 * mới. Chỉ là cách TÌM phần tử; ý kiểm (số tiền, quyền, cảnh báo) nằm ở từng spec.
 */

/** "−35.000 ₫" → -35000; "480.000 ₫" → 480000. Đảo ngược `formatVnd()` (U+2212 MINUS SIGN hoặc "-"). */
export function docTienVnd(text: string): number {
  const am = /[-−]/.test(text);
  const chuSo = text.replace(/[^\d]/g, "");
  const n = chuSo === "" ? 0 : Number(chuSo);
  return am ? -n : n;
}

/**
 * Cột "Số tiền" (ô thứ hai) của một dòng bảng Lãi/Lỗ theo NHÃN HIỂN THỊ (vd "Giá vốn hàng bán", "Lợi nhuận gộp").
 * Bảng là lưới `role="row"`/`role="cell"`; nhãn khớp NGUYÊN VẸN (regex neo) để "Phí sàn" không trùng "Phí sàn đơn
 * hoàn/hủy". Tháng chưa có dữ liệu ⇒ tab hiện thẻ rỗng thay bảng — trả 0 (mốc hợp lệ trên DB sạch).
 *
 * `innerText` (chữ người dùng thấy): bản in ẩn chú thích dưới nhãn — không lẫn vào ô số.
 */
export async function docSoDongLaiLo(page: Page, nhan: string): Promise<number> {
  if ((await page.getByText(/Chưa có dữ liệu tháng/).count()) > 0) return 0;
  const thoat = nhan.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const dong = page
    .locator('[role="row"]')
    .filter({ has: page.getByText(new RegExp(`^${thoat}$`)) })
    .first();
  return docTienVnd(await dong.locator('[role="cell"]').nth(1).innerText());
}

/** Bấm một chip/đoạn trong nhóm nút (`role="group"` mang `aria-label`) của form F1/F2 — thay `Select` cũ. */
export async function chonTrongNhom(phamVi: Page | Locator, nhom: string, ten: string): Promise<void> {
  await phamVi.getByRole("group", { name: nhom, exact: true }).getByRole("button", { name: ten, exact: true }).click();
}

/**
 * Chọn loại khoản ở form "Ghi khoản tiền" (F2): đoạn chiều "Tiền vào | Tiền ra" rồi chip loại của chiều đó.
 */
export async function chonLoaiKhoanTien(phamVi: Page | Locator, chieu: "Tiền vào" | "Tiền ra", loai: string): Promise<void> {
  await chonTrongNhom(phamVi, "Chiều tiền", chieu);
  await chonTrongNhom(phamVi, "Loại khoản", loai);
}

/**
 * Mở form "Ghi khoản tiền" (F2, thêm mới) từ nút "+ Ghi khoản tiền" của khối Sổ quỹ (tab Tiền & quỹ) — chỗ thay
 * nút "+ Nhập quỹ" của bảng ghi tay `#ghi-tay` cũ. Trả về hộp thoại.
 */
export async function moFormGhiKhoanTien(page: Page): Promise<Locator> {
  await page.goto("/tai-chinh?tab=tien");
  await page.locator("#so-quy").getByRole("button", { name: "+ Ghi khoản tiền" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("heading", { name: "Ghi khoản tiền" }).waitFor();
  return dialog;
}

/**
 * Dòng Sổ quỹ (gộp) mang `moTa`: gõ vào ô "Tìm diễn giải…" để không phụ thuộc trang (20 dòng/trang, mới nhất
 * trước) trên DB e2e tích luỹ. Trả về locator các dòng khớp (kể cả nhóm "Đã ghi trước").
 */
export async function timDongSoQuy(page: Page, moTa: string): Promise<Locator> {
  const soQuy = page.locator("#so-quy");
  await soQuy.getByRole("searchbox").fill(moTa);
  return soQuy.getByTestId("so-quy-dong-chay-row").filter({ hasText: moTa });
}

/** Đi bằng phím Tab: ô vừa nhận con trỏ phải cuộn lên TRÊN chân form. Trả về các ô còn nằm khuất phía sau. */
async function cacOBiChanCheKhiNhanConTro(dialog: Locator): Promise<string[]> {
  return dialog.evaluate((hop) => {
    const chan = hop.querySelector('[data-slot="dialog-footer"]')!;
    const cacO = [...hop.querySelectorAll<HTMLElement>("input, textarea, button, [role=switch], [role=combobox]")].filter(
      (o) => !chan.contains(o) && o.tabIndex >= 0 && o.getBoundingClientRect().height > 8 && !o.matches(":disabled"),
    );
    const khuat: string[] = [];
    for (const o of cacO) {
      (document.activeElement as HTMLElement | null)?.blur();
      hop.scrollTop = 0;
      o.focus();
      const che = Math.round(o.getBoundingClientRect().bottom - chan.getBoundingClientRect().top);
      if (che > 1) khuat.push(`${o.tagName} ${o.textContent || o.id} (${che}px)`);
    }
    return khuat;
  });
}

/**
 * Chân form ghi tiền (Hủy/Lưu) phải dính đáy hộp thoại ở cả máy tính lẫn điện thoại: cuộn tới đâu hai nút cũng nằm trọn trong
 * hộp và bấm được, nền chân đục (nội dung không lộ qua), cuộn hết thì ô cuối không bị chân che. Tạm thu thấp
 * cửa sổ để form nào cũng phải cuộn; rồi kéo cao cho form nào cũng ngắn hơn màn: dưới 768px hộp vẫn phủ kín và chân
 * vẫn sát đáy màn. Đo xong trả lại cỡ cũ.
 */
export async function kiemChanFormDinhDay(dialog: Locator): Promise<void> {
  const page = dialog.page();
  const coCu = page.viewportSize();
  try {
    for (const khung of [
      { width: 1280, height: 360 },
      { width: 700, height: 480 },
      { width: 390, height: 480 },
    ]) {
      await page.setViewportSize(khung);
      for (const viTri of [0, 0.5, 1]) {
        // `toPass`: hộp thoại còn hiệu ứng mở/đổi cỡ thì đo lại, không đo giữa chừng.
        await expect(async () => {
          const do_ = await dialog.evaluate((hop, tiLe) => {
            hop.scrollTop = Math.round((hop.scrollHeight - hop.clientHeight) * tiLe);
            const chan = hop.querySelector('[data-slot="dialog-footer"]')!;
            const khungHop = hop.getBoundingClientRect();
            const khungChan = chan.getBoundingClientRect();
            const oTruoc = chan.previousElementSibling!.getBoundingClientRect();
            return {
              phaiCuon: hop.scrollHeight - hop.clientHeight,
              hoDay: Math.round(khungHop.bottom - khungChan.bottom),
              nenDuc: !/\/|rgba|transparent/.test(getComputedStyle(chan).backgroundColor),
              // So với cả chân form, không so với nút: nút Lưu đang khoá không nhận chuột nên không tự "trúng" được.
              nutBiChe: [...chan.querySelectorAll("button")].filter((nut) => {
                const k = nut.getBoundingClientRect();
                const x = k.left + k.width / 2;
                return [k.top + 2, k.bottom - 2].some((y) => !chan.contains(document.elementFromPoint(x, y)));
              }).length,
              cheOCuoi: Math.max(0, Math.round(oTruoc.bottom - khungChan.top)),
            };
          }, viTri);
          expect(do_.phaiCuon, "form phải cuộn thì phép đo mới có nghĩa").toBeGreaterThan(40);
          expect(do_, `màn ${khung.width}, cuộn ${viTri * 100}%`).toMatchObject({ hoDay: 0, nenDuc: true, nutBiChe: 0 });
          if (viTri === 1) expect(do_.cheOCuoi, "cuộn hết: ô cuối nằm trên chân form").toBe(0);
        }).toPass({ timeout: 5_000 });
      }
      expect(await cacOBiChanCheKhiNhanConTro(dialog), `màn ${khung.width}: ô nhận con trỏ bị chân form che`).toEqual([]);
    }
    // Dải chiều cao điện thoại: ô ghi chú nhiều dòng chỉ lộ MỘT PHẦN trên chân form ở vài chiều cao nhất định (mỗi form một
    // khoảng), lúc đó trình duyệt chỉ cuộn cho thấy con trỏ chứ không cho thấy cả ô.
    for (let height = 640; height <= 920; height += 20) {
      await page.setViewportSize({ width: 390, height });
      // Chờ hộp vẽ xong ở cỡ mới rồi đo ĐÚNG một lần: đo ngay (hay thử lại tới khi đạt) là đo nhầm bố cục cỡ cũ, xanh oan.
      await expect.poll(() => dialog.evaluate((hop) => hop.clientHeight)).toBe(height);
      await dialog.evaluate(() => new Promise<void>((xong) => requestAnimationFrame(() => requestAnimationFrame(() => xong()))));
      expect
        .soft(await cacOBiChanCheKhiNhanConTro(dialog), `màn 390×${height}: ô nhận con trỏ bị chân form che`)
        .toEqual([]);
    }
    for (const width of [390, 700, 767]) {
      const height = 1800;
      await page.setViewportSize({ width, height });
      await expect(async () => {
        const do_ = await dialog.evaluate((hop) => {
          const chan = hop.querySelector('[data-slot="dialog-footer"]')!;
          const k = hop.getBoundingClientRect();
          const khungChan = chan.getBoundingClientRect();
          return {
            phaiCuon: hop.scrollHeight > hop.clientHeight,
            hop: [k.left, k.top, k.width, k.height].map(Math.round),
            chan: [khungChan.left, khungChan.right, khungChan.bottom].map(Math.round),
          };
        });
        expect(do_, `màn ${width}, form ngắn hơn màn`).toEqual({
          phaiCuon: false,
          hop: [0, 0, width, height],
          chan: [0, width, height],
        });
      }).toPass({ timeout: 5_000 });
    }
  } finally {
    if (coCu) await page.setViewportSize(coCu);
  }
}
