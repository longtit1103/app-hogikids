/**
 * Tab "Tiền & quỹ": một trang cuộn có thanh mục con neo — Quỹ · Lịch tiền · Sổ quỹ · Dự kiến tháng · Tiền sàn.
 * Mỗi mục chỉ hiện khi người xem có quyền khối đó (`du.quy` null ⇒ không quyền Sổ quỹ; `du.dongTien` null ⇒
 * không quyền Dòng tiền). Thuần ghép khối, KHÔNG tính tiền: mọi số do loader + lib quỹ/dòng tiền trả sẵn.
 */
import { Suspense } from "react";

import { ThanhMucCon } from "@/components/tai-chinh/thanh-muc-con";
import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import type { DuLieuTienQuy, LichTien60Ngay } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";

import { KhoiDuKienThang } from "./khoi-du-kien-thang";
import { KhoiLichTienCho, KhungChoLichTien } from "./khoi-lich-tien-cho";
import { KhoiQuy } from "./khoi-quy";
import { KhoiTienSan } from "./khoi-tien-san";
import { SoQuyGop, type FormSuaDongTien } from "./so-quy-gop";

export type TabTienQuyProps = {
  du: DuLieuTienQuy;
  /** Hôm nay theo giờ VN (server tạo một lần, truyền xuống để mọi khối cùng một mốc). */
  homNay: Date;
  /** Dữ liệu modal sửa dòng ghi tay; null ⇒ không ai sửa được dòng nào. */
  formSua: FormSuaDongTien | null;
  /**
   * Đã bật nợ phải trả VÀ ads TikTok đang gắn thẻ — đổi câu "Quảng cáo TikTok trả bằng gì" (trả thẻ thì không cộng
   * lại vào quỹ). BẮT BUỘC: trang tính (`noi-dung-tab-tai-chinh.tsx`); mặc định false là in sai câu sau mốc bật.
   */
  adsTiktokQuaThe: boolean;
};

/**
 * Một mục của tab. `anTieuDe`: khối con đã tự có tiêu đề trong thẻ (Quỹ, Lịch tiền, Dự kiến) — tiêu đề mục chỉ
 * còn cho trình đọc màn hình, khỏi in hai lần như bản mẫu.
 */
function Muc({ id, tieuDe, anTieuDe = false, children }: { id: string; tieuDe: string; anTieuDe?: boolean; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-28" aria-label={tieuDe}>
      <h2 className={anTieuDe ? "sr-only" : "mb-2 text-[17px] font-semibold text-tq-chu-dam"}>{tieuDe}</h2>
      {children}
    </section>
  );
}

export function TabTienQuy({ du, homNay, formSua, adsTiktokQuaThe }: TabTienQuyProps) {
  const { quy, ghiTay, chot, dongTien, quyen, laThangHienTai } = du;
  // Lịch 60 ngày luôn nói về hôm nay trở đi — hiện ở mọi kỳ đang xem (spec §1), không chỉ tháng hiện tại.
  const lichGoc = quy !== null ? quy.lich : null;
  const hienLich = lichGoc !== null;
  const hienSoQuy = quy !== null || ghiTay !== null;

  const muc = [
    quy !== null && { id: "quy", nhan: "Quỹ" },
    hienLich && { id: "lich-tien", nhan: "Lịch tiền" },
    hienSoQuy && { id: "so-quy", nhan: "Sổ quỹ" },
    dongTien !== null && { id: "du-kien", nhan: "Dự kiến tháng" },
    dongTien !== null && { id: "tien-san", nhan: "Tiền sàn" },
  ].filter((m): m is { id: string; nhan: string } => m !== false);

  // Tiền gửi bắt buộc theo hợp đồng vay = tổng đang gửi trong đối chiếu − phần sổ tiết kiệm sinh lãi.
  const tienGuiBatBuoc =
    chot !== null && quy !== null ? Math.max(0, chot.doiChieu.cauTruc.tienDangGui - quy.tongDangGui.tong) : null;

  // Promise phải KHÔNG BAO GIỜ reject: lỗi dự báo thành hộp lỗi trong khối, tab vẫn trả 200.
  const lichAnToan = lichGoc !== null ? lichGoc.catch((): LichTien60Ngay => ({ trangThai: "LOI" })) : null;

  const so = quy?.so ?? null;
  const dongSoQuy = so === null ? null : so.trangThai === "CO_SO" ? so.dong : [];
  const thongBao =
    so === null
      ? null
      : so.trangThai === "CHUA_MO_SO"
        ? "Chưa mở sổ quỹ. Ghi dòng tiền đầu tiên (góp vốn hoặc khoản vay) — sổ quỹ sẽ tính từ ngày đó."
        : so.trangThai === "TRUOC_MO_SO"
          ? `Tháng này trước ngày mở sổ (${formatNgayVn(so.d0, "dd/MM/yyyy")}) — chưa có sổ.`
          : null;

  return (
    <div className="flex flex-col gap-6" data-testid="tab-tien-quy">
      <ThanhMucCon muc={muc} />

      {quy !== null && (
        <Muc id="quy" tieuDe="Quỹ" anTieuDe>
          <KhoiQuy
            quy={quy}
            chot={chot}
            viTiktok={dongTien?.viTiktok ?? null}
            laThangHienTai={laThangHienTai}
            quyen={{ suaDongTien: quyen.suaDongTien }}
            adsTiktokQuaThe={adsTiktokQuaThe}
            tienGuiBatBuoc={tienGuiBatBuoc}
          />
        </Muc>
      )}

      {lichAnToan !== null && (
        <Muc id="lich-tien" tieuDe="Lịch tiền 60 ngày tới" anTieuDe>
          <Suspense fallback={<KhungChoLichTien />}>
            <KhoiLichTienCho lich={lichAnToan} homNay={homNay} choPhepSuaNguong={quyen.suaSoQuy} />
          </Suspense>
        </Muc>
      )}

      {hienSoQuy && (
        <Muc id="so-quy" tieuDe="Sổ quỹ">
          <SoQuyGop
            dong={dongSoQuy}
            ghiTay={ghiTay ?? []}
            homNay={formatNgayVn(homNay, "yyyy-MM-dd")}
            dauKy={so?.trangThai === "CO_SO" ? { nhan: formatNgayVn(so.tu, "dd/MM"), so: so.dauKy } : null}
            lechDoiChieu={so?.trangThai === "CO_SO" ? so.lechDoiChieu : null}
            thongBao={thongBao}
            quyen={{
              suaDongTien: quyen.suaDongTien,
              suaSoQuy: quyen.suaSoQuy,
              laChuShop: quyen.laChuShop,
              xuatDuLieu: quyen.xuatDuLieu,
            }}
            formSua={formSua}
            kyXuat={so?.trangThai === "CO_SO" && quyen.xemSoQuy ? formatNgayVn(so.den, "yyyy-MM") : null}
          />
        </Muc>
      )}

      {dongTien !== null && (
        <>
          <Muc id="du-kien" tieuDe="Dự kiến tháng" anTieuDe>
            <KhoiDuKienThang flow={dongTien.cashFlow} coNhapHang={dongTien.coNhapHang} laThangHienTai={laThangHienTai} />
          </Muc>
          <Muc id="tien-san" tieuDe="Tiền sàn">
            <KhoiTienSan
              dongTien={dongTien}
              choPhepSua={quyen.suaDongTien}
              shopeeViToiNgay={quy?.soQuy.canhBao.shopeeViToiNgay ?? null}
            />
          </Muc>
        </>
      )}
    </div>
  );
}
