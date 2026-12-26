"use client";

/**
 * Provider của "+ Ghi": nhận `DuLieuGhiNhanh` (Promise do server stream), giữ form đang mở và đặt hai ngữ
 * cảnh — `NguCanhGhiNhanh` (khối nào cũng `moForm`/`duocMo` được, xem `ghi-nhanh-ngu-canh.tsx`) và
 * `NguCanhMenuGhiNhanh` (trạng thái dữ liệu + hàm chọn mục, chỉ nút "+ Ghi" dùng).
 *
 * KHÔNG chặn trang: Promise được đọc bằng `.then` trong effect (không `use()`), nên thẻ số của tab hiện ngay;
 * nút "+ Ghi" ở trạng thái chờ tới khi dữ liệu về. Promise ném ⇒ `loi`: nút ẩn (không có gì để ghi), các khối
 * khác vẫn chạy.
 *
 * Provider không import action: form nào cũng tự gọi action của nó (xem `hien-form-ghi-nhanh.tsx`).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { NguCanhGhiNhanh, type GiaTriGhiNhanh, type YeuCauMoForm } from "@/components/tai-chinh/ghi-nhanh-ngu-canh";
import type { DuLieuGhiNhanh } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import { theHanTraSomNhat } from "@/lib/tai-chinh/dong-phu-ghi-nhanh";
import type { MucGhiNhanh } from "@/lib/tai-chinh/quyen-tai-chinh";

import { HienFormGhiNhanh } from "./hien-form-ghi-nhanh";

export type TrangThaiGhiNhanh =
  | { kieu: "khong-co" }
  | { kieu: "cho" }
  | { kieu: "loi" }
  | { kieu: "san"; du: DuLieuGhiNhanh };

export type GiaTriMenuGhiNhanh = {
  trangThai: TrangThaiGhiNhanh;
  /** Chọn một mục của menu ⇒ mở form tương ứng (đã kèm điền sẵn). */
  chonMuc(m: MucGhiNhanh): void;
};

export const NguCanhMenuGhiNhanh = createContext<GiaTriMenuGhiNhanh>({
  trangThai: { kieu: "khong-co" },
  chonMuc: () => {},
});

export function useMenuGhiNhanh(): GiaTriMenuGhiNhanh {
  return useContext(NguCanhMenuGhiNhanh);
}

/** Mục của menu ứng với một yêu cầu mở form (để kiểm cổng `duocMo`). */
function mucCuaYeuCau(y: YeuCauMoForm): MucGhiNhanh {
  switch (y.loai) {
    case "chi-phi":
      return "chi-phi";
    case "tien":
      return y.kind === "CARD_PAY" ? "tra-the" : y.chieu === "VAO" ? "tien-vao" : "tien-ra";
    case "tra-tien-hang":
      return "tra-tien-hang";
    case "chot-so-du":
      return "chot-so-du";
  }
}

/** Mục nào của menu cho phép mở loại form nào (`duocMo(loai)`). */
const MUC_THEO_LOAI: Record<YeuCauMoForm["loai"], readonly MucGhiNhanh[]> = {
  "chi-phi": ["chi-phi"],
  tien: ["tien-vao", "tien-ra", "tra-the"],
  "tra-tien-hang": ["tra-tien-hang"],
  "chot-so-du": ["chot-so-du"],
};

/** Yêu cầu mở form ứng với một mục của menu. "Trả thẻ" điền sẵn thẻ có hạn trả sớm nhất. */
function yeuCauCuaMuc(m: MucGhiNhanh, du: DuLieuGhiNhanh): YeuCauMoForm {
  switch (m) {
    case "chi-phi":
      return { loai: "chi-phi" };
    case "tien-vao":
      return { loai: "tien", chieu: "VAO" };
    case "tien-ra":
      return { loai: "tien", chieu: "RA" };
    case "tra-the":
      return { loai: "tien", chieu: "RA", kind: "CARD_PAY", cardId: theHanTraSomNhat(du) };
    case "tra-tien-hang":
      return { loai: "tra-tien-hang" };
    case "chot-so-du":
      return { loai: "chot-so-du" };
  }
}

export function GhiNhanhProvider({ du, children }: { du: Promise<DuLieuGhiNhanh>; children: React.ReactNode }) {
  const [trangThai, setTrangThai] = useState<TrangThaiGhiNhanh>({ kieu: "cho" });
  // Yêu cầu CUỐI được mở: giữ lại sau khi đóng để hộp thoại chạy xong hiệu ứng đóng; đổi sang loại khác thì
  // form cũ gỡ ra, form mới dựng.
  const [yeuCau, setYeuCau] = useState<YeuCauMoForm | null>(null);
  const [dangMo, setDangMo] = useState(false);

  useEffect(() => {
    let huy = false;
    setTrangThai((t) => (t.kieu === "cho" ? t : { kieu: "cho" }));
    Promise.resolve(du).then(
      (d) => {
        if (!huy) setTrangThai({ kieu: "san", du: d });
      },
      () => {
        if (!huy) setTrangThai({ kieu: "loi" });
      },
    );
    return () => {
      huy = true;
    };
  }, [du]);

  const duLieu = trangThai.kieu === "san" ? trangThai.du : null;

  const moForm = useCallback(
    (y: YeuCauMoForm) => {
      if (duLieu === null || !duLieu.muc.includes(mucCuaYeuCau(y))) return;
      setYeuCau(y);
      setDangMo(true);
    },
    [duLieu],
  );

  const ngucCanh = useMemo<GiaTriGhiNhanh>(
    () => ({
      moForm,
      duocMo: (loai) => duLieu !== null && duLieu.muc.some((m) => MUC_THEO_LOAI[loai].includes(m)),
    }),
    [moForm, duLieu],
  );

  const ngucCanhMenu = useMemo<GiaTriMenuGhiNhanh>(
    () => ({
      trangThai,
      chonMuc: (m) => {
        if (duLieu !== null) moForm(yeuCauCuaMuc(m, duLieu));
      },
    }),
    [trangThai, duLieu, moForm],
  );

  // F2 → F3 chỉ khi F3 mở được (cùng cổng: quyền Sổ quỹ sửa + đã bật + còn phiếu nợ); không thì F2 giữ trường
  // chọn phiếu đơn như cũ.
  const chuyenTraTienHang =
    duLieu !== null && duLieu.muc.includes("tra-tien-hang") ? () => moForm({ loai: "tra-tien-hang" }) : undefined;

  return (
    <NguCanhGhiNhanh.Provider value={ngucCanh}>
      <NguCanhMenuGhiNhanh.Provider value={ngucCanhMenu}>
        {children}
        {duLieu !== null && yeuCau !== null ? (
          <HienFormGhiNhanh
            du={duLieu}
            yeuCau={yeuCau}
            open={dangMo}
            onOpenChange={setDangMo}
            onChuyenTraTienHang={chuyenTraTienHang}
          />
        ) : null}
      </NguCanhMenuGhiNhanh.Provider>
    </NguCanhGhiNhanh.Provider>
  );
}
