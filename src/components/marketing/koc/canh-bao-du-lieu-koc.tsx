/** Dải cảnh báo khi chưa có dữ liệu KOC hoặc đồng bộ đang hỏng. Chữ ai cũng thấy, link tới Cài đặt theo quyền. */
import { LinkNeuDuocVao } from "@/components/dashboard/link-neu-duoc-vao";
import { LIEN_KET } from "@/components/marketing/koc/dinh-dang-koc";
import type { KhoangPhuKoc } from "@/lib/marketing/koc/kieu-du-lieu-koc";
import { cn } from "@/lib/utils";

export function CanhBaoDuLieuKoc({ khoangPhu, hrefDuocPhep }: { khoangPhu: KhoangPhuKoc; hrefDuocPhep: readonly string[] }) {
  if (!khoangPhu.dongBoHong && khoangPhu.den !== null) return null;
  return (
    <p role="alert" className="m-0 rounded-lg bg-tq-xau-nen px-3 py-2.5 text-[13px] leading-snug text-tq-xau-chu">
      <b>{khoangPhu.den === null ? "Chưa có dữ liệu KOC." : "Đồng bộ dữ liệu KOC đang hỏng."}</b> Số theo KOC có thể thiếu. Kiểm tra ở Cài đặt, mục:
      <LinkNeuDuocVao
        href="/cai-dat"
        hrefDuocPhep={hrefDuocPhep}
        className={cn(LIEN_KET, "flex min-h-11 w-fit items-center font-semibold text-tq-xau-chu md:min-h-0")}
        classNameTinh="block font-semibold"
      >
        Kết nối &amp; Đồng bộ
      </LinkNeuDuocVao>
    </p>
  );
}
