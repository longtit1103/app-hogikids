"use client";

/**
 * Sổ quỹ GỘP của tab Tiền & quỹ: dòng chạy (từng khoản tiền thật vào/ra, kèm số dư sau dòng) + danh sách ghi tay
 * trong MỘT khối — chip lọc có đếm, ô tìm, Xuất Excel, "+ Ghi khoản tiền", nhóm "Đã ghi trước — chưa tới ngày",
 * mới nhất trước, 20 dòng/trang, chân "Số dư đầu tháng". Chỉ dòng `GHI_TAY` có menu ⋯ (luật `thaoTacDong`); sửa
 * mở `CashMovementFormModal`, xoá mở `CashMovementDeleteDialog` — action cũ giữ mọi cổng.
 *
 * `dong = null` (người chỉ có `dong-tien:xem`): hiện danh sách ghi tay đã lọc lãi tiết kiệm ở loader, KHÔNG cột Số dư.
 */
import { useMemo, useState } from "react";

import { CashMovementDeleteDialog } from "@/components/finance/cash-movement-delete-dialog";
import { CashMovementFormModal } from "@/components/finance/cash-movement-form-modal";
import { SoQuyXuatExcelButton } from "@/components/finance/so-quy-xuat-excel-button";
import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { chieuTien } from "@/lib/cash-movements/cash-movement-kinds";
import type { CashMovementRow, CashMovementRowCoBan } from "@/lib/cash-movements/cash-movement-queries";
import { formatVnd } from "@/lib/format";
import type { LuaChonDongTienNo } from "@/lib/no-phai-tra/lua-chon-dong-tien-no";
import type { DongSoQuy } from "@/lib/so-quy/dong-chay-so-quy-types";
import type { KhoaNgay } from "@/lib/so-quy/du-bao-quy-types";
import type { KhoanVayRow } from "@/lib/so-quy/khoan-vay-queries";
import {
  demTheoNhom,
  dongSoQuyTuGhiTay,
  idGhiTay,
  locDongSoQuy,
  tachDaGhiTruoc,
  type NhomLocSoQuy,
} from "@/lib/tai-chinh/loc-so-quy";
import type { SoTietKiemRow } from "@/lib/tiet-kiem/so-tiet-kiem-queries";
import { cn } from "@/lib/utils";

import { DongSoQuyMenu } from "./dong-so-quy-menu";
import { GhiTayKhongQuaQuy } from "./ghi-tay-khong-qua-quy";
import { HangSoQuy, LUOI_COT_SO_QUY } from "./hang-so-quy";
import { NutMoForm } from "./nut-mo-form";
import { thaoTacDong } from "./thao-tac-dong";

const SO_DONG_MOI_TRANG = 20;

const CHIP: readonly { nhom: NhomLocSoQuy; nhan: string }[] = [
  { nhom: "tat-ca", nhan: "Tất cả" },
  { nhom: "ghi-tay", nhan: "Ghi tay" },
  { nhom: "chi-phi", nhan: "Chi phí" },
  { nhom: "tien-san", nhan: "Tiền sàn" },
  { nhom: "ban-tai-shop", nhan: "Bán tại shop" },
];

/** Dữ liệu cho modal sửa (form ghi tay ĐANG CÓ) — null ⇒ người xem không sửa được dòng nào. */
export type FormSuaDongTien = {
  loans: KhoanVayRow[];
  soTietKiem: SoTietKiemRow[];
  d0: Date | null;
  noPhaiTra: LuaChonDongTienNo | null;
};

export type SoQuyGopProps = {
  /** Dòng chạy (cũ → mới); null ⇒ chỉ danh sách ghi tay, không số dư. */
  dong: readonly DongSoQuy[] | null;
  ghiTay: readonly (CashMovementRow | CashMovementRowCoBan)[];
  homNay: KhoaNgay;
  /** Chân bảng: "Số dư đầu tháng {nhan}: {so}". */
  dauKy: { nhan: string; so: number } | null;
  lechDoiChieu: { cuoiKyThe: number; cuoiKyTuDong: number } | null;
  /** Thông báo thay cho bảng (chưa mở sổ / trước ngày mở sổ). */
  thongBao: string | null;
  quyen: { suaDongTien: boolean; suaSoQuy: boolean; laChuShop: boolean; xuatDuLieu: boolean };
  formSua: FormSuaDongTien | null;
  /** `yyyy-MM` của kỳ đang xem cho nút Xuất Excel; null ⇒ không nút. */
  kyXuat: string | null;
};

function laKhongQuaQuy(r: CashMovementRow | CashMovementRowCoBan): r is CashMovementRow {
  return "cardId" in r && chieuTien(r.kind, { coCard: r.cardId !== null }) === "KHONG_QUY";
}

export function SoQuyGop({ dong, ghiTay, homNay, dauKy, lechDoiChieu, thongBao, quyen, formSua, kyXuat }: SoQuyGopProps) {
  const [nhom, setNhom] = useState<NhomLocSoQuy>("tat-ca");
  const [q, setQ] = useState("");
  const [trang, setTrang] = useState(1);
  const [dangSua, setDangSua] = useState<CashMovementRow | CashMovementRowCoBan | null>(null);
  const [dangXoa, setDangXoa] = useState<CashMovementRow | CashMovementRowCoBan | null>(null);

  const coSoDu = dong !== null;
  const khongQuaQuy = useMemo(() => ghiTay.filter(laKhongQuaQuy), [ghiTay]);
  const ghiTayTheoId = useMemo(() => new Map(ghiTay.map((r) => [r.id, r])), [ghiTay]);
  const goc = useMemo<readonly DongSoQuy[]>(
    () => dong ?? ghiTay.filter((r) => !laKhongQuaQuy(r)).map(dongSoQuyTuGhiTay).reverse(),
    [dong, ghiTay],
  );
  const dem = useMemo(() => demTheoNhom(goc), [goc]);
  const loc = useMemo(() => locDongSoQuy(goc, { nhom, q }), [goc, nhom, q]);
  const { daGhiTruoc, daQua } = useMemo(() => tachDaGhiTruoc(loc, homNay), [loc, homNay]);
  const moiNhatTruoc = useMemo(() => [...daQua].reverse(), [daQua]);

  const tongTrang = Math.max(1, Math.ceil(moiNhatTruoc.length / SO_DONG_MOI_TRANG));
  const trangHienTai = Math.min(trang, tongTrang);
  const hienTrang = moiNhatTruoc.slice((trangHienTai - 1) * SO_DONG_MOI_TRANG, trangHienTai * SO_DONG_MOI_TRANG);
  const dangLoc = nhom !== "tat-ca" || q.trim() !== "";

  const quyenDong = { ...quyen, noPhaiTraCoSan: formSua?.noPhaiTra != null };
  const thaoTacCuaRow = (r: CashMovementRow | CashMovementRowCoBan) =>
    formSua === null ? { sua: false, xoa: false, lyDo: null } : thaoTacDong(r, quyenDong);

  function menuCho(d: DongSoQuy) {
    const id = idGhiTay(d.key);
    const row = id === null ? undefined : ghiTayTheoId.get(id);
    if (!row) return undefined;
    return <DongSoQuyMenu thaoTac={thaoTacCuaRow(row)} onSua={() => setDangSua(row)} onXoa={() => setDangXoa(row)} />;
  }

  return (
    <div data-testid="so-quy-gop">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 pt-3 pb-1">
        <div className="flex items-center gap-2 text-tq-chu-phu">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo nguồn">
            {CHIP.map((c) => (
              <button
                key={c.nhom}
                type="button"
                aria-pressed={nhom === c.nhom}
                onClick={() => {
                  setNhom(c.nhom);
                  setTrang(1);
                }}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-[13px] whitespace-nowrap md:min-h-9",
                  nhom === c.nhom
                    ? "border-tq-chu-dam bg-tq-chu-dam text-white"
                    : "border-hairline bg-white text-tq-chu hover:text-tq-chu-dam",
                )}
              >
                {c.nhan} <span className="text-xs opacity-85">{dem[c.nhom]}</span>
              </button>
            ))}
          </div>
          <DauHoiThuatNgu khoa="nguon-quy" nhan="Nguồn tiền" />
        </div>
        <label className="ml-auto flex min-h-11 min-w-0 flex-1 items-center sm:max-w-64 sm:flex-none md:min-h-9">
          <span className="sr-only">Tìm diễn giải</span>
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setTrang(1);
            }}
            placeholder="Tìm diễn giải…"
            autoComplete="off"
            className="h-11 w-full rounded-lg border border-hairline bg-white px-3 text-base md:h-9 md:text-[13px]"
          />
        </label>
        <div className="flex gap-2 print:hidden">
          {kyXuat !== null && <SoQuyXuatExcelButton ky={kyXuat} choPhepXuat={quyen.xuatDuLieu} />}
          <NutMoForm yeuCau={{ loai: "tien", chieu: "VAO" }} nhan="+ Ghi khoản tiền" nhanh />
        </div>
      </div>

      {lechDoiChieu && (
        <div
          className="mx-4 mt-2 rounded-lg border border-error/40 bg-error/5 p-3 text-sm text-error"
          data-testid="so-quy-dong-chay-lech"
        >
          Dòng chạy lệch thẻ Quỹ: cuối kỳ theo thẻ {formatVnd(lechDoiChieu.cuoiKyThe)}, cộng từ các dòng{" "}
          {formatVnd(lechDoiChieu.cuoiKyTuDong)}. Thẻ và các dòng đọc ở hai lượt riêng nên một khoản vừa ghi xen giữa có
          thể làm lệch THOÁNG QUA — tải lại trang; nếu vẫn lệch thì báo lại để kiểm.
        </div>
      )}

      {coSoDu && thongBao === null && (
        <p className="px-4 pt-1.5 text-xs text-tq-chu-phu" data-testid="so-quy-ghi-chu-thu-tu">
          Số dư sau dòng: mỗi ngày cộng hết tiền vào rồi mới trừ tiền ra.
        </p>
      )}

      {thongBao !== null ? (
        <p className="px-4 py-6 text-sm text-tq-chu">{thongBao}</p>
      ) : (
        <>
          <div
            className={cn(
              "sticky top-24 z-[5] mt-2 hidden gap-x-3 border-y border-hairline bg-[#fafafa] px-3 py-2 text-xs font-medium text-tq-chu-phu xl:grid",
              coSoDu ? LUOI_COT_SO_QUY.coSoDu : LUOI_COT_SO_QUY.khongSoDu,
            )}
            aria-hidden="true"
          >
            <span>Ngày</span>
            <span>Nguồn</span>
            <span>Diễn giải</span>
            <span className="text-right">Thu</span>
            <span className="text-right">Chi</span>
            {coSoDu && <span className="text-right">Số dư sau dòng</span>}
            <span />
          </div>

          {daGhiTruoc.length > 0 && (
            <>
              <p className="border-b border-hairline bg-[#fafafa] px-3 py-2 text-[13px] font-semibold text-tq-chu-dam">
                Đã ghi trước — chưa tới ngày ({daGhiTruoc.length})
              </p>
              <ul>
                {daGhiTruoc.map((d) => (
                  <HangSoQuy key={d.key} dong={d} coSoDu={coSoDu} chuaToiNgay menu={menuCho(d)} />
                ))}
              </ul>
            </>
          )}

          {loc.length === 0 ? (
            <div className="px-4 py-10 text-center text-tq-chu-phu">
              <b className="mb-1 block text-[15px] text-tq-chu-dam">
                {dangLoc ? "Không có dòng nào khớp" : "Không có phát sinh trong tháng"}
              </b>
              {dangLoc && "Thử bỏ bớt bộ lọc hoặc đổi từ khoá tìm."}
            </div>
          ) : (
            <ul>
              {hienTrang.map((d) => (
                <HangSoQuy key={d.key} dong={d} coSoDu={coSoDu} menu={menuCho(d)} />
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-hairline px-4 py-2.5 text-[13px] text-tq-chu-phu">
            <span>
              {loc.length} dòng{dangLoc ? " (đang lọc)" : ""}
            </span>
            {tongTrang > 1 && (
              <span className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={trangHienTai <= 1}
                  onClick={() => setTrang(trangHienTai - 1)}
                  className="min-h-11 rounded-lg px-3 hover:text-tq-chu-dam disabled:opacity-40 md:min-h-9"
                >
                  ‹ Trước
                </button>
                <span aria-live="polite">
                  Trang {trangHienTai}/{tongTrang}
                </span>
                <button
                  type="button"
                  disabled={trangHienTai >= tongTrang}
                  onClick={() => setTrang(trangHienTai + 1)}
                  className="min-h-11 rounded-lg px-3 hover:text-tq-chu-dam disabled:opacity-40 md:min-h-9"
                >
                  Sau ›
                </button>
              </span>
            )}
            {dauKy && (
              <span>
                {`Số dư đầu tháng ${dauKy.nhan}: `}
                <b className="text-tq-chu-dam">{formatVnd(dauKy.so)}</b>
              </span>
            )}
          </div>
        </>
      )}

      <GhiTayKhongQuaQuy
        dong={khongQuaQuy}
        thaoTac={thaoTacCuaRow}
        onSua={setDangSua}
        onXoa={setDangXoa}
      />

      {formSua !== null && (
        <>
          <CashMovementFormModal
            open={dangSua !== null}
            onOpenChange={(o) => !o && setDangSua(null)}
            row={dangSua ?? undefined}
            loans={formSua.loans}
            soTietKiem={formSua.soTietKiem}
            d0={formSua.d0}
            choPhepLoaiSoQuy={quyen.suaSoQuy}
            noPhaiTra={formSua.noPhaiTra}
          />
          <CashMovementDeleteDialog open={dangXoa !== null} onOpenChange={(o) => !o && setDangXoa(null)} row={dangXoa} />
        </>
      )}
    </div>
  );
}
