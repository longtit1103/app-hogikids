import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * LƯỚI CÁCH LY (spec §4.7 + §5.7 Sổ quỹ). Bảng `CashMovement` (vay/góp vốn/bán trực tiếp/thu
 * khác/trả nợ/rút vốn) là DÒNG TIỀN thuần — chủ shop chốt 02/09: KHÔNG vào Lãi/Lỗ. Một `import` từ `cash-movements` lọt vào
 * `pnl.ts` (hay các file dựng dòng P&L, Dashboard, /kenh) là đủ để tiền vay thành "doanh thu", và
 * không test số nào khác đỏ vì tổng vẫn "hợp lý". Đọc MÃ NGUỒN thay vì import: ta kiểm CÁI CHỮ.
 *
 * Bảng `Loan` + module `src/lib/so-quy/**` nằm CÙNG trục đó: dư nợ gốc và số dư quỹ không bao giờ
 * được chạm vào Lãi/Lỗ. Riêng LÃI vay thì có — nhưng đi đường `Expense` danh mục `interest`, không
 * qua hai module trên, nên chữ "Lãi vay" (có dấu) ở `pnl-line-items.ts` cố ý KHÔNG bị bắt.
 *
 * `src/lib/reports/cash-flow.ts` (+ `cash-flow-theo-quyen.ts`) và `src/app/(app)/tai-chinh/page.tsx`
 * (render tab Dòng tiền) CỐ Ý nằm NGOÀI danh sách file bị canh (đúng chỗ dùng — trục dòng tiền); nhưng
 * module đó, qua `lib/no-phai-tra`, là cầu nối sang số quỹ — nên chính đường import tới nó bị cấm ở mọi
 * file bị canh (token `reports/cash-flow`, xem `CAM`). Lưới KHÔNG dựng đồ thị import đệ quy: chỉ canh
 * CHỮ ở danh sách file P&L, rẻ và đủ cho lỗ hổng thật (chỉ một module dòng tiền nằm cạnh các module P&L).
 */
const GOC = path.resolve(__dirname, "../../..");

// Bắt cả đường dẫn module (`cash-movements/…` · `so-quy/…` · `khoan-vay-…`) lẫn delegate Prisma
// (`prisma.cashMovement` · `prisma.loan`), không phân biệt hoa/thường. KHÔNG dùng token trần `quy`:
// nó có sẵn trong `pnl.ts` và `daily-series.ts` (chữ tiếng Việt), lưới sẽ đỏ oan.
//
// `DEPOSIT_OUT|DEPOSIT_IN`: hai giá trị `CashMovementKind` của tiền gửi tiết kiệm bắt buộc — thêm
// THẲNG literal (không chỉ bắt qua đường import module) vì đây là đúng bẫy CLAUDE.md bất biến #1 cảnh
// báo — một dòng `if (kind === "DEPOSIT_OUT") tongChi += amount` copy sang file P&L vẫn đọc được biến
// `kind`/`amount` có sẵn trong scope (không cần tự gõ `cashMovement`/`so-quy` ở CHÍNH file đó) nên
// bốn token gốc không chắc bắt được — phải khoá riêng hai literal này.
//
// `SAVINGS_OUT|SAVINGS_IN|lib/tiet-kiem`: y hệt luật trên cho sổ tiết kiệm SINH LÃI (09/2026). Token
// thứ ba CÓ tiền tố thư mục là CỐ Ý — `tiet-kiem` trần sẽ khớp cả href hợp lệ
// `/tai-chinh?tab=vay-no#tiet-kiem` mà `pnl-line-items.ts` BẮT BUỘC phải mang, làm lưới đỏ do
// chính thiết kế. `thuNhap` KHÔNG bị cấm: đường hợp lệ duy nhất đưa thu nhập vào P&L.
//
// `prisma.soTietKiem` (token THỨ TƯ) — spec §13 chỉ khai ba token, ĐO THẬT cho thấy thiếu: đọc sổ
// thẳng bằng delegate Prisma không lộ chữ nào của ba token trên, mà đó lại là đường rò rỉ NGẮN NHẤT.
// Khuôn `prisma\.loan\b` đang chạy sẵn cho trục khoản vay.
const CAM =
  // `paidAtShop` (23/09): tiền khách trả tại shop của đơn bán trực tiếp — nguồn Sổ quỹ, KHÔNG phải doanh
  // thu (P&L đã đọc itemsTotal/discount của chính đơn đó). Đọc thêm cột này ở P&L là đếm 2 lần.
  // `soDuChot|prisma\.soDuChotThang` (23/09, S6 #1): bản chốt số dư THẬT cuối tháng là thước đo của trục
  // dòng tiền — cùng luật với `CashMovement`, không bao giờ vào Lãi/Lỗ. Token có tiền tố `soDu` cố ý:
  // `chot` trần khớp chữ "chốt" tiếng Việt có sẵn khắp comment P&L, lưới sẽ đỏ oan.
  //
  // NỢ PHẢI TRẢ (10/2026): thẻ tín dụng, phiếu nhập còn nợ, ví ads trả trước, mã yêu cầu ghi — trục
  // dòng tiền thuần, P&L KHÔNG BAO GIỜ biết tới (Lãi/Lỗ không đổi một byte khi bật). Cùng hai khuôn như
  // sổ tiết kiệm: delegate Prisma (đường rò ngắn nhất) + literal kind (`if (kind === "CARD_PAY")` copy
  // sang file P&L đọc được biến có sẵn trong scope). `SUPPLIER_`/`CUTOVER_` là TIỀN TỐ cố ý — bắt cả hai
  // chiều mỗi cặp. `lib/no-phai-tra` có tiền tố thư mục cùng lý do `lib/tiet-kiem`.
  // Delegate KHÔNG kèm tiền tố `prisma.` (review P1): `tx.theTinDung` trong transaction cũng là đường
  // rò. `cardId` trần (§5.7/§7.11 "pnl.ts không đọc cardId"): P&L tự lọc `{ cardId: null }` là bỏ
  // chi phí trả bằng thẻ khỏi Lãi/Lỗ — chi phí vẫn là chi phí dù trả bằng gì.
  //
  // `phieuNhapNoDong` + `nhaCungCap` (12/2026): phần nợ của từng nơi trong phiếu và cột nơi nhận tiền của dòng
  // tiền — chỉ nói NỢ AI, không phải chi phí. Token trần (không `\b`) bắt cả delegate, tên model lẫn cột.
  //
  // `LAI_NHAP_GOC` (10/2026): lãi thấu chi ngân hàng cộng vào dư nợ — vế DÒNG TIỀN của cặp lãi kỳ. Lãi vào
  // P&L ĐÚNG MỘT LẦN qua `Expense` danh mục `interest`; đọc thêm dòng này ở P&L là lãi tính 2 lần.
  //
  // `tiktokAdsHoaDon` (10/2026): hoá đơn TikTok trừ thẻ là nguồn DƯ NỢ THẺ (dòng tiền) — chi phí ads vào P&L ĐÚNG
  // MỘT LẦN qua `Expense`; đọc thêm hoá đơn ở P&L là đếm 2 lần. (CỜ `i` ⇒ bắt cả tên model `TiktokAdsHoaDon`.)
  // Tín dụng TikTok tặng (`TiktokAdsTinDung`) CỐ Ý KHÔNG cấm: đó là đường hợp lệ duy nhất trừ phần ads trả bằng tín
  // dụng khỏi Lãi/Lỗ (`pnl.ts`).
  //
  // `reports\/cash-flow` + `"./cash-flow` (10/2026): module dòng tiền `src/lib/reports/cash-flow.ts` (và
  // `cash-flow-theo-quyen.ts`) kéo `lib/no-phai-tra` — một file P&L import nó là rò rỉ gián tiếp mà các token trên
  // không thấy (import qua một lớp). Có tiền tố thư mục / dấu nháy mở cố ý: chữ trần `cash-flow` khớp chú thích
  // có sẵn trong `pnl.ts` ("như cash-flow.ts") và lưới đỏ oan.
  /tiktokAdsHoaDon|LAI_NHAP_GOC|reports\/cash-flow|["']\.\/cash-flow|cash-movements|cashMovement|so-quy|khoan-vay|prisma\.loan\b|DEPOSIT_OUT|DEPOSIT_IN|SAVINGS_OUT|SAVINGS_IN|lib\/tiet-kiem|prisma\.soTietKiem\b|soDuChot|prisma\.soDuChotThang\b|paidAtShop|\.(theTinDung|kySaoKeThe|ganNenTangThe|phieuNhapNo|yeuCauGhi|viAdsTraTruoc)\b|phieuNhapNoDong|nhaCungCap|\bcardId\b|CARD_PAY|SUPPLIER_|CUTOVER_|ADS_TOPUP|lib\/no-phai-tra/i;

const FILE_CAM = [
  "src/lib/reports/pnl.ts",
  "src/lib/reports/pnl-line-items.ts",
  "src/lib/reports/pnl-line-tree.ts",
  "src/lib/reports/pnl-percent-base.ts",
  "src/lib/reports/platform-fee-breakdown.ts",
  "src/lib/reports/monthly-trend.ts",
  "src/lib/reports/daily-series.ts",
  "src/lib/reports/product-report.ts",
  "src/app/(app)/page.tsx",
  // Thêm 17/09 sau review đối kháng: file này đưa số P&L ra nút xuất
  // Excel mà vẫn nằm ngoài vòng canh suốt Phase 06 — đúng lỗ hổng mà ca dẫn xuất dưới đây sinh ra
  // để không bao giờ lặp lại.
  "src/components/bao-cao/report-export-buttons.tsx",
  // Trang chủ mới (11/2026) thay hàng KPI + biểu đồ cũ: gộp field `PnlBreakdown` thành "tiền đi đâu", thẻ số
  // và biểu đồ theo ngày — cùng nhóm bị canh.
  "src/lib/trang-chu/chia-chi-phi.ts",
  "src/lib/trang-chu/tai-du-lieu-trang-chu.ts",
  "src/components/trang-chu/tien-di-dau.tsx",
  "src/components/trang-chu/chi-so-dang-chon.tsx",
  "src/lib/reports/voucher-breakdown.ts",
  // Phân quyền (10/2026): DTO che lãi/COGS chiếu từ `PnlBreakdown` + sheet Excel dựng ở server.
  "src/lib/reports/pnl-che.ts",
  "src/lib/reports/bao-cao-sheet-rows.ts",
  // Thêm 10/2026: route xuất Excel báo cáo dựng sheet P&L ở server. (Giao diện trang Kênh nằm trọn trong
  // `THU_MUC_CAM` bên dưới — soi cả thư mục, không cần kê từng tệp.)
  "src/app/api/export/bao-cao/route.ts",
  // Trang Tài chính mới (12/2026): loader CHỈ P&L của thẻ Lợi nhuận ròng (Tổng quan) và của tab Lãi/Lỗ. Phần quỹ
  // của Tổng quan nằm ở file riêng (`doc-quy-tong-quan.ts`) để file P&L không bao giờ phải import sổ quỹ.
  "src/lib/tai-chinh/doc-lai-lo-tong-quan.ts",
  "src/lib/tai-chinh/doc-du-lieu-lai-lo.ts",
  // Giao diện Tổng quan + tab Lãi/Lỗ của trang Tài chính mới: dựng/hiện trực tiếp số P&L.
  "src/components/tai-chinh/lai-lo/tab-lai-lo.tsx",
  "src/components/tai-chinh/lai-lo/bang-lai-lo.tsx",
  "src/components/tai-chinh/lai-lo/bieu-do-12-thang.tsx",
  "src/components/tai-chinh/tong-quan/sparkline-lai-lo.tsx",
  "src/components/tai-chinh/tong-quan/the-lai-lo-tong-quan.tsx",
  "src/lib/tai-chinh/nhan-dong-lai-lo.ts",
  // Trang Kênh mới (12/2026): lãi sản phẩm theo kênh chia số Lãi/Lỗ của đơn về dòng hàng; tách hoàn/huỷ (dời khỏi
  // thư mục Marketing để trang Kênh dùng được) đếm đơn hoàn/huỷ cùng tập với Lãi/Lỗ.
  "src/lib/reports/lai-san-pham-theo-kenh.ts",
  "src/lib/reports/hoan-huy-tach.ts",
  "src/lib/reports/phan-loai-hoan-huy.ts",
  // Bộ đọc đơn theo KOC của trang Marketing (12/2026): lãi từng đơn lấy từ lõi Lãi/Lỗ nên cùng nhóm bị canh.
  "src/lib/reports/marketing/koc/doc-don-koc.ts",
];

/**
 * Ngoại lệ HẸP cho file P&L: đúng một câu import nguyên văn được gỡ trước khi soi `CAM` — mọi token cấm khác
 * vẫn bị soi. Ca dưới khoá ngoại lệ không mục: câu phải còn nguyên văn trong file (đổi/xoá ⇒ sửa lưới).
 *
 * Tab Lãi/Lỗ cũ (`tai-chinh/page.tsx`, ngoài vòng canh) đọc hai thứ này bên cạnh `calcPnl`; loader mới dời
 * nguyên hai lời gọi:
 * - `sumGmv` (Doanh số đặt hàng tham chiếu, Σ `itemsTotal` mọi đơn) sống trong module dòng tiền nhưng CHỈ đọc
 *   bảng đơn — không chạm `lib/no-phai-tra`/sổ quỹ; con số hiện cạnh bảng, không vào `PnlBreakdown`.
 * - `docCanhBaoTinDungTiktokTre` chỉ sinh một CÂU cảnh báo độ tươi ảnh chụp tín dụng TikTok — không số nào vào
 *   `PnlBreakdown`.
 *
 * Loader một kênh đọc `docMocM`: chỉ một NGÀY, để form chi phí ẩn danh mục server sẽ từ chối — không số tiền nào. Cùng
 * lý do cho `coHoSoViShopeeAds`: một CỜ có/không để form ghi quảng cáo chỉ đúng đường nạp, không đọc số dư ví.
 */
const NGOAI_LE_IMPORT: Record<string, readonly string[]> = {
  "src/lib/tai-chinh/doc-du-lieu-lai-lo.ts": [
    'import { sumGmv } from "@/lib/reports/cash-flow";',
    'import { docCanhBaoTinDungTiktokTre } from "@/lib/no-phai-tra/canh-bao-tin-dung-tiktok-tre";',
  ],
  "src/lib/kenh/doc-du-lieu-mot-kenh.ts": [
    'import { docMocM } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";',
    'import { coHoSoViShopeeAds } from "@/lib/no-phai-tra/shopee-ads-mot-duong-nap-the";',
  ],
};

/** Nội dung file sau khi gỡ đúng các câu import được miễn (mỗi câu một lần). */
function boNgoaiLe(file: string, noiDung: string): string {
  let ra = noiDung;
  for (const cau of NGOAI_LE_IMPORT[file] ?? []) ra = ra.replace(cau, "");
  return ra;
}

/**
 * File trong `THU_MUC_PNL` CÓ dấu hiệu P&L nhưng CỐ Ý ngoài `FILE_CAM` — kèm lý do. Ca dẫn xuất bỏ qua chúng; ca
 * riêng đòi mỗi mục còn tồn tại + còn dấu hiệu (miễn trừ cũ không lặng lẽ thành lỗ).
 */
const MIEN_TRU_DAN_XUAT: Record<string, string> = {
  "src/lib/tai-chinh/kieu-du-lieu-tai-chinh.ts":
    "chỉ KIỂU (import type, không truy vấn, không phép tính): hợp đồng chung của mọi tab gộp `PnlBreakdown` với kiểu " +
    "sổ quỹ/nợ phải trả — y như `tai-chinh/page.tsx` hôm nay trộn hai trục; số P&L do loader trong FILE_CAM dựng",
};

/**
 * Thư mục nơi MỌI file chạm số P&L phải sống — dùng cho ca DẪN XUẤT ở cuối file. Không gồm
 * `src/lib/so-quy`/`src/components/finance` (trục dòng tiền, đọc `cash-movements` là đúng việc).
 */
const THU_MUC_PNL = [
  "src/lib/reports",
  "src/components/bao-cao",
  "src/components/dashboard",
  "src/lib/trang-chu",
  "src/components/trang-chu",
  "src/components/kenh",
  "src/app/api/export/bao-cao",
  // Trang Tài chính mới (12/2026).
  "src/lib/tai-chinh",
  "src/components/tai-chinh/tong-quan",
  "src/components/tai-chinh/lai-lo",
];

/** Dấu hiệu "file này chạm số P&L" — bốn tên có thật trong `PnlBreakdown`/API dựng dòng. */
const DAU_HIEU_PNL = /PnlBreakdown|netProfit|financialIncome|buildPnlLineItems/;
/**
 * Thư mục soi TOÀN BỘ. Trang Kênh (12/2026): route + logic thuần + giao diện — trang chỉ bày số P&L theo kênh, không
 * file nào được đọc dòng tiền/sổ quỹ/khoản vay/thẻ.
 */
// Trang Sản phẩm (12/2026): lãi sản phẩm là phép tính riêng (doanh thu dòng − giá vốn hiện hành), không đọc sổ quỹ.
const THU_MUC_CAM = ["src/app/(app)/kenh", "src/lib/kenh", "src/components/kenh", "src/lib/san-pham", "src/components/san-pham"];

function docTatCa(duongDan: string): { file: string; noiDung: string }[] {
  const tuyetDoi = path.join(GOC, duongDan);
  if (statSync(tuyetDoi).isFile()) return [{ file: duongDan, noiDung: readFileSync(tuyetDoi, "utf8") }];
  const ra: { file: string; noiDung: string }[] = [];
  for (const ten of readdirSync(tuyetDoi)) ra.push(...docTatCa(path.join(duongDan, ten)));
  return ra;
}

describe("khoản tiền khác (CashMovement) không rò rỉ vào P&L", () => {
  const moiFile = [...FILE_CAM, ...THU_MUC_CAM].flatMap(docTatCa);

  it("liệt kê được đủ file cần canh (lưới không bao giờ được rỗng)", () => {
    // /kenh hiện có 2 file thật (page.tsx + [id]/page.tsx) — không giả định số lớn hơn.
    expect(moiFile.length).toBeGreaterThanOrEqual(FILE_CAM.length + 2);
    expect(moiFile.some((x) => x.file === "src/lib/kenh/kieu-du-lieu-kenh.ts")).toBe(true);
    expect(moiFile.some((x) => x.file.startsWith("src/components/kenh/"))).toBe(true);
  });

  it.each(moiFile.map((f) => [f.file, f.noiDung] as const))("%s không nhắc tới cash-movements / so-quy / Loan", (file, noiDung) => {
    expect(boNgoaiLe(file, noiDung)).not.toMatch(CAM);
  });

  it("ngoại lệ import hẹp: mỗi câu còn NGUYÊN VĂN đúng một lần trong file P&L được miễn", () => {
    for (const [file, cacCau] of Object.entries(NGOAI_LE_IMPORT)) {
      expect(moiFile.map((x) => x.file)).toContain(file);
      const noiDung = readFileSync(path.join(GOC, file), "utf8");
      for (const cau of cacCau) expect(noiDung.split(cau).length - 1, `${file}: ${cau}`).toBe(1);
    }
  });

  it("regex CAM bắt được mọi khuôn rò rỉ (tự kiểm lưới)", () => {
    expect('import { x } from "@/lib/cash-movements/cash-movement-queries";').toMatch(CAM);
    expect("await prisma.cashMovement.aggregate({})").toMatch(CAM);
    expect('from "../cash-movements/cash-movement-kinds"').toMatch(CAM);
    expect('import { tinhSoQuyThang } from "@/lib/so-quy/so-quy-queries";').toMatch(CAM);
    expect("await prisma.loan.findMany({})").toMatch(CAM);
    expect('from "@/lib/so-quy/khoan-vay-queries"').toMatch(CAM);
    // Bản chốt số dư cuối tháng — cả delegate Prisma lẫn tên hàm/kiểu đều phải bị bắt.
    expect("await prisma.soDuChotThang.findUnique({})").toMatch(CAM);
    expect("const dc = await doiChieuSoDuChot(range, soQuy);").toMatch(CAM);
    expect("// chốt số ở đây rồi in ra").not.toMatch(CAM);
    expect("const cashOut = 1; // tiền chi thật").not.toMatch(CAM);
    expect("// quy tắc lọc đơn hợp lệ").not.toMatch(CAM);
  });

  // Module dòng tiền `reports/cash-flow` kéo `lib/no-phai-tra`: import nó từ file P&L phải bị bắt (cả alias `@/`
  // lẫn relative cùng thư mục), còn chữ "cash-flow.ts" trong chú thích (có sẵn ở `pnl.ts`) thì KHÔNG.
  it("regex CAM bắt import module dòng tiền reports/cash-flow, không bắt chú thích nhắc tên file", () => {
    expect('import { computeCashFlow } from "@/lib/reports/cash-flow";').toMatch(CAM);
    expect('import type { CashFlow } from "@/lib/reports/cash-flow-theo-quyen";').toMatch(CAM);
    expect('import { computeCashFlow } from "./cash-flow";').toMatch(CAM);
    expect("// (object literal — như cash-flow.ts); caller gom opts động").not.toMatch(CAM);
  });

  // Tiền gửi tiết kiệm bắt buộc (bất biến #1): dòng nào NHẮC TỚI hai kind này trong file cấm cũng
  // phải bị bắt, kể cả khi câu đó không tự gõ lại "cashMovement"/"so-quy" (biến `kind`/`amount` có
  // thể đến từ một tham số hàm, không nhất thiết lộ ra tên module ngay tại chỗ đọc).
  it("regex CAM bắt riêng 2 kind tiền gửi bắt buộc DEPOSIT_OUT / DEPOSIT_IN", () => {
    expect('if (kind === "DEPOSIT_OUT") tongChi += amount;').toMatch(CAM);
    expect('const daNhanLai = row.kind === "DEPOSIT_IN";').toMatch(CAM);
    expect("const cashOut = 1; // tiền chi thật").not.toMatch(CAM);
  });

  // Lãi nhập gốc thấu chi: vế dòng tiền của cặp lãi kỳ — lãi đã vào P&L qua `Expense` `interest`, đọc thêm
  // dòng này là tính lãi 2 lần. Cờ hồ sơ `laiNhapGoc` (không gạch dưới) không bị bắt oan.
  it("regex CAM bắt literal LAI_NHAP_GOC, không bắt oan cờ laiNhapGoc", () => {
    expect('if (kind === "LAI_NHAP_GOC") chiPhiLai += amount;').toMatch(CAM);
    expect("const coNhap = loan.laiNhapGoc;").not.toMatch(CAM);
  });

  // Sổ tiết kiệm SINH LÃI (thêm 09/2026) nằm cùng trục cấm: P&L chỉ được biết bảng `ThuNhap`, không
  // bao giờ biết sổ tiết kiệm là gì (thiet-ke §4). Ba đường rò rỉ THẬT phải bắt được:
  //   1. hai literal kind mới — `if (kind === "SAVINGS_OUT") tongChi += amount` copy sang file P&L
  //      vẫn đọc được `kind`/`amount` có sẵn trong scope, không tự gõ lại tên module nào;
  //   2. import module `src/lib/tiet-kiem/` (alias `@/lib/tiet-kiem/...` LẪN relative nhiều cấp);
  //   3. đọc THẲNG sổ qua delegate Prisma `prisma.soTietKiem` — đường ngắn nhất và cũng là đường
  //      không lộ ra chữ nào của hai token trên.
  //
  // Hai ca ÂM ở cuối quan trọng ngang ca dương:
  //   - `#tiet-kiem` là href drill-down mà Phase 06 BẮT `pnl-line-items.ts` phải mang. Cấm token
  //     trần `tiet-kiem` là lưới tự đỏ do CHÍNH thiết kế, và lối thoát nhanh lúc đó là nới lưới —
  //     đúng cái phải tránh. Vì vậy token là `lib/tiet-kiem`, có tiền tố thư mục (khuôn
  //     `lib/marketing/` đang chạy ở lưới Marketing).
  //   - `thuNhap` CỐ Ý KHÔNG bị cấm: đó là đường HỢP LỆ DUY NHẤT đưa thu nhập ngoài bán hàng vào
  //     P&L, đối xứng với lãi vay đi qua `Expense` danh mục `interest`.
  it("regex CAM bắt riêng đường rò rỉ sổ tiết kiệm (SAVINGS_*, lib/tiet-kiem, delegate soTietKiem)", () => {
    expect('if (kind === "SAVINGS_OUT") tongChi += amount;').toMatch(CAM);
    expect('const nhanLaiGoc = row.kind === "SAVINGS_IN";').toMatch(CAM);
    expect('import { laiDuKien } from "@/lib/tiet-kiem/cong-thuc-lai-tiet-kiem";').toMatch(CAM);
    expect('import { soDuDangGui } from "../../../lib/tiet-kiem/so-tiet-kiem-queries";').toMatch(CAM);
    expect("await prisma.soTietKiem.findMany({})").toMatch(CAM);

    // ĐƯỜNG HỢP LỆ — lưới không được đỏ:
    expect('href: "/tai-chinh?tab=vay-no#tiet-kiem",').not.toMatch(CAM);
    expect("const incomes = await prisma.thuNhap.findMany({ where: { date: khoang } });").not.toMatch(CAM);
    expect("financialIncome: incomes.reduce((s, i) => s + i.amount, 0),").not.toMatch(CAM);
  });

  it("regex CAM bắt hoá đơn TikTok (nguồn nợ thẻ), KHÔNG bắt tín dụng TikTok tặng (đường hợp lệ vào P&L)", () => {
    expect("await prisma.tiktokAdsHoaDon.findMany({})").toMatch(CAM);
    expect('FROM "TiktokAdsHoaDon"').toMatch(CAM);
    expect("await prisma.tiktokAdsTinDung.findMany({ where: { ngay: khoang } })").not.toMatch(CAM);
    expect("// Σ TiktokAdsTinDung.grantGomVat").not.toMatch(CAM);
  });

  // Nợ phải trả: đọc thẳng hồ sơ qua delegate, nhắc literal kind mới, hay import module đều phải bị bắt.
  it("regex CAM bắt đường rò rỉ nợ phải trả (delegate, kind mới, lib/no-phai-tra)", () => {
    for (const ca of [
      "await prisma.theTinDung.findMany({})",
      "await prisma.kySaoKeThe.findFirst({})",
      "await prisma.ganNenTangThe.findMany({})",
      "await prisma.phieuNhapNo.aggregate({})",
      "await prisma.yeuCauGhi.findUnique({})",
      "await prisma.viAdsTraTruoc.findMany({})",
      'if (kind === "CARD_PAY") tongChi += amount;',
      'const traNcc = row.kind === "SUPPLIER_PAY";',
      'const hoan = row.kind === "SUPPLIER_REFUND";',
      'if (kind === "CUTOVER_ADJ_IN") thu += amount;',
      'const ra = kind === "CUTOVER_ADJ_OUT";',
      'if (kind === "ADS_TOPUP") chiAds += amount;',
      'import { daBatNoPhaiTra } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";',
      // Delegate qua `tx` của transaction (không lộ chữ `prisma.`) + lọc theo cột thẻ:
      "const soThe = await tx.theTinDung.count();",
      "await tx.viAdsTraTruoc.findMany({})",
      "where: { date: khoang, cardId: null },",
      "const quaThe = e.cardId !== null;",
      // Nợ của từng nơi: hai bảng + cột nơi nhận tiền của dòng tiền.
      "await prisma.phieuNhapNoDong.aggregate({})",
      'FROM "PhieuNhapNoDong"',
      "await tx.nhaCungCap.findMany({})",
      "where: { nhaCungCapId: { not: null } },",
    ]) {
      expect(ca).toMatch(CAM);
    }
    // ĐƯỜNG HỢP LỆ — P&L vẫn đọc Expense (kể cả dòng có cardId) theo ngày chi như mọi dòng khác:
    expect("const expenses = await prisma.expense.findMany({ where: { date: khoang } });").not.toMatch(CAM);
    expect("const ads = rows.filter((e) => e.categoryId === \"ads\");").not.toMatch(CAM);
  });

  // Lưới đọc theo DANH SÁCH CỐ ĐỊNH `FILE_CAM` — file mới KHÔNG tự động bị canh. Không có ca này
  // thì Phase sau tách `pnl.ts` thành hai file, quên khai, và lưới im lặng bỏ trống đúng chỗ nhạy
  // nhất (khuôn "lỗ #3" ở tests/unit/marketing/khong-ro-ri-vao-pnl.test.ts).
  //
  // CỐ Ý VẮNG `src/app/(app)/tai-chinh/page.tsx` và `src/lib/reports/cash-flow.ts` khỏi FILE_CAM: hai file đó là
  // trục DÒNG TIỀN, đọc `so-quy`/`cash-movements` là đúng việc. Thêm vào = lưới đỏ do thiết kế.
  /**
   * Ca DẪN XUẤT — thay cho ca cũ liệt kê tay (review đối kháng 17/09 chỉ ra nó là khẳng định ĐỒNG
   * NGHĨA: `phaiCo` là bản sao của `FILE_CAM` nên chỉ bắt được việc XOÁ một entry, còn THÊM một file
   * P&L mới mà quên khai thì vẫn xanh — đúng lỗ hổng mà chú thích của chính ca đó viện dẫn).
   *
   * Ở đây tập file bị canh được SUY RA từ nội dung thật của repo: quét các thư mục P&L (`THU_MUC_PNL`), lọc file có
   * nhắc `PnlBreakdown|netProfit|financialIncome|buildPnlLineItems`, rồi đòi tập đó ⊆ `FILE_CAM`.
   * Tách `pnl.ts` thành hai file, hoặc thêm một loader P&L mới, mà quên khai ⇒ ca này ĐỎ ngay.
   */
  it("mọi thư mục của THU_MUC_PNL còn tồn tại — đổi tên/dời thư mục phải sửa lưới, không được rơi khỏi lưới lặng lẽ", () => {
    for (const d of THU_MUC_PNL) expect(existsSync(path.join(GOC, d)), d).toBe(true);
  });

  it("mọi file chạm số P&L trong các thư mục báo cáo đều nằm trong FILE_CAM (lưới tự mở rộng)", () => {
    const chamPnl = THU_MUC_PNL.flatMap(docTatCa)
      .filter((f) => DAU_HIEU_PNL.test(f.noiDung))
      .map((f) => f.file);

    // Non-vacuity: phải quét ra một tập ĐÁNG KỂ, không phải mảng rỗng vì đường dẫn sai.
    expect(chamPnl.length).toBeGreaterThanOrEqual(10);

    const chuaKhai = chamPnl.filter((f) => !FILE_CAM.includes(f) && !(f in MIEN_TRU_DAN_XUAT));
    expect(chuaKhai).toEqual([]);
  });

  it("miễn trừ ca dẫn xuất không mục: file còn tồn tại, còn dấu hiệu P&L, không nằm trong FILE_CAM", () => {
    for (const [file, lyDo] of Object.entries(MIEN_TRU_DAN_XUAT)) {
      expect(lyDo.length).toBeGreaterThan(20);
      expect(FILE_CAM).not.toContain(file);
      expect(DAU_HIEU_PNL.test(readFileSync(path.join(GOC, file), "utf8")), file).toBe(true);
    }
  });
});
