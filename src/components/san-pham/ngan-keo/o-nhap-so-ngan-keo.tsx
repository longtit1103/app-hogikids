"use client";
/**
 * Một ô nhập số của ngăn kéo (giá vốn / ngưỡng, cả màn Điền nhanh). Chữ đang gõ do cha giữ (`chu`); ô chỉ lo:
 *  - khi NHẬN tiêu điểm: hiện số THÔ (không dấu chấm nghìn) và CHỌN HẾT, nên gõ là thay hẳn số cũ — nếu giữ nguyên
 *    "76.000" và con trỏ ở cuối thì "5000" gõ vào thành "76.0005000" = một giá vốn sai mà vẫn trông hợp lệ;
 *  - khi RỜI ô: định dạng lại có dấu chấm nghìn (gõ dở không bị nhảy số);
 *  - `Esc` huỷ riêng ô này, và đánh dấu để cha chuyển tiêu điểm theo `Enter`.
 * Chữ nào không phải "số đúng dạng định dạng" (đang gõ dở, dán chuỗi lạ) được hiện NGUYÊN VĂN, không tự sửa.
 */
import { Children, Fragment, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { docSoNhap } from "@/components/san-pham/ngan-keo/ban-nhap-ngan-keo";
import { formatSoDem } from "@/lib/format";
import { cn } from "@/lib/utils";

export type KieuO = "thuong" | "chua-co" | "sua" | "loi";
const VIEN: Record<KieuO, string> = {
  thuong: "border-[#d4d4d4]",
  "chua-co": "border-[#c64545] bg-[#fff6f5]",
  sua: "border-[#2c6ecb] shadow-[0_0_0_1px_#2c6ecb]",
  loi: "border-[#c64545] shadow-[0_0_0_1px_#c64545]",
};

/**
 * Có nội dung thật để hiện không? `null`/`false`/chuỗi rỗng không tính; fragment được mở ra xét từng con (một fragment
 * mà mọi con đều rỗng KHÔNG phải là có chữ); phần tử khác (span, nút…) tính là có.
 */
export function coNoiDung(node: ReactNode): boolean {
  return Children.toArray(node).some((c) => {
    if (typeof c === "string") return c.trim() !== "";
    if (isValidElement<{ children?: ReactNode }>(c) && c.type === Fragment) return coNoiDung(c.props.children);
    return true;
  });
}

type Props = {
  nhan: string;
  /** Chữ hiển thị trong ô (đã gồm trường hợp chưa sửa = số đang có, định dạng). */
  chu: string;
  /** `undefined` = ô chưa sửa ⇒ `Esc` không có gì để huỷ. */
  daSua: boolean;
  kieu: KieuO;
  toiDa: number;
  placeholder: string;
  khiDoi: (chu: string) => void;
  khiHuy: () => void;
  /** Chữ nhỏ dưới ô. */
  duoi?: React.ReactNode;
  className?: string;
};

export function OnhapSoNganKeo({ nhan, chu, daSua, kieu, toiDa, placeholder, khiDoi, khiHuy, duoi, className }: Props) {
  const idMoTa = useId();
  const oRef = useRef<HTMLInputElement>(null);
  const [dangNhap, datDangNhap] = useState(false);
  /** Vừa nhận tiêu điểm bằng chuột: `mouseup` kế tiếp sẽ đặt con trỏ và bỏ vùng chọn — chặn một lần. */
  const vuaNhanTieuDiem = useRef(false);
  const doc = docSoNhap(chu, toiDa);
  // Đang nhập + chữ là ĐÚNG dạng định dạng của một số (vd "76.000") ⇒ hiện số thô "76000". Chữ khác giữ nguyên.
  const hien = dangNhap && doc.loai === "so" && chu === formatSoDem(doc.v) ? String(doc.v) : chu;
  // Sau khi số thô đã vẽ ra ô, chọn hết (đặt vùng chọn TRƯỚC khi đổi giá trị sẽ bị trình duyệt xoá).
  useLayoutEffect(() => {
    if (dangNhap) oRef.current?.select();
  }, [dangNhap]);
  // Câu báo lỗi / gợi ý dưới ô xuất hiện cùng lúc thanh "N thay đổi chưa lưu" hiện ra và thu hẹp vùng cuộn của ngăn
  // kéo ⇒ ô đang gõ có thể còn nhìn thấy nhưng dòng chữ dưới nó đã tụt ra ngoài mép. Cuộn tối thiểu để dòng đó hiện
  // trọn trong vùng cuộn (không cuộn nếu đã thấy). Chạy khi dòng chữ xuất hiện, đổi loại (lỗi ⇄ gợi ý) hoặc ô vừa bị
  // sửa — không chạy mỗi lần gõ. Ba điều kiện cùng đúng mới cuộn:
  //  - `daSua`: ô chưa đụng tới có thể mang chữ tĩnh ("Mặc định 5", "Pancake: x") ngay lúc ngăn kéo mở — cuộn theo chúng
  //    sẽ kéo thân ngăn kéo xuống tận ô cuối, giấu tên sản phẩm, thẻ số và biểu đồ ở đầu;
  //  - `coChuThat`: `duoi` thường là một fragment nên luôn "có" dù mọi dòng bên trong đều rỗng — chỉ tính khi có chữ thật;
  //  - ô ĐANG GIỮ TIÊU ĐIỂM: người dùng đang gõ ở đây thì mới cần giữ chữ dưới ô trong tầm mắt. Thao tác điền hàng loạt
  //    ("Áp một giá vốn cho mọi mã", "Dùng số Pancake cho N mã") làm nhiều ô bị sửa cùng lúc mà tiêu điểm nằm ở nút bấm;
  //    nếu ô nào cũng cuộn thì ô cuối thắng và kéo cả ngăn kéo xuống, nút vừa bấm trôi khỏi màn hình.
  const coChuThat = coNoiDung(duoi);
  useEffect(() => {
    if (daSua && coChuThat && document.activeElement === oRef.current) document.getElementById(idMoTa)?.scrollIntoView?.({ block: "nearest" });
  }, [daSua, coChuThat, kieu, idMoTa]);
  return (
    <div className={cn("min-w-0", className)}>
      <input
        ref={oRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        data-o-nhap
        data-da-sua={daSua ? "1" : undefined}
        aria-label={nhan}
        aria-invalid={kieu === "loi" ? true : undefined}
        aria-describedby={coChuThat ? idMoTa : undefined}
        placeholder={placeholder}
        value={hien}
        onChange={(e) => khiDoi(e.target.value)}
        onFocus={(e) => {
          vuaNhanTieuDiem.current = true;
          datDangNhap(true);
          e.currentTarget.select();
        }}
        onMouseUp={(e) => {
          if (!vuaNhanTieuDiem.current) return;
          vuaNhanTieuDiem.current = false;
          e.preventDefault();
        }}
        onBlur={() => {
          vuaNhanTieuDiem.current = false;
          datDangNhap(false);
          const d = docSoNhap(chu, toiDa);
          if (d.loai === "so" && chu !== formatSoDem(d.v)) khiDoi(formatSoDem(d.v));
        }}
        onKeyDown={(e) => {
          vuaNhanTieuDiem.current = false;
          if (e.key === "Escape" && daSua) {
            e.preventDefault();
            e.stopPropagation();
            khiHuy();
          }
        }}
        className={cn("min-h-[38px] w-full rounded-lg border bg-white px-2 text-right text-[13px] max-md:min-h-11", VIEN[kieu])}
      />
      {coChuThat ? (
        <div id={idMoTa} className="mt-0.5 flex flex-col items-end gap-0.5 text-[11.5px]">
          {duoi}
        </div>
      ) : null}
    </div>
  );
}
