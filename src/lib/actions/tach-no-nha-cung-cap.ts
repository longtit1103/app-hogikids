"use server";

import { format, startOfDay } from "date-fns";
import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/lib/actions/action-result";
import { maLoiNhatKy } from "@/lib/actions/khoan-vay-chung";
import { lamMoiTrang } from "@/lib/actions/lam-moi-trang";
import { mapZodError } from "@/lib/actions/map-zod-error";
import { vaoCuaGhi } from "@/lib/backup/cong-ghi-toan-cuc";
import { formatVnd } from "@/lib/format";
import { layCauHinhShop } from "@/lib/ket-noi/cau-hinh-shop";
import { demLaiPhieuNhapSauKhiGhi } from "@/lib/nhap-hang/dem-lai-phieu-nhap-sau-khi-ghi";
import { maPhieuHien, refIdChoPhieu } from "@/lib/nhap-hang/doi-chieu-phieu-nhap";
import { ghiNhatKy, ghiNhatKyLoi } from "@/lib/nhat-ky/ghi-nhat-ky";
import type { HanhDong } from "@/lib/nhat-ky/hanh-dong";
import { daBatNoPhaiTra, LoiChuaBat } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { daTraTruocHopLe, laPhieuTruocMoSo, LoiPhieu } from "@/lib/no-phai-tra/luat-da-tra-truoc-phieu";
import { docPhieuBronzeMoiNhat } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import {
  cauChiaThua,
  conNoCuaNoi,
  conNoSauTra,
  phanBoTraTien,
  phieuChiaThua,
  raiNoCu,
} from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import {
  congThemPhan,
  khoaVaKiemVanTay,
  khopTongPhieu,
  loiDanhSachDaDoi,
  taoPhanChia,
  thayPhanChia,
  timHoacTaoNoi,
} from "@/lib/no-phai-tra/tach-no/ghi-phan-chia-trong-transaction";
import type {
  GhiNoPhieuInput,
  NhapNoCuInput,
  SuaNhaCungCapInput,
  SuaPhanChiaInput,
  TraTienInput,
} from "@/lib/no-phai-tra/tach-no/kieu-nha-cung-cap";
import {
  ghiNoPhieuSchema,
  nhapNoCuSchema,
  suaNhaCungCapSchema,
  suaPhanChiaSchema,
  traTienSchema,
  type NoiDaKiem,
} from "@/lib/no-phai-tra/tach-no/schema-tach-no";
import { chuanHoaTen } from "@/lib/no-phai-tra/tach-no/ten-nha-cung-cap";
import { bamNoiDung, ghiKetQua, giuYeuCau } from "@/lib/no-phai-tra/yeu-cau-ghi";
import { prisma } from "@/lib/prisma";
import { laXungDotGhi } from "@/lib/prisma-loi-adapter";
import { congAction } from "@/lib/quyen/cong-action";
import { laChuShop, type NguoiDung } from "@/lib/quyen/nguoi-dung-phien";
import { laLoiDongTienBan, OPT_TX_DONG_TIEN, THONG_BAO_KHOA_DONG_TIEN_BAN } from "@/lib/so-quy/khoa-dong-tien-co-han";
import { ngayMoSo } from "@/lib/so-quy/so-quy-queries";

/**
 * NỢ NHẬP HÀNG THEO TỪNG NƠI. Phần theo nơi chỉ CHIA số còn nợ của phiếu: còn nợ phiếu, quỹ, Lãi/Lỗ không đổi khi ghi, chia
 * lại hay nhập nợ cũ — riêng `traTienNhaCungCap` ghi tiền thật (`SUPPLIER_PAY`).
 *
 * Mọi lượt chạm phần chia đi cùng một trình tự TRONG transaction ReadCommitted: khoá phiếu → đọc lại + so vân tay người
 * dùng vừa nhìn → tìm/tạo nơi → ghi → nhật ký (`ghi-phan-chia-trong-transaction.ts`). Phép chia lấy từ lõi thuần
 * `chia-no-theo-noi.ts` — đúng hàm màn hình đã dùng để cho xem trước.
 *
 * `chayTraTien` ở LẠI file này: lưới `khoa-duong-ghi-dong-tien-truoc-m` chỉ nhận hàm ghi dòng tiền hộ khi nó không
 * export và cùng file với action mang cổng ngày.
 */

const LOAI_YEU_CAU = "TRA_TIEN_NOI";
/** Pancake: 1 = phiếu còn hiệu lực, 2 = đã huỷ (đo được). Mã khác ⇒ app không đoán. */
const STATUS_CON_HIEU_LUC = 1;
const STATUS_DA_HUY = 2;

type KetQuaTra = { ten: string; tong: number; conNo: number };

function lamMoi(): void {
  lamMoiTrang();
  revalidatePath("/tai-chinh/chi-phi-nhap-hang");
}

/** Deadlock / 40001 ⇒ transaction đã lùi trọn, chạy lại ĐÚNG 1 lần. */
async function thuLaiKhiXungDot<T>(chay: () => Promise<T>): Promise<T> {
  try {
    return await chay();
  } catch (e) {
    if (laXungDotGhi(e)) return await chay();
    throw e;
  }
}

/** Lỗi trong transaction ⇒ nhật ký LOI + `ActionResult`. Lỗi hạ tầng: log đủ phía server, client nhận câu cố định. */
async function baoLoi(
  e: unknown,
  p: { nguoiDung: NguoiDung; hanhDong: HanhDong; loai: string; id?: string; macDinh: string },
): Promise<{ ok: false; error: string; code?: string; field?: string }> {
  await ghiNhatKyLoi({
    actor: p.nguoiDung,
    hanhDong: p.hanhDong,
    doiTuong: { loai: p.loai, id: p.id },
    ghiChu: { lyDo: maLoiNhatKy(e) },
  });
  if (e instanceof LoiPhieu) return { ok: false, error: e.message, code: e.code, field: e.field };
  if (laLoiDongTienBan(e)) return { ok: false, error: THONG_BAO_KHOA_DONG_TIEN_BAN };
  console.error(p.macDinh, e);
  return { ok: false, error: p.macDinh };
}

/**
 * Ghi MỘT phiếu nhập Pancake vào sổ nợ, chia sẵn cho từng nơi. Không dòng tiền nào, nên ghi được cả trước khi bật theo
 * dõi nợ (cùng luật `ghiNhanPhieuVaoSoNo`). Tổng phiếu + phần đã trả theo Sổ chi phí đọc LẠI ở server; số `canChia` người
 * dùng vừa thấy chỉ để phát hiện Pancake đã đổi. Phiếu trước ngày mở sổ phải khai phần đã trả ⇒ đi màn Chi phí nhập hàng.
 */
export async function ghiNoPhieu(input: GhiNoPhieuInput): Promise<ActionResult<{ maPhieu: string }>> {
  const c = await congAction("tai-chinh-so-quy:sua");
  if (!c.ok) return c;
  const { nguoiDung } = c;
  const cua = vaoCuaGhi();
  if (!cua.ok) return cua.loi;
  try {
    const parsed = ghiNoPhieuSchema.safeParse(input);
    if (!parsed.success) return { ok: false, ...mapZodError(parsed.error) };
    const { uuid, canChia: canChiaDaThay, dong } = parsed.data;

    const p = (await docPhieuBronzeMoiNhat([uuid])).get(uuid);
    if (p === undefined) {
      return { ok: false, error: "Không còn thấy phiếu nhập này bên Pancake — tải lại trang", code: "DANH_SACH_DA_DOI" };
    }
    if (p.status !== STATUS_CON_HIEU_LUC) {
      return {
        ok: false,
        error:
          p.status === STATUS_DA_HUY
            ? "Phiếu đã bị huỷ bên Pancake — không ghi nợ"
            : `Phiếu mang trạng thái app chưa biết (mã ${p.status}) — kiểm tra bên Pancake trước`,
        code: "PHIEU_KHONG_HIEU_LUC",
      };
    }
    if (laPhieuTruocMoSo(p.ngay, await ngayMoSo())) {
      return {
        ok: false,
        error: "Phiếu trước ngày mở sổ — ghi ở màn Chi phí nhập hàng để khai phần đã trả",
        code: "PHIEU_TRUOC_MO_SO",
      };
    }

    const refId = refIdChoPhieu(uuid);
    const maPhieu = maPhieuHien(p);
    try {
      const { kho: shopId } = await layCauHinhShop();
      await thuLaiKhiXungDot(() =>
        prisma.$transaction(async (tx) => {
          const { daTraTruoc } = await daTraTruocHopLe(tx, { refId, ngayPhieu: p.ngay }, undefined, {
            laChuShop: laChuShop(nguoiDung),
            lyDoLech: undefined,
          });
          // Sổ chi phí ghi nhiều hơn tổng phiếu ⇒ phiếu trả thừa, không còn gì để chia.
          const canChia = Math.max(0, p.soTien - daTraTruoc);
          const daCo = await tx.phieuNhapNo.count({ where: { refId } });
          // Trước phép so `canChia`: bấm lại một phiếu đã ghi phải nghe "đã có", không phải "danh sách đã đổi".
          if (daCo > 0) throw new LoiPhieu(`Phiếu ${maPhieu} đã có trong sổ nợ — không ghi thêm`, "DA_GHI_ROI");
          if (canChia !== canChiaDaThay) {
            throw new LoiPhieu(
              `Phiếu ${maPhieu} vừa đổi số (nay cần chia ${formatVnd(canChia)}) — tải lại trang rồi chia lại`,
              "DANH_SACH_DA_DOI",
            );
          }
          const soTien = khopTongPhieu(canChia, dong.map((d) => d.soTien));
          const tao = await tx.phieuNhapNo.create({
            data: { refId, shopId, maPhieu, ngayPhieu: p.ngay, tongTien: p.soTien, daTraTruoc },
            select: { id: true },
          });
          const noi = await timHoacTaoNoi(tx, dong);
          await taoPhanChia(tx, tao.id, noi.map((n, i) => ({ noi: n, soTien: soTien[i] })));
          await ghiNhatKy(tx, {
            actor: nguoiDung,
            hanhDong: "NHAP_HANG_GHI_NO",
            doiTuong: { loai: "PhieuNhapNo", id: tao.id, moTa: maPhieu },
            ghiChu: { soDong: noi.length },
          });
        }, OPT_TX_DONG_TIEN),
      );
    } catch (e) {
      // Hai lượt cùng ghi một phiếu: `refId` unique chặn lượt sau, transaction đã lùi trọn.
      const loi =
        (e as { code?: string } | null)?.code === "P2002"
          ? new LoiPhieu(`Phiếu ${maPhieu} đã có trong sổ nợ — không ghi thêm`, "DA_GHI_ROI")
          : e;
      return await baoLoi(loi, {
        nguoiDung,
        hanhDong: "NHAP_HANG_GHI_NO",
        loai: "PhieuNhapNo",
        macDinh: "Không ghi được phiếu vào sổ nợ — lỗi hệ thống, thử lại sau.",
      });
    }
    await demLaiPhieuNhapSauKhiGhi();
    lamMoi();
    return { ok: true, data: { maPhieu } };
  } finally {
    cua.ra();
  }
}

type ThamSoTra = {
  nguoiDung: NguoiDung;
  yeuCauId: string;
  vanTay: string;
  noi: NoiDaKiem;
  tong: number;
  ngay: Date;
  bam: string;
};

/** Một lượt trả cho MỘT nơi: giữ mã → khoá + vân tay → phân bổ phiếu cũ trước → ghi. Lỗi ⇒ ném, lùi trọn cả mã. */
async function chayTraTien(t: ThamSoTra): Promise<{ moi: KetQuaTra } | { cu: KetQuaTra }> {
  return prisma.$transaction(async (tx) => {
    const giu = await giuYeuCau(tx, { id: t.yeuCauId, loai: LOAI_YEU_CAU, bam: t.bam });
    if (giu !== "MOI") {
      if (giu.cu.bamNoiDung !== t.bam) {
        // KHÔNG gợi "trả lại": lượt đầu rất có thể ĐÃ ghi mà mất phản hồi — đọc thành "trả lần nữa" là trả trùng.
        throw new LoiPhieu(
          "Mã yêu cầu này đã dùng cho một lượt trả khác đã ghi — kiểm tra danh sách trước khi trả thêm",
          "YEU_CAU_KHAC_NOI_DUNG",
        );
      }
      const cu = (giu.cu.ketQua as { data?: KetQuaTra } | null | undefined)?.data;
      if (cu === undefined) {
        throw new LoiPhieu("Yêu cầu chưa hoàn tất — liên hệ quản trị trước khi trả lại", "YEU_CAU_CHUA_HOAN_TAT");
      }
      return { cu };
    }

    const phieu = await khoaVaKiemVanTay(tx, t.vanTay);
    const [noi] = await timHoacTaoNoi(tx, [t.noi]);
    const [thua] = phieuChiaThua(phieu, noi.id);
    if (thua !== undefined) throw new LoiPhieu(cauChiaThua(thua), "CHIA_THUA");
    const phanBo = phanBoTraTien(phieu, noi.id, t.tong);
    if (phanBo === null) {
      throw new LoiPhieu("Nơi này chưa có phiếu nào — ghi nợ phiếu trước đã", "NOI_CHUA_CO_PHIEU", "noi");
    }
    // Giao thêm phần nợ TRƯỚC dòng tiền: khoá ngoại ghép đòi phần của nơi đó trong phiếu phải có sẵn.
    await congThemPhan(tx, phanBo.themPhan);
    const kq = await tx.cashMovement.createMany({
      data: phanBo.tra.map((p) => ({
        date: t.ngay,
        kind: "SUPPLIER_PAY" as const,
        amount: p.soTien,
        phieuNhapId: p.phieuNhapId,
        nhaCungCapId: noi.id,
        yeuCauId: t.yeuCauId,
        description: `Trả tiền hàng ${noi.ten} đợt ${format(t.ngay, "dd/MM")}`,
      })),
    });
    await ghiNhatKy(tx, {
      actor: t.nguoiDung,
      hanhDong: "DONG_TIEN_TAO",
      doiTuong: { loai: "CashMovement", moTa: `Trả tiền hàng ${t.yeuCauId}` },
      ghiChu: { soDong: kq.count },
    });
    const moi: KetQuaTra = { ten: noi.ten, tong: t.tong, conNo: conNoSauTra(conNoCuaNoi(phieu, noi.id), phanBo, t.tong) };
    await ghiKetQua(tx, t.yeuCauId, { ok: true, data: moi });
    return { moi };
  }, OPT_TX_DONG_TIEN);
}

/**
 * Trả tiền hàng cho ĐÚNG MỘT nơi; app tự trừ phiếu cũ trước. Trả nhiều hơn số đang ghi mà còn nợ cũ chưa rõ của ai ⇒ phần
 * vượt thành nợ cũ của nơi đó (`phanBoTraTien`). Nơi đó có phần trong phiếu đang chia thừa ⇒ từ chối `CHIA_THUA`: số đang ghi
 * nợ họ cao hơn thật, trả theo là trả quá.
 */
export async function traTienNhaCungCap(
  input: TraTienInput,
): Promise<ActionResult<KetQuaTra> | { ok: true; code: "DA_GHI_ROI"; data: KetQuaTra }> {
  const c = await congAction("tai-chinh-so-quy:sua");
  if (!c.ok) return c;
  const { nguoiDung } = c;
  const cua = vaoCuaGhi();
  if (!cua.ok) return cua.loi;
  try {
    let mocM: Date;
    try {
      mocM = await daBatNoPhaiTra();
    } catch (e) {
      if (e instanceof LoiChuaBat) return { ok: false, error: e.message, code: e.code };
      throw e;
    }
    const parsed = traTienSchema(mocM).safeParse(input);
    if (!parsed.success) return { ok: false, ...mapZodError(parsed.error) };
    const d = parsed.data;
    const ngay = startOfDay(d.ngay);

    // Ý ĐỊNH tiền: nơi + tổng + ngày. KHÔNG gồm vân tay danh sách — gửi lại sau khi tải lại trang vẫn là cùng một lượt trả.
    const bam = bamNoiDung({
      loai: LOAI_YEU_CAU,
      noi: d.noi.nhaCungCapId ?? `ten:${chuanHoaTen(d.noi.tenMoi ?? "")}`,
      tong: d.tong,
      ngay: format(ngay, "yyyy-MM-dd"),
    });
    try {
      const ket = await thuLaiKhiXungDot(() => chayTraTien({ ...d, ngay, nguoiDung, bam }));
      if ("cu" in ket) return { ok: true, code: "DA_GHI_ROI", data: ket.cu };
      lamMoi();
      return { ok: true, data: ket.moi };
    } catch (e) {
      return await baoLoi(e, {
        nguoiDung,
        hanhDong: "DONG_TIEN_TAO",
        loai: "CashMovement",
        macDinh: "Không ghi được lần trả tiền hàng — lỗi hệ thống, thử lại sau.",
      });
    }
  } finally {
    cua.ra();
  }
}

/**
 * "Nhập nợ cũ": chủ shop nhập TỔNG số từng nơi nói mình còn nợ; phần chênh so với số app đang ghi được rải vào phần chưa
 * tách, phiếu cũ trước. Không dòng tiền nào, tổng từng phiếu không đổi. Số không khớp ⇒ từ chối, không tự chỉnh.
 */
export async function nhapNoCu(input: NhapNoCuInput): Promise<ActionResult<{ daTach: number; conLai: number }>> {
  const c = await congAction("tai-chinh-so-quy:sua");
  if (!c.ok) return c;
  const { nguoiDung } = c;
  const cua = vaoCuaGhi();
  if (!cua.ok) return cua.loi;
  try {
    const parsed = nhapNoCuSchema.safeParse(input);
    if (!parsed.success) return { ok: false, ...mapZodError(parsed.error) };
    const { vanTay, muc } = parsed.data;
    try {
      const data = await thuLaiKhiXungDot(() =>
        prisma.$transaction(async (tx) => {
          const phieu = await khoaVaKiemVanTay(tx, vanTay);
          const noi = await timHoacTaoNoi(tx, muc);
          const kq = raiNoCu(phieu, noi.map((n, i) => ({ nhaCungCapId: n.id, conNo: muc[i].conNo })));
          if (!kq.ok && kq.loai === "THAP_HON") {
            const ten = noi.find((n) => n.id === kq.nhaCungCapId)?.ten ?? "Nơi này";
            throw new LoiPhieu(
              `${ten}: app đang ghi còn nợ ${formatVnd(kq.dangGhi)}, cao hơn số vừa nhập — kiểm lại xem có lần trả nào chưa ghi`,
              "NO_CU_THAP_HON",
              "muc",
            );
          }
          if (!kq.ok) {
            throw new LoiPhieu(
              `Tổng số vừa nhập vượt nợ cũ chưa rõ của ai ${formatVnd(kq.vuot)} — có thể còn phiếu chưa ghi nợ, kiểm lại trước khi nhập`,
              "NO_CU_VUOT",
              "muc",
            );
          }
          await congThemPhan(tx, kq.themPhan);
          await ghiNhatKy(tx, {
            actor: nguoiDung,
            hanhDong: "NHAP_HANG_SUA_NO",
            doiTuong: { loai: "PhieuNhapNoDong", moTa: "Nhập nợ cũ theo nơi" },
            ghiChu: { soDong: kq.themPhan.length },
          });
          return { daTach: kq.themPhan.reduce((s, p) => s + p.soTien, 0), conLai: kq.conLai };
        }, OPT_TX_DONG_TIEN),
      );
      lamMoi();
      return { ok: true, data };
    } catch (e) {
      return await baoLoi(e, {
        nguoiDung,
        hanhDong: "NHAP_HANG_SUA_NO",
        loai: "PhieuNhapNoDong",
        macDinh: "Không nhập được nợ cũ — lỗi hệ thống, thử lại sau.",
      });
    }
  } finally {
    cua.ra();
  }
}

/** Thay cả bộ phần chia của một phiếu — luật ở `thayPhanChia`. */
export async function suaPhanChiaPhieu(input: SuaPhanChiaInput): Promise<ActionResult> {
  const c = await congAction("tai-chinh-so-quy:sua");
  if (!c.ok) return c;
  const { nguoiDung } = c;
  const cua = vaoCuaGhi();
  if (!cua.ok) return cua.loi;
  try {
    const parsed = suaPhanChiaSchema.safeParse(input);
    if (!parsed.success) return { ok: false, ...mapZodError(parsed.error) };
    const { phieuNhapId, vanTay, dong } = parsed.data;
    try {
      await thuLaiKhiXungDot(() =>
        prisma.$transaction(async (tx) => {
          const phieu = (await khoaVaKiemVanTay(tx, vanTay, [phieuNhapId])).find((p) => p.id === phieuNhapId);
          if (phieu === undefined) throw loiDanhSachDaDoi();
          const noi = await timHoacTaoNoi(tx, dong);
          await thayPhanChia(tx, phieu, noi.map((n, i) => ({ noi: n, soTien: dong[i].soTien })));
          await ghiNhatKy(tx, {
            actor: nguoiDung,
            hanhDong: "NHAP_HANG_SUA_NO",
            doiTuong: { loai: "PhieuNhapNo", id: phieu.id, moTa: phieu.maPhieu },
            ghiChu: { lyDo: "phanChia", soDong: dong.length },
          });
        }, OPT_TX_DONG_TIEN),
      );
      lamMoi();
      return { ok: true, data: undefined };
    } catch (e) {
      return await baoLoi(e, {
        nguoiDung,
        hanhDong: "NHAP_HANG_SUA_NO",
        loai: "PhieuNhapNo",
        id: phieuNhapId,
        macDinh: "Không sửa được phần chia của phiếu — lỗi hệ thống, thử lại sau.",
      });
    }
  } finally {
    cua.ra();
  }
}

/** Đổi tên / loại hàng. Trùng tên (bỏ dấu) với nơi khác ⇒ từ chối: gộp hai nơi là gộp hai món nợ, app không tự làm. */
export async function suaNhaCungCap(input: SuaNhaCungCapInput): Promise<ActionResult> {
  const c = await congAction("tai-chinh-so-quy:sua");
  if (!c.ok) return c;
  const { nguoiDung } = c;
  const cua = vaoCuaGhi();
  if (!cua.ok) return cua.loi;
  try {
    const parsed = suaNhaCungCapSchema.safeParse(input);
    if (!parsed.success) return { ok: false, ...mapZodError(parsed.error) };
    const { id, ten, moTa } = parsed.data;
    try {
      await prisma.$transaction(async (tx) => {
        const { count } = await tx.nhaCungCap.updateMany({ where: { id }, data: { ten, tenChuan: chuanHoaTen(ten), moTa } });
        if (count === 0) throw new LoiPhieu("Không tìm thấy nơi nợ — tải lại trang", "KHONG_TIM_THAY");
        await ghiNhatKy(tx, {
          actor: nguoiDung,
          hanhDong: "NHAP_HANG_SUA_NO",
          doiTuong: { loai: "NhaCungCap", id, moTa: ten },
        });
      });
      lamMoi();
      return { ok: true, data: undefined };
    } catch (e) {
      const loi =
        (e as { code?: string } | null)?.code === "P2002"
          ? new LoiPhieu(`Đã có nơi khác tên "${ten}" — đặt tên khác để phân biệt`, "TEN_TRUNG", "ten")
          : e;
      return await baoLoi(loi, {
        nguoiDung,
        hanhDong: "NHAP_HANG_SUA_NO",
        loai: "NhaCungCap",
        id,
        macDinh: "Không sửa được nơi nợ — lỗi hệ thống, thử lại sau.",
      });
    }
  } finally {
    cua.ra();
  }
}
