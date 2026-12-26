"use client";

/**
 * Khối "Nhà cung cấp" của tab Vay & nợ: tổng còn nợ + "Trả tiền" → phiếu mới chờ ghi nợ → đang nợ ai → xem theo phiếu.
 * Tổng = `tongConNoPhieu` (cùng số với ô "Nợ cần trả") = các dòng "Đang nợ ai" + nợ cũ chưa rõ − phần chia thừa.
 *
 * Nút ghi theo cổng thật của action: quyền sửa Sổ quỹ và đã bật theo dõi nợ. Chưa bật ⇒ chỉ xem.
 */
import { useState } from "react";

import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { Button } from "@/components/ui/button";
import { formatVnd } from "@/lib/format";
import type { PhieuConNo } from "@/lib/no-phai-tra/phieu-nhap-no-queries";
import { coNoDeTra, tongConNoPhieu } from "@/lib/no-phai-tra/tach-no/chia-no-theo-noi";
import type { DuLieuNhaCungCap, DuLieuTraTien, PhieuMoiChoGhiNo } from "@/lib/no-phai-tra/tach-no/kieu-nha-cung-cap";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

import { DangNoAi } from "./nha-cung-cap/dang-no-ai";
import { GhiNoPhieuModal } from "./nha-cung-cap/ghi-no-phieu-modal";
import { NUT_CHINH, SO_LON, THE } from "./nha-cung-cap/lop-ncc";
import { NhacChiaThua } from "./nha-cung-cap/nhac-chia-thua";
import { NhapNoCuModal } from "./nha-cung-cap/nhap-no-cu-modal";
import { PhieuMoiChoGhiNoList } from "./nha-cung-cap/phieu-moi-cho-ghi-no";
import { SuaNhaCungCapModal } from "./nha-cung-cap/sua-nha-cung-cap-modal";
import { SuaPhanChiaModal } from "./nha-cung-cap/sua-phan-chia-modal";
import { TraTienNccModal } from "./nha-cung-cap/tra-tien-ncc-modal";
import { XemTheoPhieuNhap } from "./nha-cung-cap/xem-theo-phieu-nhap";

type HopThoai =
  | { kieu: "ghi-no"; phieu: PhieuMoiChoGhiNo }
  | { kieu: "tra"; noiId?: string }
  | { kieu: "no-cu" }
  | { kieu: "chia"; phieu: PhieuConNo }
  | { kieu: "ten"; noiId: string };

export function KhoiNhaCungCap({
  phieu,
  vanTay,
  mocM,
  nhaCungCap,
  quyen,
  daBat,
  homNay,
}: {
  phieu: PhieuConNo[];
  vanTay: string;
  mocM: string | null;
  nhaCungCap: DuLieuNhaCungCap;
  quyen: Pick<QuyenTaiChinh, "suaSoQuy">;
  daBat: boolean;
  homNay: Date;
}) {
  const { noi, phieuMoi, lanTra } = nhaCungCap;
  const coGhi = quyen.suaSoQuy && daBat && mocM !== null;
  const tongConNo = tongConNoPhieu(phieu);

  // Giữ hộp thoại vừa đóng để chạy hết hiệu ứng và trả con trỏ về nút đã bấm; mỗi lần mở dựng form mới (`lan`). `chup` = dữ
  // liệu LÚC MỞ: trang tải lại giữa chừng mà hộp nhận vân tay mới với số cũ thì server không phát hiện được danh sách đã đổi.
  const [hop, setHop] = useState<{ h: HopThoai; lan: number; chup: DuLieuTraTien } | null>(null);
  const [mo, setMo] = useState(false);
  const moHop = (h: HopThoai) => {
    if (mocM === null) return;
    const chup = { noi, phieu, vanTay, mocM };
    setHop((cu) => ({ h, lan: (cu?.lan ?? 0) + 1, chup }));
    setMo(true);
  };

  function hopThoai() {
    if (hop === null) return null;
    const { noi, phieu, vanTay } = hop.chup;
    // `key` phải truyền thẳng vào JSX (React cấm rải qua object).
    const k = hop.lan;
    const chung = { open: mo, onOpenChange: setMo };
    const h = hop.h;
    switch (h.kieu) {
      case "ghi-no":
        return <GhiNoPhieuModal key={k} {...chung} phieu={h.phieu} noi={noi} />;
      case "tra":
        return <TraTienNccModal key={k} {...chung} du={hop.chup} noiSan={h.noiId} />;
      case "no-cu":
        return <NhapNoCuModal key={k} {...chung} phieu={phieu} noi={noi} vanTay={vanTay} />;
      case "chia":
        return <SuaPhanChiaModal key={k} {...chung} phieu={h.phieu} noi={noi} vanTay={vanTay} />;
      case "ten": {
        const n = noi.find((x) => x.id === h.noiId);
        return n ? <SuaNhaCungCapModal key={k} {...chung} noi={n} tatCa={noi} /> : null;
      }
    }
  }

  return (
    <div className="flex flex-col gap-5" data-testid="khoi-nha-cung-cap">
      <div className={`${THE} flex flex-wrap items-center justify-between gap-x-4 gap-y-3 p-4`}>
        <div>
          <span className="text-[13px] text-tq-chu-phu">
            Còn nợ nhà cung cấp
            <DauHoiThuatNgu khoa="no-ncc" nhan="Nợ nhà cung cấp" />
          </span>
          <strong className={`${SO_LON} text-[28px] leading-tight`} data-testid="ncc-tong-no">
            {formatVnd(tongConNo)}
          </strong>
        </div>
        {coGhi && (
          <Button
            type="button"
            className={`${NUT_CHINH} w-full min-[481px]:w-auto`}
            disabled={!coNoDeTra(phieu)}
            onClick={() => moHop({ kieu: "tra" })}
          >
            Trả tiền
          </Button>
        )}
      </div>

      <NhacChiaThua phieu={phieu} onSuaChia={coGhi ? (p) => moHop({ kieu: "chia", phieu: p }) : undefined} />

      <PhieuMoiChoGhiNoList phieu={phieuMoi} onGhiNo={coGhi ? (p) => moHop({ kieu: "ghi-no", phieu: p }) : undefined} />

      {mocM !== null && (
        <DangNoAi
          phieu={phieu}
          noi={noi}
          lanTra={lanTra}
          onTra={coGhi ? (noiId) => moHop({ kieu: "tra", noiId }) : undefined}
          onSuaTen={coGhi ? (noiId) => moHop({ kieu: "ten", noiId }) : undefined}
          onNhapNoCu={coGhi ? () => moHop({ kieu: "no-cu" }) : undefined}
        />
      )}

      {/* Chưa bật theo dõi nợ thì đây là chỗ duy nhất có số liệu — mở sẵn. */}
      <XemTheoPhieuNhap
        phieu={phieu}
        noi={noi}
        homNay={homNay}
        moSan={mocM === null}
        coSuaSoQuy={quyen.suaSoQuy}
        onSuaChia={coGhi ? (p) => moHop({ kieu: "chia", phieu: p }) : undefined}
      />

      {hopThoai()}
    </div>
  );
}
