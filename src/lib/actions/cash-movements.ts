"use server";

import type { Prisma } from "@/generated/prisma/client";
import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/actions/action-result";
import {
  LoiKhoanVay,
  loiGhi,
  TU_CHOI_DOI_NHOM,
  TU_CHOI_KIND_NO_PHAI_TRA,
  TU_CHOI_LAI_NHAP_GOC,
} from "@/lib/actions/cash-movements-loi-va-tu-choi";
import {
  cashMovementSchema,
  mapLoi,
  suaDieuChinhSchema,
  type CashMovementData,
} from "@/lib/actions/cash-movements-schema-nhap-tay";
import { maLoiNhatKy } from "@/lib/actions/khoan-vay-chung";
import { mapZodError } from "@/lib/actions/map-zod-error";
import { vaoCuaGhi } from "@/lib/backup/cong-ghi-toan-cuc";
import {
  isCashMovementKindGhiTay,
  isKindNoPhaiTraGhiTay,
  KIND_CUTOVER,
  KIND_LAI_NHAP_GOC,
  type CashMovementKindTatCa,
} from "@/lib/cash-movements/cash-movement-kinds";
import {
  canQuyenSoQuy,
  congNoPhaiTra,
  docLaiTrongTx,
  kiemKhoanConHieuLuc,
  kiemKhoanVay,
  kiemSoTietKiem,
  phiaNo,
  SELECT_CHA,
  type KhoaCha,
} from "@/lib/cash-movements/kiem-dong-tien-ghi-tay-trong-transaction";
import { chanDongTienTruocM, LoiDongTienTruocM } from "@/lib/no-phai-tra/chan-dong-tien-truoc-m";
import { daBatNoPhaiTra, khoaChiaSeBatNoPhaiTra, LoiChuaBat } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { chanHoanVuotDaTra, khoaHoSoNo, kiemHoSoNo, nhacNoiConNo } from "@/lib/no-phai-tra/ho-so-dong-tien-no";
import { prisma } from "@/lib/prisma";
import { lamMoiTrang } from "@/lib/actions/lam-moi-trang";
import { ghiNhatKy, ghiNhatKyLoi } from "@/lib/nhat-ky/ghi-nhat-ky";
import { congAction, congChuShopAction, kiemThemQuyen, type KetQuaCong } from "@/lib/quyen/cong-action";
import type { NguoiDung } from "@/lib/quyen/nguoi-dung-phien";
import { chupVaoThungRac } from "@/lib/thung-rac/ghi-thung-rac";
import { OPT_TX_DONG_TIEN } from "@/lib/so-quy/khoa-dong-tien-co-han";
import {
  chanSoDuTietKiemAm,
  khoaCacSoTietKiem,
  kiemSoTietKiemConHieuLuc,
  LoiSoDuTietKiemAm,
} from "@/lib/tiet-kiem/vi-tu-so-tiet-kiem";
import {
  chanDuNoAm,
  chanTienGuiAm,
  khoaCacKhoanVay,
  LoiDuNoAm,
  LoiTienGuiAm,
} from "@/lib/so-quy/vi-tu-du-no";

/**
 * CRUD "Khoản tiền khác" ghi tay (bảng `CashMovement`) — khối trong tab Dòng tiền của hub Tài chính.
 * Cùng khung với `expenses.ts`: cổng quyền → khoá phục hồi → zod → ghi (+ nhật ký cùng transaction) →
 * revalidate. Mọi dòng đều nhập
 * tay nên KHÔNG có khoá kiểu ADS_API; xoá là xoá cứng. Trục DÒNG TIỀN thuần — không bao giờ vào P&L
 * (bất biến #1; lưới tests/unit/cash-movements/khong-ro-ri-vao-pnl.test.ts).
 *
 * Bốn loại phải gắn `loanId` (zod ở đây + CHECK `CashMovement_loan_bat_buoc` ở DB): GỐC VAY
 * (`LOAN_IN`/`LOAN_REPAY`) và SỔ TIẾT KIỆM BẮT BUỘC (`DEPOSIT_OUT`/`DEPOSIT_IN`). Mọi dòng gắn khoản
 * vay đều phải qua VỊ TỪ DƯ NỢ dùng chung (`vi-tu-du-no.ts`) trên CẢ BA đường ghi — thiếu một đường
 * là dư nợ âm lọt vào sổ mà không có test số nào khác đỏ. Vị từ chỉ có răng khi transaction ĐÃ khoá
 * dòng `Loan` (`khoaCacKhoanVay`) — xem lý do ở `vi-tu-du-no.ts`.
 *
 * Bốn action ghi của file này (`createCashMovement`, `updateCashMovement`, `deleteCashMovement`,
 * `suaDieuChinhChuyenDoi`) PHẢI nằm trong `DUONG_GHI` của tests/khoa-bao-tri-duong-ghi.test.ts
 * (phép quét AST).
 *
 * QUYỀN hai tầng: cổng `tai-chinh-dong-tien:sua` cho mọi dòng; dòng thuộc khối Sổ quỹ (loại gắn khoản
 * vay / sổ tiết kiệm, trước HOẶC sau khi sửa) đòi thêm `tai-chinh-so-quy:sua` — `kiemQuyenDongGanSoQuy`.
 *
 * KHOÁ DÒNG TIỀN TRƯỚC M (đã bật nợ phải trả): mọi nhánh kind CŨ (dòng trơn + gắn khoản vay / sổ) của tạo/sửa/xoá
 * mở transaction bằng `khoaChiaSeBatNoPhaiTra(tx)` (câu ĐẦU, VÔ ĐIỀU KIỆN, trước khoá `Loan`/`SoTietKiem`) rồi
 * qua `chanDongTienTruocM` — sửa/xoá xét bản cũ ĐỌC LẠI sau khoá. Dòng ngày < M đã chốt vào điều chỉnh mở sổ: thêm,
 * xoá, đổi ngày/tiền/loại/khoản gắn là quỹ từ M lệch tiền thật; chỉ sửa mô tả được qua. 4 kind nợ đi đường riêng
 * (cửa sổ ngày ≥ M qua `congNoPhaiTra`), `CUTOVER_*` chỉ qua `suaDieuChinhChuyenDoi`.
 *
 * BỐ CỤC MODULE: schema zod + ánh xạ lỗi zod ở `cash-movements-schema-nhap-tay.ts`; lớp lỗi, `loiGhi` và các kết
 * quả từ chối cố định ở `cash-movements-loi-va-tu-choi.ts`; các phép KIỂM chỉ đọc (hợp đồng khoản vay / sổ tiết
 * kiệm, đọc lại sau khoá cha, cổng ngày nợ phải trả) ở `src/lib/cash-movements/kiem-dong-tien-ghi-tay-trong-transaction.ts`.
 * Ở LẠI file này có chủ ý: bốn action, câu ghi có rào `ghiCoHangRaoCha` (hàm ghi hộ, KHÔNG export — lưới
 * `tests/khoa-duong-ghi-dong-tien-truoc-m.test.ts` khai nó ở `HAM_GHI_HO` theo đúng file này), `docLaiVaChanSuaTruocM`
 * (mang cổng `chanDongTienTruocM` cho `updateCashMovement` — lưới chỉ nhận hàm bọc cổng CÙNG FILE), nhật ký và
 * kiểm quyền Sổ quỹ.
 */

/**
 * Ghi bản sửa KÈM HÀNG RÀO cha: câu UPDATE chỉ khớp khi dòng VẪN đang gắn đúng khoản vay / sổ tiết
 * kiệm của bản đọc ngoài transaction.
 *
 * Vì sao cần: khoá `FOR UPDATE` phía trên giành theo `loanId`/`savingsId` đọc NGOÀI transaction. Nếu
 * giữa lượt đọc đó và lượt giành khoá có một lượt sửa khác chuyển dòng sang cha KHÁC, ta đang khoá
 * nhầm cha — cha mới không bị khoá, không `chanDuNoAm`/`chanTienGuiAm`/`chanSoDuTietKiemAm` nào chạm
 * tới nó, và dư nợ / số đang gửi của nó lệch IM LẶNG. Đường XOÁ đã có hàng rào này (`docLaiTrongTx`);
 * đây là bản soi gương cho đường SỬA.
 *
 * Dùng `updateMany` thay vì đọc-rồi-ghi: điều kiện nằm TRONG chính câu ghi nên không còn khe giữa
 * phép kiểm và phép ghi. Rẻ hơn `docLaiTrongTx` một round-trip vì đường SỬA không phải chụp thùng rác.
 *
 * `count === 0` gộp hai ca "dòng không còn" và "cha đã đổi" — cùng một cách xử lý cho chủ shop là mở
 * lại trang, nên không tách thông điệp.
 *
 * ⚠️ Kẹp theo `truoc.*`, TUYỆT ĐỐI không theo `data.*`: `transform` của `cashMovementSchema` đã đặt
 * lại `loanId`/`savingsId` theo `kind`, nên `data.*` là giá trị MỚI muốn ghi — lấy nó làm điều kiện
 * thì hàng rào tự khớp chính mình và mất tác dụng.
 *
 * `raoTien` (tuỳ chọn): rào thêm phần TIỀN của bản cũ mà cổng dòng tiền trước M (hay cổng hồ sơ nợ) vừa xét (ngày, số tiền, loại) —
 * phép xét đó đúng chỉ khi câu ghi đè lên ĐÚNG bản ấy. Nhánh dòng trơn không khoá dòng cha nào, nên thiếu rào này
 * là khe đọc-rồi-ghi: lượt khác đổi dòng giữa lúc đọc lại và lúc ghi thì ta ghi đè lên một bản cổng chưa từng xét.
 */
async function ghiCoHangRaoCha(
  db: Prisma.TransactionClient,
  id: string,
  truoc: KhoaCha,
  data: CashMovementData,
  raoTien?: { date: Date; amount: number; kind: CashMovementKindTatCa }
): Promise<void> {
  const { count } = await db.cashMovement.updateMany({
    where: {
      id,
      loanId: truoc.loanId,
      savingsId: truoc.savingsId,
      cardId: truoc.cardId,
      phieuNhapId: truoc.phieuNhapId,
      viAdsId: truoc.viAdsId,
      nhaCungCapId: truoc.nhaCungCapId,
      ...(raoTien === undefined ? {} : { date: raoTien.date, amount: raoTien.amount, kind: raoTien.kind }),
    },
    data,
  });
  if (count === 0) {
    throw new LoiKhoanVay(
      "Khoản tiền này vừa được sửa sang mục khác — mở lại trang rồi sửa lại",
      "id"
    );
  }
}

/**
 * Đường SỬA kind cũ: đọc LẠI bản cũ TRONG transaction (sau khoá chung bước bật, và sau khoá dòng cha nếu có) rồi
 * qua cổng dòng tiền trước M với đúng bản đó. Bản đọc NGOÀI transaction có thể đã cũ: dòng ≥ M bị lượt khác dời
 * về < M lúc chưa bật, bước bật commit, rồi ta mới giành khoá — xét theo bản ngoài là cho qua một lượt sửa dòng
 * < M sau khi đã bật. Trả bản cũ để câu ghi rào phần tiền (`ghiCoHangRaoCha` với `raoTien`).
 */
async function docLaiVaChanSuaTruocM(tx: Prisma.TransactionClient, id: string, data: CashMovementData) {
  const cu = await tx.cashMovement.findUnique({
    where: { id },
    select: { date: true, amount: true, kind: true, ...SELECT_CHA },
  });
  if (!cu) throw new LoiKhoanVay("Không tìm thấy khoản tiền", "id");
  await chanDongTienTruocM(tx, { loai: "SUA", cu, moi: data });
  return cu;
}

/** Dòng nhật ký OK của một lượt ghi `CashMovement` — gọi là câu CUỐI trong transaction ghi. */
async function ghiNhatKyDongTien(
  tx: Prisma.TransactionClient,
  nguoiDung: NguoiDung,
  hanhDong: "DONG_TIEN_TAO" | "DONG_TIEN_SUA" | "DONG_TIEN_XOA",
  id: string
): Promise<void> {
  await ghiNhatKy(tx, { actor: nguoiDung, hanhDong, doiTuong: { loai: "CashMovement", id } });
}

/**
 * Quyền THÊM cho dòng thuộc khối SỔ QUỸ (gắn khoản vay hoặc sổ tiết kiệm): ghi/sửa/xoá dòng đó là
 * đổi dư nợ / số đang gửi — đúng việc của `ghiKyTraNo`, tất toán, sổ tiết kiệm, vốn đều đòi
 * `tai-chinh-so-quy:sua`. Chỉ có quyền dòng tiền thì chỉ được đụng dòng trơn.
 *
 * Gọi SAU cổng dòng tiền và TRƯỚC mọi lượt đọc dư nợ / số đang gửi: câu lỗi của vị từ ("Vượt dư nợ
 * còn lại (thiếu X)") mang số tiền, để nó chạy trước cổng này là biến action thành máy dò dư nợ cho
 * người không được xem khoản vay.
 */
async function kiemQuyenDongGanSoQuy(nguoiDung: NguoiDung, ganSoQuy: boolean): Promise<KetQuaCong> {
  return ganSoQuy ? kiemThemQuyen(nguoiDung, "tai-chinh-so-quy:sua") : { ok: true, nguoiDung };
}

/** `data` có giá trị khi vừa giảm / xoá một lần trả ghi tên nơi mà nơi đó còn nợ (`nhacNoiConNo`) — màn hình hiện câu nhắc. */
type KetQuaGhiDongTien = ActionResult<{ nhac: string } | undefined>;

export async function createCashMovement(input: unknown): Promise<KetQuaGhiDongTien> {
  const c = await congAction("tai-chinh-dong-tien:sua");
  if (!c.ok) return c;
  const { nguoiDung } = c;
  const cua = vaoCuaGhi();
  if (!cua.ok) return cua.loi;
  try {
    const parsed = cashMovementSchema.safeParse(input);
    if (!parsed.success) return { ok: false, ...mapLoi(parsed.error) };
    const data = parsed.data;
    const quyenSoQuy = await kiemQuyenDongGanSoQuy(nguoiDung, canQuyenSoQuy(data.kind));
    if (!quyenSoQuy.ok) return quyenSoQuy;

    try {
      if (isKindNoPhaiTraGhiTay(data.kind)) {
        const cong = await congNoPhaiTra(data.date);
        if (cong) return cong;
        await prisma.$transaction(async (tx) => {
          // Khoá hồ sơ TRƯỚC khi đọc trạng thái (thẻ đóng? phiếu huỷ?) — xem `ho-so-dong-tien-no.ts`.
          await khoaHoSoNo(tx, [data]);
          await kiemHoSoNo(tx, { truoc: null, sau: phiaNo({ ...data, nhaCungCapId: data.nhaCungCapId ?? null }) });
          const row = await tx.cashMovement.create({ data });
          // SAU câu ghi, phiếu đã khoá: hoàn tiền không vượt số đã trả (khuôn `chanDuNoAm`).
          await chanHoanVuotDaTra(tx, [data.phieuNhapId]);
          await ghiNhatKyDongTien(tx, nguoiDung, "DONG_TIEN_TAO", row.id);
        }, OPT_TX_DONG_TIEN);
        lamMoiTrang();
      } else if (data.loanId === null && data.savingsId === null) {
        // Transaction để dòng nhật ký đi CÙNG câu ghi (nhật ký ném ⇒ dòng tiền không lưu) và để giữ khoá chung bước
        // bật tới lúc commit. `OPT_TX_DONG_TIEN`: ngân sách chờ khoá chung — mặc định 5s cắt ngang giữa chừng.
        await prisma.$transaction(async (tx) => {
          await khoaChiaSeBatNoPhaiTra(tx);
          await chanDongTienTruocM(tx, { loai: "TAO", ngay: [data.date] });
          const row = await tx.cashMovement.create({ data });
          await ghiNhatKyDongTien(tx, nguoiDung, "DONG_TIEN_TAO", row.id);
        }, OPT_TX_DONG_TIEN);
        revalidatePath("/tai-chinh");
      } else {
        const loanId = data.loanId;
        const savingsId = data.savingsId;
        await prisma.$transaction(
          async (tx) => {
            // Khoá chung bước bật LUÔN đứng đầu (trước `Loan`/`SoTietKiem`) — thứ tự toàn app; đọc M sau khoá.
            await khoaChiaSeBatNoPhaiTra(tx);
            await chanDongTienTruocM(tx, { loai: "TAO", ngay: [data.date] });
            // THỨ TỰ KHOÁ CỐ ĐỊNH TOÀN APP: `Loan` trước, `SoTietKiem` sau. Một dòng không thể mang cả
            // hai (CHECK `CashMovement_loan_savings_loai_tru`), nhưng `updateCashMovement` CÓ thể
            // chuyển dòng từ trục này sang trục kia ⇒ hai bảng cùng bị khoá trong một transaction. Đảo
            // thứ tự ở một đường ghi là hai lượt giữ chéo nhau rồi Postgres huỷ một bên.
            //
            // Khoá TRƯỚC mọi thứ: vị từ dư nợ / số đang gửi đều cộng lại từ bảng dòng tiền, mà
            // isolation mặc định không thấy dòng chưa commit của lượt song song (xem `vi-tu-du-no.ts`).
            if (loanId !== null) await khoaCacKhoanVay(tx, [loanId]);
            if (savingsId !== null) await khoaCacSoTietKiem(tx, [savingsId]);

            if (loanId !== null) await kiemKhoanVay(tx, { ...data, loanId }, null);
            if (savingsId !== null) await kiemSoTietKiem(tx, { ...data, savingsId }, null);

            const row = await tx.cashMovement.create({ data });

            // SAU câu ghi (kiểm trước là check-then-act). Một mình vị từ KHÔNG đủ — nó chỉ có răng khi
            // dòng cha đang bị khoá ở trên, nếu không hai lượt cùng đọc một cái tổng cũ.
            if (loanId !== null) {
              await chanDuNoAm(tx, loanId);
              // Trục thứ HAI của khoản vay: `chanDuNoAm` chỉ đếm dòng GỐC nên một dòng "Nhận lại tiền
              // gửi" vượt Σ ngân hàng đang giữ đi lọt qua nó mà quỹ vẫn phồng lên.
              await chanTienGuiAm(tx, loanId);
            }
            if (savingsId !== null) await chanSoDuTietKiemAm(tx, savingsId);
            // Câu CUỐI của transaction: mọi cổng dư nợ/số đang gửi đã qua ⇒ chỉ lượt ghi thật có dấu vết.
            await ghiNhatKyDongTien(tx, nguoiDung, "DONG_TIEN_TAO", row.id);
          },
          OPT_TX_DONG_TIEN
        );
        lamMoiTrang();
      }
    } catch (e) {
      return { ok: false, ...loiGhi(e) };
    }

    return { ok: true, data: undefined };
  } finally {
    cua.ra();
  }
}

export async function updateCashMovement(id: string, input: unknown): Promise<KetQuaGhiDongTien> {
  const c = await congAction("tai-chinh-dong-tien:sua");
  if (!c.ok) return c;
  const { nguoiDung } = c;
  const cua = vaoCuaGhi();
  if (!cua.ok) return cua.loi;
  try {
    const parsed = cashMovementSchema.safeParse(input);
    if (!parsed.success) return { ok: false, ...mapLoi(parsed.error) };
    const data = parsed.data;

    try {
      const truoc = await prisma.cashMovement.findUnique({
        where: { id },
        select: { kind: true, date: true, amount: true, ...SELECT_CHA },
      });
      if (!truoc) return { ok: false, error: "Không tìm thấy khoản tiền" };
      if (truoc.kind === KIND_LAI_NHAP_GOC) return TU_CHOI_LAI_NHAP_GOC;
      // `CUTOVER_*` (điều chỉnh mở sổ): chỉ sửa số/mô tả qua `suaDieuChinhChuyenDoi` (chủ shop).
      if (!isCashMovementKindGhiTay(truoc.kind)) return TU_CHOI_KIND_NO_PHAI_TRA;
      if (isKindNoPhaiTraGhiTay(truoc.kind) !== isKindNoPhaiTraGhiTay(data.kind)) return TU_CHOI_DOI_NHOM;
      // Loại MỚI hoặc dòng CŨ thuộc khối Sổ quỹ — gỡ một dòng ra khỏi khoản vay cũng đổi dư nợ khoản đó.
      const quyenSoQuy = await kiemQuyenDongGanSoQuy(
        nguoiDung,
        canQuyenSoQuy(data.kind) || canQuyenSoQuy(truoc.kind) || truoc.loanId !== null || truoc.savingsId !== null
      );
      if (!quyenSoQuy.ok) return quyenSoQuy;

      if (isKindNoPhaiTraGhiTay(data.kind)) {
        const cong = await congNoPhaiTra(data.date);
        if (cong) return cong;
        const nhac = await prisma.$transaction(async (tx) => {
          // Đổi thẻ A → B (hay phiếu, ví) đổi nợ của CẢ HAI ⇒ khoá cả cha cũ lẫn cha mới, thứ tự cố định.
          await khoaHoSoNo(tx, [truoc, data]);
          // Cổng hồ sơ xét trên bản đọc LẠI sau khoá, không trên `truoc`: luật "vốn là trả cho phiếu này, không
          // tăng số" (`kiemHoSoNo`) mở cửa trả vào phiếu ĐÃ HUỶ theo số tiền / loại của bản cũ — bản ngoài
          // transaction đã cũ (lượt khác vừa giảm 10tr → 1tr, hay đổi trả ↔ hoàn) thì ghi đè thành trả THÊM vào
          // phiếu huỷ. Cha đổi ⇒ ta đang khoá nhầm cha ⇒ từ chối (`docLaiTrongTx`).
          const cu = await docLaiTrongTx(tx, id, truoc, "sửa");
          // Form không gửi khoá nơi ⇒ câu ghi để nguyên cột; cổng phải xét đúng giá trị sẽ còn lại sau câu ghi.
          const noiSau = data.nhaCungCapId === undefined ? cu.nhaCungCapId : data.nhaCungCapId;
          const sau = phiaNo({ ...data, nhaCungCapId: noiSau });
          await kiemHoSoNo(tx, { truoc: phiaNo(cu), sau });
          // Rào cả phần tiền của bản vừa xét: câu ghi chỉ đè đúng bản cổng đã thấy.
          await ghiCoHangRaoCha(tx, id, cu, data, cu);
          // Cả phiếu cũ (bớt một dòng trả) lẫn phiếu mới (thêm một dòng hoàn) đều có thể vượt trần.
          await chanHoanVuotDaTra(tx, [cu.phieuNhapId, data.phieuNhapId]);
          await ghiNhatKyDongTien(tx, nguoiDung, "DONG_TIEN_SUA", id);
          return nhacNoiConNo(tx, phiaNo(cu), sau);
        }, OPT_TX_DONG_TIEN);
        lamMoiTrang();
        return { ok: true, data: nhac };
      }

      // Đổi dòng từ khoản vay A sang B (hay bỏ hẳn liên kết) làm dư nợ của CẢ HAI khoản đổi theo — và
      // đúng luật đó cho trục sổ tiết kiệm. Dòng chuyển HẲN trục (vay → sổ) chạm cả hai bảng cha.
      const khoanVayCanKiem = [...new Set([truoc.loanId, data.loanId])].filter(
        (x): x is string => x !== null
      );
      const soCanKiem = [...new Set([truoc.savingsId, data.savingsId])].filter(
        (x): x is string => x !== null
      );

      if (khoanVayCanKiem.length === 0 && soCanKiem.length === 0) {
        // Vẫn phải có hàng rào: dòng đang trơn có thể vừa được gắn vào một khoản vay / sổ ở lượt khác,
        // mà nhánh này KHÔNG giành khoá cha nào — ghi đè thẳng sẽ gỡ dòng khỏi cha đó không ai hay.
        await prisma.$transaction(async (tx) => {
          await khoaChiaSeBatNoPhaiTra(tx);
          const cu = await docLaiVaChanSuaTruocM(tx, id, data);
          await ghiCoHangRaoCha(tx, id, truoc, data, cu);
          await ghiNhatKyDongTien(tx, nguoiDung, "DONG_TIEN_SUA", id);
        }, OPT_TX_DONG_TIEN);
        revalidatePath("/tai-chinh");
      } else {
        await prisma.$transaction(
          async (tx) => {
            // Thứ tự khoá cố định: khoá chung bước bật → `Loan` → `SoTietKiem` (xem `createCashMovement`).
            await khoaChiaSeBatNoPhaiTra(tx);
            await khoaCacKhoanVay(tx, khoanVayCanKiem);
            await khoaCacSoTietKiem(tx, soCanKiem);
            const cu = await docLaiVaChanSuaTruocM(tx, id, data);

            // Gỡ/chuyển dòng RA KHỎI khoản cũ cũng đổi dư nợ khoản đó ⇒ khoản cũ phải còn hiệu lực.
            if (truoc.loanId !== null && truoc.loanId !== data.loanId) {
              await kiemKhoanConHieuLuc(tx, truoc.loanId);
            }
            // Cùng luật cho sổ: sổ đã tất toán là sổ đã chốt, không cho rút dòng cũ ra khỏi nó.
            if (truoc.savingsId !== null && truoc.savingsId !== data.savingsId) {
              await kiemSoTietKiemConHieuLuc(tx, truoc.savingsId);
            }

            if (data.loanId !== null) await kiemKhoanVay(tx, { ...data, loanId: data.loanId }, id);
            if (data.savingsId !== null) {
              await kiemSoTietKiem(tx, { ...data, savingsId: data.savingsId }, id);
            }

            await ghiCoHangRaoCha(tx, id, truoc, data, cu);

            for (const khoan of khoanVayCanKiem) {
              await chanDuNoAm(tx, khoan);
              await chanTienGuiAm(tx, khoan);
            }
            for (const so of soCanKiem) await chanSoDuTietKiemAm(tx, so);
            await ghiNhatKyDongTien(tx, nguoiDung, "DONG_TIEN_SUA", id);
          },
          OPT_TX_DONG_TIEN
        );
        lamMoiTrang();
      }
    } catch (e) {
      return { ok: false, ...loiGhi(e) };
    }

    return { ok: true, data: undefined };
  } finally {
    cua.ra();
  }
}

export async function deleteCashMovement(id: string): Promise<KetQuaGhiDongTien> {
  const c = await congAction("tai-chinh-dong-tien:sua");
  if (!c.ok) return c;
  const { nguoiDung } = c;
  const cua = vaoCuaGhi();
  if (!cua.ok) return cua.loi;
  try {
    try {
      // Đọc NGOÀI transaction chỉ để chọn nhánh (có cha hay không) và báo "không tìm thấy" sớm. Bản
      // đem CHỤP phải đọc lại BÊN TRONG transaction — xem `docLaiTrongTx`.
      const truoc = await prisma.cashMovement.findUnique({
        where: { id },
        select: { kind: true, date: true, amount: true, ...SELECT_CHA },
      });
      if (!truoc) return { ok: false, error: "Không tìm thấy khoản tiền" };
      if (truoc.kind === KIND_LAI_NHAP_GOC) return TU_CHOI_LAI_NHAP_GOC;
      // `CUTOVER_*` cố định một lần ở bước bật (spec §5.8) — không có đường xoá thường.
      if (!isCashMovementKindGhiTay(truoc.kind)) return TU_CHOI_KIND_NO_PHAI_TRA;

      const loanId = truoc.loanId;
      const savingsId = truoc.savingsId;
      const quyenSoQuy = await kiemQuyenDongGanSoQuy(
        nguoiDung,
        loanId !== null || savingsId !== null || canQuyenSoQuy(truoc.kind)
      );
      if (!quyenSoQuy.ok) return quyenSoQuy;

      if (isKindNoPhaiTraGhiTay(truoc.kind)) {
        const nhac = await prisma.$transaction(async (tx) => {
          await khoaHoSoNo(tx, [truoc]);
          // Cổng xét số tiền của bản đọc lại sau khoá — bản ngoài transaction có thể đã bị lượt khác sửa.
          const row = await docLaiTrongTx(tx, id, truoc);
          // Thẻ ĐÃ ĐÓNG: xoá lần Trả thẻ đã có vẫn được (dư nợ chỉ quay về số cũ); cổng chặn các loại dòng khác + ngày trước M.
          await kiemHoSoNo(tx, { truoc: phiaNo(row), sau: null });
          await chupVaoThungRac(tx, { bang: "CashMovement", banGhi: row });
          await tx.cashMovement.delete({ where: { id } });
          // Xoá một dòng TRẢ khi phiếu đã được hoàn là hạ trần dưới số đã hoàn — ca đối xứng của hoàn vượt.
          await chanHoanVuotDaTra(tx, [truoc.phieuNhapId]);
          await ghiNhatKyDongTien(tx, nguoiDung, "DONG_TIEN_XOA", id);
          return nhacNoiConNo(tx, phiaNo(row), null);
        }, OPT_TX_DONG_TIEN);
        lamMoiTrang();
        return { ok: true, data: nhac };
      } else if (loanId === null && savingsId === null) {
        // Dòng trơn vốn xoá thẳng không transaction — nay phải có, vì chụp ảnh và câu xoá bắt buộc
        // đi cùng một lượt: chụp mà không xoá được là để lại dòng rác, xoá mà không chụp là mất hẳn.
        await prisma.$transaction(async (tx) => {
          await khoaChiaSeBatNoPhaiTra(tx);
          // Xét NGÀY của bản đọc lại sau khoá — bản ngoài transaction có thể đã bị dời ngày.
          const row = await docLaiTrongTx(tx, id, truoc);
          await chanDongTienTruocM(tx, { loai: "XOA", ngay: [row.date] });
          await chupVaoThungRac(tx, { bang: "CashMovement", banGhi: row });
          await tx.cashMovement.delete({ where: { id } });
          await ghiNhatKyDongTien(tx, nguoiDung, "DONG_TIEN_XOA", id);
        }, OPT_TX_DONG_TIEN);
        revalidatePath("/tai-chinh");
      } else {
        await prisma.$transaction(
          async (tx) => {
            // Thứ tự khoá cố định: khoá chung bước bật → `Loan` → `SoTietKiem`.
            await khoaChiaSeBatNoPhaiTra(tx);
            if (loanId !== null) await khoaCacKhoanVay(tx, [loanId]);
            if (savingsId !== null) await khoaCacSoTietKiem(tx, [savingsId]);

            if (loanId !== null) await kiemKhoanConHieuLuc(tx, loanId);
            if (savingsId !== null) await kiemSoTietKiemConHieuLuc(tx, savingsId);

            // Chụp SAU các cổng, TRƯỚC câu xoá: cổng ném là rollback trọn nên không đẻ dòng rác cho
            // một lượt xoá bị từ chối. Bản ghi đọc lại ở đây (đã giữ khoá cha) mới là bản THẬT sắp xoá.
            const row = await docLaiTrongTx(tx, id, truoc);
            await chanDongTienTruocM(tx, { loai: "XOA", ngay: [row.date] });
            await chupVaoThungRac(tx, { bang: "CashMovement", banGhi: row });
            await tx.cashMovement.delete({ where: { id } });

            if (loanId !== null) {
              await chanDuNoAm(tx, loanId);
              await chanTienGuiAm(tx, loanId);
            }
            if (savingsId !== null) await chanSoDuTietKiemAm(tx, savingsId);
            await ghiNhatKyDongTien(tx, nguoiDung, "DONG_TIEN_XOA", id);
          },
          OPT_TX_DONG_TIEN
        );
        lamMoiTrang();
      }
    } catch (e) {
      // Lượt XOÁ tiền bị từ chối/hỏng cũng để dấu vết (LOI) — ghi bằng client gốc sau rollback.
      await ghiNhatKyLoi({
        actor: nguoiDung,
        hanhDong: "DONG_TIEN_XOA",
        doiTuong: { loai: "CashMovement", id },
        ghiChu: { lyDo: maLoiNhatKy(e) },
      });
      // Xoá KHÔNG BAO GIỜ làm dư nợ âm trừ đúng một ca: bỏ dòng giải ngân khi đã trả bớt gốc. Nói
      // thẳng ca đó thay vì câu "vượt dư nợ" chung chung (chủ shop đang xoá, không nhập số nào).
      if (e instanceof LoiDuNoAm) {
        return {
          ok: false,
          error: "Khoản vay này đã có lần trả gốc — xoá dòng giải ngân sẽ làm dư nợ âm",
        };
      }
      // Cùng khuôn cho trục tiền gửi BẮT BUỘC: xoá một dòng GỬI mà phần NHẬN LẠI đã ghi rồi thì số
      // ngân hàng đang giữ hoá âm — nói thẳng ca đó thay vì câu "vượt tiền gửi".
      if (e instanceof LoiTienGuiAm) {
        return {
          ok: false,
          error: "Khoản vay này đã nhận lại tiền gửi — xoá dòng gửi sẽ làm số ngân hàng giữ âm",
        };
      }
      // Và cho trục SỔ TIẾT KIỆM SINH LÃI. Câu phải nhắc đúng chữ "sổ tiết kiệm" để chủ shop không
      // đọc nhầm sang khoản vay — hai trục dùng hai bảng cha khác nhau.
      if (e instanceof LoiSoDuTietKiemAm) {
        return {
          ok: false,
          error: "Sổ tiết kiệm này đã nhận lại gốc — xoá dòng gửi sẽ làm số đang gửi âm",
        };
      }
      // Xoá không có ô Ngày nào để tô ⇒ bỏ `field`, câu rơi về toast.
      if (e instanceof LoiDongTienTruocM) return { ok: false, code: e.code, error: e.message };
      return { ok: false, ...loiGhi(e) };
    }

    return { ok: true, data: undefined };
  } finally {
    cua.ra();
  }
}

/**
 * Sửa một dòng ĐIỀU CHỈNH MỞ SỔ NỢ (`CUTOVER_ADJ_IN`/`OUT`) — CHỈ chủ shop, CHỈ số tiền + mô tả (spec
 * §5.8: "một lần, cố định"; ngày luôn = M, loại không đổi). Đường sửa/xoá thường từ chối kind này
 * (`KIND_CHUA_HO_TRO`): đổi nó thành `CAPITAL_IN` lọt êm CHECK DB mà điều chỉnh đổi nghĩa không ai biết.
 *
 * Câu ghi kẹp `kind ∈ CUTOVER_*` NGAY TRONG `updateMany` — không có khe đọc-rồi-ghi.
 */
export async function suaDieuChinhChuyenDoi(id: string, input: unknown): Promise<ActionResult> {
  const c = await congChuShopAction();
  if (!c.ok) return c;
  const { nguoiDung } = c;
  const cua = vaoCuaGhi();
  if (!cua.ok) return cua.loi;
  try {
    const parsed = suaDieuChinhSchema.safeParse(input);
    if (!parsed.success) return { ok: false, ...mapZodError(parsed.error) };

    try {
      // Dòng điều chỉnh chỉ tồn tại sau bước bật; cổng vẫn gọi để mọi đường ghi tiền mới đi cùng một cửa.
      await daBatNoPhaiTra();
      await prisma.$transaction(async (tx) => {
        const { count } = await tx.cashMovement.updateMany({
          where: { id, kind: { in: [...KIND_CUTOVER] as ("CUTOVER_ADJ_IN" | "CUTOVER_ADJ_OUT")[] } },
          data: { amount: parsed.data.amount, description: parsed.data.description },
        });
        if (count === 0) throw new LoiKhoanVay("Không tìm thấy dòng điều chỉnh mở sổ nợ", "id");
        await ghiNhatKyDongTien(tx, nguoiDung, "DONG_TIEN_SUA", id);
      });
    } catch (e) {
      if (e instanceof LoiChuaBat) return { ok: false, code: e.code, error: e.message };
      return { ok: false, ...loiGhi(e) };
    }
    lamMoiTrang();
    return { ok: true, data: undefined };
  } finally {
    cua.ra();
  }
}
