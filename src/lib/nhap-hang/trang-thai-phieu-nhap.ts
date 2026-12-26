import {
  trangThaiLechGiaVon,
  type MucLechGiaVon,
} from "@/lib/gia-von/trang-thai-lech-gia-von";

/**
 * Trạng thái "phiếu nhập Pancake còn việc gì chưa xử lý không" — số do lượt đêm chốt, màn hình chỉ
 * ĐỌC.
 *
 * VÌ SAO CẦN: chủ shop nhập hàng trên Pancake, app không tự ghi (Pancake không có field "đã trả bao
 * nhiêu" — phiếu có thể còn nợ NCC) nên khoản tiền hàng chục triệu nằm ngoài quỹ cho tới khi có
 * người nhớ ra. Đúng cái bẫy "quy trình dựa vào trí nhớ" mà dải nhắc việc giá vốn đã dựng ra để
 * chống.
 *
 * HAI LOẠI VIỆC, hai con số RIÊNG — cố ý không gộp thành một:
 * - `soChoDuyet`: phiếu Pancake chưa vào Sổ chi phí ⇒ quỹ đang NHIỀU hơn thực tế.
 * - `soViecHauKiem`: phiếu ĐÃ ghi nay bị huỷ / đổi số tiền / mang trạng thái lạ ⇒ quỹ đang lệch
 *   theo chiều NGƯỢC LẠI hoặc chưa rõ chiều.
 * ĐÃ BẬT theo dõi nợ phải trả (`ghiVaoSoNo`) thì phiếu vào SỔ NỢ, không đổi quỹ: phiếu chờ ⇒ nợ nhà cung cấp
 * đang ghi THIẾU; phiếu cần kiểm lại ⇒ nợ đang giữ số cũ. Câu nhắc khi đó không được nói tới quỹ.
 * Gộp một số rồi in "N phiếu nhập chưa vào Sổ chi phí" là nói SAI việc: duyệt hết phiếu chờ rồi mà
 * banner vẫn kêu thì chủ shop bấm vào không thấy gì để duyệt, lần sau bỏ qua banner. Ngược lại, đếm
 * mỗi phiếu chờ thì lúc duyệt hết banner TẮT trong khi cảnh báo "phiếu đã ghi nay bị huỷ" vẫn còn
 * nằm im trong màn — ca đã xảy ra thật trên prod.
 *
 * Phép đếm phải quét trọn Bronze `RawPancakePurchase` (luật lọc nằm trong payload) nên TUYỆT ĐỐI
 * không chạy ở layout — layout chỉ đọc ô `Setting` (`docTrangThaiPhieuNhap`).
 */

/** Key trong bảng `Setting`. Đặt cùng lối `costPriceMismatchCount`/`costPriceCheckedAt`. */
export const KEY_SO_PHIEU_NHAP_CHUA_GHI = "purchaseUnbookedCount";
export const KEY_SO_VIEC_HAU_KIEM_PHIEU_NHAP = "purchaseFollowUpCount";
export const KEY_MOC_KIEM_PHIEU_NHAP = "purchaseCheckedAt";

export type TrangThaiPhieuNhap = {
  /** Phiếu Pancake chờ chủ shop duyệt: chưa vào Sổ chi phí, hoặc chưa vào sổ nợ khi `ghiVaoSoNo`. */
  soChoDuyet: number;
  /** Phiếu đã ghi nay cần kiểm lại (bị huỷ / đổi số tiền…) — xem `SoViecPhieuNhap.hauKiem`. */
  soViecHauKiem: number;
  mocLuc: Date | null;
  muc: MucLechGiaVon;
  /** Đã bật theo dõi nợ phải trả: phiếu ghi vào sổ nợ thay vì Sổ chi phí — đổi nghĩa câu nhắc. */
  ghiVaoSoNo: boolean;
};

/**
 * TÁI DÙNG NGUYÊN TRẠNG hàm thuần của giá vốn cho phần khó: nó nhận CHUỖI THÔ (số đếm + mốc ISO) và
 * lo trọn chuyện "chưa kiểm / trễ quá 26 giờ / có việc / sạch", gồm cả luật "trễ THẮNG có việc" và
 * cách đọc số rác. Chép lại logic đó ở đây là đẻ ra bản thứ hai sẽ lệch lúc nào không hay.
 *
 * Gọi HAI lượt (một cho mỗi loại việc) rồi hoà kết quả, thay vì cộng hai số rồi gọi một lượt: cộng
 * trước là mất luôn khả năng phân biệt "3 phiếu chờ" với "3 phiếu đã ghi cần kiểm lại" ở câu banner.
 */
export function trangThaiPhieuNhapChuaGhi(
  soChoDuyetTho: string | null | undefined,
  soViecHauKiemTho: string | null | undefined,
  mocTho: string | null | undefined,
  ghiVaoSoNo: boolean,
  bayGio = new Date(),
): TrangThaiPhieuNhap {
  const choDuyet = trangThaiLechGiaVon(soChoDuyetTho, mocTho, bayGio);
  const hauKiem = trangThaiLechGiaVon(soViecHauKiemTho, mocTho, bayGio);

  // `chua-kiem` THẮNG hết: một trong hai ô thiếu/rác nghĩa là con số đang cầm không đáng tin, mà im
  // lặng vì chưa đo ≠ im lặng vì khớp. Ô hậu kiểm VẮNG ngay sau deploy (key mới) cũng rơi vào đây —
  // đúng ý: lượt đêm chưa hậu kiểm lần nào thật.
  const muc: MucLechGiaVon =
    choDuyet.muc === "chua-kiem" || hauKiem.muc === "chua-kiem"
      ? "chua-kiem"
      : choDuyet.muc === "tre"
        ? "tre"
        : choDuyet.soLech + hauKiem.soLech > 0
          ? "co-lech"
          : "khop";

  return {
    soChoDuyet: choDuyet.soLech,
    soViecHauKiem: hauKiem.soLech,
    mocLuc: choDuyet.mocLuc,
    muc,
    ghiVaoSoNo,
  };
}

/**
 * Câu cho banner nhắc việc ở mức `co-lech` — hàm THUẦN để kiểm được bằng test, vì đây là chỗ dễ nói
 * sai việc nhất: "3 phiếu nhập chờ ghi" và "1 phiếu đã ghi nay bị huỷ bên Pancake" là hai việc
 * KHÁC nhau, và hai chiều lệch quỹ NGƯỢC nhau. Đã bật theo dõi nợ ⇒ bộ câu riêng về nợ nhà cung cấp.
 */
export function cauNhacPhieuNhap(
  t: Pick<TrangThaiPhieuNhap, "soChoDuyet" | "soViecHauKiem" | "ghiVaoSoNo">,
): string {
  const { soChoDuyet, soViecHauKiem } = t;
  if (t.ghiVaoSoNo) return cauNhacPhieuNhapSoNo(soChoDuyet, soViecHauKiem);
  if (soViecHauKiem === 0) {
    return `${soChoDuyet} phiếu nhập hàng bên Pancake chưa vào Sổ chi phí — quỹ đang nhiều hơn thực tế.`;
  }
  if (soChoDuyet === 0) {
    return (
      `${soViecHauKiem} phiếu nhập đã ghi sổ nay không khớp Pancake (bị huỷ, đổi số tiền hoặc ` +
      `trạng thái lạ) — Sổ chi phí đang giữ số cũ.`
    );
  }
  // Hai chiều lệch ngược nhau ⇒ KHÔNG khẳng định quỹ đang nhiều hay ít, chỉ nói là lệch.
  return (
    `${soChoDuyet} phiếu nhập chưa vào Sổ chi phí và ${soViecHauKiem} phiếu đã ghi nay không khớp ` +
    `Pancake — quỹ đang lệch với thực tế.`
  );
}

/** Câu khi phiếu ghi vào sổ nợ: ghi sổ nợ KHÔNG đổi quỹ ⇒ chỉ nói nợ nhà cung cấp, không nói quỹ hay Sổ chi phí. */
function cauNhacPhieuNhapSoNo(soChoDuyet: number, soViecHauKiem: number): string {
  if (soViecHauKiem === 0) {
    return `${soChoDuyet} phiếu nhập hàng bên Pancake chưa ghi vào sổ nợ — nợ nhà cung cấp đang ghi thiếu.`;
  }
  if (soChoDuyet === 0) {
    return (
      `${soViecHauKiem} phiếu nhập trong sổ nợ cần kiểm lại (Pancake đã huỷ, đổi tổng, hoặc lệch phần đã trả ` +
      `trước) — nợ nhà cung cấp đang giữ số cũ.`
    );
  }
  return (
    `${soChoDuyet} phiếu nhập chưa ghi vào sổ nợ và ${soViecHauKiem} phiếu trong sổ nợ cần kiểm lại — ` +
    `nợ nhà cung cấp đang ghi thiếu và còn giữ số cũ.`
  );
}
