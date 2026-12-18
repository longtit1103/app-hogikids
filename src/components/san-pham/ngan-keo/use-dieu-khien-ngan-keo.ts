"use client";
/**
 * Bộ điều khiển của ngăn kéo sản phẩm: sản phẩm đang HIỆN (tách khỏi `?sp=` để không mất bản nháp khi URL đổi),
 * chi tiết, bản nháp ô nhập, hỏi "Bỏ thay đổi chưa lưu?" trước mọi lối rời đi (đóng, trước/sau, nút Lùi, tải lại trang),
 * và lượt lưu. Ngăn kéo KHÔNG import action: hàm `luu` do người dựng trang truyền vào.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { dauVaoLuuTuNhap, tomTatBanNhap, type MaNhap } from "@/components/san-pham/ngan-keo/ban-nhap-ngan-keo";
import { layLaiDoiTuChiTiet } from "@/components/san-pham/ngan-keo/lai-doi-tu-chi-tiet";
import { MA_NGUOI_KHAC_SUA, type KetQuaLuuNganKeo, type LuuNganKeo, type TaiChiTietNganKeo } from "@/components/san-pham/ngan-keo/kieu-ngan-keo-san-pham";
import { useBanNhapNganKeo } from "@/components/san-pham/ngan-keo/use-ban-nhap-ngan-keo";
import { useChiTietNganKeo } from "@/components/san-pham/ngan-keo/use-chi-tiet-ngan-keo";
import type { ActionResult } from "@/lib/actions/action-result";
import type { DatTrangThaiSanPham } from "@/components/san-pham/danh-sach/use-trang-thai-san-pham-url";

export type ThongBaoNganKeo = { loai: "ok" | "loi" | "xung-dot"; chu: string };
/** Việc làm khi người dùng chọn trong hộp hỏi lại. */
export type HoiBo = { bo: () => void; giu: () => void };

type Tuy = {
  sp: string | null;
  kenh: string;
  dat: DatTrangThaiSanPham;
  luu: LuuNganKeo;
  taiChiTiet: TaiChiTietNganKeo;
  onDaLuu?: () => void;
};

export function useDieuKhienNganKeo({ sp, kenh: kenhTrenUrl, dat, luu, taiChiTiet, onDaLuu }: Tuy) {
  const [hien, setHien] = useState<string | null>(sp);
  // Kênh đang HIỆN, tách khỏi kênh trên URL như `hien` tách khỏi `?sp=`: đổi kênh sẽ tải lại chi tiết và làm số gốc của các
  // ô đổi theo, nên khi đang sửa dở không được đổi ngầm.
  const [kenhHien, setKenhHien] = useState(kenhTrenUrl);
  const { nhap, datChu, xoa } = useBanNhapNganKeo();
  const { tt, taiLai } = useChiTietNganKeo(hien, kenhHien, taiChiTiet);
  const chiTiet = tt.tinh === "ok" ? tt.chiTiet : null;
  const [hoi, setHoi] = useState<HoiBo | null>(null);
  const [dangLuu, setDangLuu] = useState(false);
  const [thongBao, setThongBao] = useState<ThongBaoNganKeo | null>(null);

  const ma = useMemo<MaNhap[]>(
    () => (chiTiet ? chiTiet.ma.map((m) => ({ variantId: m.variantId, nguong: m.nguong, giaVon: "giaVon" in m ? m.giaVon : undefined })) : []),
    [chiTiet],
  );
  const tomTat = useMemo(() => tomTatBanNhap(ma, nhap), [ma, nhap]);
  const coDoi = tomTat.soDoi > 0 || tomTat.coLoi;
  const laiDoi = useMemo(
    () => (chiTiet && chiTiet.coQuyenGiaVon && Object.keys(tomTat.ghiDe).length > 0 ? layLaiDoiTuChiTiet(chiTiet, tomTat.ghiDe) : null),
    [chiTiet, tomTat.ghiDe],
  );

  // Đọc được "đang có thay đổi" trong bộ lắng nghe URL mà không gắn lại nó mỗi lần gõ.
  const coDoiRef = useRef(coDoi);
  useEffect(() => {
    coDoiRef.current = coDoi;
  });

  // `?sp=` đổi (nút Lùi/Tới, hoặc chính mình gọi `dat`): chưa sửa gì ⇒ theo URL; đang sửa dở ⇒ hỏi trước.
  // Chỉ chạy khi `sp` đổi: đưa `hien`/`dat` vào danh sách phụ thuộc sẽ hỏi lại ở mỗi lần vẽ.
  useEffect(() => {
    if (sp === hien) {
      setHoi(null);
      return;
    }
    if (!coDoiRef.current) {
      setHien(sp);
      xoa();
      setHoi(null);
      return;
    }
    setHoi({
      bo: () => {
        xoa();
        setHien(sp);
      },
      giu: () => {
        if (hien) dat({ sp: hien });
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sp]);

  // Kênh trên URL đổi (nút Lùi/Tới): chưa sửa gì ⇒ theo URL; đang sửa dở ⇒ hỏi trước. "Ở lại" trả URL về kênh đang hiện.
  useEffect(() => {
    if (kenhTrenUrl === kenhHien) return;
    if (!coDoiRef.current) {
      setKenhHien(kenhTrenUrl);
      return;
    }
    setHoi({
      bo: () => {
        xoa();
        setKenhHien(kenhTrenUrl);
      },
      giu: () => dat({ kenh: kenhHien }),
    });
    // Chỉ chạy khi kênh trên URL đổi (xem chú thích ở effect `sp`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kenhTrenUrl]);

  useEffect(() => setThongBao(null), [hien]);

  useEffect(() => {
    if (!coDoi) return;
    const chan = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", chan);
    return () => window.removeEventListener("beforeunload", chan);
  }, [coDoi]);

  /** Làm `viec` ngay nếu không có gì chưa lưu, nếu có thì hỏi trước. */
  const hoiRoiLam = useCallback(
    (viec: () => void) => {
      if (!coDoiRef.current) viec();
      else
        setHoi({
          bo: () => {
            xoa();
            viec();
          },
          giu: () => {},
        });
    },
    [xoa],
  );

  const luuNhap = useCallback(async () => {
    if (!chiTiet || dangLuu || tomTat.coLoi) return;
    const dauVao = dauVaoLuuTuNhap(chiTiet.id, ma, nhap);
    if (dauVao.dong.length === 0) return;
    setDangLuu(true);
    setThongBao(null);
    let kq: ActionResult<KetQuaLuuNganKeo>;
    try {
      kq = await luu(dauVao);
    } catch {
      kq = { ok: false, error: "Không lưu được lúc này. Hãy thử lại." };
    }
    setDangLuu(false);
    if (kq.ok) {
      xoa();
      taiLai();
      setThongBao({ loai: "ok", chu: `Đã lưu ${tomTat.soDoi} thay đổi.` });
      onDaLuu?.();
    } else if (kq.code === MA_NGUOI_KHAC_SUA) {
      setThongBao({ loai: "xung-dot", chu: "Một số ô đã được người khác sửa trong lúc bạn nhập. Bấm “Tải lại số mới” để xem số mới — những số bạn đã gõ vẫn được giữ nguyên." });
    } else {
      setThongBao({ loai: "loi", chu: kq.error });
    }
  }, [chiTiet, dangLuu, tomTat.coLoi, tomTat.soDoi, ma, nhap, luu, xoa, taiLai, onDaLuu]);

  const taiLaiSoMoi = useCallback(() => {
    setThongBao(null);
    taiLai();
  }, [taiLai]);

  return {
    hien,
    kenhHien,
    tt,
    chiTiet,
    nhap,
    datChu,
    tomTat,
    coDoi,
    laiDoi,
    hoi,
    setHoi,
    dangLuu,
    thongBao,
    luuNhap,
    taiLai,
    taiLaiSoMoi,
    boNhap: xoa,
    hoiRoiLam,
  };
}
