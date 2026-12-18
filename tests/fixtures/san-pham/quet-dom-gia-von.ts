/**
 * Quét một cây DOM tìm dấu vết giá vốn / lãi: chữ hiển thị VÀ tên + giá trị mọi thuộc tính (data-*, title, aria-*,
 * class, id…). Dùng cho bản che: kết quả đúng phải là hai mảng rỗng. Có lệnh đối chứng ở nơi dùng (cùng bộ quét phải
 * BẮT được bản đủ quyền) để quét rỗng không bị coi là qua.
 */
export const CHU_CAM_GIA_VON = [/lãi/i, /biên/i, /giá vốn/i, /giá trị tồn/i, /theo vốn/i, /bán lỗ/i, /Pancake:/i, /Dùng số này/i];
export const THUOC_TINH_CAM_GIA_VON = /(^|[^a-z])(lai|bien|gia[-_]?von|giaVon|cost|costPrice|giaTriTon|laiChuaDu|margin|profit|pancake)([^a-z]|$)/i;

/**
 * `choPhep`: cụm chữ hợp lệ được bỏ đi trước khi quét (vd tên màn "Lãi/Lỗ" trong câu giải thích). Giá trị thuộc tính
 * `style` là CSS (có `margin`…), không phải dữ liệu, nên chỉ quét TÊN của nó.
 */
export function quetDomGiaVon(goc: HTMLElement, choPhep: readonly RegExp[] = []): { chu: string[]; thuocTinh: string[] } {
  const chu: string[] = [];
  const thuocTinh: string[] = [];
  const loc = (v: string) => choPhep.reduce((t, r) => t.replace(r, ""), v);
  for (const e of [goc, ...goc.querySelectorAll<HTMLElement>("*")]) {
    for (const a of Array.from(e.attributes)) {
      const gt = loc(a.value);
      if (THUOC_TINH_CAM_GIA_VON.test(a.name)) thuocTinh.push(`${e.tagName}[${a.name}]`);
      if (a.name !== "style" && THUOC_TINH_CAM_GIA_VON.test(gt)) thuocTinh.push(`${e.tagName}[${a.name}="${a.value}"]`);
      for (const c of CHU_CAM_GIA_VON) if (c.test(gt)) chu.push(`${e.tagName}[${a.name}="${a.value}"]`);
    }
  }
  const van = loc(goc.textContent ?? "");
  for (const c of CHU_CAM_GIA_VON) if (c.test(van)) chu.push(`text ${c}`);
  return { chu, thuocTinh };
}
