"use server";

import { format, startOfDay } from "date-fns";
import { z } from "zod";

import type { Prisma } from "@/generated/prisma/client";
import type { ActionResult } from "@/lib/actions/action-result";
import { KIND_DU_NO_VAY } from "@/lib/cash-movements/cash-movement-kinds";
import {
  cauTatToanTruocM,
  LoiHopDong,
  loiKhoanVay,
  maLoiNhatKy,
  soTienKySchema,
} from "@/lib/actions/khoan-vay-chung";
import { lamMoiTrang } from "@/lib/actions/lam-moi-trang";
import { mapZodError } from "@/lib/actions/map-zod-error";
import { ngayGhiTaySchema } from "@/lib/actions/ngay-ghi-tay-schema";
import { vaoCuaGhi } from "@/lib/backup/cong-ghi-toan-cuc";
import { formatVnd } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import { ghiNhatKy, ghiNhatKyLoi } from "@/lib/nhat-ky/ghi-nhat-ky";
import { chanDongTienTruocM } from "@/lib/no-phai-tra/chan-dong-tien-truoc-m";
import { khoaChiaSeBatNoPhaiTra } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { congAction } from "@/lib/quyen/cong-action";
import type { NguoiDung } from "@/lib/quyen/nguoi-dung-phien";
import { laXungDotGhi } from "@/lib/prisma-loi-adapter";
import { refLaiKy } from "@/lib/so-quy/cap-lai-nhap-goc";
import { OPT_TX_DONG_TIEN } from "@/lib/so-quy/khoa-dong-tien-co-han";
import { chanDuNoAm, duNoSauKhiGhi, khoaKhoanVay } from "@/lib/so-quy/vi-tu-du-no";

/**
 * TẤT TOÁN THẤU CHI (spec thấu chi §5) — action thứ 6 của khối Khoản vay, ở file riêng vì
 * `khoan-vay.ts` đã dài và đây là một luồng khép kín: đóng khoản trong MỘT lượt.
 *
 * Thấu chi khác vay kỳ hạn ở chỗ ngân hàng KHÔNG có lịch trả gốc — gốc trả trọn lúc tất toán, kèm
 * phần lãi tính theo ngày chưa thu. Nên `tatToanKhoanVay` (đòi dư nợ đã về 0) không dùng được: nó
 * chỉ đóng hồ sơ, không ghi đồng nào. Ở đây tất toán là một KỲ CUỐI gộp lãi + toàn bộ gốc.
 *
 * Bất biến giữ nguyên như mọi đường ghi khác: gốc CHỈ qua `CashMovement.LOAN_REPAY` gắn `loanId`,
 * lãi CHỈ qua `Expense` danh mục `interest`; khoá dòng `Loan` FOR UPDATE ngay đầu transaction;
 * isolation ReadCommitted; `chanDuNoAm` gọi SAU câu ghi. Hai cổng chống ghi trùng vẫn là con dấu
 * `lastDueHandled` nằm TRONG câu UPDATE + `Expense.refId @unique`, cộng thêm cổng thứ ba cho phần
 * LÃI: `conDauDaThay` (ảnh chụp con dấu ở client) phải khớp con dấu thật — xem schema bên dưới.
 *
 * Một-lượt-thắng: khi tất toán ĐÚNG ngày con dấu, câu UPDATE ghi lại con dấu y giá trị cũ nên con dấu
 * KHÔNG phân định được hai lượt chồng nhau. Cái phân định là khoá `Loan` FOR UPDATE (lượt sau chờ tới
 * khi lượt trước commit) + `closedAt` — lượt sau đọc thấy khoản đã đóng và dừng ở "Khoản vay đã tất
 * toán"; `closedAt: null` trong câu UPDATE là hàng rào thứ hai. Ngày sau con dấu thì con dấu đổi giá
 * trị và cũng chặn được như trước.
 *
 * PHẢI nằm trong `DUONG_GHI` của `tests/khoa-bao-tri-duong-ghi.test.ts` — phép quét AST chỉ đọc THÂN
 * HÀM export nên `vaoCuaGhi()` gọi trực tiếp ở đây, không uỷ quyền.
 *
 * Khoản "lãi nhập gốc" (`Loan.laiNhapGoc`): gốc tất toán = TOÀN BỘ dư nợ, đã gồm mọi kỳ lãi ngân hàng
 * cộng vào (`LAI_NHAP_GOC`) — `duNoSauKhiGhi` cộng sẵn. Lãi ĐOẠN CUỐI (từ kỳ đã duyệt tới ngày tất toán)
 * thì là tiền trả THẬT rời tài khoản cùng lượt tất toán ⇒ chỉ ghi `Expense` (trừ quỹ), KHÔNG nhập gốc.
 */

const tatToanSchema = z.object({
  loanId: z.string().min(1, "Chọn khoản vay"),
  /** Tiền đã chuyển cho ngân hàng rồi mới bấm ⇒ dùng schema ghi tay (chặn ngày tương lai). */
  ngayTatToan: ngayGhiTaySchema,
  /** Chỉ ĐỀ XUẤT ở client (`deXuatTatToan`); chủ shop sửa theo giấy báo ngân hàng, 0 là hợp lệ. */
  lai: soTienKySchema,
  /**
   * Con dấu `lastDueHandled` mà CLIENT nhìn thấy lúc tính đề xuất lãi (null = chưa thu kỳ nào).
   * Bắt buộc: `lai` là số client gửi, mà mốc bắt đầu tính lãi lại suy từ chính con dấu này — một
   * tab mở từ trước lượt duyệt kỳ sẽ đề xuất lãi TÍNH TRÙNG những ngày kỳ vừa duyệt đã thu, và
   * fencing (chỉ canh NGÀY tất toán) không bắt được. Đây là dấu "ảnh chụp còn tươi" chứ không phải
   * trần lãi — chủ shop vẫn sửa lãi theo giấy báo ngân hàng như quyết định đã chốt.
   */
  conDauDaThay: z.coerce.date().nullable(),
});

type ThamSoTatToan = z.infer<typeof tatToanSchema> & { nguoiDung: NguoiDung };

/**
 * Dòng lãi kỳ `refLaiKy(loanId, ngay)` còn SỐNG, hoặc đang nằm trong Thùng rác (`BanGhiDaXoa` chưa khôi
 * phục — ảnh chụp giữ nguyên `refId`), thì từ chối ghi lãi tất toán cùng ngày. Dòng trong thùng rác tính
 * như đã có: ghi lãi tất toán rồi khôi phục nó là Lãi/Lỗ đếm hai lần những ngày đó (khôi phục bị chặn vì
 * trùng `refId` thì chủ shop mất đường lấy lại dòng gốc). Gọi sau khi đã khoá dòng `Loan`; đọc dòng SỐNG
 * TRƯỚC thùng rác — một lượt khôi phục chen giữa hai câu đọc rơi vào cổng `Expense.refId @unique` khi ghi.
 */
async function chanLaiCungNgayKyDaGhi(
  tx: Prisma.TransactionClient,
  loanId: string,
  ngay: Date
): Promise<void> {
  const refId = refLaiKy(loanId, ngay);
  const ngayIn = format(ngay, "dd/MM/yyyy");
  const dongSong = await tx.expense.findUnique({ where: { refId }, select: { id: true } });
  if (dongSong !== null) {
    throw new LoiHopDong(
      `Kỳ lãi ngày ${ngayIn} đã thu tới đúng ngày này — tất toán cùng ngày thì lãi phải bằng 0 (hoặc chọn ngày sau)`,
      "lai"
    );
  }
  const dongTrongRac = await tx.banGhiDaXoa.findFirst({
    where: { bang: "Expense", khoiPhucLuc: null, anh: { path: ["chinh", "refId"], equals: refId } },
    select: { id: true },
  });
  if (dongTrongRac !== null) {
    throw new LoiHopDong(
      `Dòng lãi kỳ ngày ${ngayIn} đang trong Thùng rác — khôi phục nó, hoặc tất toán cùng ngày với lãi 0 (hoặc chọn ngày sau)`,
      "lai"
    );
  }
}

async function chayTatToan({
  nguoiDung,
  loanId,
  ngayTatToan,
  lai,
  conDauDaThay,
}: ThamSoTatToan): Promise<{ lai: number; goc: number }> {
  const ngay = startOfDay(ngayTatToan);

  return prisma.$transaction(async (tx) => {
    // Khoá chung với bước bật nợ phải trả là câu ĐẦU (lượt này ghi tiền đề `ngay`, cần M mới nhất), rồi mới khoá
    // dòng `Loan` — cùng thứ tự với mọi đường ghi khoản vay. Bước bật không khoá `Loan` ⇒ không có chu trình chờ.
    await khoaChiaSeBatNoPhaiTra(tx);
    // Khoá dòng `Loan` NGAY sau đó: dưới đây vừa ĐỌC dư nợ vừa ghi dòng trả gốc, mà `chanDuNoAm` cộng
    // lại từ bảng `CashMovement` nên một dòng trả gốc commit chen giữa sẽ để lại khoản "đã đóng" mà
    // dư nợ khác 0. Lý do đầy đủ ở `vi-tu-du-no.ts`.
    await khoaKhoanVay(tx, loanId);

    const loan = await tx.loan.findUnique({
      where: { id: loanId },
      select: {
        name: true,
        kind: true,
        closedAt: true,
        startDate: true,
        lastDueHandled: true,
      },
    });
    if (!loan) throw new LoiHopDong("Không tìm thấy khoản vay");
    if (loan.kind !== "OVERDRAFT") {
      throw new LoiHopDong("Chỉ dùng cho thấu chi — khoản vay kỳ hạn tất toán bằng lịch kỳ");
    }
    if (loan.closedAt !== null) throw new LoiHopDong("Khoản vay đã tất toán");

    // Ảnh chụp của client phải còn tươi: `lai` client gửi được tính từ mốc `max(ngày rút, con dấu)`,
    // nên con dấu đổi giữa chừng (tab khác vừa duyệt kỳ lãi) nghĩa là số lãi kia đang tính TRÙNG
    // những ngày kỳ vừa duyệt đã thu. Fencing bên dưới chỉ canh NGÀY tất toán nên mù ca này.
    const conDauThat = loan.lastDueHandled === null ? null : startOfDay(loan.lastDueHandled).getTime();
    const conDauClient = conDauDaThay === null ? null : startOfDay(conDauDaThay).getTime();
    if (conDauThat !== conDauClient) {
      throw new LoiHopDong(
        "Kỳ lãi vừa được duyệt ở nơi khác — tải lại trang rồi tất toán lại (số lãi đề xuất đã đổi)"
      );
    }

    // Tất toán ĐÚNG ngày kỳ lãi đã duyệt (đoạn cuối 0 ngày) mà vẫn có lãi: chỉ hợp lệ khi kỳ đó KHÔNG có
    // dòng lãi — duyệt kiểu "ngân hàng không thu" (ngân hàng thu dồn lúc tất toán). Kỳ đã có dòng lãi
    // `refLaiKy(loanId, ngay)` (khoản "lãi nhập gốc" thì kèm `LAI_NHAP_GOC` cùng ngày, đã nằm trong dư nợ)
    // thì lãi tới hết ngày đó đã ghi ⇒ ghi thêm là tính lãi lần hai, và trùng ĐÚNG `refId` đó.
    if (conDauThat !== null && conDauThat === ngay.getTime() && lai > 0) {
      await chanLaiCungNgayKyDaGhi(tx, loanId, ngay);
    }

    if (ngay < startOfDay(loan.startDate)) {
      throw new LoiHopDong(
        `Ngày tất toán phải từ ngày rút (${format(loan.startDate, "dd/MM/yyyy")}) trở đi`,
        "ngayTatToan"
      );
    }

    // Tất toán LÙI trước một lần trả gốc đã ghi = tính lãi cho những ngày mà dòng tiền nói là đã
    // trả xong, và con dấu nhảy về trước dòng đó. Chặn thẳng thay vì tính ra một số khó giải thích.
    const mocCuoi = await tx.cashMovement.aggregate({
      where: { loanId, kind: { in: [...KIND_DU_NO_VAY] } },
      _max: { date: true },
    });
    const dongCuoi = mocCuoi._max.date;
    if (dongCuoi !== null && ngay < startOfDay(dongCuoi)) {
      throw new LoiHopDong(
        `Ngày tất toán phải từ dòng gốc gần nhất (${format(dongCuoi, "dd/MM/yyyy")}) trở đi`,
        "ngayTatToan"
      );
    }

    // Đã bật nợ phải trả: tất toán ghi lãi (`Expense`) + trọn gốc (`LOAN_REPAY`) đề `ngay` ⇒ `ngay` < M bị từ
    // chối (tiền trước M đã chốt vào điều chỉnh mở sổ). Chặn cả khi lãi = gốc = 0: không có lý do gì đề lùi.
    await chanDongTienTruocM(
      tx,
      { loai: "TAO", ngay: [ngay] },
      { cau: cauTatToanTruocM, field: "ngayTatToan" }
    );

    // Danh mục hệ thống "Lãi vay" xoá được tay ở màn Cài đặt ⇒ báo câu hiểu được thay vì để Postgres
    // ném lỗi khoá ngoại (cùng luật với `chayGhiKy`).
    if (lai > 0) {
      const danhMuc = await tx.expenseCategory.findUnique({
        where: { id: "interest" },
        select: { id: true },
      });
      if (!danhMuc) throw new LoiHopDong("Thiếu danh mục Lãi vay — chạy seed");
    }

    // Gốc KHÔNG do client gửi: luôn là TOÀN BỘ dư nợ còn lại, suy lại từ chính các dòng tiền (gồm cả
    // lãi đã nhập gốc của khoản "lãi nhập gốc").
    const goc = await duNoSauKhiGhi(tx, loanId);

    // CỔNG 1 — fencing: mọi điều kiện nằm NGAY TRONG câu UPDATE, không phải check-then-act. Hai tab
    // bấm cùng lúc thì chỉ một câu đổi được dòng (`closedAt: null` — lượt sau thấy khoản đã đóng).
    // Con dấu `<=` ngày tất toán: cho tất toán ĐÚNG ngày kỳ lãi đã duyệt (lãi đoạn cuối đã ép 0 ở trên),
    // còn ngày TRƯỚC con dấu vẫn chặn — những ngày đó kỳ đã thu lãi, và con dấu không được lùi.
    const dong = await tx.loan.updateMany({
      where: {
        id: loanId,
        kind: "OVERDRAFT",
        closedAt: null,
        OR: [{ lastDueHandled: null }, { lastDueHandled: { lte: ngay } }],
      },
      data: { lastDueHandled: ngay, closedAt: new Date() },
    });
    if (dong.count === 0) {
      // Dòng `Loan` đang bị KHOÁ từ đầu transaction và `closedAt`/con dấu vừa đọc xong ở trên, nên
      // 0 dòng chỉ còn một nghĩa: ngày tất toán TRƯỚC con dấu. Nói thẳng ngày phải chọn — câu
      // gộp "đã tất toán hoặc…" để chủ shop tự đoán là cụt đường.
      throw new LoiHopDong(
        loan.lastDueHandled === null
          ? "Không tất toán được — tải lại trang"
          : `Kỳ lãi ngày ${format(loan.lastDueHandled, "dd/MM/yyyy")} đã duyệt — chọn ngày tất toán từ ngày đó trở đi`,
        "ngayTatToan"
      );
    }

    if (lai > 0) {
      // CỔNG 2 — `refId @unique`. `source: MANUAL` để chủ shop sửa/xoá được (khoá sửa chỉ áp ADS_API).
      await tx.expense.create({
        data: {
          date: ngay,
          categoryId: "interest",
          amount: lai,
          description: `Lãi vay ${loan.name} — tất toán ${format(ngay, "dd/MM/yyyy")}`,
          source: "MANUAL",
          refId: refLaiKy(loanId, ngay),
        },
      });
    }

    if (goc > 0) {
      await tx.cashMovement.create({
        data: {
          date: ngay,
          kind: "LOAN_REPAY",
          amount: goc,
          loanId,
          description: `Trả gốc ${loan.name} — tất toán ${format(ngay, "dd/MM/yyyy")}`,
        },
      });
    }

    // Tất toán = trả TRỌN: dư nợ sau lượt ghi phải bằng ĐÚNG 0. Khác 0 nghĩa là dư nợ đang âm (sổ
    // ghi trả thừa) hoặc có dòng chen ngang — đóng khoản trong trạng thái đó là giấu một con số sai.
    const duNo = await chanDuNoAm(tx, loanId);
    if (duNo !== 0) {
      throw new LoiHopDong(`Dư nợ sau tất toán phải bằng 0 (đang ${formatVnd(duNo)}) — tải lại trang`);
    }

    // Câu CUỐI, cùng transaction giữ khoá `Loan`: nhật ký ném ⇒ lãi + gốc + đóng khoản rollback trọn.
    await ghiNhatKy(tx, {
      actor: nguoiDung,
      hanhDong: "THAU_CHI_TAT_TOAN",
      doiTuong: { loai: "Loan", id: loanId },
      ghiChu: { ky: format(ngay, "yyyy-MM-dd") },
    });

    return { lai, goc };
  }, OPT_TX_DONG_TIEN);
}

/**
 * Xung đột ghi (`laXungDotGhi`: P2034, 40001/40P01 cả lúc COMMIT) → retry ĐÚNG 1 lần
 * (khuôn `chayGhiKyCoRetry`). Khoá dòng vẫn có
 * thể deadlock khi chạy chồng một lượt ghi khác cũng chạm khoản vay.
 */
async function chayTatToanCoRetry(tham: ThamSoTatToan): Promise<{ lai: number; goc: number }> {
  try {
    return await chayTatToan(tham);
  } catch (e) {
    if (laXungDotGhi(e)) {
      return await chayTatToan(tham);
    }
    throw e;
  }
}

/**
 * Tất toán một khoản THẤU CHI = "đã chuyển tiền cho ngân hàng": ghi lãi chưa thu vào Sổ chi phí +
 * trả TOÀN BỘ gốc còn lại vào dòng tiền + đóng khoản, trong MỘT transaction. Bất kỳ bước nào ném
 * thì cả cụm rollback — không có trạng thái "đã ghi lãi mà khoản chưa đóng".
 */
export async function tatToanThauChi(
  input: unknown
): Promise<ActionResult<{ lai: number; goc: number }>> {
  const c = await congAction("tai-chinh-so-quy:sua");
  if (!c.ok) return c;
  const { nguoiDung } = c;
  const cua = vaoCuaGhi();
  if (!cua.ok) return cua.loi;
  try {
    const parsed = tatToanSchema.safeParse(input);
    if (!parsed.success) return { ok: false, ...mapZodError(parsed.error) };

    try {
      const ket = await chayTatToanCoRetry({ ...parsed.data, nguoiDung });
      lamMoiTrang();
      return { ok: true, data: ket };
    } catch (e) {
      await ghiNhatKyLoi({
        actor: nguoiDung,
        hanhDong: "THAU_CHI_TAT_TOAN",
        doiTuong: { loai: "Loan", id: parsed.data.loanId },
        ghiChu: { lyDo: maLoiNhatKy(e) },
      });
      return { ok: false, ...loiKhoanVay(e, "Lỗi khi tất toán thấu chi") };
    }
  } finally {
    cua.ra();
  }
}
