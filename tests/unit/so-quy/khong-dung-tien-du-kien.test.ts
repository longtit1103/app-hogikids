import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

/**
 * LƯỚI NGƯỢC. Quỹ là tiền THẬT đã vào/ra tài khoản. Kéo vào đây tiền DỰ KIẾN (thu theo
 * đơn đã giao) hay net sàn chốt còn nằm trong ví là đếm 2 lần với `TiktokPayment`/rút ví Shopee —
 * số quỹ phồng lên mà không test số nào khác đỏ vì mọi tổng vẫn "hợp lý".
 *
 * Đọc MÃ NGUỒN thay vì import: ta kiểm CÁI CHỮ, kể cả trong comment hay chuỗi.
 * ĐƯỢC PHÉP dùng: `tiktokPayment` (tiền về bank), `tiktokAdsSettlement`, `shopeeSettlement` lọc
 * type WITHDRAWAL.
 *
 * NGOẠI LỆ DUY NHẤT: `tien-ban-truc-tiep.ts` được đọc `prisma.order` — khách bán tại shop trả NGAY nên
 * cột `paidAtShop` là tiền THẬT. Lưới riêng bên dưới khoá HÌNH DẠNG của ngoại lệ: đúng HAI lượt đọc —
 * một `aggregate` (tổng cho thẻ Quỹ, chỉ `_sum` cột `paidAtShop`) và một `findMany` (từng đơn cho Sổ quỹ
 * dòng chạy, `select` chỉ id/mã đơn/`orderedAt`/`paidAtShop`) — cả hai đi CHUNG một hàm bộ lọc kênh
 * bán trực tiếp + COMPLETED. Nới thêm (đọc `itemsTotal`, thêm cột vào `select`, bỏ lọc kênh, lượt đọc
 * thứ ba, bộ lọc viết riêng…) là đỏ.
 */
const THU_MUC = path.resolve(__dirname, "../../../src/lib/so-quy");

/**
 * `vi-san/` + `ViTiktokConLai`: ô "Còn ở ví TikTok" (`src/lib/vi-san/`) đọc net sàn chốt ĐỂ HIỂN
 * THỊ riêng — một `import` ngược vào đây (alias hay relative, hàm hay kiểu) là con số ví, chưa phải
 * tiền quỹ, lọt vào số dư / dự báo / Excel Sổ quỹ.
 */
const CAM =
  /calcPnl|pnlOrderSelect|\b(?:prisma|db|tx)\.order\b|expectedIn|prisma\.tiktokSettlement\b|"REVENUE"|vi-san\/|ViTiktokConLai/;

/** Đệ quy (khuôn `khong-ro-ri-vao-pnl.test.ts`): lưới canh cả `src/lib/so-quy/**`, thư mục con cũng phải soi. */
function docTatCa(thuMuc: string, tienTo = ""): { file: string; noiDung: string }[] {
  const ra: { file: string; noiDung: string }[] = [];
  for (const ten of readdirSync(thuMuc)) {
    const duongDan = path.join(thuMuc, ten);
    const nhan = tienTo === "" ? ten : `${tienTo}/${ten}`;
    if (statSync(duongDan).isDirectory()) ra.push(...docTatCa(duongDan, nhan));
    else if (ten.endsWith(".ts")) ra.push({ file: nhan, noiDung: readFileSync(duongDan, "utf8") });
  }
  return ra;
}

/**
 * NỢ PHẢI TRẢ (10/2026): dư nợ thẻ (`du-no-the`, P4) và số dư ví ads trả trước (`so-du-vi-ads`) là số
 * ƯỚC TÍNH từ neo + giao dịch — không phải tiền đã rời/vào tài khoản. Quỹ chỉ trừ tiền thẻ lúc TRẢ THẺ
 * (`CARD_PAY`) và tiền ví lúc NẠP (`ADS_TOPUP`); lấy thêm dư nợ/số dư ví vào công thức là trừ hai lần.
 * Khoá riêng bốn file tính quỹ (thẻ, công thức, dòng chạy, dự báo) — module khác của Sổ quỹ (vd đối chiếu
 * số dư chốt) có thể cần đọc dư nợ để GIẢI THÍCH chênh, không cộng vào quỹ. Bắt mọi đường import (alias
 * hay relative) nhờ tiền tố thư mục `no-phai-tra/`.
 */
const CAM_SO_DU_TINH_TOAN = /no-phai-tra\/(du-no-the|so-du-vi-ads)/;
const FILE_CAM_SO_DU_TINH_TOAN = [
  "so-quy-queries.ts",
  "cong-thuc-so-quy.ts",
  "dong-chay-so-quy-queries.ts",
  "du-bao-quy-queries.ts",
];

/**
 * Phần nợ của từng nơi (`PhieuNhapNoDong`, `NhaCungCap`) là NGHĨA VỤ — quỹ chỉ trừ lúc trả (`SUPPLIER_PAY`). Đọc hai bảng
 * này vào quỹ là trừ tiền hàng hai lần. Cột `CashMovement.nhaCungCapId` cũng bị bắt: quỹ không phân biệt trả cho ai.
 */
const CAM_NO_THEO_NOI = /phieuNhapNoDong|nhaCungCap/i;

const NGOAI_LE_DON_HANG = "tien-ban-truc-tiep.ts";
const CASH_FLOW = path.resolve(__dirname, "../../../src/lib/reports/cash-flow.ts");
const LICH_TIEN_60_NGAY = path.resolve(__dirname, "../../../src/lib/tai-chinh/lich-tien-60-ngay.ts");
const QUY_TONG_QUAN = path.resolve(__dirname, "../../../src/lib/tai-chinh/doc-quy-tong-quan.ts");
/** Hoá đơn / tín dụng quảng cáo TikTok — xem ca dùng ở dưới. */
const CAM_BANG_TIKTOK_ADS = /tiktokAdsHoaDon|tiktokAdsTinDung|TiktokAdsHoaDon|TiktokAdsTinDung/;
const moiFile = docTatCa(THU_MUC);
/**
 * Ngoại lệ vẫn bị soi mọi token cấm KHÁC — chỉ riêng hai khuôn gọi `prisma.order` được gỡ (số lần gọi
 * mỗi khuôn do lưới hình dạng bên dưới đếm, gỡ hết ở đây không làm lọt lượt gọi thừa).
 */
const bo = (noiDung: string, file: string) =>
  file === NGOAI_LE_DON_HANG
    ? noiDung.replace(/\b(?:prisma|db)\.order\.(aggregate|findMany)\(/g, "")
    : noiDung;

/** Các cột DUY NHẤT lượt liệt kê đơn được lấy: khoá dòng, mã hiển thị, mốc quỹ, tiền khách đã trả. */
const COT_DON_CHO_PHEP = ["code", "id", "orderedAt", "paidAtShop"];
/** Tên hàm bộ lọc dùng chung — cả hai lượt đọc PHẢI đi qua nó, không lượt nào tự viết `where`. */
const BO_LOC_CHUNG = "dieuKienDonBanTrucTiep";

describe("src/lib/so-quy không dùng tiền dự kiến / net sàn chốt", () => {
  it("liệt kê được đủ file cần canh (lưới không bao giờ được rỗng)", () => {
    // cong-thuc-so-quy · lich-tra-no · so-quy-queries · khoan-vay-queries · tien-ban-truc-tiep ·
    // dong-chay-so-quy(-queries) — Sổ quỹ dạng dòng chạy cũng đọc tiền nên cũng phải bị soi.
    expect(moiFile.length).toBeGreaterThanOrEqual(4);
  });

  it.each(moiFile.map((f) => [f.file, f.noiDung] as const))(
    "%s không nhắc tới P&L / đơn hàng / tiền dự kiến",
    (file, noiDung) => {
      expect(bo(noiDung, file)).not.toMatch(CAM);
    }
  );

  /**
   * Hai file NGOÀI `src/lib/so-quy` của trang Tài chính mới (12/2026) dựng CHÍNH số quỹ ⇒ cùng luật: không tiền dự
   * kiến, không net sàn, không ví sàn, không P&L, không hoá đơn/tín dụng TikTok ads.
   * - Lịch tiền 60 ngày: chuỗi quỹ dự báo (dự báo 60 ngày + sổ tiết kiệm đáo hạn đứng riêng).
   * - Quỹ của Tổng quan: số quỹ hôm nay + "Sau khi trả hết nợ".
   * (Loader tab Tiền & quỹ CỐ Ý ngoài lưới: nó đọc ví TikTok cho khối "Tiền sàn" — hiển thị, không vào số quỹ.)
   */
  it.each([LICH_TIEN_60_NGAY, QUY_TONG_QUAN])("%s không nhắc tới P&L / đơn hàng / tiền dự kiến / bảng TikTok ads", (file) => {
    const noiDung = readFileSync(file, "utf8");
    expect(noiDung).not.toMatch(CAM);
    expect(noiDung).not.toMatch(CAM_BANG_TIKTOK_ADS);
  });

  it("ngoại lệ bán trực tiếp giữ ĐÚNG hình dạng: 1 tổng + 1 liệt kê, chung bộ lọc direct + COMPLETED", () => {
    const f = moiFile.find((x) => x.file === NGOAI_LE_DON_HANG);
    expect(f, "file ngoại lệ phải tồn tại — đổi tên thì sửa lưới").toBeDefined();
    const src = f!.noiDung;
    // Lượt tổng nhận `db` (bước bật nợ phải trả đọc trong transaction) — kiểu chỉ mở delegate đơn hàng, mặc định
    // prisma gốc; lượt liệt kê vẫn prisma gốc.
    expect(src.match(/\b(?:prisma|db|tx)\.\w+/g)).toEqual(["db.order", "prisma.order"]);
    expect(src).toMatch(/db: Pick<Prisma\.TransactionClient, "order"> = prisma\b/);
    expect(src.match(/\bdb\.order\.aggregate\(/g)).toHaveLength(1);
    expect(src.match(/prisma\.order\.findMany\(/g)).toHaveLength(1);

    // Lượt tổng: chỉ `_sum` cột tiền khách đã trả.
    expect(src).toMatch(/_sum:\s*\{\s*paidAtShop:\s*true\s*\}/);

    // Lượt liệt kê: đúng MỘT `select`, phẳng (không lồng quan hệ), chỉ các cột cho phép; cấm `include`.
    const selects = [...src.matchAll(/select:\s*\{([^{}]*)\}/g)].map((m) => m[1]);
    expect(selects).toHaveLength(1);
    expect(src.match(/select:/g)).toHaveLength(1);
    const cot = [...selects[0].matchAll(/(\w+):\s*true/g)].map((m) => m[1]).sort();
    expect(cot).toEqual(COT_DON_CHO_PHEP);
    expect(selects[0].replace(/\w+:\s*true/g, "")).toMatch(/^[\s,]*$/);
    expect(src).not.toMatch(/include:/);

    // Cả hai lượt đi qua CHUNG một bộ lọc, và bộ lọc đó khoá kênh direct + COMPLETED + mốc `orderedAt`.
    expect(src.match(/where:/g)).toHaveLength(2);
    expect(src.match(new RegExp(`where:\\s*${BO_LOC_CHUNG}\\(khoang\\)`, "g"))).toHaveLength(2);
    const thanBoLoc = src.match(new RegExp(`function ${BO_LOC_CHUNG}\\([^)]*\\)\\s*\\{([\\s\\S]*?)\\n\\}`));
    expect(thanBoLoc, "hàm bộ lọc chung phải tồn tại").not.toBeNull();
    expect(thanBoLoc![1]).toMatch(/channelId:\s*KENH_BAN_TRUC_TIEP/);
    expect(thanBoLoc![1]).toMatch(/status:\s*"COMPLETED"/);
    expect(thanBoLoc![1]).toMatch(/orderedAt:\s*khoang/);

    expect(src).not.toMatch(/itemsTotal|discount|platformFeeEst|netRevenue/);
  });

  it.each(FILE_CAM_SO_DU_TINH_TOAN.map((f) => [f] as const))(
    "%s không import số dư ước tính của nợ phải trả (dư nợ thẻ, số dư ví ads)",
    (file) => {
      const f = moiFile.find((x) => x.file === file);
      expect(f, `${file} phải tồn tại — đổi tên thì sửa lưới`).toBeDefined();
      expect(f!.noiDung).not.toMatch(CAM_SO_DU_TINH_TOAN);
    }
  );

  /**
   * Hoá đơn TikTok (`TiktokAdsHoaDon` — nguồn DƯ NỢ THẺ) và tín dụng TikTok tặng (`TiktokAdsTinDung` — chỉ Lãi/Lỗ đọc)
   * KHÔNG phải tiền rời tài khoản: quỹ chỉ trừ tiền thẻ lúc TRẢ THẺ (`CARD_PAY`). Một lần chép câu đọc hai bảng này
   * vào Sổ quỹ (hoặc trục Dòng tiền `cash-flow.ts`) là quỹ trừ hai lần tiền ads trả bằng thẻ, hoặc trừ cả phần TikTok
   * trả bằng tín dụng — mà không test số nào khác đỏ. Bắt cả delegate Prisma lẫn tên model.
   */

  it.each([
    ...moiFile.map((f) => [`so-quy/${f.file}`, f.noiDung] as const),
    ["reports/cash-flow.ts", readFileSync(CASH_FLOW, "utf8")] as const,
  ])("%s không đọc hoá đơn / tín dụng quảng cáo TikTok", (_file, noiDung) => {
    expect(noiDung).not.toMatch(CAM_BANG_TIKTOK_ADS);
  });

  it.each([
    ...moiFile.map((f) => [`so-quy/${f.file}`, f.noiDung] as const),
    ["reports/cash-flow.ts", readFileSync(CASH_FLOW, "utf8")] as const,
    ["tai-chinh/lich-tien-60-ngay.ts", readFileSync(LICH_TIEN_60_NGAY, "utf8")] as const,
    ["tai-chinh/doc-quy-tong-quan.ts", readFileSync(QUY_TONG_QUAN, "utf8")] as const,
  ])("%s không đọc phần nợ theo nơi", (_file, noiDung) => {
    expect(noiDung).not.toMatch(CAM_NO_THEO_NOI);
  });

  it("regex CAM_NO_THEO_NOI bắt delegate + tên bảng + cột (tự kiểm lưới)", () => {
    expect("await prisma.phieuNhapNoDong.aggregate({})").toMatch(CAM_NO_THEO_NOI);
    expect('FROM "NhaCungCap"').toMatch(CAM_NO_THEO_NOI);
    expect("where: { nhaCungCapId: id }").toMatch(CAM_NO_THEO_NOI);
    expect("await prisma.phieuNhapNo.findMany({})").not.toMatch(CAM_NO_THEO_NOI);
  });

  it("regex CAM_BANG_TIKTOK_ADS bắt delegate + tên model (tự kiểm lưới)", () => {
    expect("await prisma.tiktokAdsHoaDon.findMany({})").toMatch(CAM_BANG_TIKTOK_ADS);
    expect("await tx.tiktokAdsTinDung.aggregate({})").toMatch(CAM_BANG_TIKTOK_ADS);
    expect('FROM "TiktokAdsHoaDon"').toMatch(CAM_BANG_TIKTOK_ADS);
    expect("// Σ TiktokAdsTinDung.grantGomVat").toMatch(CAM_BANG_TIKTOK_ADS);
    expect("await prisma.tiktokAdsSettlement.findMany({})").not.toMatch(CAM_BANG_TIKTOK_ADS);
  });

  it("regex CAM_SO_DU_TINH_TOAN bắt alias lẫn relative, không bắt bộ lọc trừ quỹ (tự kiểm lưới)", () => {
    expect('import { duNoThe } from "@/lib/no-phai-tra/du-no-the";').toMatch(CAM_SO_DU_TINH_TOAN);
    expect('import { soDuViAds } from "../no-phai-tra/so-du-vi-ads";').toMatch(CAM_SO_DU_TINH_TOAN);
    expect('import type { X } from "@/lib/no-phai-tra/du-no-the-types";').toMatch(CAM_SO_DU_TINH_TOAN);
    expect('import { dieuKienChiPhiTruQuy } from "@/lib/no-phai-tra/dieu-kien-chi-phi-tru-quy";').not.toMatch(
      CAM_SO_DU_TINH_TOAN
    );
    expect('import { docNguCanhLoc } from "@/lib/no-phai-tra/doc-ngu-canh-loc";').not.toMatch(CAM_SO_DU_TINH_TOAN);
  });

  it("regex CAM bắt được các khuôn rò rỉ (tự kiểm lưới)", () => {
    expect('import { calcPnl } from "@/lib/reports/pnl";').toMatch(CAM);
    expect("await prisma.order.aggregate({})").toMatch(CAM);
    expect("await prisma.order.findMany({})").toMatch(CAM);
    expect("await db.order.aggregate({})").toMatch(CAM);
    expect("await tx.order.findMany({})").toMatch(CAM);
    expect("const x = cf.expectedIn;").toMatch(CAM);
    expect("await prisma.tiktokSettlement.aggregate({})").toMatch(CAM);
    expect('import { docViTiktokConLaiToiThieu } from "@/lib/vi-san/vi-tiktok-con-lai-toi-thieu-queries";').toMatch(CAM);
    expect('import { x } from "../vi-san/vi-tiktok-con-lai-toi-thieu";').toMatch(CAM);
    expect("const v: ViTiktokConLaiToiThieu | null = null;").toMatch(CAM);
    expect("// tiền còn trong ví Shopee chưa rút").not.toMatch(CAM);
    expect('where: { type: "REVENUE" }').toMatch(CAM);
    expect('where: { type: "WITHDRAWAL" }').not.toMatch(CAM);
    expect("await prisma.tiktokPayment.aggregate({})").not.toMatch(CAM);
  });
});
