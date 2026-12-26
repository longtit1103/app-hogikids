import type ts from "typescript";

import { viTriGhiDeGiaVonNgoaiLuat } from "./nhan-dien-ghi-gia-von-ast";
import { phanTichFile, TEN_CONG_GIA_VON, type NutTho, type PhanTichFile, type ThamChieu } from "./nut-cap-file-ghi-gia-von-ast";
import { coUseServerBatKy, docCay, laFileUseServer } from "./phan-tich-cong-bang-ast";

export { TEN_CONG_GIA_VON };

/**
 * Luật lưới "mọi đường ghi giá vốn (`Variant.costPrice`) trong mã ứng dụng phải gọi `kiemQuyenXemGiaVon(...)` TRƯỚC câu
 * ghi đầu tiên". Vì sao cần: quyền `san-pham:sua` cho phép sửa sản phẩm, nhưng giá vốn là thông tin chỉ người có
 * `gia-von-loi-nhuan:xem` được thấy/đổi — nhân viên thiếu quyền xem mà ghi được giá vốn là rò + sửa số tiền ngoài tầm.
 * Cổng `congAction("san-pham:sua")` KHÔNG đủ; mỗi đường ghi giá vốn phải tự gọi cổng giá vốn. Mọi câu ghi `variant` (kể cả
 * không chạm cột giá vốn) đều bị coi là đường ghi giá vốn — như bản trước, chủ ý bảo thủ.
 *
 * Cách làm (cây cú pháp, không regex dòng): câu ghi ở `nhan-dien-ghi-gia-von-ast.ts`, nút cấp file ở
 * `nut-cap-file-ghi-gia-von-ast.ts`.
 *  1. Nút "ghi trực tiếp" khi chứa câu ghi giá vốn (mọi dạng truy cập model / bí danh / ghi lồng / SQL thô).
 *  2. "Chạm ghi" lan theo THAM CHIẾU (gọi, callback, hằng, `import()` động) tới nút cùng file hoặc nút của file khác
 *     trong `src/` — import `@/…`, tương đối, đuôi `.js`, namespace, mặc định, barrel `export … from` / `export * from` /
 *     `export * as ns from` (điểm cố định). KHÔNG lan qua: nhóm ngoại lệ (luật 5 tự khoá), export của file action (lối
 *     vào tự có cổng — luật 3 soi riêng; trang truyền tham chiếu action làm prop không phải là ghi).
 *  3. MỌI nút export chạm ghi (action, route, trang, component server, `proxy`, thư viện…) trừ thư viện
 *     `src/lib/gia-von/**` và nhóm ngoại lệ: phải có lời gọi cổng hợp lệ đứng TRƯỚC tham chiếu chạm ghi đầu tiên — import
 *     từ module cổng, không bị tên cục bộ che, nằm thẳng trong thân (không trong closure), được `await` và kết quả được
 *     dùng. Đối tượng/lớp: soi TỪNG phương thức.
 *  4. Ghi TRỰC TIẾP ngoài file action `"use server"` và ngoài `src/lib/gia-von/**` ⇒ vi phạm (có cổng cũng không được).
 *     Câu lệnh cấp file chạm ghi ⇒ luôn vi phạm.
 *  5. Nhóm ingest/Bronze (`DUONG_DAN_NGOAI_LUAT`) được miễn 3–4 nhưng: không ghi đè `costPrice` ở vế cập nhật (dữ liệu
 *     không tĩnh coi như có thể mang `costPrice`; SQL `UPDATE … costPrice` kể cả `ON CONFLICT DO UPDATE`), và không gọi
 *     đường ghi giá vốn ngoài nhóm.
 *
 * GIỚI HẠN đã biết (lưới cú pháp, không chạy mã — soát người là lớp còn lại): cổng trong nhánh không bao giờ chạy
 * (`if (false)`), kiểm `ok` sai chiều, model lấy bằng khoá động (`prisma[tenModel]`), bí danh model/client rồi truyền
 * bí danh đó đi tiếp, dữ liệu ghi KHÔNG tĩnh qua model khác (`product.update({ data: bien })`), SQL ghép từ nhiều mảnh
 * chuỗi, lời gọi qua đối tượng/biến trung gian giữa các file, và ingest prefill vế TẠO bằng giá do người gọi truyền vào
 * (chấp nhận: ingest chỉ được gọi từ đường máy).
 *
 * Thuần: nhận bản đồ {đường dẫn tương đối → mã nguồn}, trả danh sách vi phạm — để tự kiểm bằng mã đột biến.
 */

/** Nhóm đường ghi giá vốn KHÔNG đi qua cổng người dùng — mỗi nhóm một lý do; thêm nhóm mới phải có lý do ở đây. */
export const DUONG_DAN_NGOAI_LUAT: Readonly<Record<string, string>> = {
  "src/lib/ingest/": "ingest Pancake: bearer INGEST_SECRET, không có người dùng; chỉ prefill costPrice khi TẠO, không bao giờ ghi đè khi UPDATE",
  "src/app/api/ingest/": "route ingest xác thực bearer INGEST_SECRET (lưới route-ingest riêng soi); không có người dùng",
  "src/lib/bronze/": "dựng lại Silver từ kho thô: chỉ cột máy, không đụng costPrice (APP-OWNED)",
};

const THU_VIEN_GHI_DUOC_PHEP = "src/lib/gia-von/";
const DUOI_THU = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", "/index.ts", "/index.tsx", "/index.js"];

type Nut = NutTho & { rel: string };

/** Bộ nhớ đệm phân tích theo (đường dẫn, mã, tập file): mẫu đột biến chỉ đổi một file nên không phải dựng lại cả `src/`. */
const DEM = new Map<string, { ma: string; sf: ts.SourceFile; pt: PhanTichFile; khoaTim: string }>();

export type KetQuaPhanTichGhiGiaVon = { viPham: string[]; duongAction: string[] };

export function viPhamGhiGiaVon(nguon: ReadonlyMap<string, string>): string[] {
  return phanTichGhiGiaVon(nguon).viPham;
}

/** Các nút export chạm ghi phải qua cổng (đếm đường — lưới không được xanh suông vì tập rỗng). */
export function duongGhiGiaVonCuaAction(nguon: ReadonlyMap<string, string>): string[] {
  return phanTichGhiGiaVon(nguon).duongAction;
}

export function phanTichGhiGiaVon(nguon: ReadonlyMap<string, string>): KetQuaPhanTichGhiGiaVon {
  const timFile = (goc: string): string | null => {
    for (const d of DUOI_THU) if (nguon.has(goc + d)) return goc + d;
    return null;
  };
  // Khoá đệm gồm cả tập file (kết quả phân giải import phụ thuộc file nào tồn tại).
  const khoaTim = [...nguon.keys()].sort().join("\n");

  const phanTich = new Map<string, { sf: ts.SourceFile; pt: PhanTichFile }>();
  const nut = new Map<string, Nut>();
  const nutCuaFile = new Map<string, string[]>();
  for (const [rel, ma] of nguon) {
    let c = DEM.get(rel);
    if (!c || c.ma !== ma || c.khoaTim !== khoaTim) {
      const sf = docCay(ma, rel);
      c = { ma, sf, pt: phanTichFile(rel, sf, timFile), khoaTim };
      DEM.set(rel, c);
    }
    phanTich.set(rel, { sf: c.sf, pt: c.pt });
    const ds: string[] = [];
    for (const n of c.pt.nut) {
      nut.set(`${rel}#${n.ten}`, { ...n, rel });
      ds.push(`${rel}#${n.ten}`);
    }
    nutCuaFile.set(rel, ds);
  }

  /** Nút mà `rel#ten` trỏ tới — đi qua re-export có tên và `export *` (giới hạn độ sâu chống vòng). */
  const giaiXuat = (rel: string, ten: string, sau = 0): string | null => {
    if (sau > 12) return null;
    if (nut.has(`${rel}#${ten}`)) return `${rel}#${ten}`;
    const pt = phanTich.get(rel)?.pt;
    if (!pt) return null;
    const bd = pt.biDanh.get(ten);
    if (bd && !(bd.rel === rel && bd.ten === ten)) return giaiXuat(bd.rel, bd.ten, sau + 1);
    for (const r of pt.xuatHet) {
      const k = giaiXuat(r, ten, sau + 1);
      if (k) return k;
    }
    return null;
  };
  /** File mà tên `ns` của file `rel` trỏ tới: `import * as ns`, hoặc tên import vốn là `export * as ns` ở file khác. */
  const fileKhongGian = (rel: string, ns: string): string | null => {
    const pt = phanTich.get(rel)!.pt;
    const r = pt.khongGian.get(ns);
    if (r) return r;
    const nb = pt.nhap.get(ns);
    return nb ? (phanTich.get(nb.rel)?.pt.xuatKhongGian.get(nb.ten) ?? null) : null;
  };

  /** Các nút đích của một tham chiếu: `import()` động ⇒ mọi nút của file; `ns.ten`; cùng file; import có tên/mặc định. */
  const dich = (n: Nut, g: ThamChieu): string[] => {
    if (g.tep !== undefined) return nutCuaFile.get(g.tep) ?? [];
    if (g.ns !== undefined) {
      const f = fileKhongGian(n.rel, g.ns);
      const k = f ? giaiXuat(f, g.ten) : null;
      return k ? [k] : [];
    }
    if (nut.has(`${n.rel}#${g.ten}`)) return [`${n.rel}#${g.ten}`];
    const nb = phanTich.get(n.rel)!.pt.nhap.get(g.ten);
    const k = nb ? giaiXuat(nb.rel, nb.ten) : null;
    return k ? [k] : [];
  };

  const ngoaiLuat = (rel: string) => Object.keys(DUONG_DAN_NGOAI_LUAT).some((p) => rel.startsWith(p));
  const laFileAction = (rel: string) => {
    const sf = phanTich.get(rel)!.sf;
    return laFileUseServer(sf) || coUseServerBatKy(sf);
  };
  // Không lan "chạm ghi" QUA: (a) nhóm ngoại lệ — luật 5 khoá riêng; (b) export của file action — lối vào tự có cổng
  // (luật 3), trang truyền tham chiếu action làm prop không phải là ghi.
  const chanLan = (k: string) => {
    const n = nut.get(k)!;
    return ngoaiLuat(n.rel) || (n.xuat && laFileAction(n.rel));
  };
  const chamGhi = new Set<string>();
  const chamQua = (k: string, n: Nut, g: ThamChieu) => dich(n, g).some((d) => d !== k && chamGhi.has(d) && !chanLan(d));

  // Điểm cố định: nút "chạm ghi" = ghi trực tiếp hoặc tham chiếu nút chạm ghi.
  for (const [k, n] of nut) if (n.truc !== null) chamGhi.add(k);
  for (let doi = true; doi; ) {
    doi = false;
    for (const [k, n] of nut) {
      if (chamGhi.has(k)) continue;
      if (n.thamChieu.some((g) => chamQua(k, n, g))) {
        chamGhi.add(k);
        doi = true;
      }
    }
  }

  const vp: string[] = [];
  const duongAction: string[] = [];

  for (const [rel, { sf }] of phanTich) {
    if (!ngoaiLuat(rel)) continue;
    for (const vt of viTriGhiDeGiaVonNgoaiLuat(sf)) {
      vp.push(`${rel}:${sf.getLineAndCharacterOfPosition(vt).line + 1}: nhóm ngoại lệ ghi đè costPrice ở vế CẬP NHẬT (chỉ được prefill khi tạo)`);
    }
  }

  for (const [k, n] of nut) {
    if (ngoaiLuat(n.rel)) {
      // Nhóm ngoại lệ gọi đường ghi giá vốn NGOÀI nhóm (vd thư viện `src/lib/gia-von`) ⇒ hết lý do được miễn.
      const goiRa = n.thamChieu.some((g) => dich(n, g).some((d) => d !== k && chamGhi.has(d) && !ngoaiLuat(nut.get(d)!.rel)));
      if (goiRa) vp.push(`${k}: nhóm ngoại lệ gọi đường ghi giá vốn ngoài nhóm`);
      continue;
    }
    if (!chamGhi.has(k) || n.chiLan) continue;
    if (n.capFile) {
      vp.push(`${k}: câu lệnh cấp file chạm ghi giá vốn (chạy lúc nạp module, không qua cổng nào)`);
      continue;
    }
    const laAction = laFileAction(n.rel);
    const thuVien = n.rel.startsWith(THU_VIEN_GHI_DUOC_PHEP);
    // Ghi TRỰC TIẾP chỉ được ở action hoặc thư viện giá vốn — route/trang/thư viện khác ghi thẳng là sai chỗ dù có cổng.
    if (!laAction && !thuVien && n.truc !== null) {
      vp.push(`${k}: ghi thẳng Variant ngoài action "use server" và ngoài ${THU_VIEN_GHI_DUOC_PHEP}`);
      continue;
    }
    // Lối vào = MỌI nút export ngoài thư viện giá vốn. Nút không export: bị soi qua nút export tham chiếu nó.
    if (!n.xuat || thuVien) continue;
    const viTriGhi = Math.min(
      ...[n.truc, ...n.thamChieu.map((g) => (chamQua(k, n, g) ? g.vitri : null))].filter((x): x is number => x !== null),
    );
    duongAction.push(k);
    if (n.cong === null) vp.push(`${k}: ghi giá vốn mà KHÔNG gọi ${TEN_CONG_GIA_VON}`);
    else if (n.cong > viTriGhi) vp.push(`${k}: ${TEN_CONG_GIA_VON} đứng SAU câu ghi giá vốn đầu tiên`);
  }
  return { viPham: [...new Set(vp)].sort(), duongAction: duongAction.sort() };
}
