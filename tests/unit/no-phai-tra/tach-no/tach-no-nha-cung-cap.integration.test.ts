import { randomUUID } from "node:crypto";

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { refIdChoPhieu } from "@/lib/nhap-hang/doi-chieu-phieu-nhap";
import { docPhieuChoGhiNo } from "@/lib/no-phai-tra/doc-phieu-cho-ghi-no";
import { docPhieuConNo, khoaCacPhieu, vanTayPhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import { conNoCuaNoi, conNoSauTra, phanBoTraTien, tongChuaTach, tongConNoPhieu } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import { docDuLieuNhaCungCap } from "@/lib/no-phai-tra/tach-no/doc-du-lieu-nha-cung-cap";
import { prisma } from "@/lib/prisma";
import { docNguoiDungPhien } from "@/lib/quyen/nguoi-dung-phien";
import { calcPnl } from "@/lib/reports/pnl";
import { tinhQuyTuTong } from "@/lib/so-quy/cong-thuc-so-quy";
import { docTongNguon } from "@/lib/so-quy/so-quy-queries";

import { nguoiDungGia } from "../../../helpers/nguoi-dung-gia";
import { datMocM, donFixtureNoPhaiTra, seedBronze, taoPhieuNo, vn } from "../../../helpers/phieu-nhap-no-fixture";
import { seedReference, truncateBusinessTables } from "../../../helpers/test-db";
import {
  chayNen,
  dangKyTheHeCa,
  donSauKhiThaoTacNenXong,
  moTheoDoiThaoTacNen,
  TIMEOUT_HOOK_DON_MS,
} from "../../../helpers/thao-tac-nen-cho-xong-truoc-khi-don";

/**
 * Nợ nhập hàng theo từng nơi trên DB thật. Bất biến soi ở mọi ca ghi: tổng nợ, quỹ và Lãi/Lỗ chỉ đổi khi có TIỀN thật
 * (`traTienNhaCungCap`), và đúng bằng số tiền đó. Lô mẫu 28 triệu = vải 14 + phụ liệu 2 + gia công 12.
 */

vi.mock("@/lib/quyen/nguoi-dung-phien", async (goc) => {
  const { nguoiDungGia: gia } = await import("../../../helpers/nguoi-dung-gia");
  return {
    ...(await goc<typeof import("@/lib/quyen/nguoi-dung-phien")>()),
    docNguoiDungPhien: vi.fn(async () => gia()),
  };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { ghiNoPhieu, nhapNoCu, suaNhaCungCap, suaPhanChiaPhieu, traTienNhaCungCap } = await import(
  "@/lib/actions/tach-no-nha-cung-cap"
);
const { capNhatTongPhieu, danhDauHuyPhieu } = await import("@/lib/actions/phieu-nhap-no");
const { createCashMovement, deleteCashMovement, updateCashMovement } = await import("@/lib/actions/cash-movements");
const { khoiPhucBanGhi } = await import("@/lib/actions/thung-rac");

const TR = 1_000_000;
const NGAY = vn("2026-10-05T00:00:00");
const KY = { from: vn("2026-09-01T00:00:00"), to: vn("2026-12-31T00:00:00") };
const LO = { uuid: "lo-28", displayId: 230, insertedAt: "2026-10-02T03:00:00", tongTien: 28 * TR };
const CHIA_LO = [
  { tenMoi: "An Bình", moTa: "Vải", soTien: 14 * TR },
  { tenMoi: "Phụ liệu", soTien: 2 * TR },
  { tenMoi: "May Thảo", moTa: "Gia công", soTien: 12 * TR },
];

beforeAll(async () => {
  await seedReference();
}, 60_000);

dangKyTheHeCa();

beforeEach(async () => {
  moTheoDoiThaoTacNen();
  vi.mocked(docNguoiDungPhien).mockImplementation(async () => nguoiDungGia());
  await truncateBusinessTables();
  await donFixtureNoPhaiTra();
  await datMocM("2026-10-01");
  // Mở sổ quỹ 01/09 ⇒ có D0, và quỹ có số thật để soi trước/sau.
  await prisma.cashMovement.create({ data: { date: vn("2026-09-01T00:00:00"), kind: "CAPITAL_IN", amount: 500 * TR, description: "" } });
});

afterEach(() => donSauKhiThaoTacNenXong(async () => undefined), TIMEOUT_HOOK_DON_MS);

afterAll(async () => {
  await truncateBusinessTables();
  await donFixtureNoPhaiTra();
  await prisma.$disconnect();
});

const vanTay = async () => vanTayPhieuConNo(await docPhieuConNo());

async function idNoi(ten: string): Promise<string> {
  return (await prisma.nhaCungCap.findFirstOrThrow({ where: { ten } })).id;
}

/** Ba con số không được đổi khi chỉ chia nợ. */
async function boBaSo() {
  const phieu = await docPhieuConNo();
  return {
    no: phieu.map((p) => [p.maPhieu, p.conNo]),
    quy: tinhQuyTuTong(await docTongNguon(vn("2026-09-01T00:00:00"), vn("2026-12-31T00:00:00"))),
    pnl: await calcPnl(KY),
  };
}

/** Còn nợ theo tên nơi + phần chưa rõ; kiểm luôn đẳng thức Σ nơi + chưa tách = Σ phiếu. */
async function noTheoNoi(): Promise<Record<string, number>> {
  const phieu = await docPhieuConNo();
  const noi = await prisma.nhaCungCap.findMany();
  const ra = Object.fromEntries(noi.map((n) => [n.ten, conNoCuaNoi(phieu, n.id)]));
  const chuaTach = tongChuaTach(phieu);
  expect(Object.values(ra).reduce((s, v) => s + v, chuaTach)).toBe(phieu.reduce((s, p) => s + p.conNo, 0));
  return { ...ra, chuaTach };
}

async function tra(noi: { nhaCungCapId: string } | { tenMoi: string }, tong: number, them: Record<string, unknown> = {}) {
  return traTienNhaCungCap({ yeuCauId: randomUUID(), vanTay: await vanTay(), noi, tong, ngay: NGAY, ...them });
}

async function ghiLoMau() {
  await seedBronze(LO);
  return ghiNoPhieu({ uuid: LO.uuid, canChia: 28 * TR, dong: CHIA_LO });
}

const demTien = () => prisma.cashMovement.count({ where: { kind: "SUPPLIER_PAY" } });

describe("ghiNoPhieu", () => {
  it("lô 28 triệu chia 14 + 2 + 12: có phiếu, ba nơi, KHÔNG dòng tiền; trả An Bình 10 ⇒ 4/2/12, quỹ −10, Lãi/Lỗ y nguyên", async () => {
    const dau = await boBaSo();
    expect(await ghiLoMau()).toEqual({ ok: true, data: { maPhieu: "#230" } });
    expect(await noTheoNoi()).toEqual({ "An Bình": 14 * TR, "Phụ liệu": 2 * TR, "May Thảo": 12 * TR, chuaTach: 0 });
    const sauGhi = await boBaSo();
    expect(sauGhi).toEqual({ ...dau, no: [["#230", 28 * TR]] });
    // Thứ tự đọc lại đúng thứ tự người dùng nhập.
    const [p] = await docPhieuConNo();
    expect(p.dong.map((d) => d.soTien)).toEqual([14 * TR, 2 * TR, 12 * TR]);

    expect(await tra({ nhaCungCapId: await idNoi("An Bình") }, 10 * TR)).toEqual({
      ok: true,
      data: { ten: "An Bình", tong: 10 * TR, conNo: 4 * TR },
    });
    expect(await noTheoNoi()).toEqual({ "An Bình": 4 * TR, "Phụ liệu": 2 * TR, "May Thảo": 12 * TR, chuaTach: 0 });
    const sauTra = await boBaSo();
    expect(sauTra).toEqual({ no: [["#230", 18 * TR]], quy: dau.quy - 10 * TR, pnl: dau.pnl });
  });

  it("lệch ≤ 50.000đ dồn vào dòng lớn nhất; lệch hơn ⇒ từ chối, không phiếu, không nơi nào được tạo", async () => {
    await seedBronze(LO);
    const lech = (v: number) => [{ ...CHIA_LO[0], soTien: 14 * TR + v }, CHIA_LO[1], CHIA_LO[2]];
    const tuChoi = await ghiNoPhieu({ uuid: LO.uuid, canChia: 28 * TR, dong: lech(-50_001) });
    expect(tuChoi).toMatchObject({ ok: false, field: "dong", error: expect.stringContaining("còn thiếu") });
    expect(await ghiNoPhieu({ uuid: LO.uuid, canChia: 28 * TR, dong: lech(60_000) })).toMatchObject({
      ok: false,
      error: expect.stringContaining("thừa"),
    });
    expect([await prisma.phieuNhapNo.count(), await prisma.nhaCungCap.count()]).toEqual([0, 0]);

    expect((await ghiNoPhieu({ uuid: LO.uuid, canChia: 28 * TR, dong: lech(-50_000) })).ok).toBe(true);
    expect(await noTheoNoi()).toMatchObject({ "An Bình": 14 * TR, chuaTach: 0 });
  });

  it("phần lệch lớn hơn cả dòng lớn nhất ⇒ từ chối thay vì tạo dòng âm", async () => {
    await seedBronze({ ...LO, tongTien: 20_000 });
    const r = await ghiNoPhieu({
      uuid: LO.uuid,
      canChia: 20_000,
      dong: [{ tenMoi: "A", soTien: 25_000 }, { tenMoi: "B", soTien: 20_000 }, { tenMoi: "C", soTien: 20_000 }],
    });
    expect(r).toMatchObject({ ok: false, field: "dong" });
    expect(await prisma.phieuNhapNo.count()).toBe(0);
  });

  it("Pancake đổi tổng sau lúc người dùng nhìn ⇒ DANH_SACH_DA_DOI; phiếu huỷ ⇒ từ chối; bấm lại ⇒ DA_GHI_ROI", async () => {
    await seedBronze(LO, new Date(Date.now() - 60_000));
    await seedBronze({ ...LO, tongTien: 29 * TR });
    expect(await ghiNoPhieu({ uuid: LO.uuid, canChia: 28 * TR, dong: CHIA_LO })).toMatchObject({ ok: false, code: "DANH_SACH_DA_DOI" });

    await seedBronze({ ...LO, uuid: "huy", status: 2 });
    expect(await ghiNoPhieu({ uuid: "huy", canChia: 28 * TR, dong: CHIA_LO })).toMatchObject({ ok: false, code: "PHIEU_KHONG_HIEU_LUC" });

    const dong29 = [{ ...CHIA_LO[0], soTien: 15 * TR }, CHIA_LO[1], CHIA_LO[2]];
    expect((await ghiNoPhieu({ uuid: LO.uuid, canChia: 29 * TR, dong: dong29 })).ok).toBe(true);
    expect(await ghiNoPhieu({ uuid: LO.uuid, canChia: 29 * TR, dong: dong29 })).toMatchObject({ ok: false, code: "DA_GHI_ROI" });
    expect(await prisma.phieuNhapNo.count()).toBe(1);
  });

  it("phần đã trả theo Sổ chi phí đọc ở server: canChia = tổng − đã trả; trả hết ⇒ ghi phiếu không cần chia", async () => {
    await seedBronze(LO);
    const chiPhi = await prisma.expense.create({
      data: { date: vn("2026-09-20T00:00:00"), categoryId: "purchase", amount: 8 * TR, description: "", refId: refIdChoPhieu(LO.uuid) },
    });

    const [moi] = (await docDuLieuNhaCungCap({ daBat: true, xemGiaVon: true })).phieuMoi;
    expect(moi).toMatchObject({ tongTien: 28 * TR, canChia: 20 * TR });
    expect(await ghiNoPhieu({ uuid: LO.uuid, canChia: 28 * TR, dong: CHIA_LO })).toMatchObject({ ok: false, code: "DANH_SACH_DA_DOI" });

    await prisma.expense.update({ where: { id: chiPhi.id }, data: { amount: 28 * TR } });
    expect(await ghiNoPhieu({ uuid: LO.uuid, canChia: 0, dong: CHIA_LO })).toMatchObject({ ok: false, field: "dong" });
    expect((await ghiNoPhieu({ uuid: LO.uuid, canChia: 0, dong: [] })).ok).toBe(true);
    expect((await docPhieuConNo())[0]).toMatchObject({ daTraTruoc: 28 * TR, conNo: 0, dong: [], chuaTach: 0 });
  });

  it("phiếu trước ngày mở sổ ⇒ không ghi ở đây, cũng không nằm trong danh sách phiếu mới", async () => {
    await seedBronze({ ...LO, insertedAt: "2026-08-20T03:00:00" });
    expect(await ghiNoPhieu({ uuid: LO.uuid, canChia: 28 * TR, dong: CHIA_LO })).toMatchObject({ ok: false, code: "PHIEU_TRUOC_MO_SO" });
    expect((await docDuLieuNhaCungCap({ daBat: true, xemGiaVon: true })).phieuMoi).toEqual([]);
  });

  it("tên mới trùng tên bỏ dấu với nơi đã có ⇒ dùng nơi cũ; một nơi hai dòng ⇒ từ chối; tên rỗng / quá dài ⇒ từ chối", async () => {
    await seedBronze(LO);
    const cu = await prisma.nhaCungCap.create({ data: { ten: "An Bình", tenChuan: "an binh", moTa: "Vải" } });
    const thu = (dong: { tenMoi: string; soTien: number }[]) => ghiNoPhieu({ uuid: LO.uuid, canChia: 28 * TR, dong });
    expect(await thu([{ tenMoi: "Thảo", soTien: 14 * TR }, { tenMoi: "thao ", soTien: 14 * TR }])).toMatchObject({ ok: false, code: "NOI_TRUNG" });
    expect(await thu([{ tenMoi: "   ", soTien: 28 * TR }])).toMatchObject({ ok: false, field: "dong", error: "Nhập tên nơi nợ" });
    expect(await thu([{ tenMoi: "a".repeat(61), soTien: 28 * TR }])).toMatchObject({ ok: false, field: "dong" });
    expect((await thu([{ tenMoi: "AN  BÌNH", soTien: 28 * TR }])).ok).toBe(true);
    expect(await prisma.nhaCungCap.findMany({ select: { id: true, ten: true } })).toEqual([{ id: cu.id, ten: "An Bình" }]);
  });

  it("hai phiếu ghi song song cùng tạo một nơi ⇒ cả hai thành công, danh bạ một dòng", async () => {
    for (const uuid of ["s-1", "s-2", "s-3", "s-4"]) await seedBronze({ ...LO, uuid });
    const kq = await Promise.all(
      ["s-1", "s-2", "s-3", "s-4"].map((uuid, i) =>
        // Đảo thứ tự dòng giữa các lượt: thứ tự tạo nơi phải tự cố định, không theo thứ tự nhập.
        ghiNoPhieu({ uuid, canChia: 28 * TR, dong: i % 2 === 0 ? CHIA_LO : [...CHIA_LO].reverse() }),
      ),
    );
    expect(kq.every((r) => r.ok), JSON.stringify(kq)).toBe(true);
    expect(await prisma.nhaCungCap.count()).toBe(3);
    expect(await noTheoNoi()).toEqual({ "An Bình": 56 * TR, "Phụ liệu": 8 * TR, "May Thảo": 48 * TR, chuaTach: 0 });
  });
});

describe("traTienNhaCungCap", () => {
  it("gửi lại cùng mã ⇒ DA_GHI_ROI với đúng kết quả cũ (kể cả vân tay đã mới); cùng mã khác số ⇒ từ chối", async () => {
    await ghiLoMau();
    const yc = { yeuCauId: randomUUID(), vanTay: await vanTay(), noi: { nhaCungCapId: await idNoi("An Bình") }, tong: 10 * TR, ngay: NGAY };
    const dau = await traTienNhaCungCap(yc);
    expect(dau).toMatchObject({ ok: true });
    const lai = await traTienNhaCungCap({ ...yc, vanTay: await vanTay() });
    expect(lai).toEqual({ ok: true, code: "DA_GHI_ROI", data: { ten: "An Bình", tong: 10 * TR, conNo: 4 * TR } });
    expect(await traTienNhaCungCap({ ...yc, tong: 9 * TR })).toMatchObject({ ok: false, code: "YEU_CAU_KHAC_NOI_DUNG" });
    expect(await traTienNhaCungCap({ ...yc, noi: { nhaCungCapId: await idNoi("May Thảo") } })).toMatchObject({
      ok: false,
      code: "YEU_CAU_KHAC_NOI_DUNG",
    });
    expect(await demTien()).toBe(1);
  });

  it("hai lượt trả song song cùng vân tay ⇒ đúng một lượt ghi, lượt kia DANH_SACH_DA_DOI", async () => {
    await ghiLoMau();
    const vt = await vanTay();
    const noi = { nhaCungCapId: await idNoi("An Bình") };
    const kq = await Promise.all([1, 2].map(() => tra(noi, 10 * TR, { vanTay: vt })));
    expect(kq.filter((r) => r.ok)).toHaveLength(1);
    expect(kq.find((r) => !r.ok)).toMatchObject({ code: "DANH_SACH_DA_DOI" });
    expect(await demTien()).toBe(1);
    expect(await prisma.yeuCauGhi.count()).toBe(1);
  });

  it("chia lại phiếu xen vào lúc lượt trả đang chờ khoá ⇒ lượt trả thấy phần chia mới và từ chối", async () => {
    await ghiLoMau();
    const [p] = await docPhieuConNo();
    const noi = await idNoi("An Bình");
    const vt = await vanTay();
    let daGiu!: () => void;
    const giuXong = new Promise<void>((r) => (daGiu = r));
    const giu = chayNen("chia lại phần nợ trong lúc giữ khoá phiếu", () =>
      prisma.$transaction(
        async (tx) => {
          await khoaCacPhieu(tx, [p.id]);
          daGiu();
          await new Promise((r) => setTimeout(r, 500));
          await tx.phieuNhapNoDong.updateMany({ where: { phieuNhapId: p.id, nhaCungCapId: noi }, data: { soTien: 13 * TR } });
        },
        { timeout: 20_000 },
      ),
    );
    await Promise.race([giuXong, giu]);
    expect(await chayNen("trả tiền chờ khoá phiếu", () => tra({ nhaCungCapId: noi }, 10 * TR, { vanTay: vt }))).toMatchObject({
      ok: false,
      code: "DANH_SACH_DA_DOI",
    });
    await giu;
    expect(await demTien()).toBe(0);
  });

  it("trả vượt số đang ghi ⇒ lấy thêm từ nợ cũ chưa rõ của ai, phiếu cũ trước; hết nợ cũ thì phần dư là trả dư", async () => {
    await taoPhieuNo({ uuid: "cu-1", maPhieu: "#1", ngayPhieu: vn("2026-09-10T00:00:00"), tongTien: 5 * TR });
    await taoPhieuNo({ uuid: "cu-2", maPhieu: "#2", ngayPhieu: vn("2026-09-20T00:00:00"), tongTien: 10 * TR });
    const dau = await boBaSo();
    // Ngày đầu chưa nơi nào có phần nợ: trả cho nơi mới vẫn được.
    expect(await tra({ tenMoi: "An Bình" }, 8 * TR)).toEqual({ ok: true, data: { ten: "An Bình", tong: 8 * TR, conNo: 0 } });
    expect((await docPhieuConNo()).map((p) => [p.maPhieu, p.conNo, p.chuaTach, p.dong.map((d) => [d.soTien, d.conNo])])).toEqual([
      ["#1", 0, 0, [[5 * TR, 0]]],
      ["#2", 7 * TR, 7 * TR, [[3 * TR, 0]]],
    ]);
    const sau = await boBaSo();
    expect(sau.quy).toBe(dau.quy - 8 * TR);
    expect(sau.pnl).toEqual(dau.pnl);

    expect(await tra({ nhaCungCapId: await idNoi("An Bình") }, 9 * TR)).toMatchObject({ ok: true, data: { conNo: -2 * TR } });
    expect(await noTheoNoi()).toEqual({ "An Bình": -2 * TR, chuaTach: 0 });
    expect((await boBaSo()).quy).toBe(dau.quy - 17 * TR);
  });

  it("nơi chưa có phiếu nào + không còn nợ cũ ⇒ từ chối, không tạo nơi, không giữ mã", async () => {
    await ghiLoMau();
    expect(await tra({ tenMoi: "Nơi lạ" }, TR)).toMatchObject({
      ok: false,
      error: "Nơi này chưa có phiếu nào — ghi nợ phiếu trước đã",
    });
    expect(await prisma.nhaCungCap.count()).toBe(3);
    expect(await prisma.yeuCauGhi.count()).toBe(0);
  });

  it("chưa bật / ngày trước mốc / ngày tương lai / thiếu quyền ⇒ từ chối, không ghi", async () => {
    await ghiLoMau();
    const noi = { nhaCungCapId: await idNoi("An Bình") };
    expect(await tra(noi, TR, { ngay: vn("2026-09-30T00:00:00") })).toMatchObject({ ok: false, field: "ngay" });
    expect(await tra(noi, TR, { ngay: new Date(Date.now() + 3 * 86_400_000) })).toMatchObject({ ok: false, field: "ngay" });
    expect(await tra({ nhaCungCapId: "khong-co" }, TR)).toMatchObject({ ok: false, code: "KHONG_TIM_THAY" });
    await datMocM(null);
    expect(await tra(noi, TR)).toMatchObject({ ok: false, code: "CHUA_BAT_NO_PHAI_TRA" });
    vi.mocked(docNguoiDungPhien).mockImplementation(async () => nguoiDungGia({ role: "STAFF", quyen: new Set(["tai-chinh-dong-tien:sua"]) }));
    expect(await tra(noi, TR)).toMatchObject({ ok: false, code: "KHONG_CO_QUYEN" });
    expect(await demTien()).toBe(0);
  });
});

describe("nhapNoCu", () => {
  beforeEach(async () => {
    await taoPhieuNo({ uuid: "cu-1", maPhieu: "#1", ngayPhieu: vn("2026-09-10T00:00:00"), tongTien: 20 * TR });
    await taoPhieuNo({ uuid: "cu-2", maPhieu: "#2", ngayPhieu: vn("2026-09-20T00:00:00"), tongTien: 100 * TR, daTraTruoc: 10 * TR });
  });

  it("rải số từng nơi khai vào phần chưa tách; tổng nợ từng phiếu, quỹ, Lãi/Lỗ y nguyên; không dòng tiền", async () => {
    const dau = await boBaSo();
    const r = await nhapNoCu({ vanTay: await vanTay(), muc: [{ tenMoi: "An Bình", conNo: 30 * TR }, { tenMoi: "Thảo", conNo: 50 * TR }] });
    expect(r).toEqual({ ok: true, data: { daTach: 80 * TR, conLai: 30 * TR } });
    expect(await noTheoNoi()).toEqual({ "An Bình": 30 * TR, Thảo: 50 * TR, chuaTach: 30 * TR });
    expect(await boBaSo()).toEqual(dau);
    expect(await demTien()).toBe(0);
    // Nhập tiếp nơi khác hôm sau: số khai là TỔNG, không cộng dồn cho nơi đã khai.
    expect(await nhapNoCu({ vanTay: await vanTay(), muc: [{ nhaCungCapId: await idNoi("An Bình"), conNo: 40 * TR }] })).toMatchObject({
      ok: true,
      data: { daTach: 10 * TR, conLai: 20 * TR },
    });
    expect(await boBaSo()).toEqual(dau);
  });

  it("khai thấp hơn số đang ghi / vượt nợ cũ / vân tay cũ / một nơi hai lần ⇒ từ chối, không để lại nơi mới", async () => {
    const vt = await vanTay();
    expect(await nhapNoCu({ vanTay: vt, muc: [{ tenMoi: "Thảo", conNo: 111 * TR }] })).toMatchObject({ ok: false, code: "NO_CU_VUOT" });
    expect(await nhapNoCu({ vanTay: vt, muc: [{ tenMoi: "Thảo", conNo: TR }, { tenMoi: "THAO", conNo: TR }] })).toMatchObject({
      ok: false,
      code: "NOI_TRUNG",
    });
    expect(await prisma.nhaCungCap.count()).toBe(0);
    expect((await nhapNoCu({ vanTay: vt, muc: [{ tenMoi: "Thảo", conNo: 30 * TR }] })).ok).toBe(true);
    expect(await nhapNoCu({ vanTay: vt, muc: [{ tenMoi: "Thảo", conNo: 30 * TR }] })).toMatchObject({ ok: false, code: "DANH_SACH_DA_DOI" });
    const thap = await nhapNoCu({ vanTay: await vanTay(), muc: [{ tenMoi: "Thảo", conNo: 29 * TR }] });
    expect(thap).toMatchObject({ ok: false, code: "NO_CU_THAP_HON", error: expect.stringMatching(/Thảo.*30\.000\.000/) });
  });
});

describe("suaPhanChiaPhieu + suaNhaCungCap", () => {
  it("thay cả bộ: đổi số, thêm nơi, bỏ nơi; phần thiếu thành chưa rõ của ai; vượt ⇒ từ chối; tổng nợ y nguyên", async () => {
    await ghiLoMau();
    const dau = await boBaSo();
    const [p] = await docPhieuConNo();
    const ml = await idNoi("An Bình");
    const sua = async (dong: Parameters<typeof suaPhanChiaPhieu>[0]["dong"]) =>
      suaPhanChiaPhieu({ phieuNhapId: p.id, vanTay: await vanTay(), dong });
    expect(await sua([{ nhaCungCapId: ml, soTien: 28 * TR + 1 }])).toMatchObject({ ok: false, field: "dong" });
    expect((await sua([{ nhaCungCapId: ml, soTien: 10 * TR }, { tenMoi: "Vận chuyển", soTien: 3 * TR }])).ok).toBe(true);
    expect(await noTheoNoi()).toEqual({ "An Bình": 10 * TR, "Vận chuyển": 3 * TR, "Phụ liệu": 0, "May Thảo": 0, chuaTach: 15 * TR });
    expect(await boBaSo()).toEqual(dau);
    expect((await sua([])).ok).toBe(true);
    expect(await noTheoNoi()).toMatchObject({ chuaTach: 28 * TR });
  });

  it("nơi đã có tiền không bỏ hẳn được (câu nêu tên nơi), giảm dưới số đã trả thì thành trả dư; phiếu huỷ ⇒ từ chối", async () => {
    await ghiLoMau();
    const [p] = await docPhieuConNo();
    const ml = await idNoi("An Bình");
    await tra({ nhaCungCapId: ml }, 10 * TR);
    const sua = async (dong: Parameters<typeof suaPhanChiaPhieu>[0]["dong"]) =>
      suaPhanChiaPhieu({ phieuNhapId: p.id, vanTay: await vanTay(), dong });
    expect(await sua([{ nhaCungCapId: await idNoi("May Thảo"), soTien: 28 * TR }])).toMatchObject({
      ok: false,
      code: "NOI_DA_CO_TIEN",
      error: expect.stringContaining("An Bình"),
    });
    expect((await sua([{ nhaCungCapId: ml, soTien: 6 * TR }, { nhaCungCapId: await idNoi("May Thảo"), soTien: 22 * TR }])).ok).toBe(true);
    expect(await noTheoNoi()).toEqual({ "An Bình": -4 * TR, "May Thảo": 22 * TR, "Phụ liệu": 0, chuaTach: 0 });
    expect((await danhDauHuyPhieu({ phieuNhapId: p.id })).ok).toBe(true);
    // Huỷ ⇒ nghĩa vụ về 0, tiền đã trả hiện ở đúng nơi cần thu hồi.
    expect(await noTheoNoi()).toMatchObject({ "An Bình": -10 * TR, "May Thảo": 0, chuaTach: 0 });
    expect(await sua([{ nhaCungCapId: ml, soTien: 6 * TR }])).toMatchObject({ ok: false, code: "PHIEU_DA_HUY" });
  });

  it("Pancake đổi tổng rồi 'Cập nhật tổng' ⇒ phần của từng nơi giữ nguyên, chênh rơi vào chưa rõ của ai (cả tăng lẫn giảm)", async () => {
    await seedBronze(LO, new Date(Date.now() - 60_000));
    await ghiNoPhieu({ uuid: LO.uuid, canChia: 28 * TR, dong: CHIA_LO });
    const [p] = await docPhieuConNo();
    await seedBronze({ ...LO, tongTien: 30 * TR }, new Date(Date.now() - 30_000));
    expect((await capNhatTongPhieu({ phieuNhapId: p.id, tongTienMoi: 30 * TR })).ok).toBe(true);
    expect(await noTheoNoi()).toEqual({ "An Bình": 14 * TR, "Phụ liệu": 2 * TR, "May Thảo": 12 * TR, chuaTach: 2 * TR });
    await seedBronze({ ...LO, tongTien: 25 * TR });
    expect((await capNhatTongPhieu({ phieuNhapId: p.id, tongTienMoi: 25 * TR })).ok).toBe(true);
    expect(await noTheoNoi()).toMatchObject({ "An Bình": 14 * TR, chuaTach: -3 * TR });
  });

  it("đổi tên / loại; trùng tên bỏ dấu với nơi khác ⇒ từ chối, hai nơi giữ nguyên", async () => {
    await ghiLoMau();
    const id = await idNoi("Phụ liệu");
    expect((await suaNhaCungCap({ id, ten: " Phụ  liệu Hùng ", moTa: "Khuy" })).ok).toBe(true);
    expect(await prisma.nhaCungCap.findUniqueOrThrow({ where: { id } })).toMatchObject({
      ten: "Phụ liệu Hùng",
      tenChuan: "phu lieu hung",
      moTa: "Khuy",
    });
    expect(await suaNhaCungCap({ id, ten: "an binh", moTa: "" })).toMatchObject({ ok: false, code: "TEN_TRUNG", field: "ten" });
    expect(await suaNhaCungCap({ id: "khong-co", ten: "X", moTa: "" })).toMatchObject({ ok: false, code: "KHONG_TIM_THAY" });
    expect(await prisma.nhaCungCap.count()).toBe(3);
  });
});

describe("đường ghi cũ hiểu phần chia theo nơi", () => {
  const dongTay = (p: Record<string, unknown>) => ({ date: NGAY, kind: "SUPPLIER_PAY", amount: 5 * TR, description: "", ...p });

  it("ghi tay không chọn nơi ⇒ THIEU_NOI; có nơi ⇒ trừ đúng nơi đó", async () => {
    await ghiLoMau();
    const [p] = await docPhieuConNo();
    expect(await createCashMovement(dongTay({ phieuNhapId: p.id }))).toMatchObject({ ok: false, code: "THIEU_NOI", field: "nhaCungCapId" });
    expect(await demTien()).toBe(0);
    expect((await createCashMovement(dongTay({ phieuNhapId: p.id, nhaCungCapId: await idNoi("May Thảo") }))).ok).toBe(true);
    expect(await noTheoNoi()).toMatchObject({ "May Thảo": 7 * TR, "An Bình": 14 * TR, chuaTach: 0 });
  });

  it("sửa dòng: không gửi khoá nơi ⇒ giữ nơi cũ; chuyển phiếu không có phần của nơi ⇒ NOI_KHONG_TRONG_PHIEU; đổi sang loại khác ⇒ gỡ nơi", async () => {
    await ghiLoMau();
    const [p] = await docPhieuConNo();
    const thao = await idNoi("May Thảo");
    await createCashMovement(dongTay({ phieuNhapId: p.id, nhaCungCapId: thao }));
    const dong = await prisma.cashMovement.findFirstOrThrow({ where: { kind: "SUPPLIER_PAY" } });
    expect((await updateCashMovement(dong.id, dongTay({ phieuNhapId: p.id, amount: 6 * TR }))).ok).toBe(true);
    expect(await prisma.cashMovement.findUniqueOrThrow({ where: { id: dong.id } })).toMatchObject({ nhaCungCapId: thao, amount: 6 * TR });

    const khac = await taoPhieuNo({ uuid: "khac", maPhieu: "#9", tongTien: 10 * TR });
    expect(await updateCashMovement(dong.id, dongTay({ phieuNhapId: khac, nhaCungCapId: thao }))).toMatchObject({
      ok: false,
      code: "NOI_KHONG_TRONG_PHIEU",
      field: "nhaCungCapId",
    });
    expect(await updateCashMovement(dong.id, dongTay({ phieuNhapId: p.id, nhaCungCapId: null }))).toMatchObject({ ok: false, code: "THIEU_NOI" });
    // Phiếu chưa chia thì không cần nơi.
    expect((await updateCashMovement(dong.id, dongTay({ phieuNhapId: khac, nhaCungCapId: null }))).ok).toBe(true);
    expect((await updateCashMovement(dong.id, dongTay({ phieuNhapId: p.id, nhaCungCapId: thao }))).ok).toBe(true);

    const the = await prisma.theTinDung.create({ data: { ten: "Thẻ", ngayChotSaoKe: 20, ngayHanTra: 5 } });
    await prisma.kySaoKeThe.create({ data: { cardId: the.id, ngayChot: vn("2026-09-30T00:00:00"), soDu: 0, laNeoMoSo: true } });
    const doi = await updateCashMovement(dong.id, { ...dongTay({ nhaCungCapId: thao }), kind: "CARD_PAY", cardId: the.id });
    expect(doi, JSON.stringify(doi)).toMatchObject({ ok: true });
    expect(await prisma.cashMovement.findUniqueOrThrow({ where: { id: dong.id } })).toMatchObject({ kind: "CARD_PAY", nhaCungCapId: null, phieuNhapId: null });
  });

  it("phiếu còn phần chưa rõ: trả không ghi tên tới đúng phần đó, vượt ⇒ THIEU_NOI", async () => {
    const id = await taoPhieuNo({ uuid: "cu", maPhieu: "#1", tongTien: 20 * TR });
    await nhapNoCu({ vanTay: await vanTay(), muc: [{ tenMoi: "Thảo", conNo: 12 * TR }] });
    expect(await createCashMovement(dongTay({ phieuNhapId: id, amount: 8 * TR + 1 }))).toMatchObject({ ok: false, code: "THIEU_NOI" });
    expect((await createCashMovement(dongTay({ phieuNhapId: id, amount: 8 * TR }))).ok).toBe(true);
    expect(await noTheoNoi()).toEqual({ Thảo: 12 * TR, chuaTach: 0 });
  });

  it("hoàn tiền vào phiếu đã chia: phải chọn nơi, trừ phần tiền vốn trả không ghi tên", async () => {
    const id = await taoPhieuNo({ uuid: "cu", maPhieu: "#1", tongTien: 20 * TR });
    await createCashMovement(dongTay({ phieuNhapId: id, amount: 8 * TR }));
    await nhapNoCu({ vanTay: await vanTay(), muc: [{ tenMoi: "Thảo", conNo: 12 * TR }] });
    const thao = await idNoi("Thảo");
    await createCashMovement(dongTay({ phieuNhapId: id, amount: 5 * TR, nhaCungCapId: thao }));
    const hoan = (p: Record<string, unknown>) => createCashMovement({ ...dongTay({ phieuNhapId: id, ...p }), kind: "SUPPLIER_REFUND" });
    expect(await hoan({ amount: 9 * TR })).toMatchObject({ ok: false, code: "THIEU_NOI", field: "nhaCungCapId" });
    expect((await hoan({ amount: 2 * TR, nhaCungCapId: thao })).ok).toBe(true);
    expect(await noTheoNoi()).toEqual({ Thảo: 9 * TR, chuaTach: 0 });
    expect((await hoan({ amount: 8 * TR })).ok).toBe(true);
    expect(await hoan({ amount: 1 })).toMatchObject({ ok: false, code: "THIEU_NOI" });
  });

  it("dòng trả cũ chưa ghi tên nơi của phiếu nay đã chia hết: vẫn sửa / giảm được, không tăng được", async () => {
    const id = await taoPhieuNo({ uuid: "cu", maPhieu: "#1", tongTien: 20 * TR });
    await createCashMovement(dongTay({ phieuNhapId: id, amount: 8 * TR }));
    await nhapNoCu({ vanTay: await vanTay(), muc: [{ tenMoi: "Thảo", conNo: 12 * TR }] });
    const dong = await prisma.cashMovement.findFirstOrThrow({ where: { kind: "SUPPLIER_PAY" } });
    expect((await updateCashMovement(dong.id, dongTay({ phieuNhapId: id, amount: 8 * TR, description: "CK", nhaCungCapId: null }))).ok).toBe(true);
    expect(await updateCashMovement(dong.id, dongTay({ phieuNhapId: id, amount: 9 * TR, nhaCungCapId: null }))).toMatchObject({ code: "THIEU_NOI" });
    expect((await updateCashMovement(dong.id, dongTay({ phieuNhapId: id, amount: 7 * TR, nhaCungCapId: null }))).ok).toBe(true);
    expect(await noTheoNoi()).toEqual({ Thảo: 12 * TR, chuaTach: TR });
  });
});

describe("docDuLieuNhaCungCap", () => {
  it("chưa bật ⇒ không phiếu mới; thiếu quyền giá vốn ⇒ soLuong null; lần trả mới nhất trước, chỉ dòng có ghi nơi", async () => {
    await seedBronze({ ...LO, soLuong: 250, ghiChu: "Vải An Bình 14tr" });
    expect((await docDuLieuNhaCungCap({ daBat: false, xemGiaVon: true })).phieuMoi).toEqual([]);
    expect((await docDuLieuNhaCungCap({ daBat: true, xemGiaVon: true })).phieuMoi).toEqual([
      { uuid: LO.uuid, maPhieu: "#230", ngay: vn("2026-10-02T00:00:00"), soLuong: 250, tongTien: 28 * TR, canChia: 28 * TR, ghiChu: "Vải An Bình 14tr" },
    ]);
    // Màn Chi phí nhập hàng gọi không xin quyền ⇒ ghi chú không rời server.
    expect((await docPhieuChoGhiNo())[0]).toMatchObject({ uuid: LO.uuid, ghiChu: null });
    // Ghi chú người bán gõ thường mang số chiếc / đơn giá ⇒ ẩn cùng số lượng.
    expect((await docDuLieuNhaCungCap({ daBat: true, xemGiaVon: false })).phieuMoi[0]).toMatchObject({ soLuong: null, ghiChu: null });

    await ghiNoPhieu({ uuid: LO.uuid, canChia: 28 * TR, dong: CHIA_LO });
    const ml = await idNoi("An Bình");
    await tra({ nhaCungCapId: ml }, 3 * TR);
    await tra({ nhaCungCapId: ml }, 4 * TR, { ngay: vn("2026-10-07T00:00:00") });
    const cu = await taoPhieuNo({ uuid: "khac", maPhieu: "#9", tongTien: 10 * TR });
    await prisma.cashMovement.create({ data: { date: NGAY, kind: "SUPPLIER_PAY", amount: TR, phieuNhapId: cu, description: "" } });
    const [p] = (await docPhieuConNo()).filter((x) => x.maPhieu === "#230");
    await prisma.cashMovement.create({
      data: { date: vn("2026-10-09T00:00:00"), kind: "SUPPLIER_REFUND", amount: TR, phieuNhapId: p.id, nhaCungCapId: ml, description: "" },
    });
    const { phieuMoi, lanTra, noi } = await docDuLieuNhaCungCap({ daBat: true, xemGiaVon: true });
    expect(phieuMoi).toEqual([]);
    expect(lanTra.map((l) => [l.soTien, l.hoan])).toEqual([[TR, true], [4 * TR, false], [3 * TR, false]]);
    expect(noi.map((n) => n.ten)).toEqual(["An Bình", "May Thảo", "Phụ liệu"]);
  });

  it("một lần trả chạm hai phiếu ⇒ hiện một lần với đủ số tiền", async () => {
    for (const maPhieu of ["#1", "#2"]) await taoPhieuNo({ uuid: maPhieu, maPhieu, tongTien: 10 * TR });
    expect((await tra({ tenMoi: "An Bình" }, 15 * TR)).ok).toBe(true);
    expect(await demTien()).toBe(2);
    const { lanTra } = await docDuLieuNhaCungCap({ daBat: true, xemGiaVon: true });
    expect(lanTra.map((l) => l.soTien)).toEqual([15 * TR]);
  });
});

describe("phiếu đang chia thừa", () => {
  it("Pancake giảm tổng ⇒ không trả được cho nơi có phần trong phiếu đó (nêu mã + số); sửa phần chia xong thì trả được", async () => {
    await seedBronze(LO, new Date(Date.now() - 60_000));
    const chia = [{ tenMoi: "Vải An Bình", soTien: 14 * TR }, { tenMoi: "May Cô Lan", soTien: 14 * TR }];
    await ghiNoPhieu({ uuid: LO.uuid, canChia: 28 * TR, dong: chia });
    const khac = await taoPhieuNo({ uuid: "khac", maPhieu: "#9", tongTien: 5 * TR });
    await suaPhanChiaPhieu({ phieuNhapId: khac, vanTay: await vanTay(), dong: [{ tenMoi: "Kho Chỉ", soTien: 5 * TR }] });
    const lo = (await docPhieuConNo()).find((p) => p.maPhieu === "#230")!;
    await seedBronze({ ...LO, tongTien: 14 * TR });
    expect((await capNhatTongPhieu({ phieuNhapId: lo.id, tongTienMoi: 14 * TR })).ok).toBe(true);

    const anBinh = await idNoi("Vải An Bình");
    expect(await tra({ nhaCungCapId: anBinh }, TR)).toMatchObject({
      ok: false,
      code: "CHIA_THUA",
      error: "Phiếu #230 đang chia thừa 14.000.000 ₫, sửa phần chia trước khi trả",
    });
    expect([await demTien(), await prisma.yeuCauGhi.count()]).toEqual([0, 0]);
    // Nơi không có phần trong phiếu đó thì không bị vạ lây.
    expect((await tra({ nhaCungCapId: await idNoi("Kho Chỉ") }, TR)).ok).toBe(true);

    expect((await suaPhanChiaPhieu({ phieuNhapId: lo.id, vanTay: await vanTay(), dong: [{ nhaCungCapId: anBinh, soTien: 14 * TR }] })).ok).toBe(true);
    expect((await tra({ nhaCungCapId: anBinh }, TR)).ok).toBe(true);
  });

  const ghiTien = (kind: "SUPPLIER_PAY" | "SUPPLIER_REFUND", phieuNhapId: string, nhaCungCapId: string, amount: number) =>
    createCashMovement({ date: NGAY, kind, amount, description: "", phieuNhapId, nhaCungCapId });

  it("nơi đã trả rồi hoàn đủ: đưa phần về 0 được; nơi chưa có dòng tiền thì 0 bị từ chối, không tạo nơi mới", async () => {
    await seedBronze({ ...LO, tongTien: 10 * TR }, new Date(Date.now() - 60_000));
    await ghiNoPhieu({ uuid: LO.uuid, canChia: 10 * TR, dong: [{ tenMoi: "Vải An Bình", soTien: 6 * TR }, { tenMoi: "May Cô Lan", soTien: 4 * TR }] });
    const [p] = await docPhieuConNo();
    const [anBinh, coLan] = [await idNoi("Vải An Bình"), await idNoi("May Cô Lan")];
    await ghiTien("SUPPLIER_PAY", p.id, anBinh, 6 * TR);
    await ghiTien("SUPPLIER_REFUND", p.id, anBinh, 6 * TR);
    await seedBronze({ ...LO, tongTien: 4 * TR });
    await capNhatTongPhieu({ phieuNhapId: p.id, tongTienMoi: 4 * TR });
    expect(await tra({ nhaCungCapId: coLan }, TR)).toMatchObject({ ok: false, code: "CHIA_THUA" });

    const sua = async (dong: Parameters<typeof suaPhanChiaPhieu>[0]["dong"]) => suaPhanChiaPhieu({ phieuNhapId: p.id, vanTay: await vanTay(), dong });
    const TU_CHOI = { ok: false, field: "dong", error: "Số tiền phải lớn hơn 0" };
    expect(await sua([{ nhaCungCapId: anBinh, soTien: 4 * TR }, { nhaCungCapId: coLan, soTien: 0 }])).toMatchObject(TU_CHOI);
    expect(await sua([{ nhaCungCapId: anBinh, soTien: 4 * TR }, { tenMoi: "Kho Chỉ", soTien: 0 }])).toMatchObject(TU_CHOI);
    expect(await prisma.nhaCungCap.count()).toBe(2);
    expect((await sua([{ nhaCungCapId: anBinh, soTien: 0 }, { nhaCungCapId: coLan, soTien: 4 * TR }])).ok).toBe(true);
    expect(await noTheoNoi()).toEqual({ "Vải An Bình": 0, "May Cô Lan": 4 * TR, chuaTach: 0 });
    expect((await tra({ nhaCungCapId: coLan }, 4 * TR)).ok).toBe(true);
  });

  it("đã trả trước hết cả phiếu (không còn gì phải chia) mà một nơi đã trả rồi hoàn ⇒ sửa về 0 là hết chia thừa", async () => {
    await seedBronze(LO);
    await ghiNoPhieu({ uuid: LO.uuid, canChia: 28 * TR, dong: [{ tenMoi: "Vải An Bình", soTien: 28 * TR }] });
    const [p] = await docPhieuConNo();
    const anBinh = await idNoi("Vải An Bình");
    await ghiTien("SUPPLIER_PAY", p.id, anBinh, 10 * TR);
    await ghiTien("SUPPLIER_REFUND", p.id, anBinh, 10 * TR);
    await prisma.phieuNhapNo.update({ where: { id: p.id }, data: { daTraTruoc: 28 * TR } });
    expect(await tra({ nhaCungCapId: anBinh }, TR)).toMatchObject({ ok: false, code: "CHIA_THUA" });
    expect((await suaPhanChiaPhieu({ phieuNhapId: p.id, vanTay: await vanTay(), dong: [{ nhaCungCapId: anBinh, soTien: 0 }] })).ok).toBe(true);
    expect(await noTheoNoi()).toEqual({ "Vải An Bình": 0, chuaTach: 0 });
    // Ghi nợ phiếu mới thì phần 0 vẫn vô nghĩa.
    await seedBronze({ ...LO, uuid: "moi", displayId: 231 });
    expect(await ghiNoPhieu({ uuid: "moi", canChia: 28 * TR, dong: [{ nhaCungCapId: anBinh, soTien: 28 * TR }, { tenMoi: "Kho Chỉ", soTien: 0 }] })).toMatchObject({ ok: false, field: "dong" });
  });
});

describe("trả dư bù vào nợ của chính nơi đó", () => {
  const dongTra = () => prisma.cashMovement.findMany({ where: { kind: "SUPPLIER_PAY" }, orderBy: { id: "asc" } });
  const ghiPhieu = async (uuid: string, displayId: number, trieu: number, dong: Parameters<typeof ghiNoPhieu>[0]["dong"]) => {
    await seedBronze({ ...LO, uuid, displayId, tongTien: trieu * TR });
    return ghiNoPhieu({ uuid, canChia: trieu * TR, dong });
  };

  it("ghi nợ phiếu mới không đụng dòng tiền cũ; tổng tính ròng; form Sửa mở từ trước lưu lại thì quỹ không trừ thêm", async () => {
    await ghiPhieu("p1", 1, 10, [{ tenMoi: "Vải An Bình", soTien: 10 * TR }]);
    const anBinh = await idNoi("Vải An Bình");
    await tra({ nhaCungCapId: anBinh }, 12 * TR);
    const cu = await dongTra();
    const { quy } = await boBaSo();
    expect((await ghiPhieu("p2", 2, 10, [{ nhaCungCapId: anBinh, soTien: 10 * TR }])).ok).toBe(true);
    expect(await dongTra()).toEqual(cu);
    expect(tongConNoPhieu(await docPhieuConNo())).toBe(8 * TR);

    // Form mở trước lúc ghi phiếu mới, lưu lại đúng số nó đang hiện.
    const [d] = cu;
    const luu = { date: d.date, kind: d.kind, amount: d.amount, description: "CK", phieuNhapId: d.phieuNhapId, nhaCungCapId: d.nhaCungCapId };
    expect((await updateCashMovement(d.id, luu)).ok).toBe(true);
    expect((await boBaSo()).quy).toBe(quy);

    expect(await tra({ nhaCungCapId: anBinh }, 8 * TR)).toMatchObject({ ok: true, data: { conNo: 0 } });
    expect(tongConNoPhieu(await docPhieuConNo())).toBe(0);
  });

  it("nhiều lượt ghi song song (trả, ghi nợ, nhập nợ cũ, sửa chia, sửa / xoá dòng tiền): không lỗi hệ thống, quỹ đúng Σ dòng tiền", async () => {
    const ten = ["Vải An Bình", "May Cô Lan", "Kho Chỉ"];
    let hat = 5;
    const rnd = (n: number) => ((hat = (hat * 1103515245 + 12345) % 2147483648), (hat >> 8) % n);
    for (let i = 0; i < 3; i++) await taoPhieuNo({ uuid: `c${i}`, maPhieu: `#C${i}`, ngayPhieu: vn(`2026-09-1${i}T00:00:00`), tongTien: 15 * TR });
    for (let i = 0; i < 24; i++) await seedBronze({ ...LO, uuid: `m${i}`, displayId: 100 + i, tongTien: 6 * TR });
    let moi = 0;
    const loi: string[] = [];
    const viec = async () => {
      const ph = await docPhieuConNo();
      const vt = vanTayPhieuConNo(ph);
      const noi = () => ({ tenMoi: ten[rnd(3)] });
      const tien = await prisma.cashMovement.findMany({ where: { kind: "SUPPLIER_PAY" }, orderBy: { id: "asc" } });
      const d = tien[rnd(Math.max(1, tien.length))];
      switch (rnd(6)) {
        case 0:
        case 1:
          return tra(noi(), (1 + rnd(9)) * TR, { vanTay: vt });
        case 2:
          return moi < 24 ? ghiNoPhieu({ uuid: `m${moi++}`, canChia: 6 * TR, dong: [{ ...noi(), soTien: 6 * TR }] }) : { ok: true as const };
        case 3:
          return nhapNoCu({ vanTay: vt, muc: [{ ...noi(), conNo: rnd(20) * TR }] });
        case 4: {
          const p = ph[rnd(ph.length)];
          return suaPhanChiaPhieu({ phieuNhapId: p.id, vanTay: vt, dong: ten.slice(0, 2).map((t) => ({ tenMoi: t, soTien: (1 + rnd(3)) * TR })) });
        }
        default:
          if (!d) return { ok: true as const };
          return rnd(2)
            ? deleteCashMovement(d.id)
            : updateCashMovement(d.id, { date: NGAY, kind: d.kind, amount: (1 + rnd(5)) * TR, description: "", phieuNhapId: d.phieuNhapId, nhaCungCapId: d.nhaCungCapId });
      }
    };
    for (let vong = 0; vong < 15; vong++) {
      const kq = await chayNen(`vòng ${vong}`, () => Promise.all(Array.from({ length: 5 }, viec)));
      for (const k of kq) if (!k.ok && /lỗi hệ thống|Lỗi khi ghi/.test(k.error)) loi.push(k.error);
      await noTheoNoi();
    }
    expect(loi).toEqual([]);
    const tong = await prisma.cashMovement.aggregate({ where: { kind: "SUPPLIER_PAY" }, _sum: { amount: true } });
    expect((await boBaSo()).quy).toBe(500 * TR - (tong._sum.amount ?? 0));
  }, 60_000);
});

describe("số xem trước khớp số server ghi", () => {
  it("ngẫu nhiên: còn nợ / trả dư sau khi trả tính ở màn hình = server trả về = đọc lại từ DB", async () => {
    let hat = 11;
    const rnd = (n: number) => ((hat = (hat * 1103515245 + 12345) % 2147483648), (hat >> 8) % n);
    await prisma.nhaCungCap.createMany({ data: [{ id: "a", ten: "Vải An Bình", tenChuan: "vai an binh" }, { id: "b", ten: "May Cô Lan", tenChuan: "may co lan" }] });
    let soAm = 0;
    for (let v = 0; v < 25; v++) {
      const tong = (5 + rnd(20)) * TR;
      const id = await taoPhieuNo({ uuid: `f${v}`, maPhieu: `#${v}`, ngayPhieu: vn(`2026-09-${10 + (v % 18)}T00:00:00`), tongTien: tong, daHuy: rnd(6) === 0 });
      const chiaA = Math.min(tong, (1 + rnd(8)) * TR);
      await prisma.phieuNhapNoDong.create({ data: { phieuNhapId: id, nhaCungCapId: "a", soTien: chiaA } });
      if (rnd(2)) await prisma.cashMovement.create({ data: { date: NGAY, kind: "SUPPLIER_PAY", amount: (1 + rnd(12)) * TR, phieuNhapId: id, nhaCungCapId: "a", description: "" } });
      const ph = await docPhieuConNo();
      const tien = (1 + rnd(30)) * TR;
      const phanBo = phanBoTraTien(ph, "a", tien);
      const kq = await tra({ nhaCungCapId: "a" }, tien);
      if (phanBo === null) {
        expect(kq.ok).toBe(false);
        continue;
      }
      const xemTruoc = conNoSauTra(conNoCuaNoi(ph, "a"), phanBo, tien);
      expect(kq).toMatchObject({ ok: true, data: { conNo: xemTruoc } });
      expect(phanBo.traDu).toBe(Math.max(0, -xemTruoc));
      const sau = await docPhieuConNo();
      expect(conNoCuaNoi(sau, "a")).toBe(xemTruoc);
      if (xemTruoc < 0) soAm += 1;
    }
    expect(soAm).toBeGreaterThan(0);
  }, 60_000);
});

describe("sửa, xoá, hoàn tiền theo nơi", () => {
  const dongTay = (p: Record<string, unknown>) => ({ date: NGAY, kind: "SUPPLIER_PAY", amount: 5 * TR, description: "", ...p });
  const hoan = (p: Record<string, unknown>) => createCashMovement(dongTay({ kind: "SUPPLIER_REFUND", ...p }));
  const dongDau = (kind: "SUPPLIER_PAY" | "SUPPLIER_REFUND") => prisma.cashMovement.findFirstOrThrow({ where: { kind } });

  it("giảm / xoá dòng trả nhầm nơi ⇒ phần chia giữ nguyên, trả về câu nhắc còn nợ; không còn nợ thì không nhắc", async () => {
    await taoPhieuNo({ uuid: "cu", maPhieu: "#1", tongTien: 60 * TR });
    await tra({ tenMoi: "Vải An Bình" }, 20 * TR);
    const d = await dongDau("SUPPLIER_PAY");
    const giu = { phieuNhapId: d.phieuNhapId, nhaCungCapId: d.nhaCungCapId };
    expect(await updateCashMovement(d.id, dongTay({ ...giu, amount: 20 * TR, description: "CK" }))).toEqual({ ok: true, data: undefined });
    expect(await updateCashMovement(d.id, dongTay({ ...giu, amount: 2 * TR }))).toEqual({
      ok: true,
      data: { nhac: "Vải An Bình đang ghi còn nợ 18.000.000 ₫. Nếu trả nhầm nơi, vào Sửa phần chia." },
    });
    expect(await deleteCashMovement(d.id)).toEqual({
      ok: true,
      data: { nhac: "Vải An Bình đang ghi còn nợ 20.000.000 ₫. Nếu trả nhầm nơi, vào Sửa phần chia." },
    });
    expect(await noTheoNoi()).toEqual({ "Vải An Bình": 20 * TR, chuaTach: 40 * TR });

    await tra({ nhaCungCapId: await idNoi("Vải An Bình") }, 20 * TR);
    await tra({ nhaCungCapId: await idNoi("Vải An Bình") }, 40 * TR);
    await tra({ nhaCungCapId: await idNoi("Vải An Bình") }, 3 * TR);
    const du = await prisma.cashMovement.findFirstOrThrow({ where: { amount: 3 * TR } });
    expect(await deleteCashMovement(du.id)).toEqual({ ok: true, data: undefined });
  });

  it("hoàn tiền ghi tên nơi: không quá số nơi đó đã nhận trong phiếu, tính lại dòng đang sửa; xoá lần trả đã được hoàn cũng bị chặn", async () => {
    await seedBronze(LO);
    await ghiNoPhieu({ uuid: LO.uuid, canChia: 28 * TR, dong: [{ tenMoi: "Vải An Bình", soTien: 16 * TR }, { tenMoi: "May Cô Lan", soTien: 12 * TR }] });
    const [p] = await docPhieuConNo();
    const [anBinh, coLan] = [await idNoi("Vải An Bình"), await idNoi("May Cô Lan")];
    await tra({ nhaCungCapId: anBinh }, 10 * TR);
    await tra({ nhaCungCapId: coLan }, 4 * TR);
    await danhDauHuyPhieu({ phieuNhapId: p.id });

    expect(await hoan({ phieuNhapId: p.id, nhaCungCapId: coLan, amount: 10 * TR })).toEqual({
      ok: false,
      code: "HOAN_VUOT_DA_TRA",
      field: "nhaCungCapId",
      error: "May Cô Lan mới nhận 4.000.000 ₫ ở phiếu #230, ít hơn số hoàn — chọn nơi khác hoặc sửa số tiền",
    });
    expect((await hoan({ phieuNhapId: p.id, nhaCungCapId: anBinh, amount: 6 * TR })).ok).toBe(true);
    const r = await dongDau("SUPPLIER_REFUND");
    const suaHoan = (o: Record<string, unknown>) => updateCashMovement(r.id, dongTay({ kind: "SUPPLIER_REFUND", phieuNhapId: p.id, nhaCungCapId: anBinh, ...o }));
    expect((await suaHoan({ amount: 10 * TR })).ok).toBe(true);
    expect(await suaHoan({ amount: 10 * TR + 1 })).toMatchObject({ ok: false, code: "HOAN_VUOT_DA_TRA" });
    expect(await suaHoan({ amount: 10 * TR, nhaCungCapId: coLan })).toMatchObject({ ok: false, code: "HOAN_VUOT_DA_TRA", field: "nhaCungCapId" });

    // Phiếu còn 4 triệu trả cho May Cô Lan nên trần của cả phiếu không bắt được ca này.
    await suaHoan({ amount: 3 * TR });
    const traAnBinh = await prisma.cashMovement.findFirstOrThrow({ where: { kind: "SUPPLIER_PAY", nhaCungCapId: anBinh } });
    expect(await deleteCashMovement(traAnBinh.id)).toMatchObject({ ok: false, code: "HOAN_VUOT_DA_TRA" });
    expect(await deleteCashMovement(r.id)).toMatchObject({ ok: true });
  });

  it("dòng hoàn tiền khôi phục từ thùng rác thì qua, dù nơi đó nay đã nhận ít hơn số hoàn", async () => {
    await seedBronze(LO);
    await ghiNoPhieu({ uuid: LO.uuid, canChia: 28 * TR, dong: [{ tenMoi: "Vải An Bình", soTien: 16 * TR }, { tenMoi: "May Cô Lan", soTien: 12 * TR }] });
    const [p] = await docPhieuConNo();
    const [anBinh, coLan] = [await idNoi("Vải An Bình"), await idNoi("May Cô Lan")];
    await tra({ nhaCungCapId: anBinh }, 10 * TR);
    await tra({ nhaCungCapId: coLan }, 9 * TR);
    await hoan({ phieuNhapId: p.id, nhaCungCapId: anBinh, amount: 8 * TR });
    await prisma.banGhiDaXoa.deleteMany();
    await deleteCashMovement((await dongDau("SUPPLIER_REFUND")).id);
    await deleteCashMovement((await prisma.cashMovement.findFirstOrThrow({ where: { nhaCungCapId: anBinh } })).id);
    const rac = await prisma.banGhiDaXoa.findMany({ orderBy: { xoaLuc: "asc" } });
    expect(await khoiPhucBanGhi(rac[0].id)).toMatchObject({ ok: true });
  });

  it("đổi hoàn ↔ trả trên dòng không ghi tên nơi của phiếu đã chia hết ⇒ không lách được phần chưa rõ", async () => {
    const id = await taoPhieuNo({ uuid: "c", maPhieu: "#1", tongTien: 28 * TR });
    await createCashMovement(dongTay({ phieuNhapId: id }));
    await nhapNoCu({ vanTay: await vanTay(), muc: [{ tenMoi: "Vải An Bình", conNo: 23 * TR }] });
    expect((await hoan({ phieuNhapId: id })).ok).toBe(true);
    const r = await dongDau("SUPPLIER_REFUND");
    expect(await updateCashMovement(r.id, dongTay({ phieuNhapId: id, nhaCungCapId: null }))).toMatchObject({ ok: false, code: "THIEU_NOI" });
    expect(await noTheoNoi()).toEqual({ "Vải An Bình": 23 * TR, chuaTach: 5 * TR });
    // Đổi nơi → không ghi tên: phần chưa rõ hiện là 5 nên trả 5 được, 6 thì không.
    await createCashMovement(dongTay({ phieuNhapId: id, nhaCungCapId: await idNoi("Vải An Bình"), amount: 6 * TR }));
    const t = await prisma.cashMovement.findFirstOrThrow({ where: { amount: 6 * TR } });
    expect(await updateCashMovement(t.id, dongTay({ phieuNhapId: id, nhaCungCapId: null, amount: 6 * TR }))).toMatchObject({ ok: false, code: "THIEU_NOI" });
  });

  it("phiếu đã chia: lần trả không ghi tên đã được hoàn thì không xoá / giảm / gán sang nơi khác được; khôi phục vẫn qua", async () => {
    const id = await taoPhieuNo({ uuid: "c", maPhieu: "#1", tongTien: 28 * TR });
    await createCashMovement(dongTay({ phieuNhapId: id, amount: 8 * TR }));
    await nhapNoCu({ vanTay: await vanTay(), muc: [{ tenMoi: "Vải An Bình", conNo: 20 * TR }] });
    const anBinh = await idNoi("Vải An Bình");
    // Phiếu còn tiền trả ghi tên nên trần của cả phiếu không bắt được.
    await createCashMovement(dongTay({ phieuNhapId: id, nhaCungCapId: anBinh, amount: 15 * TR }));
    expect((await hoan({ phieuNhapId: id, amount: 6 * TR })).ok).toBe(true);
    const cu = await prisma.cashMovement.findFirstOrThrow({ where: { kind: "SUPPLIER_PAY", nhaCungCapId: null } });
    const CHAN = { ok: false, code: "HOAN_VUOT_DA_TRA" };
    expect(await deleteCashMovement(cu.id)).toMatchObject(CHAN);
    expect(await updateCashMovement(cu.id, dongTay({ phieuNhapId: id, nhaCungCapId: null, amount: 5 * TR }))).toMatchObject(CHAN);
    expect(await updateCashMovement(cu.id, dongTay({ phieuNhapId: id, nhaCungCapId: anBinh, amount: 8 * TR }))).toMatchObject(CHAN);
    expect((await updateCashMovement(cu.id, dongTay({ phieuNhapId: id, nhaCungCapId: null, amount: 6 * TR }))).ok).toBe(true);

    await prisma.banGhiDaXoa.deleteMany();
    await deleteCashMovement((await dongDau("SUPPLIER_REFUND")).id);
    expect((await deleteCashMovement(cu.id)).ok).toBe(true);
    const rac = await prisma.banGhiDaXoa.findMany({ orderBy: { xoaLuc: "asc" } });
    expect(await khoiPhucBanGhi(rac[0].id)).toMatchObject({ ok: true });
  });
});
