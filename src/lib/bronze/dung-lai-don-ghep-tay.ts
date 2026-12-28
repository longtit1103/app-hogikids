import { GHEP_DON_CU, type GhepVariantThuCong } from "@/lib/ingest/ghep-variant-thu-cong";
import { mapPancakeOrder } from "@/lib/ingest/pancake-mapping";
import { pancakeOrderSchema } from "@/lib/ingest/pancake-schemas";
import { type DongHangSeGhi, dungDongHangTuMap, truongDonTuMap } from "@/lib/ingest/pancake-upsert";
import { prisma } from "@/lib/prisma";

import { KET_CUC } from "./ket-cuc-silver";
import { transformFromRaw } from "./transform-from-raw";
import { docNguCanhMapDon } from "./transform-pancake-orders";
import { latestPayloads, type RawRow } from "./transform-raw-helpers";

/**
 * Dựng lại từ kho thô ĐÚNG các đơn có trong bảng ghép tay đơn cũ (`GHEP_DON_CU`), để dòng hàng của chúng nhận biến thể kho.
 *
 * VÌ SAO KHÔNG dùng lượt dựng lại đủ: lượt đó còn ghi lại chi tiêu quảng cáo (VAT gộp theo tháng, khác lượt n8n), kéo tồn
 * kho về ảnh ban đêm và chạm mọi đơn khác. Ở đây chỉ gọi nhánh `orders` với danh sách đơn đóng.
 *
 * KHÔNG truyền `luotTayDuocGhiDe`: dòng kho thô đang `APPLIED` đóng dấu lại `APPLIED` là hợp lệ, nên quyền ghi đè kết cục
 * không cần. Thêm vào chỉ mở đường dựng lại đơn chủ shop đã xoá (`DISCARDED`); đơn như thế ở đây là lý do TỪ CHỐI.
 */

export const LY_DO_KHONG_NOI = {
  KHONG_CO_KHO_THO: "đơn không có đúng một bản đứng đầu trong kho thô",
  KET_CUC_KHAC: "bản đứng đầu trong kho thô chưa ghi vào Sổ (kết cục khác APPLIED)",
  LOI_SHAPE: "bản kho thô không đọc được",
  KHONG_CO_TRONG_SO: "đơn chưa có trong Sổ",
  KHONG_CO_DONG_KHOP: "đơn không có dòng hàng khớp tên và phân loại",
  CO_KHOA_PANCAKE: "dòng hàng nay đã có khoá Pancake, không đi qua bảng ghép tay",
  THIEU_BIEN_THE: "biến thể kho không còn",
  LECH_DOI_CHUNG: "nhãn hoặc sản phẩm của biến thể kho khác bảng",
} as const;
type LyDo = keyof typeof LY_DO_KHONG_NOI;

export type KhaoSatDonGhepTay = {
  soDongBang: number;
  soDonBang: number;
  /** Dòng sẽ nối của đơn còn hiệu lực, theo tháng đặt đơn giờ VN (`yyyy-MM`). `giaVonTang` theo giá vốn hiện hành. */
  theoThang: { thang: string; soDong: number; soCai: number; giaVonTang: number }[];
  /** Dòng sẽ nối nhưng đơn đã hoàn/hủy: không tính giá vốn. */
  soDongDonHetHieuLuc: number;
  /** Dòng sẽ nối vào biến thể giá vốn 0: nối xong vẫn chưa có giá vốn. */
  soDongBienTheChuaCoGiaVon: number;
  soDongDaNoi: number;
  khongNoi: { lyDo: LyDo; soDong: number }[];
  /** Đơn mà lượt dựng lại sẽ đổi thứ khác ngoài mã của dòng trong bảng. */
  doiThuKhac: { soDon: number; truong: string[] };
  /** Khoá đơn cần ghi — KHÔNG in ra. */
  donCanGhi: string[];
};

const thangVn = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit" });
const TRUONG_TIEN_DONG = ["productName", "quantity", "unitPrice", "lineDiscount"] as const;

const bangNhau = (a: unknown, b: unknown) =>
  a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : (a ?? null) === (b ?? null);
const cungTien = (a: DongHangSeGhi, b: DongHangSeGhi) => TRUONG_TIEN_DONG.every((t) => a[t] === b[t]);
const cungMa = (a: DongHangSeGhi, b: DongHangSeGhi) => a.variantId === b.variantId && a.sku === b.sku;

/** Lấy ra khỏi `ds` phần tử đầu tiên thoả điều kiện. */
function rut<T>(ds: T[], dieuKien: (x: T) => boolean): T | undefined {
  const i = ds.findIndex(dieuKien);
  return i < 0 ? undefined : ds.splice(i, 1)[0];
}

/** Nhóm theo khoá, giữ thứ tự gặp. */
function nhomTheo<T>(ds: readonly T[], khoa: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of ds) m.set(khoa(x), [...(m.get(khoa(x)) ?? []), x]);
  return m;
}

/** CHỈ ĐỌC: so Sổ hiện tại với kết quả dựng lại của từng đơn trong bảng. */
export async function khaoSatDonGhepTay(): Promise<KhaoSatDonGhepTay> {
  const bangTheoDon = nhomTheo(GHEP_DON_CU, (g) => g.pancakeId);
  const idDon = [...bangTheoDon.keys()];
  const [tho, so, ctx] = await Promise.all([
    latestPayloads("RawPancakeOrder", { externalIds: idDon }),
    prisma.order.findMany({ where: { pancakeId: { in: idDon } }, omit: { raw: true }, include: { items: true } }),
    docNguCanhMapDon(),
  ]);
  const ketCuc = new Map(
    (
      await prisma.rawPancakeOrder.findMany({
        where: { id: { in: tho.map((r) => r.id) } },
        select: { id: true, silverOutcome: true },
      })
    ).map((r) => [r.id, r.silverOutcome]),
  );
  const thoTheoDon = nhomTheo<RawRow>(tho, (r) => r.externalId);
  const soTheoDon = new Map(so.map((o) => [o.pancakeId, o]));

  const khongNoi = new Map<LyDo, number>();
  const tuChoi = (lyDo: LyDo, soDong = 1) => khongNoi.set(lyDo, (khongNoi.get(lyDo) ?? 0) + soDong);
  const truongDoi = new Set<string>();
  let soDonDoi = 0;
  let soDongDaNoi = 0;
  const donCanGhi: string[] = [];
  const seNoi: { variantId: string; quantity: number; orderedAt: Date; conHieuLuc: boolean }[] = [];

  for (const [id, dongBang] of bangTheoDon) {
    const banTho = thoTheoDon.get(id) ?? [];
    if (banTho.length !== 1) {
      tuChoi("KHONG_CO_KHO_THO", dongBang.length);
      continue;
    }
    if (ketCuc.get(banTho[0].id) !== KET_CUC.APPLIED) {
      tuChoi("KET_CUC_KHAC", dongBang.length);
      continue;
    }
    const parsed = pancakeOrderSchema.safeParse(banTho[0].payload);
    if (!parsed.success) {
      tuChoi("LOI_SHAPE", dongBang.length);
      continue;
    }
    const donSo = soTheoDon.get(id);
    if (!donSo) {
      tuChoi("KHONG_CO_TRONG_SO", dongBang.length);
      continue;
    }

    const mo = mapPancakeOrder(parsed.data, ctx, id);
    const dongMoi = await dungDongHangTuMap(mo, []);
    const viTriTrongBang = new Set<number>();
    for (const g of dongBang) {
      const viTri = mo.items.flatMap((it, i) => (khopDong(g, it) ? [i] : []));
      if (viTri.length === 0) tuChoi("KHONG_CO_DONG_KHOP");
      for (const i of viTri) {
        if (mo.items[i].variationPancakeId || mo.items[i].sku) tuChoi("CO_KHOA_PANCAKE");
        else if (dongMoi[i].variantId === null) tuChoi(await lyDoTuChoiBienThe(g));
        else viTriTrongBang.add(i);
      }
    }

    const doi = new Set<string>();
    for (const [ten, moi] of Object.entries(truongDonTuMap(mo))) {
      if (!bangNhau(donSo[ten as keyof typeof donSo], moi)) doi.add(ten);
    }

    // Ghép cặp dòng cũ với dòng mới: trùng hoàn toàn trước, rồi dòng trong bảng đang trống mã, còn lại là đổi thứ khác.
    const conLai: DongHangSeGhi[] = [...donSo.items];
    let coDongSeNoi = false;
    const chuaKhop = dongMoi.flatMap((d, i) => {
      if (!rut(conLai, (c) => cungTien(c, d) && cungMa(c, d))) return [{ d, i }];
      if (viTriTrongBang.has(i)) soDongDaNoi++;
      return [];
    });
    const lech: DongHangSeGhi[] = [];
    for (const { d, i } of chuaKhop) {
      const trong = viTriTrongBang.has(i) && rut(conLai, (c) => cungTien(c, d) && c.variantId === null && c.sku === "");
      if (!trong) {
        lech.push(d);
        continue;
      }
      coDongSeNoi = true;
      seNoi.push({
        variantId: d.variantId!,
        quantity: d.quantity,
        orderedAt: donSo.orderedAt,
        conHieuLuc: donSo.status !== "RETURNED" && donSo.status !== "CANCELLED",
      });
    }
    for (const d of lech) {
      const cu = rut(conLai, (c) => c.productName === d.productName) ?? conLai.shift();
      if (!cu) doi.add("số dòng hàng");
      else for (const t of [...TRUONG_TIEN_DONG, "variantId", "sku"] as const) if (cu[t] !== d[t]) doi.add(`dòng hàng.${t}`);
    }
    if (conLai.length > 0) doi.add("số dòng hàng");

    if (doi.size > 0) {
      soDonDoi++;
      doi.forEach((t) => truongDoi.add(t));
    }
    if (coDongSeNoi) donCanGhi.push(id);
  }

  const giaVon = new Map(
    (
      await prisma.variant.findMany({
        where: { id: { in: [...new Set(seNoi.map((d) => d.variantId))] } },
        select: { id: true, costPrice: true },
      })
    ).map((v) => [v.id, v.costPrice]),
  );
  const conHieuLuc = seNoi.filter((d) => d.conHieuLuc);
  const theoThang = [...nhomTheo(conHieuLuc, (d) => thangVn.format(d.orderedAt).slice(0, 7))]
    .map(([thang, ds]) => ({
      thang,
      soDong: ds.length,
      soCai: ds.reduce((t, d) => t + d.quantity, 0),
      giaVonTang: ds.reduce((t, d) => t + d.quantity * (giaVon.get(d.variantId) ?? 0), 0),
    }))
    .sort((a, b) => a.thang.localeCompare(b.thang));

  return {
    soDongBang: GHEP_DON_CU.length,
    soDonBang: idDon.length,
    theoThang,
    soDongDonHetHieuLuc: seNoi.length - conHieuLuc.length,
    soDongBienTheChuaCoGiaVon: seNoi.filter((d) => !giaVon.get(d.variantId)).length,
    soDongDaNoi,
    khongNoi: [...khongNoi].map(([lyDo, soDong]) => ({ lyDo, soDong })),
    doiThuKhac: { soDon: soDonDoi, truong: [...truongDoi].sort() },
    donCanGhi,
  };
}

function khopDong(g: GhepVariantThuCong, it: { productName: string; variantDetail: string }): boolean {
  return it.productName === g.productName && it.variantDetail === g.variantDetail;
}

async function lyDoTuChoiBienThe(g: GhepVariantThuCong): Promise<LyDo> {
  const bienThe = await prisma.variant.findUnique({ where: { pancakeId: g.variantPancakeId }, select: { id: true } });
  return bienThe ? "LECH_DOI_CHUNG" : "THIEU_BIEN_THE";
}

/** Còn dòng không nối được, hoặc lượt ghi sẽ đổi thứ khác ⇒ không được ghi. */
export function biChanGhi(ks: KhaoSatDonGhepTay): boolean {
  return ks.khongNoi.length > 0 || ks.doiThuKhac.soDon > 0;
}

/**
 * GHI. Khảo sát lại ngay trước khi ghi (người chạy có thể đã chờ lâu ở bước xác nhận), ghi đúng các đơn còn dòng cần nối,
 * rồi khảo sát lần nữa: phải không còn gì để nối. Không có gì cần nối ⇒ không ghi câu nào.
 */
export async function dungLaiDonGhepTay(
  warnings: string[],
  checkpoint?: () => Promise<void>,
): Promise<{ soDonDaGhi: number; soDongDaNoi: number }> {
  const truoc = await khaoSatDonGhepTay();
  if (biChanGhi(truoc)) throw new Error("Còn dòng không nối được hoặc có trường khác sẽ đổi — KHÔNG ghi gì.");
  if (truoc.donCanGhi.length === 0) return { soDonDaGhi: 0, soDongDaNoi: truoc.soDongDaNoi };

  const stats = await transformFromRaw("orders", warnings, { externalIds: truoc.donCanGhi, checkpoint });
  const sau = await khaoSatDonGhepTay();
  if (stats.ordersUpserted !== truoc.donCanGhi.length || sau.donCanGhi.length > 0 || biChanGhi(sau)) {
    throw new Error(
      `Ghi ${stats.ordersUpserted}/${truoc.donCanGhi.length} đơn, còn ${sau.donCanGhi.length} đơn chưa nối — chạy lượt thử để xem lý do.`,
    );
  }
  return { soDonDaGhi: stats.ordersUpserted, soDongDaNoi: sau.soDongDaNoi };
}
