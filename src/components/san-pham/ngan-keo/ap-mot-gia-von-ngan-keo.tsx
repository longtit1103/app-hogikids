"use client";
/** "Áp một giá vốn cho mọi mã": điền NHÁP cùng một số vào mọi ô giá vốn của sản phẩm; ô trống bị từ chối. Không ghi gì. */
import { useEffect, useRef, useState } from "react";

import { docSoNhap, GIA_VON_TOI_DA } from "@/components/san-pham/ngan-keo/ban-nhap-ngan-keo";
import { formatSoDem } from "@/lib/format";

export function ApMotGiaVon({ khiAp }: { khiAp: (v: number) => void }) {
  const [chu, setChu] = useState("");
  const [loi, setLoi] = useState(false);
  const goc = useRef<HTMLDivElement>(null);
  /** Số lần đã áp thành công. Đổi giá trị này là tín hiệu cuộn SAU KHI giao diện đã vẽ lại với thanh "N thay đổi chưa lưu". */
  const [luotAp, setLuotAp] = useState(0);
  // Áp xong, thanh dính đáy hiện ra và thu hẹp vùng cuộn của ngăn kéo: dòng này (ô áp giá + nút Áp) đang nằm sát đáy ở màn
  // hẹp có thể tụt xuống dưới mép vùng cuộn, bị thanh che mất. Cuộn TỐI THIỂU để nó hiện trọn (đã thấy thì không cuộn).
  // Làm ở đây chứ không dựa vào tiêu điểm: Safari không đặt tiêu điểm vào nút khi bấm chuột.
  useEffect(() => {
    if (luotAp > 0) goc.current?.scrollIntoView?.({ block: "nearest" });
  }, [luotAp]);
  const ap = () => {
    const d = docSoNhap(chu, GIA_VON_TOI_DA);
    if (d.loai !== "so") {
      setLoi(true);
      return;
    }
    setLoi(false);
    khiAp(d.v);
    setChu("");
    setLuotAp((n) => n + 1);
  };
  return (
    <div ref={goc} className="mb-2.5 flex flex-wrap items-center gap-2 text-[13px]">
      <label htmlFor="ap-mot-gia-von" className="font-semibold">
        Áp một giá vốn cho mọi mã
      </label>
      <input
        id="ap-mot-gia-von"
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="Giá vốn"
        value={chu}
        aria-invalid={loi || undefined}
        onChange={(e) => {
          setChu(e.target.value);
          setLoi(false);
        }}
        onBlur={() => {
          const d = docSoNhap(chu, GIA_VON_TOI_DA);
          if (d.loai === "so") setChu(formatSoDem(d.v));
        }}
        className="min-h-[38px] w-[130px] rounded-lg border border-[#d4d4d4] bg-white px-2 text-right max-md:min-h-11"
      />
      <button type="button" onClick={ap} className="min-h-9 rounded-lg border border-[#d4d4d4] bg-white px-3 text-[13px] font-medium max-md:min-h-11">
        Áp
      </button>
      {loi ? <span role="alert" className="text-xs text-tq-xau-chu">Nhập một số nguyên không âm để áp cho mọi mã</span> : null}
    </div>
  );
}
