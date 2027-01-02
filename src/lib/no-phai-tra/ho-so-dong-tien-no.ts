import { format, startOfDay } from "date-fns";

import type { Prisma } from "@/generated/prisma/client";

import type { CashMovementKindTatCa } from "@/lib/cash-movements/cash-movement-kinds";
import { formatVnd } from "@/lib/format";
import { docNguCanhLoc } from "@/lib/no-phai-tra/doc-ngu-canh-loc";
import { docGiaoDichThe, docKyNeoThe } from "@/lib/no-phai-tra/du-no-the";
import type { GiaoDichThe, KyNeo } from "@/lib/no-phai-tra/ky-sao-ke";
import { docPhieuConNo, docPhieuTheoId, khoaCacPhieu } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import { conNoCuaNoi, traChuaGhiTen, tranKhongGhiTen } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import { denChoCongTheDaDong, xetTraVaoTheDaDong } from "@/lib/no-phai-tra/the-da-dong-con-no";
import { khoaThe } from "@/lib/no-phai-tra/the-tin-dung-queries";
import { khoaNgayVn } from "@/lib/so-quy/dong-chay-so-quy";
import { HAN_CHO_KHOA_DONG_TIEN_MS, khoaDongTienCoHan } from "@/lib/so-quy/khoa-dong-tien-co-han";

/**
 * Cổng HỒ SƠ NỢ của một dòng `CashMovement` loại nợ phải trả (`CARD_PAY`, `SUPPLIER_PAY`,
 * `SUPPLIER_REFUND`, `ADS_TOPUP`) — dùng chung cho action ghi tay thường (tạo/sửa/xoá) và khôi phục
 * thùng rác, để hai đường không bao giờ lệch luật (spec §5.3, §5.7, §5.8).
 *
 * Khuôn y hệt trục khoản vay (`vi-tu-du-no.ts`): KHOÁ dòng cha `FOR UPDATE` TRƯỚC, rồi mới đọc trạng
 * thái cha (ReadCommitted ⇒ câu đọc sau khi giành khoá thấy bản đã commit mới nhất). Không khoá thì
 * lượt đóng thẻ / huỷ phiếu chạy song song đọc trạng thái cũ: trả thẻ lọt vào thẻ vừa đóng, trả tiền
 * hàng lọt vào phiếu vừa huỷ.
 *
 * THỨ TỰ KHOÁ CỐ ĐỊNH: `TheTinDung` → `PhieuNhapNo` → `ViAdsTraTruoc`, trong mỗi bảng sắp theo id. Một
 * dòng thường chỉ chạm MỘT bảng, nhưng lượt SỬA có thể chuyển dòng từ thẻ sang phiếu (đổi `CARD_PAY` ⇒
 * `SUPPLIER_PAY`) hay `ADS_TOPUP` nạp bằng thẻ chạm cả thẻ lẫn ví — một thứ tự toàn cục là cách duy nhất
 * để hai lượt không giữ chéo nhau. Không bao giờ đi cùng khoá `Loan`/`SoTietKiem`: action thường cấm đổi
 * dòng giữa nhóm loại cũ và nhóm nợ phải trả.
 */

/** Ba khoá hồ sơ nợ của một dòng tiền (null = không gắn). */
export type KhoaHoSoNo = { cardId: string | null; phieuNhapId: string | null; viAdsId: string | null };

/** Một phía (trước/sau) của lượt ghi: kind + khoá hồ sơ + nơi nhận tiền + ngày + số tiền. */
export type DongHoSoNo = KhoaHoSoNo & {
  nhaCungCapId: string | null;
  kind: CashMovementKindTatCa;
  date: Date;
  amount: number;
};

/** Lượt ghi bị từ chối vì hồ sơ nợ — NÉM trong transaction (return = COMMIT). */
export class LoiHoSoNo extends Error {
  constructor(
    message: string,
    public readonly field: "cardId" | "phieuNhapId" | "viAdsId" | "nhaCungCapId" | "date" | "amount" | "id",
    public readonly code:
      | "THE_DA_DONG"
      | "PHIEU_DA_HUY"
      | "KHONG_TIM_THAY_HO_SO"
      | "TRUOC_NGAY_NEO_VI"
      | "TRUOC_NGAY_NEO_THE"
      | "DA_CO_HO_SO_VI_ADS"
      | "HOAN_VUOT_DA_TRA"
      | "NOI_KHONG_TRONG_PHIEU"
      | "THIEU_NOI"
  ) {
    super(message);
    this.name = "LoiHoSoNo";
  }
}

function sapKhacNull(ids: readonly (string | null)[]): string[] {
  return [...new Set(ids.filter((x): x is string => x !== null))].sort();
}

/** Khoá `FOR UPDATE` các ví ads trả trước theo thứ tự id (khuôn `khoaCacPhieu`). */
async function khoaCacViAds(tx: Prisma.TransactionClient, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  await khoaDongTienCoHan(
    tx,
    ids.map((id) => () => tx.$queryRaw`SELECT id FROM "ViAdsTraTruoc" WHERE id = ${id} FOR UPDATE`),
    HAN_CHO_KHOA_DONG_TIEN_MS,
  );
}

/** Khoá mọi hồ sơ nợ mà các phía của lượt ghi chạm tới — gọi TRƯỚC mọi lượt đọc trạng thái hồ sơ. */
export async function khoaHoSoNo(tx: Prisma.TransactionClient, phia: readonly KhoaHoSoNo[]): Promise<void> {
  for (const cardId of sapKhacNull(phia.map((p) => p.cardId))) await khoaThe(tx, cardId);
  await khoaCacPhieu(tx, sapKhacNull(phia.map((p) => p.phieuNhapId)));
  await khoaCacViAds(tx, sapKhacNull(phia.map((p) => p.viAdsId)));
}

/**
 * Thẻ phải còn và CHƯA đóng — dùng cho khoản chi trừ thẻ (`Expense.cardId`): thẻ đóng không nhận thêm chi
 * phí nào. Đường dòng tiền dùng `kiemTheChoDongTien` (có lối trả nốt nợ của thẻ đóng).
 */
async function kiemTheConMo(tx: Prisma.TransactionClient, cardId: string): Promise<void> {
  const the = await tx.theTinDung.findUnique({ where: { id: cardId }, select: { closedAt: true, ten: true } });
  if (!the) throw new LoiHoSoNo("Không tìm thấy thẻ — tải lại trang", "cardId", "KHONG_TIM_THAY_HO_SO");
  if (the.closedAt !== null) {
    throw new LoiHoSoNo(
      `Thẻ ${the.ten} đã đóng — không ghi, sửa hay xoá dòng tiền của thẻ đã đóng`,
      "cardId",
      "THE_DA_DONG",
    );
  }
}

/**
 * Cổng thẻ của ĐƯỜNG DÒNG TIỀN (`kiemHoSoNo`): thẻ mở ⇒ qua; thẻ ĐÃ ĐÓNG (`xetTraVaoTheDaDong`) ⇒
 *  - dòng MỚI vào thẻ (tạo, khôi phục thùng rác, chuyển từ thẻ/loại khác sang) chỉ là `CARD_PAY` khi thẻ còn nợ
 *    > 0 và ngày trả sau ngày chốt neo — ads về muộn gán thẻ đóng theo đúng lịch sử mốc gắn, đây là lối DUY NHẤT
 *    tất toán phần nợ đó. KHÔNG kẹp số trả: dư nợ là ước tính, trả vượt hiện thành "trả thừa" ở chỉ báo thẻ đóng;
 *  - lần `CARD_PAY` ĐÃ CÓ của chính thẻ: xoá / sửa giảm / sửa tăng đều được (dư nợ chỉ quay về số trước đó);
 *    chuyển nó ra khỏi thẻ hay đổi loại thì chặn; dòng loại khác của thẻ đóng không sửa/xoá được.
 * Dư nợ chỉ đọc cho ca dòng MỚI, TRONG transaction, sau khoá thẻ (`khoaHoSoNo` chạy trước): lượt trả song song
 * thứ hai chờ khoá rồi thấy nợ đã giảm. Đường `Expense.cardId` (`khoaVaKiemCacTheConMo`) KHÔNG đi qua đây —
 * khoản chi vào thẻ đóng vẫn bị chặn tuyệt đối.
 */
async function kiemTheChoDongTien(
  tx: Prisma.TransactionClient,
  cardId: string,
  truoc: DongHoSoNo | null,
  sau: DongHoSoNo | null,
): Promise<void> {
  const the = await tx.theTinDung.findUnique({ where: { id: cardId }, select: { closedAt: true, ten: true } });
  if (!the) throw new LoiHoSoNo("Không tìm thấy thẻ — tải lại trang", "cardId", "KHONG_TIM_THAY_HO_SO");
  if (the.closedAt === null) return;
  // Chỉ đọc dư nợ khi lượt ghi đưa một lần trả MỚI vào chính thẻ này; sửa/xoá dòng đã có của thẻ không cần dư nợ,
  // mọi ca khác pure function chặn ngay.
  const coTheNhan = sau?.kind === "CARD_PAY" && sau.cardId === cardId && truoc?.cardId !== cardId;
  const den = denChoCongTheDaDong(new Date(), cardId, truoc, sau);
  let kys: KyNeo[] = [];
  let gd: GiaoDichThe[] = [];
  if (coTheNhan) {
    const ctx = await docNguCanhLoc(tx);
    [kys, gd] = await Promise.all([docKyNeoThe(cardId, tx), docGiaoDichThe(cardId, den, tx, ctx)]);
  }
  const loi = xetTraVaoTheDaDong({ the: { id: cardId, ten: the.ten }, kys, gd, den, truoc, sau });
  if (loi !== null) throw new LoiHoSoNo(loi.message, loi.field, "THE_DA_DONG");
}

/**
 * Cửa sổ ngày theo NEO ĐẦU TIÊN của thẻ (spec §5.8): giao dịch gắn thẻ (`CARD_PAY`, `ADS_TOPUP` nạp bằng
 * thẻ, `Expense.cardId`) phải có ngày SAU `ngayChot` nhỏ nhất của thẻ. Dư nợ (`duNo`, `ky-sao-ke.ts`) chỉ
 * đếm giao dịch `> neo.ngayChot`; thẻ thêm SAU bật có neo `soDu = 0` tại ngày X (mặc định hôm qua) nên
 * neo đó KHÔNG gồm giao dịch nào trước nó. Cho ghi một khoản ngày ≤ X là tiền rơi khỏi CẢ HAI trục: quỹ đã
 * loại khoản chi trừ thẻ / nạp ví bằng thẻ, còn nợ thẻ không đếm nó (hay `CARD_PAY` trừ quỹ mà không giảm
 * nợ). Thẻ của bước bật có neo M−1 nên mọi ngày ≥ M đều qua. Đối xứng `TRUOC_NGAY_NEO_VI` của ví ads.
 * Thẻ không có neo nào ⇒ từ chối: không có điểm tựa thì dư nợ là null, giao dịch không vào đâu cả.
 */
export async function kiemNgaySauNeoThe(tx: Prisma.TransactionClient, cardId: string, ngay: Date): Promise<void> {
  const the = await tx.theTinDung.findUnique({ where: { id: cardId }, select: { ten: true } });
  const neoDau = await tx.kySaoKeThe.findFirst({
    where: { cardId },
    orderBy: { ngayChot: "asc" },
    select: { ngayChot: true },
  });
  if (!the) throw new LoiHoSoNo("Không tìm thấy thẻ — tải lại trang", "cardId", "KHONG_TIM_THAY_HO_SO");
  if (!neoDau) {
    throw new LoiHoSoNo(
      `Thẻ ${the.ten} chưa có neo dư nợ — giao dịch gắn thẻ chưa ghi được`,
      "cardId",
      "TRUOC_NGAY_NEO_THE",
    );
  }
  if (khoaNgayVn(ngay) <= khoaNgayVn(neoDau.ngayChot)) {
    throw new LoiHoSoNo(
      `Thẻ ${the.ten} chỉ theo dõi từ sau ${format(neoDau.ngayChot, "dd/MM/yyyy")} (ngày neo)`,
      "date",
      "TRUOC_NGAY_NEO_THE",
    );
  }
}

/**
 * Khoá rồi kiểm "còn mở" cho một tập thẻ — đường ghi `Expense.cardId` (chi phí trừ vào thẻ, spec §5.6):
 * gắn, gỡ hay sửa khoản chi của thẻ đều đổi dư nợ thẻ đó. Cùng thứ tự khoá với `khoaHoSoNo`.
 * `sau` = thẻ + ngày mà khoản chi SẼ mang sau lượt ghi (null khi xoá): thẻ đó còn phải qua cửa sổ neo
 * (`kiemNgaySauNeoThe`). Thẻ cũ bị gỡ chỉ cần còn mở.
 */
export async function khoaVaKiemCacTheConMo(
  tx: Prisma.TransactionClient,
  cardIds: readonly (string | null)[],
  sau: { cardId: string | null; date: Date } | null,
): Promise<void> {
  const ids = sapKhacNull([...cardIds, sau?.cardId ?? null]);
  for (const id of ids) await khoaThe(tx, id);
  for (const id of ids) await kiemTheConMo(tx, id);
  if (sau?.cardId) await kiemNgaySauNeoThe(tx, sau.cardId, sau.date);
}

/**
 * Nơi nhận / hoàn tiền phải có phần trong CHÍNH phiếu đó (khoá ngoại ghép cũng chặn, nhưng bằng lỗi thô). Phiếu đã chia
 * thì dòng không ghi tên nơi chỉ được mang tới `tranKhongGhiTen` — vượt là tiền mồ côi. Dòng khôi phục từ thùng rác thì
 * qua: tiền đó đã rời quỹ từ trước, chặn chỉ làm mất đường sửa.
 */
async function kiemNoiCuaPhieu(
  tx: Prisma.TransactionClient,
  p: { truoc: DongHoSoNo | null; sau: DongHoSoNo; phieuNhapId: string; laKhoiPhuc: boolean },
): Promise<void> {
  const { truoc, sau } = p;
  const phieu = await docPhieuTheoId(p.phieuNhapId, tx);
  if (phieu === null) return;
  if (sau.nhaCungCapId !== null) {
    if (phieu.dong.some((d) => d.nhaCungCapId === sau.nhaCungCapId)) return;
    throw new LoiHoSoNo(
      `Phiếu ${phieu.maPhieu} không có phần nợ của nơi này — chọn nơi khác, hoặc sửa phần chia của phiếu trước`,
      "nhaCungCapId",
      "NOI_KHONG_TRONG_PHIEU",
    );
  }
  if (phieu.dong.length === 0 || p.laKhoiPhuc) return;
  if (sau.kind !== "SUPPLIER_PAY" && sau.kind !== "SUPPLIER_REFUND") return;
  const dongCu = truoc !== null && truoc.phieuNhapId === p.phieuNhapId && truoc.nhaCungCapId === null ? truoc : null;
  const tran = tranKhongGhiTen(sau.kind, { chuaTach: phieu.chuaTach, traChuaTen: traChuaGhiTen(phieu) }, dongCu);
  if (sau.amount > tran) {
    const viec = sau.kind === "SUPPLIER_PAY" ? "chọn trả cho ai" : "chọn nơi hoàn tiền";
    throw new LoiHoSoNo(`Phiếu ${phieu.maPhieu} đã chia theo từng nơi — ${viec}`, "nhaCungCapId", "THIEU_NOI");
  }
}

/**
 * Số một dòng tiền góp vào "nơi này đã nhận ròng bao nhiêu trong phiếu này": trả cộng, hoàn trừ, dòng của nơi/phiếu khác 0.
 * `nhaCungCapId` null = tiền không ghi tên nơi.
 */
function gopVaoDaNhan(d: DongHoSoNo | null, phieuNhapId: string, nhaCungCapId: string | null): number {
  if (d === null || d.phieuNhapId !== phieuNhapId || d.nhaCungCapId !== nhaCungCapId) return 0;
  return d.kind === "SUPPLIER_PAY" ? d.amount : d.kind === "SUPPLIER_REFUND" ? -d.amount : 0;
}

/**
 * Trần hoàn tiền THEO NƠI: một nơi (hoặc phần tiền không ghi tên của phiếu đã chia) không hoàn nhiều hơn số đã nhận ròng trong
 * phiếu — trần của cả phiếu
 * (`chanHoanVuotDaTra`) không bắt được khoản hoàn gắn nhầm nơi. Xét số SAU lượt ghi nên phủ cả sửa dòng hoàn lẫn xoá / giảm lần
 * trả đã được hoàn. Chỉ chặn khi lượt này làm tệ hơn: nơi vốn đã âm (dòng khôi phục từ thùng rác) vẫn phải sửa về đúng được.
 */
async function kiemHoanTheoNoi(
  tx: Prisma.TransactionClient,
  truoc: DongHoSoNo | null,
  sau: DongHoSoNo | null,
): Promise<void> {
  const daXet = new Set<string>();
  for (const d of [sau, truoc]) {
    if (!d?.phieuNhapId || daXet.has(`${d.phieuNhapId}|${d.nhaCungCapId}`)) continue;
    const { phieuNhapId, nhaCungCapId } = d;
    daXet.add(`${phieuNhapId}|${nhaCungCapId}`);
    const phieu = await docPhieuTheoId(phieuNhapId, tx);
    if (!phieu || phieu.dong.length === 0) continue;
    const phan = phieu.dong.find((x) => x.nhaCungCapId === nhaCungCapId);
    if (nhaCungCapId !== null && !phan) continue;
    const dangCo = phan ? phan.daTra - phan.daHoan : traChuaGhiTen(phieu);
    const truocLuot = dangCo - gopVaoDaNhan(truoc, phieuNhapId, nhaCungCapId);
    const sauLuot = truocLuot + gopVaoDaNhan(sau, phieuNhapId, nhaCungCapId);
    if (sauLuot >= 0 || sauLuot >= dangCo) continue;
    if (nhaCungCapId === null) {
      throw new LoiHoSoNo(
        `Tiền trả không ghi tên nơi ở phiếu ${phieu.maPhieu} đã được hoàn lại — sửa hoặc xoá lần hoàn đó trước`,
        "amount",
        "HOAN_VUOT_DA_TRA",
      );
    }
    const noi = await tx.nhaCungCap.findUnique({ where: { id: nhaCungCapId }, select: { ten: true } });
    const ten = noi?.ten ?? "Nơi này";
    if (d === sau && sau.kind === "SUPPLIER_REFUND") {
      throw new LoiHoSoNo(
        `${ten} mới nhận ${formatVnd(Math.max(0, truocLuot))} ở phiếu ${phieu.maPhieu}, ít hơn số hoàn — chọn nơi khác hoặc sửa số tiền`,
        "nhaCungCapId",
        "HOAN_VUOT_DA_TRA",
      );
    }
    throw new LoiHoSoNo(
      `${ten} đã hoàn lại tiền ở phiếu ${phieu.maPhieu} — sửa hoặc xoá lần hoàn đó trước`,
      "amount",
      "HOAN_VUOT_DA_TRA",
    );
  }
}

/**
 * Câu nhắc sau khi giảm / xoá / chuyển đi một lần trả ghi tên nơi mà nơi đó còn nợ. Trả tiền có thể đã tự giao thêm nợ cũ cho
 * nơi đó; app không tự gỡ phần đã giao vì không biết người dùng sửa số hay trả nhầm nơi. Gọi SAU câu ghi.
 */
export async function nhacNoiConNo(
  tx: Prisma.TransactionClient,
  truoc: DongHoSoNo,
  sau: DongHoSoNo | null,
): Promise<{ nhac: string } | undefined> {
  const noi = truoc.nhaCungCapId;
  if (truoc.kind !== "SUPPLIER_PAY" || noi === null) return undefined;
  const conTra = sau?.kind === "SUPPLIER_PAY" && sau.nhaCungCapId === noi ? sau.amount : 0;
  if (conTra >= truoc.amount) return undefined;
  const conNo = conNoCuaNoi(await docPhieuConNo(tx), noi);
  if (conNo <= 0) return undefined;
  const { ten } = await tx.nhaCungCap.findUniqueOrThrow({ where: { id: noi }, select: { ten: true } });
  return { nhac: `${ten} đang ghi còn nợ ${formatVnd(conNo)}. Nếu trả nhầm nơi, vào Sửa phần chia.` };
}

/**
 * Cổng sau khoá, chạy TRƯỚC câu ghi. `truoc` = dòng đang có (null khi tạo/khôi phục), `sau` = dòng sẽ có
 * (null khi xoá).
 *  - Thẻ: MỌI thẻ dính tới (trước lẫn sau) phải còn mở — ngoại lệ DUY NHẤT là `CARD_PAY` của thẻ đã đóng
 *    (`kiemTheChoDongTien`): lần trả MỚI khi thẻ còn nợ > 0; lần trả ĐÃ CÓ của chính thẻ thì xoá / sửa giảm /
 *    sửa tăng đều được (không chuyển ra khỏi thẻ, không đổi loại). Thẻ của phía SAU còn phải qua cửa sổ neo
 *    đầu tiên (`kiemNgaySauNeoThe`).
 *  - Phiếu: phải còn. `SUPPLIER_PAY` vào phiếu đã HUỶ bị chặn — trừ khi chính dòng đó vốn đã là trả cho
 *    đúng phiếu này VÀ không tăng số (sửa ngày/mô tả, hoặc GIẢM số vì gõ nhầm thì được; tăng là trả thêm
 *    vào phiếu huỷ — đúng điều §5.3 cấm). `SUPPLIER_REFUND` vào phiếu huỷ được (trần ở `chanHoanVuotDaTra`) —
 *    đó là cách thu hồi tiền đã trả (spec §5.3). `laKhoiPhuc` = đường khôi phục thùng rác
 *    (spec §5.3: "vẫn cho khôi phục" — dòng đó là tiền đã thật rời quỹ; nợ âm hiện "cần thu hồi").
 *  - Nơi nhận tiền: `kiemNoiCuaPhieu`; trần hoàn theo nơi: `kiemHoanTheoNoi` (dòng khôi phục thì qua).
 *  - Ví: phải còn, và ngày nạp phải SAU ngày neo số dư ví (nạp trước neo đã nằm trong `soDuNeo`).
 */
export async function kiemHoSoNo(
  tx: Prisma.TransactionClient,
  p: { truoc: DongHoSoNo | null; sau: DongHoSoNo | null; laKhoiPhuc?: boolean },
): Promise<void> {
  for (const cardId of sapKhacNull([p.truoc?.cardId ?? null, p.sau?.cardId ?? null])) {
    await kiemTheChoDongTien(tx, cardId, p.truoc, p.sau);
  }
  if (p.sau?.cardId) await kiemNgaySauNeoThe(tx, p.sau.cardId, p.sau.date);

  const sau = p.sau;
  if (sau?.phieuNhapId) {
    const phieu = await tx.phieuNhapNo.findUnique({
      where: { id: sau.phieuNhapId },
      select: { daHuy: true, maPhieu: true },
    });
    if (!phieu) {
      throw new LoiHoSoNo("Không tìm thấy phiếu trong sổ nợ — tải lại trang", "phieuNhapId", "KHONG_TIM_THAY_HO_SO");
    }
    const vonLaTraPhieuNay =
      p.truoc?.kind === "SUPPLIER_PAY" && p.truoc.phieuNhapId === sau.phieuNhapId && sau.amount <= p.truoc.amount;
    if (sau.kind === "SUPPLIER_PAY" && phieu.daHuy && !vonLaTraPhieuNay && !p.laKhoiPhuc) {
      throw new LoiHoSoNo(
        `Phiếu ${phieu.maPhieu} đã huỷ — không trả thêm. Nhà cung cấp hoàn lại tiền thì ghi "NCC hoàn tiền".`,
        "phieuNhapId",
        "PHIEU_DA_HUY",
      );
    }
    await kiemNoiCuaPhieu(tx, { truoc: p.truoc, sau, phieuNhapId: sau.phieuNhapId, laKhoiPhuc: p.laKhoiPhuc === true });
  }
  if (!p.laKhoiPhuc) await kiemHoanTheoNoi(tx, p.truoc, sau);

  if (sau?.viAdsId) {
    const vi = await tx.viAdsTraTruoc.findUnique({ where: { id: sau.viAdsId }, select: { ngayNeo: true } });
    if (!vi) throw new LoiHoSoNo("Không tìm thấy ví quảng cáo — tải lại trang", "viAdsId", "KHONG_TIM_THAY_HO_SO");
    if (startOfDay(sau.date) <= startOfDay(vi.ngayNeo)) {
      throw new LoiHoSoNo(
        `Ngày nạp phải sau ngày neo số dư ví (${format(vi.ngayNeo, "dd/MM/yyyy")}) — tiền nạp trước đó đã nằm trong số dư neo`,
        "date",
        "TRUOC_NGAY_NEO_VI",
      );
    }
  }
}

/**
 * TRẦN HOÀN TIỀN của phiếu: Σ `SUPPLIER_REFUND` ≤ `daTraTruoc` + Σ `SUPPLIER_PAY`. Nhà cung cấp không hoàn
 * quá số đã nhận — để lọt là phiếu huỷ hiện "còn nợ" DƯƠNG giả (nghĩa vụ 0 + hoàn vượt), khoản nợ đó không
 * bao giờ trả được (lượt trả tiền bỏ qua phiếu huỷ) mà vẫn bị trừ khỏi "Sau khi trả hết nợ".
 *
 * Vị từ SAU câu ghi, trong transaction ĐÃ khoá phiếu (`khoaHoSoNo` / `khoaCacPhieu`) — khuôn `chanDuNoAm`:
 * kiểm trước là check-then-act. Gọi cho MỌI phiếu mà lượt ghi chạm (trước lẫn sau): xoá / giảm một dòng
 * trả, hay bớt "đã trả trước", cũng hạ trần dưới số đã hoàn.
 */
export async function chanHoanVuotDaTra(
  tx: Prisma.TransactionClient,
  phieuNhapIds: readonly (string | null)[],
): Promise<void> {
  for (const id of sapKhacNull(phieuNhapIds)) {
    const phieu = await tx.phieuNhapNo.findUnique({ where: { id }, select: { maPhieu: true, daTraTruoc: true } });
    if (!phieu) continue; // phiếu đã mất: FK Restrict đã chặn mọi dòng gắn nó
    const nhom = await tx.cashMovement.groupBy({
      by: ["kind"],
      where: { phieuNhapId: id, kind: { in: ["SUPPLIER_PAY", "SUPPLIER_REFUND"] } },
      _sum: { amount: true },
    });
    const tong = (k: string) => nhom.find((g) => g.kind === k)?._sum.amount ?? 0;
    const daTra = phieu.daTraTruoc + tong("SUPPLIER_PAY");
    const daHoan = tong("SUPPLIER_REFUND");
    if (daHoan > daTra) {
      throw new LoiHoSoNo(
        `Phiếu ${phieu.maPhieu}: tổng nhà cung cấp hoàn (${formatVnd(daHoan)}) vượt số đã trả (${formatVnd(daTra)}) — kiểm lại số tiền`,
        "amount",
        "HOAN_VUOT_DA_TRA",
      );
    }
  }
}
