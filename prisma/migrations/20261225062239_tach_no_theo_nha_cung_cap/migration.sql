-- Tách nợ nhập hàng theo từng nơi: "NhaCungCap" (danh bạ nơi nợ), "PhieuNhapNoDong" (phần của mỗi nơi trong một
-- phiếu), "CashMovement"."nhaCungCapId" (khoản trả / hoàn thuộc nơi nào). CHỈ THÊM: không đọc, không sửa dòng cũ — còn nợ
-- từng phiếu, tổng nợ, quỹ, Lãi/Lỗ không đổi. Dòng tiền cũ giữ "nhaCungCapId" NULL = phần chưa tách. Ảnh app cũ chạy
-- được trên schema mới (không cột bắt buộc nào thêm vào bảng cũ).
BEGIN;

-- AlterTable
ALTER TABLE "CashMovement" ADD COLUMN     "nhaCungCapId" TEXT;

-- CreateTable
CREATE TABLE "NhaCungCap" (
    "id" TEXT NOT NULL,
    "ten" TEXT NOT NULL,
    "tenChuan" TEXT NOT NULL,
    "moTa" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NhaCungCap_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhieuNhapNoDong" (
    "id" TEXT NOT NULL,
    "phieuNhapId" TEXT NOT NULL,
    "nhaCungCapId" TEXT NOT NULL,
    "soTien" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhieuNhapNoDong_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NhaCungCap_tenChuan_key" ON "NhaCungCap"("tenChuan");

-- CreateIndex
CREATE INDEX "PhieuNhapNoDong_nhaCungCapId_idx" ON "PhieuNhapNoDong"("nhaCungCapId");

-- CreateIndex
CREATE UNIQUE INDEX "PhieuNhapNoDong_phieuNhapId_nhaCungCapId_key" ON "PhieuNhapNoDong"("phieuNhapId", "nhaCungCapId");

-- CreateIndex
CREATE INDEX "CashMovement_nhaCungCapId_idx" ON "CashMovement"("nhaCungCapId");

-- AddForeignKey
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_phieuNhapId_nhaCungCapId_fkey" FOREIGN KEY ("phieuNhapId", "nhaCungCapId") REFERENCES "PhieuNhapNoDong"("phieuNhapId", "nhaCungCapId") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PhieuNhapNoDong" ADD CONSTRAINT "PhieuNhapNoDong_phieuNhapId_fkey" FOREIGN KEY ("phieuNhapId") REFERENCES "PhieuNhapNo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhieuNhapNoDong" ADD CONSTRAINT "PhieuNhapNoDong_nhaCungCapId_fkey" FOREIGN KEY ("nhaCungCapId") REFERENCES "NhaCungCap"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Phần âm vô nghĩa. 0 được phép: nơi đã có dòng tiền trong phiếu thì dòng này không xoá được (khoá ngoại ghép) dù không còn
-- nợ phần nào; app chỉ nhận 0 cho đúng ca đó.
ALTER TABLE "PhieuNhapNoDong" ADD CONSTRAINT "PhieuNhapNoDong_so_tien_duong" CHECK ("soTien" >= 0);
ALTER TABLE "NhaCungCap" ADD CONSTRAINT "NhaCungCap_ten_khong_rong" CHECK (btrim("ten") <> '' AND btrim("tenChuan") <> '');
-- Nơi chỉ có nghĩa với tiền hàng. Khoá ngoại ghép bỏ qua dòng có "phieuNhapId" NULL nên phải chặn theo kind ở đây.
ALTER TABLE "CashMovement" ADD CONSTRAINT "CashMovement_nha_cung_cap_dung_cho" CHECK (
  "nhaCungCapId" IS NULL OR "kind" IN ('SUPPLIER_PAY', 'SUPPLIER_REFUND')
);

COMMIT;
