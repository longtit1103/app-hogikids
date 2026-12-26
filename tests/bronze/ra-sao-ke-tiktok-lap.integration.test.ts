import { spawnSync } from "node:child_process";

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { goSaoKeLap, khaoSatBanLap } from "@/lib/bronze/go-ban-lap-tiktok-khoi-silver";
import { prisma } from "@/lib/prisma";

import {
  donTienTiktok,
  gieoGiaoDichTho,
  gieoQuangCaoTho,
  gieoSaoKeTho,
  luotDem,
  SHOP_TIEN_TIKTOK,
} from "../helpers/gieo-tien-tiktok-tho";

const MOC = 1_765_411_200;
const TAO = 1_765_000_000;

const dongSilver = (ma: string, tien: number) =>
  prisma.tiktokSettlement.create({
    data: { statementId: ma, shopId: SHOP_TIEN_TIKTOK, statementTime: new Date(MOC * 1000), paymentStatus: "SETTLED", settlementAmount: tien, revenueAmount: tien, feeAmount: 0, adjustmentAmount: 0, netSalesAmount: 0, shippingCostAmount: 0 },
  });
const con = async () => (await prisma.tiktokSettlement.findMany({ orderBy: { statementId: "asc" } })).map((r) => r.statementId);

/** Hai sao kê bị ghi đôi (90 + 70) như app cũ để lại, cộng một sao kê thường. */
async function gieoNhuAppCu(): Promise<void> {
  for (const [i, tien] of [90, 70].entries()) {
    for (const [ban, dem] of [["A", 1], ["B", 6]] as const) {
      await gieoSaoKeTho({ ma: `BIMAT${ban}${i}`, luc: luotDem(dem), moc: MOC + i * 86_400, rong: tien, doanhThu: tien });
      await gieoGiaoDichTho({ ma: `BIMATG${ban}${i}`, luc: luotDem(dem), don: `BIMATD${i}`, tao: TAO, rong: tien, doanhThu: tien });
      await dongSilver(`BIMAT${ban}${i}`, tien);
    }
  }
  await gieoSaoKeTho({ ma: "BIMATC", luc: luotDem(2), moc: MOC, rong: 5, doanhThu: 5 });
  await dongSilver("BIMATC", 5);
}
const TAT_CA = ["BIMATA0", "BIMATA1", "BIMATB0", "BIMATB1", "BIMATC"];
const DA_GO = ["BIMATA0", "BIMATA1", "BIMATC"];

beforeEach(donTienTiktok);
afterAll(async () => {
  await donTienTiktok();
  await prisma.$disconnect();
});

describe("gỡ sao kê TikTok bị ghi hai lần khỏi Silver", () => {
  it("rà: đếm đúng, không ghi gì", async () => {
    await gieoNhuAppCu();
    expect(await khaoSatBanLap()).toEqual({
      khoTho: { soSaoKe: 2, tienSaoKe: 160, soGiaoDich: 2, tienGiaoDich: 160, khop: true },
      saoKe: { so: 2, tien: 160 },
      quangCao: { so: 0, tien: 0 },
    });
    expect(await con()).toEqual(TAT_CA);
  });

  it("đúng kỳ vọng ⇒ gỡ đúng bản sau; chạy lại ⇒ 0 dòng", async () => {
    await gieoNhuAppCu();
    expect(await goSaoKeLap({ so: 2, tien: 160 })).toBe(2);
    expect(await con()).toEqual(DA_GO);
    expect(await goSaoKeLap({ so: 2, tien: 160 })).toBe(0);
    expect(await con()).toEqual(DA_GO);
  });

  it.each([
    ["sai số lượng", { so: 3, tien: 160 }],
    ["sai tiền", { so: 2, tien: 161 }],
  ])("%s ⇒ ném, dữ liệu nguyên", async (_ten, kyVong) => {
    await gieoNhuAppCu();
    await expect(goSaoKeLap(kyVong)).rejects.toThrow(/khác kỳ vọng/);
    expect(await con()).toEqual(TAT_CA);
  });

  it("Silver chỉ còn MỘT PHẦN dòng lặp ⇒ ném, không gỡ nốt trong im lặng", async () => {
    await gieoNhuAppCu();
    await prisma.tiktokSettlement.delete({ where: { statementId: "BIMATB0" } });
    await expect(goSaoKeLap({ so: 2, tien: 160 })).rejects.toThrow(/Silver có 1 dòng/);
  });

  it("bản gốc không nằm trong Silver ⇒ ném: gỡ là mất cả hai", async () => {
    await gieoNhuAppCu();
    await prisma.tiktokSettlement.delete({ where: { statementId: "BIMATA0" } });
    await expect(goSaoKeLap({ so: 2, tien: 160 })).rejects.toThrow(/bản gốc KHÔNG nằm trong Silver/);
    expect(await con()).toEqual(["BIMATA1", "BIMATB0", "BIMATB1", "BIMATC"]);
  });

  it("hai cấp lệch tiền ⇒ ném, dữ liệu nguyên", async () => {
    await gieoNhuAppCu();
    await prisma.rawTiktokShopTransaction.deleteMany({ where: { externalId: "BIMATGB0" } });
    await expect(goSaoKeLap({ so: 2, tien: 160 })).rejects.toThrow(/lệch tiền/);
    expect(await con()).toEqual(TAT_CA);
  });

  it("có khoản quảng cáo lặp trong Silver ⇒ ném, không chạm Sổ quỹ", async () => {
    await gieoNhuAppCu();
    // Hai khoản lặp trái dấu: hai cấp vẫn khớp tiền, chỉ chốt quảng cáo bắt được.
    for (const [i, rong] of [-143, 143].entries()) {
      await gieoQuangCaoTho({ ma: `BIMATQA${i}`, luc: luotDem(1), tao: TAO + i, rong });
      await gieoQuangCaoTho({ ma: `BIMATQB${i}`, luc: luotDem(6), tao: TAO + i, rong });
    }
    await prisma.tiktokAdsSettlement.create({
      data: { transactionId: "BIMATQB0", shopId: SHOP_TIEN_TIKTOK, orderCreateTime: new Date(TAO * 1000), settlementAmount: -143 },
    });
    await expect(goSaoKeLap({ so: 2, tien: 160 })).rejects.toThrow(/quảng cáo lặp/);
    expect(await con()).toEqual(TAT_CA);
  });
});

describe("script ra-sao-ke-tiktok-lap", () => {
  const chay = (thamSo: string[], env: Partial<NodeJS.ProcessEnv> = {}) => {
    const r = spawnSync("./node_modules/.bin/tsx", ["scripts/ra-sao-ke-tiktok-lap.ts", ...thamSo], {
      env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL, ...env },
      encoding: "utf8",
    });
    return { ma: r.status, ra: r.stdout + r.stderr };
  };
  const tenDb = () => new URL(process.env.TEST_DATABASE_URL as string).pathname.slice(1);

  it("mặc định chỉ rà; --apply đủ cờ mới gỡ; không lộ mã nào", async () => {
    await gieoNhuAppCu();
    const xem = chay([]);
    expect(xem.ma).toBe(0);
    expect(xem.ra).toContain("LƯỢT RÀ");
    expect(await con()).toEqual(TAT_CA);

    const go = chay(["--apply", "--ky-vong-so=2", "--ky-vong-tien=160", `--xac-nhan-db=${tenDb()}`]);
    expect(go.ra).toContain("Đã gỡ: 2 dòng");
    expect(go.ma).toBe(0);
    expect(await con()).toEqual(DA_GO);
    expect(xem.ra + go.ra).not.toContain("BIMAT");
  }, 60_000);

  it("sai kỳ vọng, sai tên DB, thiếu cờ, cờ lạ, thiếu DATABASE_URL ⇒ mã 1, dữ liệu nguyên", async () => {
    await gieoNhuAppCu();
    const du = ["--apply", "--ky-vong-so=2", "--ky-vong-tien=160"];
    const kq = [
      chay(["--apply", "--ky-vong-so=9", "--ky-vong-tien=160", `--xac-nhan-db=${tenDb()}`]),
      chay([...du, "--xac-nhan-db=khac"]),
      chay(du),
      chay(["--aply"]),
      chay([], { DATABASE_URL: "" }),
    ];
    expect(kq.map((k) => k.ma)).toEqual([1, 1, 1, 1, 1]);
    expect(await con()).toEqual(TAT_CA);
  }, 60_000);
});
