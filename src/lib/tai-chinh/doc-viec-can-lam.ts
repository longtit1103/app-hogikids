import { formatNgayVn } from "@/lib/dinh-dang-ngay-gio-vn";
import { docTinHieuNhacViec } from "@/lib/nhac-viec/doc-tin-hieu-nhac-viec";
import { docMocM } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { docTheKemTrangThai } from "@/lib/no-phai-tra/the-tin-dung-queries";
import { coQuyen, type NguoiDung } from "@/lib/quyen/nguoi-dung-phien";
import { khoaNgayVn } from "@/lib/so-quy/dong-chay-so-quy";
import { listKhoanVay } from "@/lib/so-quy/khoan-vay-queries";
import { thangTruocChuaChot } from "@/lib/tai-chinh/doc-chot-thang-truoc";
import { gomViecCanLam } from "@/lib/tai-chinh/gom-viec-can-lam";
import type { ViecCanLam } from "@/lib/tai-chinh/kieu-du-lieu-tai-chinh";
import type { QuyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

/**
 * Đọc đầu vào rồi gom "Việc cần làm" (Tổng quan). Tín hiệu đọc qua `docTinHieuNhacViec` — CÙNG lượt (nhớ theo
 * request) và cùng cổng với dải vàng của khung app. Khoản vay / thẻ / chốt CHỈ đọc khi người xem có `so-quy:xem`
 * (chốt thêm `dong-tien:xem`); thẻ chỉ khi đã bật theo dõi nợ. Người không thấy Tổng quan ⇒ không đọc gì.
 *
 * Phần nặng — trang stream trong `<Suspense>`. Lỗi TỪNG nguồn phụ (vay/thẻ/chốt) KHÔNG nuốt thành "không có việc"
 * (im lặng sai ở đây là mất lời nhắc) nhưng cũng KHÔNG xoá cả danh sách: nguồn hỏng ⇒ một mục đỏ nêu đúng nguồn đó,
 * các việc đọc được vẫn hiện. Quan trọng vì dải vàng trên trang này đã nhường chỗ cho danh sách — mất cả danh sách là
 * mất luôn câu nhắc giá vốn/phiếu nhập/quỹ dù tín hiệu đã đọc xong.
 */
export async function docViecCanLam(nd: NguoiDung, q: QuyenTaiChinh, now: Date): Promise<ViecCanLam[]> {
  if (!q.xemLaiLo && !q.xemSoQuy) return [];
  const hong: string[] = [];
  const an = <T,>(p: Promise<T>, duPhong: T, ten: string): Promise<T> =>
    p.catch((e: unknown) => {
      console.error(`[tai-chinh] Việc cần làm: không đọc được ${ten}`, e);
      hong.push(ten);
      return duPhong;
    });
  const [tinHieu, loans, the, chuaChot] = await Promise.all([
    docTinHieuNhacViec(nd),
    q.xemSoQuy ? an(listKhoanVay(), [], "khoản vay") : Promise.resolve([]),
    q.xemSoQuy
      ? an(
          docMocM().then((m) => (m === null ? [] : docTheKemTrangThai())),
          [],
          "thẻ tín dụng",
        )
      : Promise.resolve([]),
    q.xemSoQuy && q.xemDongTien ? an(thangTruocChuaChot(now), null, "chốt số dư tháng trước") : Promise.resolve(null),
  ]);
  const ds = gomViecCanLam(
    {
      tinHieu,
      duyetGiaVon: coQuyen(nd, "san-pham:sua") && coQuyen(nd, "san-pham:xem") && coQuyen(nd, "gia-von-loi-nhuan:xem"),
      quyen: q,
      loans,
      the,
      thangTruocChuaChot: chuaChot === null ? null : { thangNhan: formatNgayVn(chuaChot, "MM/yyyy") },
    },
    khoaNgayVn(now),
  );
  if (hong.length === 0) return ds;
  return [
    {
      khoa: "viec-can-lam:loi-nguon",
      muc: "do",
      cauChinh: `Không đọc được ${hong.join(", ")}`,
      dongPhu: "Danh sách có thể thiếu việc phần này — tải lại trang; vẫn lỗi thì xem trực tiếp tab Vay & nợ và Tiền & quỹ",
      hanhDong: { kieu: "link", nhan: "Tải lại", href: "/tai-chinh" },
    },
    ...ds,
  ];
}
