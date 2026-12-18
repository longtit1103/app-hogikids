/**
 * Tham số bộ số XEM THỬ trang Sản phẩm — 26 sản phẩm HƯ CẤU (tên, SKU, giá, số bán đều bịa) bám đúng bộ số của
 * bản mẫu đã duyệt (`docs/design-spec/san-pham-redesign-261218/du-lieu-ban-mau-san-pham.js`) để so từng con số
 * giữa trang thật và bản mẫu. Mỗi dòng đặc tả một sản phẩm:
 *  - `kenh`: trọng số bán [Shopee, TikTok, Bán trực tiếp]; `gia`: giá bán; `von`: tỉ lệ giá vốn/giá bán;
 *  - `rate`: số cái/ngày của cả sản phẩm ở ngày thường; `ngayHang`: tồn ≈ tốc độ × số này (0 ⇒ hết sạch, null ⇒ dùng `ton`);
 *  - `ma`: nhãn cỡ/màu từng mã; tuỳ chọn: `w` trọng số từng mã, `vonMa` giá vốn từng mã (0 = chưa có), `vonPc` giá vốn
 *    Pancake từng mã (null = Pancake chưa khai), `nguong` ngưỡng riêng từng mã (null = mặc định), `ton` tồn từng mã,
 *    `tonGhi` ghi đè tồn từng ô, `giaMa` giá bán từng mã, `tu`/`den` ngày bán đầu/cuối (chỉ số 0..59),
 *    `hsNay`/`hsTruoc` hệ số bán của kỳ này / cùng kỳ.
 *
 * Phủ 15 ca của bản mẫu (mỗi ca đánh dấu ở dòng chú thích): bán chạy tồn dồi dào · sắp hết · đã hết nhưng 30 ngày qua
 * có bán · tồn đọng 60 ngày · bán chậm · thiếu giá vốn một số mã · chưa có giá vốn và chưa bán · giá vốn ≠ Pancake ·
 * bán lỗ · một mã · tám mã · sản phẩm mới · tên rất dài · một kênh · kỳ này giảm mạnh.
 */

export type SpecSanPham = {
  ten: string;
  dm: string;
  kenh: readonly [number, number, number];
  gia: number;
  von: number;
  rate: number;
  ngayHang: number | null;
  ma: readonly string[];
  w?: readonly number[];
  vonMa?: readonly number[];
  vonPc?: readonly (number | null)[];
  nguong?: readonly (number | null)[];
  ton?: readonly number[];
  tonGhi?: readonly (number | null)[];
  giaMa?: readonly number[];
  tu?: number;
  den?: number;
  hsNay?: number;
  hsTruoc?: number;
};

/** Ba kênh có số bán (thứ tự trọng số `kenh`) → id kênh thật. Facebook/Website có mặt nhưng không có đơn. */
export const KENH_BAN = ["shopee", "tiktok", "direct"] as const;
export type KenhBan = (typeof KENH_BAN)[number];
/** Tỉ lệ phí sàn ước lượng cho `platformFeeEst` — chỉ để đơn trông thật, trang Sản phẩm không đọc. */
export const TI_LE_PHI_SAN: Record<KenhBan, number> = { shopee: 0.1, tiktok: 0.06, direct: 0 };
/** Trần giảm giá dòng do shop chịu theo kênh (tỉ lệ trên giá bán). */
export const TRAN_GIAM_GIA: Record<KenhBan, number> = { shopee: 0.08, tiktok: 0.12, direct: 0.03 };

export const N_NGAY = 60;
export const HAT_GIONG = 261218;
export const NGUONG_MAC_DINH = 5;

export const TIEN_TO_DANH_MUC: Record<string, string> = {
  "Bộ mặc nhà": "BMN",
  "Váy": "VAY",
  "Áo khoác": "AKH",
  "Đồ sơ sinh": "DSS",
  "Phụ kiện": "PKI",
};

const SIZE8 = ["6-12M", "1-2T", "2-3T", "3-4T", "4-5T", "5-6T", "6-7T", "7-8T"];
/** Ghép từng cỡ với từng màu: cỡ chạy ngoài, màu chạy trong. */
const cheo = (sizes: readonly string[], mau: readonly string[]): string[] => sizes.flatMap((s) => mau.map((c) => `${s} / ${c}`));

export const SPEC_SAN_PHAM: readonly SpecSanPham[] = [
  /* 01 — bán chạy, tồn dồi dào */
  { ten: "Bộ mặc nhà cotton Gấu Nâu", dm: "Bộ mặc nhà", kenh: [0.4, 0.4, 0.2], gia: 189000, von: 0.42, rate: 9, ngayHang: 62, ma: cheo(["2-3T", "3-4T", "4-5T"], ["Nâu", "Kem"]) },
  /* 02 — bán chạy mà còn ≤ 7 ngày hàng */
  { ten: "Váy xòe hoa nhí Cánh Bướm", dm: "Váy", kenh: [0.5, 0.4, 0.1], gia: 229000, von: 0.4, rate: 8, ngayHang: 5, ma: [...cheo(["2-3T", "3-4T", "4-5T", "5-6T"], ["Hồng"]), "3-4T / Vàng"], nguong: [8, 8, 8, null, null] },
  /* 03 — ĐÃ HẾT hàng nhưng 30 ngày qua có bán */
  { ten: "Áo khoác gió Mây Xanh", dm: "Áo khoác", kenh: [0.3, 0.6, 0.1], gia: 259000, von: 0.45, rate: 3.2, ngayHang: 0, ma: cheo(["3-4T", "4-5T"], ["Xanh", "Ghi"]) },
  /* 04 — tồn nhiều, 60 ngày không bán (tồn đọng) */
  { ten: "Bộ len sơ sinh Thỏ Trắng", dm: "Đồ sơ sinh", kenh: [0.5, 0.3, 0.2], gia: 215000, von: 0.48, rate: 0, ngayHang: null, ma: ["0-3M / Trắng", "3-6M / Trắng", "0-3M / Hồng", "3-6M / Hồng"], ton: [24, 30, 18, 26] },
  /* 05 — bình thường, giá vốn đủ */
  { ten: "Áo liền quần sơ sinh Sao Nhỏ", dm: "Đồ sơ sinh", kenh: [0.45, 0.4, 0.15], gia: 139000, von: 0.38, rate: 4, ngayHang: 45, ma: cheo(["0-3M", "3-6M", "6-12M"], ["Vàng", "Xám"]).slice(0, 5) },
  /* 06 — bán chậm (> 180 ngày hàng) */
  { ten: "Mũ len tai gấu Cáo Cam", dm: "Phụ kiện", kenh: [0.5, 0.3, 0.2], gia: 79000, von: 0.35, rate: 0.14, ngayHang: null, ma: ["Free size / Cam", "Free size / Kem", "Free size / Nâu"], ton: [40, 32, 28] },
  /* 07 — đã bán mà MỘT SỐ mã chưa có giá vốn (mã 5 chưa từng bán) */
  { ten: "Bộ mặc nhà Dưa Hấu", dm: "Bộ mặc nhà", kenh: [0.45, 0.4, 0.15], gia: 169000, von: 0.45, rate: 5, ngayHang: 40, ma: ["2-3T / Đỏ", "3-4T / Đỏ", "4-5T / Đỏ", "5-6T / Đỏ", "6-7T / Đỏ"], w: [1.2, 1.4, 1.1, 0.8, 0], vonMa: [76000, 0, 0, 76000, 0], vonPc: [76000, 81000, 84000, null, 86000] },
  /* 08 — chưa có giá vốn VÀ chưa từng bán */
  { ten: "Yếm bò Chuối Vàng", dm: "Đồ sơ sinh", kenh: [0.5, 0.3, 0.2], gia: 149000, von: 0, rate: 0, ngayHang: null, ma: ["3-6M / Vàng", "6-12M / Vàng", "1-2T / Vàng"], vonMa: [0, 0, 0], vonPc: [null, null, null], ton: [20, 22, 20] },
  /* 09 — giá vốn app ≠ Pancake */
  { ten: "Áo khoác bông Hươu Cao Cổ", dm: "Áo khoác", kenh: [0.35, 0.5, 0.15], gia: 329000, von: 0.45, rate: 3, ngayHang: 50, ma: cheo(["3-4T", "4-5T"], ["Cam", "Be"]), vonMa: [145000, 145000, 150000, 150000], vonPc: [145000, 152000, 150000, 158000] },
  /* 10 — giá vốn lệch Pancake (một mã) */
  { ten: "Váy len Công Chúa Tuyết", dm: "Váy", kenh: [0.4, 0.45, 0.15], gia: 285000, von: 0.43, rate: 2.4, ngayHang: 55, ma: ["2-3T / Trắng", "3-4T / Trắng", "4-5T / Trắng"], vonPc: [null, 131000, null], vonMa: [122000, 122000, 122000] },
  /* 11 — giá bán < giá vốn (bán lỗ) */
  { ten: "Váy hè dây Sale Cuối Mùa", dm: "Váy", kenh: [0.55, 0.35, 0.1], gia: 149000, von: 0, rate: 3.5, ngayHang: 70, ma: cheo(["2-3T", "3-4T"], ["Cam", "Xanh"]), vonMa: [165000, 165000, 162000, 162000] },
  /* 12 — chỉ 1 mã */
  { ten: "Nón tai bèo Gấu Con", dm: "Phụ kiện", kenh: [0.5, 0.3, 0.2], gia: 69000, von: 0.38, rate: 2.2, ngayHang: 35, ma: ["Free size / Be"] },
  /* 13 — 8 mã với giá vốn khác nhau */
  { ten: "Bộ mặc nhà Sao Biển cộc tay", dm: "Bộ mặc nhà", kenh: [0.4, 0.4, 0.2], gia: 159000, von: 0.4, rate: 5.2, ngayHang: 38, ma: SIZE8.map((s) => `${s} / Xanh dương`), giaMa: [139000, 149000, 149000, 159000, 159000, 169000, 169000, 179000], vonMa: [54000, 58000, 60000, 63000, 66000, 70000, 73000, 77000] },
  /* 14 — sản phẩm mới (ngày bán đầu tiên < 14 ngày trước) */
  { ten: "Áo phao mini Tuyết Nhỏ", dm: "Áo khoác", kenh: [0.35, 0.55, 0.1], gia: 349000, von: 0.46, rate: 4, ngayHang: 20, tu: 52, ma: cheo(["3-4T", "4-5T"], ["Đỏ", "Xanh rêu"]) },
  /* 15 — tên rất dài (≥ 70 ký tự) */
  { ten: "Bộ đồ mặc nhà dài tay cotton organic co giãn bốn chiều họa tiết khủng long xanh cho bé trai", dm: "Bộ mặc nhà", kenh: [0.4, 0.45, 0.15], gia: 199000, von: 0.41, rate: 2.5, ngayHang: 48, ma: ["3-4T / Xanh", "4-5T / Xanh", "5-6T / Xanh"] },
  /* 16 — chỉ bán trên một kênh (TikTok) */
  { ten: "Váy công chúa Elsa livestream", dm: "Váy", kenh: [0, 1, 0], gia: 259000, von: 0.44, rate: 4, ngayHang: 28, ma: cheo(["3-4T", "4-5T", "5-6T", "6-7T"], ["Xanh ngọc"]) },
  /* 17 — chỉ bán trực tiếp tại shop */
  { ten: "Combo tất len 5 đôi Chim Cánh Cụt", dm: "Phụ kiện", kenh: [0, 0, 1], gia: 119000, von: 0.36, rate: 1.7, ngayHang: 60, ma: ["Size S / Mix màu", "Size M / Mix màu"] },
  /* 18 — kỳ này GIẢM MẠNH so cùng kỳ */
  { ten: "Áo khoác lông Gấu Bông", dm: "Áo khoác", kenh: [0.4, 0.45, 0.15], gia: 299000, von: 0.44, rate: 4, hsNay: 0.28, hsTruoc: 2.4, ngayHang: 40, ma: cheo(["2-3T", "3-4T", "4-5T"], ["Nâu", "Kem"]).slice(0, 5) },
  /* 19–26 — nền cho bảng đủ dày */
  { ten: "Bộ thun lạnh Cá Voi", dm: "Bộ mặc nhà", kenh: [0.5, 0.3, 0.2], gia: 129000, von: 0.4, rate: 6, ngayHang: 30, ma: cheo(["2-3T", "3-4T", "4-5T", "5-6T", "6-7T"], ["Xanh"]) },
  { ten: "Váy Tutu Kẹo Ngọt", dm: "Váy", kenh: [0.35, 0.5, 0.15], gia: 219000, von: 0.41, rate: 5.5, ngayHang: 25, ma: cheo(["2-3T", "3-4T", "4-5T", "5-6T"], ["Hồng"]) },
  { ten: "Khăn xô sơ sinh Mây Hồng (bộ 4 chiếc)", dm: "Đồ sơ sinh", kenh: [0.5, 0.3, 0.2], gia: 99000, von: 0.35, rate: 3, ngayHang: 90, ma: ["Set 4 / Hồng", "Set 4 / Xanh"] },
  { ten: "Bộ body chip Ong Vàng", dm: "Đồ sơ sinh", kenh: [0.45, 0.4, 0.15], gia: 119000, von: 0.37, rate: 5, ngayHang: 18, ma: cheo(["0-3M", "3-6M", "6-12M", "1-2T"], ["Vàng"]) },
  { ten: "Balo mầm non Khủng Long", dm: "Phụ kiện", kenh: [0.4, 0.4, 0.2], gia: 189000, von: 0.39, rate: 2, ngayHang: 110, ma: ["Nhỏ / Xanh lá", "Nhỏ / Cam", "Vừa / Xanh lá"] },
  { ten: "Áo gile len Hoa Cúc", dm: "Áo khoác", kenh: [0.45, 0.35, 0.2], gia: 239000, von: 0.42, rate: 0, ngayHang: null, ma: ["3-4T / Vàng", "4-5T / Vàng", "5-6T / Vàng"], ton: [30, 36, 40] },
  { ten: "Quần legging cotton kẻ sọc", dm: "Bộ mặc nhà", kenh: [0.4, 0.4, 0.2], gia: 89000, von: 0.4, rate: 3.5, ngayHang: 60, ma: ["2-3T / Đen", "3-4T / Đen", "4-5T / Đen", "5-6T / Đen"], nguong: [null, 12, null, null], tonGhi: [null, 9, null, null] },
  { ten: "Bộ quần áo thu đông Hươu Nâu", dm: "Bộ mặc nhà", kenh: [0.45, 0.4, 0.15], gia: 249000, von: 0.43, rate: 4.5, ngayHang: 12, ma: cheo(["2-3T", "3-4T", "4-5T"], ["Nâu", "Be"]), nguong: [10, 10, null, null, null, null] },
];
