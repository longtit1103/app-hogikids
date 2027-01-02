"use client";

import { ExpenseFormModal } from "@/components/expenses/expense-form-modal";
import { CashMovementFormModal } from "@/components/finance/cash-movement-form-modal";
import { SoDuChotThangFormModal } from "@/components/finance/so-du-chot-thang-form-modal";
import type { YeuCauMoForm } from "@/components/tai-chinh/ghi-nhanh-ngu-canh";
import { TraTienNccModal } from "@/components/tai-chinh/vay-no/nha-cung-cap/tra-tien-ncc-modal";
import { goiYTraTheTuDuLieu } from "@/lib/tai-chinh/dong-phu-ghi-nhanh";
import type { DuLieuGhiNhanh } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";

/**
 * Dựng ĐÚNG form đang có cho một yêu cầu mở — không viết lại form, không import action ở đây: mỗi form tự
 * gọi action của nó (`createExpense`, `createCashMovement`, `traTienNhaCungCap`, `luuSoDuChotThang`) nên mọi cổng
 * server (sổ chi phí khoá, dòng tiền trước mốc, nợ phải trả chưa bật, thẻ đóng, khoá ghi toàn cục) giữ nguyên.
 *
 * Dữ liệu form lấy từ `DuLieuGhiNhanh` — trường `null` (người xem không có quyền ghi) thì form tương ứng
 * KHÔNG dựng (menu cũng không có mục đó, đây là lớp phòng thêm).
 */
export function HienFormGhiNhanh({
  du,
  yeuCau,
  open,
  onOpenChange,
  onChuyenTraTienHang,
}: {
  du: DuLieuGhiNhanh;
  yeuCau: YeuCauMoForm;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Có ⇒ F2 chuyển sang F3 khi chọn "Trả tiền hàng" (host chỉ truyền khi F3 mở được). */
  onChuyenTraTienHang?: () => void;
}) {
  switch (yeuCau.loai) {
    case "chi-phi": {
      if (du.categories === null || du.channels === null) return null;
      const theTinDung =
        du.theTruThe === null
          ? undefined
          : {
              mocM: du.mocM,
              the: du.theTruThe.filter((t) => t.closedAt === null).map((t) => ({ id: t.id, ten: t.ten })),
            };
      return (
        <ExpenseFormModal
          open={open}
          onOpenChange={onOpenChange}
          categories={du.categories}
          channels={du.channels}
          theTinDung={theTinDung}
          mocKhoaSo={du.mocKhoaSoChiPhi}
          coHoSoViShopeeAds={du.coHoSoViShopeeAds}
        />
      );
    }
    case "tien": {
      const macDinh = { chieu: yeuCau.chieu, kind: yeuCau.kind, cardId: yeuCau.cardId, soTien: yeuCau.soTien };
      return (
        <CashMovementFormModal
          open={open}
          onOpenChange={onOpenChange}
          loans={du.loans ?? []}
          soTietKiem={du.soTietKiem ?? []}
          d0={du.d0}
          // Ba trường vay/tiết kiệm/d0 cùng đi theo quyền `so-quy:sua` (+ `dong-tien:sua`): có `loans` = có quyền.
          choPhepLoaiSoQuy={du.loans !== null}
          noPhaiTra={du.noPhaiTra}
          macDinh={macDinh}
          onChuyenTraTienHang={onChuyenTraTienHang}
          goiYThe={goiYTraTheTuDuLieu(du)}
        />
      );
    }
    case "tra-tien-hang": {
      if (du.phieu === null || du.noiNo === null || du.vanTay === null || du.mocM === null) return null;
      return (
        <TraTienNccModal
          open={open}
          onOpenChange={onOpenChange}
          du={{ noi: du.noiNo, phieu: du.phieu, vanTay: du.vanTay, mocM: du.mocM }}
        />
      );
    }
    case "chot-so-du": {
      const c = du.chotThangTruoc;
      if (c === null) return null;
      return (
        <SoDuChotThangFormModal
          open={open}
          onOpenChange={onOpenChange}
          thangIso={c.thangIso}
          thangNhan={c.thangNhan}
          chot={c.chot}
          cauTruc={c.cauTruc}
          nguCanhChot={c.nguCanhChot}
          cuoiKySo={c.cuoiKySo}
        />
      );
    }
  }
}
