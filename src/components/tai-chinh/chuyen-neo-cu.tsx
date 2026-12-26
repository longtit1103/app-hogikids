"use client";

/**
 * Đỡ link CŨ có neo (spec §1): trước 15/12 khối Khoản vay / Thẻ tín dụng / Nợ phiếu nhập / Ví quảng cáo / Tiết kiệm
 * nằm trong tab Dòng tiền; bảng ghi tay có neo `#ghi-tay`. Neo (`#…`) không tới server nên chỉ xử lý được ở client:
 * - neo khối Vay & nợ mà tab đang mở khác `vay-no` ⇒ `router.replace("?tab=vay-no#neo")` — CHỈ khi người xem được
 *   xem tab Vay & nợ (không thì ở yên, không đẩy sang trang từ chối);
 * - `#ghi-tay` ⇒ `?tab=tien#so-quy` (Sổ quỹ gộp thay bảng ghi tay) khi được xem tab Tiền & quỹ;
 * - còn lại: cuộn tới neo trên URL, vắng thì tới `neoMacDinh` (bí danh `?tab=so-quy` ⇒ `#so-quy`), và giữ nó trong
 *   khung nhìn trong lúc các khối phía trên còn stream về (`cuon-va-giu-neo.ts`).
 * Không dựng gì ra màn.
 */
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

import { thamSoDauTienTuUrl } from "@/lib/chuan-hoa-search-params";
import { hrefTaiChinh, type TabTaiChinh } from "@/lib/tai-chinh/tham-so-tai-chinh";

import { cuonVaGiuNeo } from "./cuon-va-giu-neo";

const NEO_VAY_NO: ReadonlySet<string> = new Set(["khoan-vay", "tiet-kiem", "the-tin-dung", "no-phieu-nhap", "vi-ads"]);

export function ChuyenNeoCu({
  tab,
  neoMacDinh,
  tabDuocXem,
}: {
  tab: TabTaiChinh;
  neoMacDinh: string | null;
  tabDuocXem: readonly TabTaiChinh[];
}): null {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Khoá CHUỖI thay cho mảng: server trả lại trang (sau mỗi lần ghi/sửa) là một mảng MỚI cùng nội dung — để mảng
  // trong deps thì effect chạy lại và kéo trang về neo trên URL giữa lúc chủ shop đang làm việc chỗ khác.
  const khoaTabDuocXem = tabDuocXem.join(",");
  // Cùng lý do: so tham số URL theo CHUỖI, không theo object.
  const chuoiThamSo = searchParams.toString();

  useEffect(() => {
    const duocXem = new Set(khoaTabDuocXem.split(","));
    const neo = decodeURIComponent(window.location.hash.slice(1));
    const sp = thamSoDauTienTuUrl(new URLSearchParams(chuoiThamSo));
    if (NEO_VAY_NO.has(neo) && tab !== "vay-no") {
      if (duocXem.has("vay-no")) router.replace(hrefTaiChinh(sp, { tab: "vay-no", neo }));
      return;
    }
    if (neo === "ghi-tay") {
      if (duocXem.has("tien")) router.replace(hrefTaiChinh(sp, { tab: "tien", neo: "so-quy" }));
      return;
    }
    const dich = neo || neoMacDinh;
    if (!dich) return;
    return cuonVaGiuNeo(dich);
  }, [tab, neoMacDinh, khoaTabDuocXem, router, chuoiThamSo]);

  return null;
}
