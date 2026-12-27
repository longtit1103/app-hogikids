/**
 * Lớp CSS dùng chung cho hộp thoại của bốn form ghi tiền (chi phí, khoản tiền, trả tiền hàng, chốt số dư):
 * từ 768px là hộp 480px giữa màn; dưới 768px là tờ phủ KÍN màn hình (tiêu đề + nút đóng ở đầu, nút Lưu dính
 * đáy, vùng nội dung tự cuộn) và mọi ô nhập / ô chọn / ô ghi chú cao ≥44px. Ghi đè lên lớp mặc định của
 * `DialogContent` (cn/tailwind-merge giữ lớp sau). Cột lưới `minmax(0,1fr)`: ô ngày / nhóm chọn rộng không kéo hộp
 * vượt 480px (vượt là nút Lưu bị cắt mép phải).
 * `sm:max-w-none`: phải gỡ đúng `sm:max-w-sm` của `DialogContent`, nếu không 640–767px hộp chỉ rộng 384px, dạt trái.
 * Dưới 768px hộp là cột flex (không phải lưới) để chân form `mt-auto` xuống sát đáy khi form ngắn hơn màn; `<form>` bọc
 * cả chân (chốt số dư) thì tự giãn cho chân có chỗ đẩy. Phần tử con không được co, nội dung dài phải cuộn.
 * `scroll-pb-*`: chừa chỗ cho chân form dính đáy, ô nhận con trỏ (phím Tab) không cuộn vào khuất sau chân.
 * Điện thoại 15rem = chân (~8rem) + ô ghi chú (6rem): với ô nhiều dòng trình duyệt chỉ cuộn cho thấy con trỏ ở dòng đầu,
 * chừa đúng bằng chân thì phần dưới của ô vẫn bị che.
 */
export const LOP_HOP_THOAI_FORM =
  "max-md:inset-0 max-md:top-0 max-md:left-0 max-md:h-dvh max-md:max-h-none max-md:w-full max-md:max-w-none sm:max-w-none max-md:translate-x-0 max-md:translate-y-0 max-md:rounded-none max-md:flex max-md:flex-col max-md:[&>*]:shrink-0 max-md:[&>form]:grow max-md:overflow-y-auto max-md:pt-[calc(1rem+env(safe-area-inset-top))] max-md:scroll-pb-[calc(15rem+env(safe-area-inset-bottom))] md:max-h-[88vh] md:max-w-[480px] md:overflow-y-auto md:scroll-pb-20 grid-cols-[minmax(0,1fr)] max-md:[&_[data-slot=input]]:min-h-11 max-md:[&_[data-slot=select-trigger]]:min-h-11 max-md:[&_textarea]:min-h-24";

/** Nút trong chân form: chạm ≥44px ở điện thoại. */
export const LOP_NUT_FORM = "max-md:min-h-11";

/**
 * Chân form: dính đáy hộp thoại ở mọi cỡ màn để nút Lưu luôn bấm được dù nội dung dài. Nền phải ĐỤC
 * (`bg-popover`): nền mờ mặc định của `DialogFooter` để lộ nội dung cuộn phía sau. `-bottom-4` bù đúng phần đệm
 * `p-4` của hộp: mép dính tính từ TRONG phần đệm, để 0 là hở một khe 16px dưới chân, nội dung lộ qua đó. Cùng lý
 * do, vùng an toàn đáy iPhone nằm trong đệm của CHÂN, không nằm trong đệm của hộp.
 */
export const LOP_CHAN_FORM =
  "sticky -bottom-4 -mb-4 border-t bg-popover max-md:mt-auto max-md:pb-[calc(1rem+env(safe-area-inset-bottom))]";
