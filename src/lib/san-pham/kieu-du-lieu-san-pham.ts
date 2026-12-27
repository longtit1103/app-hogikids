/**
 * MỘT nơi định nghĩa mọi kiểu của trang Sản phẩm (`/san-pham`). Truy vấn, giao diện, route chi tiết, xuất Excel chỉ
 * import từ đây.
 *
 * Bất biến cần giữ:
 *  - Bản CHE (người thiếu `gia-von-loi-nhuan:xem`) là kiểu RIÊNG, không có field giá vốn / lãi / biên / giá trị tồn /
 *    số Pancake — không phải "gán undefined". Nhãn `DaChe` chỉ gắn ở `che-du-lieu-san-pham.ts`.
 *  - Tồn kho KHÔNG bị che theo quyền riêng: ai xem được trang đều thấy tồn, "còn bán được", nhãn và thẻ việc kho.
 *  - Đầu vào hàm thuần là dòng gộp (biến thể × kênh) + thông tin biến thể; hàm thuần không biết SQL/Prisma/React.
 *  - Tiền là VND `Int`; ngày là chuỗi `yyyy-MM-dd` theo giờ Việt Nam.
 */
import type { KetQuaKhoi } from "@/lib/kenh/kieu-du-lieu-kenh";
import type { DaChe } from "@/lib/reports/pnl-che";

export type { KetQuaKhoi };

// ─── Đầu vào của hàm thuần ───────────────────────────────────────────────────────────────────────────────

/** Giá trị của `kenh` khi xem mọi kênh cộng lại. */
export const TAT_CA_KENH = "tat-ca";

/** Số bán trong một cửa sổ ngày: số cái + doanh thu dòng hàng (đã trừ giảm giá trên dòng, chưa trừ voucher cả đơn). */
export type SoBan = { soLuong: number; doanhThu: number };

/** Bốn cửa sổ ngày của dòng gộp. `ngay60` gồm cả 30 ngày gần nhất. */
export type CuaSoBan = "nay" | "truoc" | "ngay30" | "ngay60";

/** MỘT biến thể × MỘT kênh: các cột gộp của câu SQL đọc. Biến thể không có đơn hợp lệ thì không có dòng. */
export type DongMaGop = {
  variantId: string;
  kenhId: string;
  /** Kỳ đang xem. */
  nay: SoBan;
  /** Kỳ so sánh. */
  truoc: SoBan;
  /** 30 ngày gần nhất (kết thúc hôm nay) — dùng cho tốc độ bán, không đổi theo kỳ hay kênh lọc. */
  ngay30: SoBan;
  /** 60 ngày gần nhất. */
  ngay60: SoBan;
  /** Ngày bán đầu tiên (giờ VN) trong 60 ngày; `null` khi chưa bán cái nào. */
  ngayBanDau: string | null;
};

/** Một biến thể (đã bỏ phần giá vốn — phần đó chỉ có ở `MaSanPhamDayDu`). */
export type MaSanPham = {
  variantId: string;
  sku: string;
  /** Nhãn biến thể (cỡ / màu). */
  nhan: string;
  giaBan: number;
  /** Tồn thật, có thể âm. */
  ton: number;
  /** Ngưỡng riêng của mã; `null` = dùng mặc định. */
  nguong: number | null;
};

/** Biến thể kèm giá vốn hiện hành (0 = chưa có giá vốn). Chỉ dựng khi người xem có quyền giá vốn. */
export type MaSanPhamDayDu = MaSanPham & { giaVon: number };

export type SanPhamDauVao<M extends MaSanPham = MaSanPham> = {
  id: string;
  ten: string;
  /** `Product.categoryName`; `null`/rỗng ⇒ nhóm "Chưa phân loại". */
  danhMuc: string | null;
  ma: M[];
};
export type SanPhamDayDu = SanPhamDauVao<MaSanPhamDayDu>;

/** Giá vốn bình quân Pancake theo `variantId`; `null` = Pancake không có số. */
export type GiaVonPancake = ReadonlyMap<string, number | null>;

/** Bối cảnh tính chung. `homNay` dạng `yyyy-MM-dd` giờ VN. */
export type NguCanhTinh = { homNay: string; nguongMacDinh: number };

/** Giá vốn ghi đè xem trước: `variantId → giá vốn mới` (chỉ mã có đổi thật). Không bao giờ ghi gì xuống dữ liệu. */
export type GhiDeGiaVon = Readonly<Record<string, number>>;

// ─── Nhãn, việc cần làm, nhận xét ────────────────────────────────────────────────────────────────────────

export type NhanSanPham =
  | "het-hang"
  | "sap-het"
  | "ton-dong"
  | "ban-cham"
  | "ban-lo"
  | "chua-co-gia-von"
  | "ban-chay"
  | "moi";
/** Hai nhãn động tới giá vốn không có ở bản che. */
export type NhanSanPhamChe = Exclude<NhanSanPham, "ban-lo" | "chua-co-gia-von">;

export type KhoaViec = "sapHet" | "daBanThieuGiaVon" | "lechPancake" | "tonDong";

export type ViecSapHet = {
  khoa: "sapHet";
  /** Số sản phẩm (sắp hết ∪ đã hết còn bán 30 ngày). */
  soLuong: number;
  danhSach: string[];
  /** Doanh thu mỗi ngày đang mất vì nhóm đã hết (làm tròn). */
  soPhu: number;
  soSapHet: number;
  soDaHet: number;
};
export type ViecDaBanThieuGiaVon = {
  khoa: "daBanThieuGiaVon";
  /** Đếm theo MÃ (biến thể). */
  soLuong: number;
  /** Id sản phẩm, không trùng. */
  danhSach: string[];
  danhSachMa: { sp: string; variantId: string; sku: string }[];
  /** Lãi dư tối đa nếu giá vốn = Pancake; `null` khi chưa có số Pancake (khối nạp trễ chưa về). */
  laiDuItNhat: number | null;
};
export type ViecLechPancake = {
  khoa: "lechPancake";
  /** Đếm theo MÃ. */
  soLuong: number;
  danhSach: string[];
  danhSachMa: { sp: string; variantId: string; sku: string }[];
};
export type ViecTonDong = {
  khoa: "tonDong";
  soLuong: number;
  danhSach: string[];
  /** Vốn đang nằm trong nhóm này (Σ tồn × giá vốn). */
  vonNam: number;
};
/** Bản che: không có `vonNam` và không có nhóm giá vốn. */
export type ViecTonDongChe = { khoa: "tonDong"; soLuong: number; danhSach: string[] };

export type BoViec = { sapHet: ViecSapHet; daBanThieuGiaVon: ViecDaBanThieuGiaVon; tonDong: ViecTonDong };
export type BoViecCheTruong = { sapHet: ViecSapHet; tonDong: ViecTonDongChe };
export type BoViecChe = BoViecCheTruong & DaChe;

/** Khối nạp trễ: nhóm lệch Pancake + "lãi dư ít nhất" + giá Pancake từng mã. Chỉ có ở bản đủ quyền. */
export type LechPancake = {
  nhom: ViecLechPancake;
  /** Cận dưới: mã không có giá vốn Pancake không cộng. */
  laiDuItNhat: number;
  giaPancake: Record<string, number | null>;
};

export type MucDoNhanXet = "tot" | "canh-bao" | "thong-tin";
export type LocLienQuan = { tinhTrang?: NhanSanPham; xep?: KhoaXep; viec?: KhoaViec; kenh?: string };
export type NhanXet = {
  /** `ban` tính theo kênh đang chọn; `kho` luôn mọi kênh (giao diện gắn chữ nhỏ "mọi kênh"). */
  loai: "ban" | "kho";
  mucDo: MucDoNhanXet;
  chu: string;
  locLienQuan: LocLienQuan;
};
/** Nhận xét bản đủ quyền: `nhayCam` = câu nhắc lãi/vốn/giá trị tồn — hàm che bỏ các câu này. */
export type NhanXetDayDu = NhanXet & { nhayCam: boolean };
/** Hai vai nhận xét: đầy đủ, hoặc chỉ `ban`/`kho` không nhắc lãi/vốn. */
export type VaiNhanXet = "day-du" | "che";

// ─── Dòng bảng, thẻ số ───────────────────────────────────────────────────────────────────────────────────

/** Trường chung của dòng sản phẩm (không nhạy cảm). */
export type DongSanPhamChung = {
  id: string;
  ten: string;
  danhMuc: string;
  soMa: number;
  /** Số bán theo kênh đang chọn. */
  daBan: number;
  daBanTruoc: number;
  doanhThu: number;
  doanhThuTruoc: number;
  /** Σ tồn mọi mã (số thật, có thể âm). */
  ton: number;
  /** Tốc độ bán = số cái 30 ngày gần nhất (mọi kênh) ÷ 30. */
  tocDo: number;
  /** ⌊tồn ÷ tốc độ⌋ ngày, không âm; `null` khi không bán. */
  conBanDuoc: number | null;
  /** Còn hàng mà không bán: 60 nếu cả 60 ngày không có đơn, 30 nếu có bán ở 31–60 ngày trước; `null` ở ca khác. */
  khongBan: 30 | 60 | null;
  /** Số mã có tồn ≤ ngưỡng. */
  soMaDuoiNguong: number;
  /** Chuỗi tìm kiếm dựng sẵn: tên + SKU + nhãn biến thể, chữ thường, bỏ dấu, cách nhau bằng xuống dòng. */
  tuKhoaTim: string;
  /** Số cái theo ngày 30 ngày gần nhất theo kênh đang chọn (nét nhỏ ở cột Đã bán); vắng ⇒ không vẽ nét. */
  chuoi30?: number[];
};

export type DongSanPham = DongSanPhamChung & {
  nhan: NhanSanPham[];
  giaVonKy: number;
  lai: number;
  laiTruoc: number;
  /** `lai ÷ doanh thu`; doanh thu 0 ⇒ `null`. */
  bien: number | null;
  /** Có mã ĐÃ bán trong kỳ mà giá vốn 0 ⇒ lãi đang tính dư. */
  laiChuaDu: boolean;
  giaTriTon: number;
  /** Có mã còn tồn mà giá vốn 0 ⇒ "chưa gồm mã thiếu giá vốn". */
  tonThieuGiaVon: boolean;
  soMaChuaGiaVon: number;
  /** Khoảng giá vốn của các mã đã có giá vốn; `null` khi chưa mã nào có. */
  giaVonThap: number | null;
  giaVonCao: number | null;
};
/** Bản che: không giá vốn / lãi / biên / giá trị tồn, và không hai nhãn giá vốn. */
export type DongSanPhamCheTruong = DongSanPhamChung & { nhan: NhanSanPhamChe[] };
export type DongSanPhamChe = DongSanPhamCheTruong & DaChe;

/** Một dòng của cách xem "Từng cỡ/màu" (không nhạy cảm). Tồn, tốc độ, còn bán được: mọi kênh; `daBan`: kênh đang chọn. */
export type DongMaChung = {
  variantId: string;
  spId: string;
  /** Tên sản phẩm. */
  ten: string;
  danhMuc: string;
  sku: string;
  /** Cỡ / màu. */
  nhan: string;
  /** Tồn thật, có thể âm. */
  ton: number;
  /** Ngưỡng riêng; `null` = đang dùng mặc định. */
  nguong: number | null;
  nguongHieuLuc: number;
  duoiNguong: boolean;
  daBan: number;
  tocDo: number;
  conBanDuoc: number | null;
  khongBan: 30 | 60 | null;
};
export type DongMa = DongMaChung & {
  /** 0 = chưa có giá vốn. */
  giaVon: number;
  /** Tồn × giá vốn hiện hành (mã chưa có giá vốn = 0). */
  giaTriTon: number;
};
export type DongMaChe = DongMaChung & DaChe;

/** Một số của thẻ: kỳ này và kỳ so sánh. */
export type SoHaiKy = { nay: number; truoc: number };

type TheSoChung = {
  daBan: SoHaiKy;
  doanhThu: SoHaiKy;
  soSanPhamCoBan: number;
  giaTrungBinh: number | null;
  /** Σ tồn mọi mã (số cái). */
  tongTon: number;
  /** Tổng tồn ÷ tổng tốc độ bán cả shop; `null` khi không bán. */
  soNgayDuBan: number | null;
  tongSanPham: number;
  tongMa: number;
};
export type TheSoSanPham = TheSoChung & {
  lai: SoHaiKy;
  bien: number | null;
  laiChuaDu: boolean;
  giaTriTon: number;
  soSanPhamThieuGiaVonCoTon: number;
};
export type TheSoSanPhamCheTruong = TheSoChung;
export type TheSoSanPhamChe = TheSoSanPhamCheTruong & DaChe;

// ─── Sắp xếp, tham số URL ────────────────────────────────────────────────────────────────────────────────

export type KhoaXep = "ten" | "daBan" | "doanhThu" | "lai" | "bien" | "ton" | "con";
export type KhoaXepChe = Exclude<KhoaXep, "lai" | "bien">;
export type ChieuXep = "tang" | "giam";

/** Hai cách xem bảng: gộp theo sản phẩm, hoặc mỗi cỡ/màu một dòng. */
export type CachXem = "san-pham" | "ma";
/** Tình trạng kho của MỘT mã: dưới ngưỡng = tồn ≤ ngưỡng (gồm cả đã hết); hết hàng = tồn ≤ 0. */
export type TinhTrangMa = "duoi-nguong" | "het-hang";
export type KhoaXepMa = "con" | "ton" | "daBan" | "ten" | "nguong" | "von" | "gt";

/**
 * Trạng thái đọc từ URL. `viec` và `nhan` không bao giờ cùng khác `null`. `viec`/`nhan`/`xep` thuộc cách xem Sản phẩm,
 * `tinhTrangMa`/`xepMa` thuộc cách xem từng mã; cách xem nào thì chỉ bộ lọc của cách xem đó khác `null`.
 */
export type TrangThaiUrlSanPham = {
  xem: CachXem;
  tinhTrangMa: TinhTrangMa | null;
  xepMa: KhoaXepMa;
  chieuMa: ChieuXep;
  /** `TAT_CA_KENH` hoặc `Channel.id` hợp lệ. */
  kenh: string;
  viec: KhoaViec | null;
  nhan: NhanSanPham | null;
  xep: KhoaXep;
  chieu: ChieuXep;
  /** Tên danh mục; `null` = tất cả. */
  dm: string | null;
  q: string;
  trang: number;
  /** Sản phẩm đang mở ngăn kéo. */
  sp: string | null;
  dien: boolean;
};

// ─── Trang ───────────────────────────────────────────────────────────────────────────────────────────────

/** Nút của thanh lọc kênh: chỉ kênh có đơn hợp lệ trong cửa sổ đang đọc. */
export type KenhLoc = { id: string; ten: string; mau: string; thuTu: number };

/** Dòng hàng chưa khớp SKU của kỳ + kênh đang chọn (khối "Hàng bán chưa có mã" dưới bảng); `null` khi không có. */
export type DongKhongKhopSku = { soDong: number; soCai: number; doanhThu: number };

export type ThongTinKySanPham = {
  kyTinh: { tu: string; den: string };
  kySoSanh: { tu: string; den: string };
  /** "cùng kỳ tháng trước" · "hôm qua" · "7 ngày trước đó"… */
  nhanKySoSanh: string;
  /** Tên preset ("Tháng này"…); `null` khi "Tùy chọn". */
  nhanKy: string | null;
};

export type QuyenThaoTacSanPham = { coQuyenSua: boolean; coQuyenXuat: boolean };

type DuLieuTrangChung = {
  ky: ThongTinKySanPham;
  thamSo: TrangThaiUrlSanPham;
  kenhLoc: KenhLoc[];
  quyenThaoTac: QuyenThaoTacSanPham;
  nguongMacDinh: number;
  dongKhongKhopSku: DongKhongKhopSku | null;
};

export type DuLieuTrangSanPham = DuLieuTrangChung & {
  coQuyenGiaVon: true;
  dong: DongSanPham[];
  /** Dòng từng mã; `null` khi lượt đọc này không cần (đang xem theo sản phẩm). */
  dongMa: DongMa[] | null;
  theSo: TheSoSanPham;
  viec: BoViec;
  nhanXet: NhanXetDayDu[];
  lechPancake: Promise<KetQuaKhoi<LechPancake>>;
};
export type DuLieuTrangSanPhamChe = DuLieuTrangChung & {
  coQuyenGiaVon: false;
  dong: DongSanPhamChe[];
  dongMa: DongMaChe[] | null;
  theSo: TheSoSanPhamChe;
  viec: BoViecChe;
  nhanXet: NhanXet[];
} & DaChe;
export type DuLieuTrangSanPhamTheoQuyen = DuLieuTrangSanPham | DuLieuTrangSanPhamChe;

// ─── Ngăn kéo chi tiết ───────────────────────────────────────────────────────────────────────────────────

export type MaChiTietChung = {
  variantId: string;
  sku: string;
  nhan: string;
  giaBan: number;
  ton: number;
  /** Ngưỡng riêng; `null` = mặc định. */
  nguong: number | null;
  /** Ngưỡng đang áp (riêng hoặc mặc định). */
  nguongHieuLuc: number;
  duoiNguong: boolean;
  /** Số bán kỳ này theo kênh đang chọn. */
  daBan: number;
  tocDo: number;
  conBanDuoc: number | null;
  khongBan: 30 | 60 | null;
  /** Số cái cần thêm để đủ bán 30 ngày theo tốc độ hiện tại. */
  canThem: number;
};
export type MaChiTiet = MaChiTietChung & { giaVon: number; lai: number };
export type MaChiTietCheTruong = MaChiTietChung;
export type MaChiTietChe = MaChiTietCheTruong & DaChe;

/** Một ngày × các kênh của biểu đồ 60 ngày. */
export type DiemNgaySanPham = { ngay: string; kenh: Record<string, SoBan> };

type ChiTietChung = {
  id: string;
  ten: string;
  danhMuc: string;
  chuoiNgay: DiemNgaySanPham[];
  /** Số cái kỳ này theo từng kênh (thanh "Kênh nào bán"). */
  theoKenh: Record<string, number>;
  /** Tổng số cái cần thêm của các mã để đủ bán 30 ngày. */
  tongCanThem: number;
};
export type ChiTietSanPham = ChiTietChung & { coQuyenGiaVon: true; ma: MaChiTiet[] };
export type ChiTietSanPhamChe = ChiTietChung & { coQuyenGiaVon: false; ma: MaChiTietChe[] } & DaChe;
export type ChiTietSanPhamTheoQuyen = ChiTietSanPham | ChiTietSanPhamChe;
