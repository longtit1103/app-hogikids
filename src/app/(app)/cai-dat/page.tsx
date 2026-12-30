import type { ReactNode } from "react";

import { AnchorTabs, type AnchorTab } from "@/components/settings/anchor-tabs";
import { CanhBaoQuyenN8n } from "@/components/settings/canh-bao-quyen-n8n";
import { ChannelsSection } from "@/components/settings/channels-section";
import { DataSection } from "@/components/settings/data-section";
import { ExpenseCategoriesSection } from "@/components/settings/expense-categories-section";
import { SecuritySection } from "@/components/settings/security-section";
import { ShopInfoSection } from "@/components/settings/shop-info-section";
import { StockThresholdSection } from "@/components/settings/stock-threshold-section";
import { SyncSection } from "@/components/settings/sync-section";
import { KhoaKetNoiSection } from "@/components/settings/khoa-ket-noi/khoa-ket-noi-section";
import { TokenExpiryPanel } from "@/components/settings/token-expiry-panel";
import { DoiChieuDonKhoSection } from "@/components/settings/doi-chieu-don-kho-section";
import { DonKetBronzeSection } from "@/components/settings/don-ket-bronze-section";
import { KetNoiN8nSection } from "@/components/settings/ket-noi-n8n/ket-noi-n8n-section";
import { WebhookEventsSection } from "@/components/settings/webhook-events-section";
import { layCauHinhShop, tenShopTheoId } from "@/lib/ket-noi/cau-hinh-shop";
import { docTrangThaiKetNoiN8n } from "@/lib/n8n/provision/kiem-tra-va-trang-thai-n8n";
import { coDuLieuGiaoDich, demAdsMoCoi, demChiPhiKhongDungLai, demDonMoCoi } from "@/lib/actions/data-admin";
import { docMocM } from "@/lib/no-phai-tra/cong-bat-no-phai-tra";
import { docTrangThaiSaoLuu } from "@/lib/backup/doc-trang-thai-sao-luu";
import { docQuyenDocN8n } from "@/lib/n8n/quyen-doc-kho-khoa";
import { KET_CUC_CAN_XEM } from "@/lib/ingest/webhook-processor";
import { prisma } from "@/lib/prisma";
import { docNhatKyDongBoGanNhat } from "@/lib/queries/sync-health";
import { yeuCauQuyenTrang } from "@/lib/quyen/cong-trang";
import { coQuyen, laChuShop } from "@/lib/quyen/nguoi-dung-phien";
import {
  KEY_MOC_KIEM_GIA_VON,
  KEY_SO_LECH_GIA_VON,
  trangThaiLechGiaVon,
} from "@/lib/gia-von/trang-thai-lech-gia-von";
import { KEY_MOC_VA_TON_KHO, tinhTrangVaTonKho } from "@/lib/ingest/stock-resync-status";
import { docTrangThaiKhoaKetNoi } from "@/lib/ket-noi/doc-trang-thai-khoa-ket-noi";
import { docTrangThaiWebhookPancake } from "@/lib/ket-noi/webhook-pancake-info";
import { KEY_HAN_TOKEN, tinhHanToken } from "@/lib/tokens/token-expiry";
import { doiChieuDonKhoVsSan } from "@/lib/reports/doi-chieu-don-kho";
import { demCanXem, demTonDong, dsDonCanXem } from "@/lib/bronze/ket-cuc-silver";
import { QUA_HAN_PHUT } from "@/lib/bronze/doi-soat-don-con-do";
import { PageTitle } from "@/components/shell/page-title";
import { docShopProfile } from "@/lib/shop-profile/doc-shop-profile";

/**
 * Anchor id CHỐT theo thứ tự — `#ket-noi` phải khớp NGUYÊN VĂN href
 * `/cai-dat#ket-noi` mà phase 4 `expense-table.tsx` và phase 5
 * `channel-ads-expenses-tab.tsx` đã dùng cho "Xem log" dòng ADS_API (đã
 * verify grep 2 file đó trước khi viết file này — không tự đổi tên anchor).
 */
const SETTINGS_TABS: AnchorTab[] = [
  { id: "thong-tin", label: "Thông tin shop" },
  { id: "kenh", label: "Kênh bán" },
  { id: "danh-muc-chi-phi", label: "Danh mục chi phí" },
  { id: "nguong-ton", label: "Ngưỡng tồn" },
  { id: "ket-noi", label: "Kết nối & Đồng bộ" },
  { id: "du-lieu", label: "Dữ liệu" },
  { id: "bao-mat", label: "Bảo mật" },
];

/** Mục neo chỉ chủ shop thấy (khoá kết nối/n8n, sao lưu/phục hồi/xoá dữ liệu). */
const MUC_CHI_CHU_SHOP: readonly string[] = ["du-lieu"];

/**
 * Bọc khối SỬA (kênh, danh mục, ngưỡng, thông tin shop): người chỉ có `cai-dat:xem` vẫn thấy cấu hình
 * nhưng mọi ô nhập/nút trong khối bị khoá — `<fieldset disabled>` khoá cả `input`/`button`/`select`
 * bên trong mà không phải sửa từng section. Bảo vệ thật nằm ở cổng action (có nhật ký); đây chỉ là
 * trải nghiệm, để người xem không gõ rồi mới bị từ chối.
 */
function KhoiSua({ choPhepSua, children }: { choPhepSua: boolean; children: ReactNode }) {
  if (choPhepSua) return <>{children}</>;
  return (
    <fieldset disabled aria-label="Chỉ xem" className="contents">
      <p className="pb-3 text-xs text-muted-foreground">Bạn chỉ có quyền xem mục này.</p>
      {children}
    </fieldset>
  );
}

/** 1 card `id`-anchor dùng chung cho cả 7 section — Task sau chỉ thay `children`. */
function SettingsSectionCard({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-6 rounded-xl border border-hairline bg-surface-card p-6">
      <div className="flex flex-col gap-1 pb-4">
        <h2 className="font-serif text-lg text-ink">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}

export default async function CaiDatPage() {
  const nd = await yeuCauQuyenTrang("/cai-dat", "cai-dat:xem");
  const laChu = laChuShop(nd);
  const choPhepSua = coQuyen(nd, "cai-dat:sua");
  // Số mã lệch giá vốn thuộc vùng giá vốn (cùng luật banner layout) — thiếu quyền ⇒ không đọc, không in.
  const coGiaVon = coQuyen(nd, "gia-von-loi-nhuan:xem");
  // Khối chỉ chủ shop: thiếu quyền ⇒ KHÔNG query (không phải "tải hết rồi ẩn") — gồm trạng thái khoá
  // kết nối/n8n, sao lưu và các phép đếm của khối xoá dữ liệu.
  const chiChu = <T,>(tai: () => Promise<T>): Promise<T | null> => (laChu ? tai() : Promise.resolve(null));

  // Map shop id → tên hiển thị cho các khối webhook/đơn-kẹt. Chưa cấu hình shop ID thì để rỗng
  // (các khối hiện id thô) — trang Cài đặt là NƠI người dùng điền cấu hình, không được chết vì
  // thiếu chính nó.
  const tenShop = await layCauHinhShop()
    .then((ch) => tenShopTheoId(ch))
    .catch(() => ({}) as Record<string, string>);

  // Webhook Pancake pha 2 — đếm 7 ngày theo kết cục xử lý + sự kiện lạ/lỗi cần người xem.
  // CHỈ đếm source=webhook (dòng live): kho nạp bù (file/db-cu) cố ý KHÔNG xử lý nên đếm vào
  // "chưa xử lý" sẽ báo động giả. KHÔNG kéo cột payload (TEXT to) về server component.
  const tuNgay = new Date(Date.now() - 7 * 86_400_000);

  const [
    shop,
    channels,
    categories,
    settings,
    syncLogs,
    trangThaiSaoLuu,
    hasData,
    donMoCoi,
    chiPhiKhongDungLai,
    adsMoCoi,
    noPhaiTraDangBat,
    demWebhook,
    suKienCanXem,
    doiChieuKho,
    tonDongDon,
    tongDonCanXem,
    donKetCanXem,
    quyenN8n,
    trangThaiKhoaKetNoi,
    webhookPancake,
    trangThaiN8n,
  ] = await Promise.all([
    docShopProfile(),
    prisma.channel.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.expenseCategory.findMany({ include: { _count: { select: { expenses: true } } } }),
    // CHỈ lấy đúng key trang này hiển thị — Setting cũng chứa access/refresh token thô của
    // Meta/TikTok, `findMany()` không lọc sẽ kéo hết token về server component vô ích.
    // `KEY_HAN_TOKEN` chỉ gồm các mốc `*ExpireAt`, KHÔNG có key token nào (test khoá điều này).
    // KHÔNG còn "lastBackupAt" — nguồn trạng thái sao lưu nay DUY NHẤT là SyncLog kind BACKUP
    // (xem `docTrangThaiSaoLuu()` ngay bên dưới).
    prisma.setting.findMany({
      where: {
        key: {
          in: [
            "defaultLowStockThreshold",
            KEY_MOC_VA_TON_KHO,
            ...(coGiaVon ? [KEY_SO_LECH_GIA_VON, KEY_MOC_KIEM_GIA_VON] : []),
            ...KEY_HAN_TOKEN,
          ],
        },
      },
    }),
    docNhatKyDongBoGanNhat(),
    // Trạng thái sao lưu đọc RIÊNG dòng BACKUP mới nhất, KHÔNG lấy từ `syncLogs` (take: 10) ở
    // trên — lý do + truy vấn nằm trong `lib/backup/doc-trang-thai-sao-luu.ts` (tách ra khỏi page
    // để test khoá được đường đọc này).
    chiChu(docTrangThaiSaoLuu),
    // Phạm vi của `hasData` + `donMoCoi` + `chiPhiKhongDungLai` + `adsMoCoi` nằm trong `data-admin.ts`
    // cùng chỗ
    // với `deleteAllData` — để lượt xóa và lượt đếm không bao giờ lệch danh sách bảng.
    chiChu(coDuLieuGiaoDich),
    chiChu(demDonMoCoi),
    chiChu(demChiPhiKhongDungLai),
    chiChu(demAdsMoCoi),
    // Đã bật Nợ phải trả chưa (có mốc M): lượt xoá gỡ mốc này ⇒ dialog phải cảnh báo đỏ. Setting hỏng
    // (không đọc được ngày) vẫn là "có dòng" ⇒ coi như đã bật, lượt xoá vẫn gỡ dòng đó.
    chiChu(() => docMocM().then((m) => m !== null, () => true)),
    prisma.rawPancakeWebhookEvent.groupBy({
      by: ["processedAs"],
      where: { source: "webhook", receivedAt: { gte: tuNgay } },
      _count: { _all: true },
    }),
    // CÙNG cửa sổ 7 ngày với dòng đếm: lỗi 3 tuần trước còn nằm trong hộp đỏ trong khi dòng đếm
    // nói "mọi sự kiện đều được nhận diện" là hai thông điệp đá nhau trên cùng một khối.
    // `processedAs: null` = ghi kết cục thất bại — cũng phải hiện.
    prisma.rawPancakeWebhookEvent.findMany({
      where: {
        source: "webhook",
        receivedAt: { gte: tuNgay },
        OR: [{ processedAs: { in: [...KET_CUC_CAN_XEM] } }, { processedAs: null }],
      },
      orderBy: { receivedAt: "desc" },
      take: 8,
      select: { id: true, shopId: true, receivedAt: true, processedAs: true, processedNote: true },
    }),
    // So đơn sàn với bản sao trong Kho Tổng — lưới an toàn chống mất đơn âm thầm khi sàn ngừng
    // trả đơn cũ (log đồng bộ vẫn xanh trong ca đó). Đo prod: ~110ms trên 517 bản sao.
    // Chưa cấu hình shop ID ⇒ hàm này throw. Trang Cài đặt là NƠI điền cấu hình — sập ở đây là
    // bế tắc gà–trứng cho bản clone. Trả null, section tự hiện "chưa cấu hình".
    doiChieuDonKhoVsSan().catch(() => null),
    // Đơn đã land kho thô mà CHƯA dựng xong Sổ — dấu kết cục theo từng dòng, đọc thẳng trạng thái
    // hiện tại nên tự tắt khi hết. `QUA_HAN_PHUT` khớp ngưỡng lượt đối soát đêm bỏ qua dòng vừa land.
    demTonDong(QUA_HAN_PHUT),
    // TỔNG THẬT đơn cần xem (không LIMIT) cho badge; `dsDonCanXem` chỉ lấy 20 dòng đầu để hiển thị.
    demCanXem(),
    dsDonCanXem(20),
    // Lớp phòng thủ THỨ HAI cho quyền đọc kho khoá của n8n: code đã cấp lại quyền sau mỗi lượt
    // phục hồi đi qua app, nhưng nạp tay bằng psql hay dựng lại cụm theo runbook DR thì không.
    // Mất quyền = 10 workflow chết câm trong khi app vẫn xanh. Một lượt đọc catalog, tự im ở DB test.
    chiChu(docQuyenDocN8n),
    // Khóa kết nối 4 nguồn — hàm này là TẦNG CHE duy nhất: trường bí mật chỉ trả đuôi 4 ký tự,
    // giá trị đầy đủ không bao giờ rời server (test khóa trong khoa-ket-noi-khong-lo-secret).
    chiChu(docTrangThaiKhoaKetNoi),
    // Webhook Pancake không có khóa để điền — khối chỉ hiện URL dán vào Pancake + mốc sự kiện
    // gần nhất từng shop (đo webhook còn sống).
    chiChu(docTrangThaiWebhookPancake),
    chiChu(docTrangThaiKetNoiN8n),
  ]);
  const defaultLowStockThreshold = Number(
    settings.find((s) => s.key === "defaultLowStockThreshold")?.value ?? "5",
  );
  const hanToken = tinhHanToken(new Map(settings.map((s) => [s.key, s.value])));
  const vaTonKho = tinhTrangVaTonKho(settings.find((s) => s.key === KEY_MOC_VA_TON_KHO)?.value);
  const lechGiaVon = trangThaiLechGiaVon(
    settings.find((s) => s.key === KEY_SO_LECH_GIA_VON)?.value,
    settings.find((s) => s.key === KEY_MOC_KIEM_GIA_VON)?.value,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <PageTitle title="Cài đặt">
          <p className="text-sm text-muted-foreground">Cấu hình shop, kênh bán và dữ liệu</p>
        </PageTitle>
        <AnchorTabs tabs={SETTINGS_TABS.filter((t) => laChu || !MUC_CHI_CHU_SHOP.includes(t.id))} />
      </div>

      <SettingsSectionCard
        id="thong-tin"
        title="Thông tin shop"
        description="Tên shop, số điện thoại và logo hiển thị trên toàn app."
      >
        <KhoiSua choPhepSua={choPhepSua}>
          <ShopInfoSection
            shopName={shop.shopName}
            shopPhone={shop.shopPhone}
            shopLogoPath={shop.shopLogoPath}
          />
        </KhoiSua>
      </SettingsSectionCard>

      <SettingsSectionCard
        id="kenh"
        title="Kênh bán"
        description="Bật/tắt kênh, phí sàn, phí thanh toán và màu nhận diện."
      >
        <KhoiSua choPhepSua={choPhepSua}>
          <ChannelsSection
            channels={channels.map((c) => ({
              id: c.id,
              name: c.name,
              color: c.color,
              isActive: c.isActive,
              platformFeePct: c.platformFeePct,
              paymentFeePct: c.paymentFeePct,
            }))}
          />
        </KhoiSua>
      </SettingsSectionCard>

      <SettingsSectionCard
        id="danh-muc-chi-phi"
        title="Danh mục chi phí"
        description='Danh mục hệ thống + tùy chỉnh dùng cho modal "Thêm chi phí" ở mọi màn.'
      >
        <KhoiSua choPhepSua={choPhepSua}>
          <ExpenseCategoriesSection
            categories={categories.map((c) => ({
              id: c.id,
              name: c.name,
              isSystem: c.isSystem,
              isHidden: c.isHidden,
              expenseCount: c._count.expenses,
            }))}
          />
        </KhoiSua>
      </SettingsSectionCard>

      <SettingsSectionCard
        id="nguong-ton"
        title="Ngưỡng cảnh báo tồn mặc định"
        description="Áp dụng cho SKU chưa có ngưỡng riêng ở trang Sản phẩm."
      >
        <KhoiSua choPhepSua={choPhepSua}>
          <StockThresholdSection defaultLowStockThreshold={defaultLowStockThreshold} />
        </KhoiSua>
      </SettingsSectionCard>

      <SettingsSectionCard
        id="ket-noi"
        title="Kết nối & Đồng bộ"
        description="Hạn token, khóa kết nối 4 nguồn dữ liệu, trạng thái n8n, log đồng bộ Pancake/Meta/TikTok Ads."
      >
        <div className="flex flex-col gap-5">
          {/* TRÊN CÙNG khối: mất quyền đọc kho khoá thì mọi thứ dưới đây đứng im mà vẫn trông bình
              thường — log không có dòng mới cũng không có dòng đỏ. Tự ẩn khi quyền còn đủ. */}
          {laChu && quyenN8n && <CanhBaoQuyenN8n trangThai={quyenN8n} />}
          {/* Đặt TRƯỚC log đồng bộ: token hết hạn là nguyên nhân gốc của phần lớn lỗi trong log. */}
          <TokenExpiryPanel danhSach={hanToken} />
          {/* Ngay dưới bảng hạn token: thấy cảnh báo hết hạn là chỗ thay khóa nằm liền bên dưới. */}
          {laChu && trangThaiKhoaKetNoi && webhookPancake && (
            <KhoaKetNoiSection trangThai={trangThaiKhoaKetNoi} webhookPancake={webhookPancake} />
          )}
          {/* Ngay dưới khối khóa: cùng một mạch cấu hình — điền khóa nguồn xong là nối n8n rồi
              bấm Cài workflows, không phải đi tìm ở mục khác. */}
          {laChu && trangThaiN8n && <KetNoiN8nSection trangThai={trangThaiN8n} />}
          <WebhookEventsSection
            demTheoKetCuc={demWebhook.map((d) => ({ processedAs: d.processedAs, soLuong: d._count._all }))}
            canXem={suKienCanXem}
            vaTonKho={vaTonKho}
            lechGiaVon={lechGiaVon}
            hienGiaVon={coGiaVon}
            tenShop={tenShop}
          />
          {/* Sau webhook, trước log: log xanh KHÔNG chứng minh đủ đơn — phép so với bản sao
              trong kho mới chứng minh được, nên để cạnh nhau cho dễ đối chiếu. */}
          <DonKetBronzeSection
            pendingTotal={tonDongDon.tong}
            oldestPendingAt={tonDongDon.cuNhat}
            tongCanXem={tongDonCanXem}
            canXem={donKetCanXem}
            tenShop={tenShop}
          />
          <DoiChieuDonKhoSection ketQua={doiChieuKho} />
          <SyncSection syncLogs={syncLogs} />
        </div>
      </SettingsSectionCard>

      {laChu && trangThaiSaoLuu && hasData !== null && donMoCoi && chiPhiKhongDungLai && adsMoCoi && noPhaiTraDangBat !== null && (
        <SettingsSectionCard
          id="du-lieu"
          title="Dữ liệu"
          description="Sao lưu, phục hồi, dựng lại từ kho thô và xoá dữ liệu giao dịch."
        >
          <DataSection
            trangThaiSaoLuu={trangThaiSaoLuu}
            hasData={hasData}
            shopName={shop.shopName}
            donMoCoi={donMoCoi}
            chiPhi={chiPhiKhongDungLai}
            adsMoCoi={adsMoCoi}
            noPhaiTraDangBat={noPhaiTraDangBat}
          />
        </SettingsSectionCard>
      )}

      {/* Đổi mật khẩu của CHÍNH mình — hiện cho mọi người đã đăng nhập, không theo `cai-dat:*`. */}
      <SettingsSectionCard id="bao-mat" title="Bảo mật" description="Đổi mật khẩu đăng nhập.">
        <SecuritySection />
      </SettingsSectionCard>
    </div>
  );
}
