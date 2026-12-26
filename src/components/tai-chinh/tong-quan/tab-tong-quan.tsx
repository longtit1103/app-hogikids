/**
 * Tab Tổng quan của `/tai-chinh` (spec §3, §7): bốn thẻ số hai nhóm — "Lãi/Lỗ · theo đơn bán" (lợi nhuận ròng) và
 * "Tiền thật · theo sổ quỹ" (quỹ hôm nay, nợ cần trả, sau khi trả hết nợ) — rồi "Việc cần làm" và "Tiền 60 ngày
 * tới". Khối nào người xem không có quyền thì dữ liệu là `null` ⇒ không dựng thẻ (loader đã không truy vấn).
 *
 * Server component: `viec`, `lich`, `chuoi6` là Promise đọc bằng `use` trong `<Suspense>` riêng có khung chờ — thẻ
 * số hiện ngay, phần nặng stream sau. Nội dung ô "Tiền 60 ngày tới" do `khoiTien60Ngay` dựng (tab Tiền & quỹ dùng
 * chung); lịch lỗi ⇒ hộp lỗi, KHÔNG ném (tab vẫn trả 200).
 */
import { Suspense, use } from "react";

import { DauHoiThuatNgu } from "@/components/tai-chinh/dau-hoi-thuat-ngu";
import { NhanMoi } from "@/components/tai-chinh/nhan-moi";
import {
  HopChuaMoSoQuy,
  HopLoiLichTien,
} from "@/components/tai-chinh/tong-quan/hop-loi-lich-tien";
import { TheLaiLoTongQuan } from "@/components/tai-chinh/tong-quan/the-lai-lo-tong-quan";
import {
  NhanNhomTrenLuoi,
  TheNoTongQuan,
  TheQuyTongQuan,
  TheSauTraNoTongQuan,
} from "@/components/tai-chinh/tong-quan/the-tien-that-tong-quan";
import {
  KhungViecCanLam,
  ViecCanLamKhoi,
} from "@/components/tai-chinh/tong-quan/viec-can-lam-khoi";
import type {
  DuLieuTongQuan,
  LichTien60Ngay,
} from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";
import { CAU_DU_BAO_THAN_TRONG } from "@/lib/tai-chinh/tu-dien-thuat-ngu";
import { cn } from "@/lib/utils";

function KhungTien60Ngay({
  homNay,
  children,
}: {
  homNay: Date;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label="Tiền 60 ngày tới"
      className="min-w-0 rounded-xl bg-tq-the p-4 shadow-tq-the"
    >
      <h2 className="mb-2 flex items-center text-base font-semibold text-tq-chu-dam">
        Tiền 60 ngày tới
        <NhanMoi homNay={homNay} />
        <DauHoiThuatNgu
          noiDung={CAU_DU_BAO_THAN_TRONG}
          nhan="Tiền 60 ngày tới"
        />
      </h2>
      {children}
    </section>
  );
}

function LichTien60NgayCho({
  lich,
  khoi,
  homNay,
}: {
  lich: Promise<LichTien60Ngay>;
  khoi: (l: LichTien60Ngay) => React.ReactNode;
  homNay: Date;
}) {
  const l = use(lich);
  return (
    <KhungTien60Ngay homNay={homNay}>
      {l.trangThai === "LOI" ? (
        <HopLoiLichTien />
      ) : l.trangThai === "CHUA_MO_SO" ? (
        <HopChuaMoSoQuy />
      ) : (
        khoi(l)
      )}
    </KhungTien60Ngay>
  );
}

const KHUNG_CHO = (
  <div aria-hidden className="h-40 animate-pulse rounded-lg bg-tq-nen" />
);

export function TabTongQuan({
  du,
  quyen,
  khoiTien60Ngay,
  homNay,
}: {
  du: DuLieuTongQuan;
  quyen: QuyenTaiChinh;
  khoiTien60Ngay: (lich: LichTien60Ngay) => React.ReactNode;
  homNay: Date;
}) {
  // Ẩn là tiện dụng (loader đã để `null` khi thiếu quyền) — hai lớp cùng cổng, không tin một lớp.
  const laiLo = quyen.xemLaiLo ? du.laiLo : null;
  const quy = quyen.xemSoQuy ? du.quy : null;
  const caHai = laiLo !== null && quy !== null;

  // Vị trí thẻ trên lưới 5 cột từ 1024 (thẻ lãi/lỗ | vạch | 3 thẻ tiền); thiếu một nhóm thì lưới tự gọn lại.
  const cotThe = (i: 0 | 1 | 2 | 3) =>
    caHai
      ? [
          "lg:col-start-1 lg:row-start-2",
          "lg:col-start-3 lg:row-start-2",
          "lg:col-start-4 lg:row-start-2",
          "lg:col-start-5 lg:row-start-2",
        ][i]
      : "";
  const sauTraNo = quy?.sauTraNo ?? null;
  const nhanKhoiLoi = du.khoiLoi
    .filter((k) => (k === "lai-lo" ? quyen.xemLaiLo : quyen.xemSoQuy))
    .map((k) => (k === "lai-lo" ? "số Lãi/Lỗ" : "số quỹ và nợ"));

  return (
    <div className="flex flex-col gap-3.5">
      {nhanKhoiLoi.length > 0 && (
        <p role="alert" data-testid="tong-quan-khoi-loi" className="rounded-xl bg-tq-the p-3.5 text-sm text-tq-chu-dam shadow-tq-the">
          Không đọc được {nhanKhoiLoi.join(" và ")} — tải lại trang sau ít phút. Các phần còn lại bên dưới vẫn đúng.
        </p>
      )}
      {laiLo || quy ? (
        <section
          aria-label="Bốn số chính"
          className={cn(
            "grid grid-cols-2 gap-2.5 lg:gap-x-3.5",
            caHai
              ? "lg:grid-cols-[minmax(0,1fr)_1px_repeat(3,minmax(0,1fr))]"
              : quy
                ? "lg:grid-cols-3"
                : "lg:grid-cols-4",
          )}
        >
          {laiLo ? (
            <>
              <NhanNhomTrenLuoi
                className={caHai ? "lg:col-start-1 lg:row-start-1" : ""}
                day="Lãi/Lỗ · theo đơn bán"
                khoa="truc-lai-lo"
              />
              <TheLaiLoTongQuan
                laiLo={laiLo}
                homNay={homNay}
                className={cotThe(0)}
              />
            </>
          ) : null}
          {caHai ? (
            <div
              aria-hidden
              className="hidden bg-[#d6d6d6] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:block"
            />
          ) : null}
          {quy ? (
            <>
              <NhanNhomTrenLuoi
                className={
                  caHai
                    ? "lg:col-span-3 lg:col-start-3 lg:row-start-1"
                    : "lg:col-span-3"
                }
                day="Tiền thật · theo sổ quỹ"
                khoa="truc-tien-that"
              />
              <TheQuyTongQuan soQuy={quy.soQuy} className={cotThe(1)} />
              <TheNoTongQuan sauTraNo={sauTraNo} className={cotThe(2)} />
              <TheSauTraNoTongQuan sauTraNo={sauTraNo} className={cotThe(3)} />
            </>
          ) : null}
        </section>
      ) : null}

      <div
        className={cn(
          "grid gap-3.5",
          quy && "lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]",
        )}
      >
        <Suspense fallback={<KhungViecCanLam>{KHUNG_CHO}</KhungViecCanLam>}>
          <ViecCanLamKhoi viec={du.viec} />
        </Suspense>
        {quy ? (
          <Suspense
            fallback={
              <KhungTien60Ngay homNay={homNay}>{KHUNG_CHO}</KhungTien60Ngay>
            }
          >
            <LichTien60NgayCho
              lich={quy.lich}
              khoi={khoiTien60Ngay}
              homNay={homNay}
            />
          </Suspense>
        ) : null}
      </div>
    </div>
  );
}
