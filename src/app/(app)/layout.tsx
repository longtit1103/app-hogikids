import { ShellChrome } from "@/components/shell/shell-chrome";
import { hrefDuocPhep } from "@/components/shell/nav-config";
import { DateRangeProvider } from "@/components/shell/date-range-provider";
import { TuLamMoiKhiCoDuLieuMoi } from "@/components/shell/tu-lam-moi-khi-co-du-lieu-moi";
import { docDauLuiBan } from "@/lib/backup/dau-lui-ban";
import { docTrangThaiSaoLuu } from "@/lib/backup/doc-trang-thai-sao-luu";
import { saoLuuCanBaoDong } from "@/lib/backup/trang-thai-sao-luu";
import { hasBronzeBacklog } from "@/lib/bronze/bronze-only";
import { canhBaoTrungMocBanner } from "@/lib/bronze/dem-trung-moc-phien-ban-bang-tien";
import { chuanHoaLuaChonDaLuu } from "@/lib/date-range-cookie";
import { docLuaChonDaLuu } from "@/lib/date-range-cookie-server";
import { clampRangeEndToNow, resolveRangePreset } from "@/lib/date-range";
import { docMocDuLieu } from "@/lib/lam-moi/doc-moc-du-lieu";
import { boQuaLoiCanhBao, docTinHieuNhacViec } from "@/lib/nhac-viec/doc-tin-hieu-nhac-viec";
import { getRecentDataErrorKinds, getTrungMocBronzeTien } from "@/lib/queries/sync-health";
import { coQuyen, laChuShop } from "@/lib/quyen/nguoi-dung-phien";
import { yeuCauQuyenTrang } from "@/lib/quyen/cong-trang";
import { docMaDaBanThieuGiaVon } from "@/lib/san-pham/doc/doc-ma-da-ban-thieu-gia-von";
import { docShopProfile } from "@/lib/shop-profile/doc-shop-profile";
import { loaiNhacCoTrongViecCanLam } from "@/lib/tai-chinh/gom-viec-can-lam";
import { quyenTaiChinh } from "@/lib/tai-chinh/quyen-tai-chinh";

/**
 * Shared shell for every authenticated screen: guards the route with `yeuCauQuyenTrang("/")` (chỉ
 * đòi đăng nhập — KHÔNG đòi quyền module, vì `/khong-co-quyen` cũng nằm trong shell này và đòi quyền
 * ở đây sẽ thành vòng lặp chuyển hướng), rồi dựng sidebar + top bar. Mọi nguồn cảnh báo chỉ tải khi
 * người dùng CÓ quyền xem khối đó: không tải thì cũng không lộ số (giá vốn, quỹ, sao lưu) qua banner.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const nd = await yeuCauQuyenTrang("/");
  const coGiaVon = coQuyen(nd, "san-pham:xem") && coQuyen(nd, "gia-von-loi-nhuan:xem");
  const coCaiDat = coQuyen(nd, "cai-dat:xem");
  // Lựa chọn khoảng ngày đã lưu (cookie, đã kiểm hình) — cùng nguồn 6 trang dùng để dựng số liệu,
  // truyền xuống bộ chọn để nhãn không lệch số (#254).
  const luaChonDaLuu = await docLuaChonDaLuu();
  // Kỳ của số đỏ "Sản phẩm": đúng kỳ mà thẻ việc "Đã bán mà chưa có giá vốn" tính khi trang mở không kèm `?tu&den` (cookie,
  // không có ⇒ "Tháng này"), kẹp về hôm nay như loader của trang — hai nơi cùng một con số.
  const bayGio = new Date();
  const kySoDo = clampRangeEndToNow(luaChonDaLuu?.range ?? resolveRangePreset("this_month", bayGio), bayGio);
  const [
    shop,
    missingCostCount,
    dataErrorKinds,
    bronzeBacklog,
    trungMocBronze,
    trangThaiSaoLuu,
    tinHieu,
    dangLuiBanTu,
    mocLucDung,
  ] = await Promise.all([
    docShopProfile().catch(boQuaLoiCanhBao("shopProfile", { shopName: "HogiKids", shopPhone: null, shopLogoPath: null })),
    // Hàm đếm nằm SAU cổng `coGiaVon`: số đỏ lọc theo `costPrice = 0` nên chính con số là thông tin giá vốn — thiếu quyền
    // thì KHÔNG gọi hàm (không chỉ che số).
    coGiaVon
      ? docMaDaBanThieuGiaVon(kySoDo).then((ma) => ma.length, boQuaLoiCanhBao("thieuGiaVon", 0))
      : Promise.resolve(0),
    // CHỈ kind ảnh hưởng số liệu — BACKUP cố ý đứng ngoài nhánh này (nó có nhánh banner RIÊNG
    // ngay dưới, vì backup hỏng không làm thiếu số liệu), xem `NON_DATA_SYNC_KINDS`.
    coCaiDat
      ? getRecentDataErrorKinds().catch(boQuaLoiCanhBao<Awaited<ReturnType<typeof getRecentDataErrorKinds>>>("loiDongBo", []))
      : Promise.resolve([]),
    coCaiDat ? hasBronzeBacklog().catch(boQuaLoiCanhBao("bronzeBacklog", false)) : Promise.resolve(false),
    // Kho thô tiền TikTok còn khoá trùng thứ tự phiên bản: phép đếm quét cả bốn bảng nên đi qua cache ngắn trong bộ nhớ
    // (`getTrungMocBronzeTien`, lý do ở đó) — KHÔNG gọi thẳng `demTongTrungMocBangTien` ở layout.
    coCaiDat
      ? getTrungMocBronzeTien().catch(boQuaLoiCanhBao<Awaited<ReturnType<typeof getTrungMocBronzeTien>>>("trungMocBronzeTien", []))
      : Promise.resolve([]),
    // Sao lưu có nhánh banner riêng: bỏ BACKUP khỏi cảnh báo số liệu mà không đặt gì thay thế
    // thì một lượt backup hỏng chỉ còn dấu vết ở /cai-dat — chủ shop không vào đó mỗi ngày, mà
    // đây đúng là tín hiệu phải biết TRƯỚC khi cần tới bản phục hồi.
    // Sao lưu/phục hồi là việc riêng của chủ shop ⇒ chỉ OWNER nạp trạng thái.
    laChuShop(nd) ? docTrangThaiSaoLuu().catch(boQuaLoiCanhBao("saoLuu", null)) : Promise.resolve(null),
    // Bốn tín hiệu nhắc việc tài chính (giá vốn lệch, kỳ vay chờ, phiếu nhập chưa ghi, quỹ sắp cạn): MỘT nguồn
    // `docTinHieuNhacViec` dùng chung với "Việc cần làm" của trang Tài chính — cùng cổng quyền, tự bắt lỗi từng
    // nguồn bên trong (không bao giờ reject nên không kéo sập `Promise.all` chung). Lý do chỉ đọc ô `Setting` đã chốt
    // cho giá vốn/phiếu nhập: xem doc-comment của hàm.
    docTinHieuNhacViec(nd),
    // Dấu lùi bản phân quyền: việc của người vận hành máy chủ (chủ shop) ⇒ chỉ OWNER đọc — 1 dòng
    // `Setting` theo khoá chính.
    laChuShop(nd) ? docDauLuiBan().catch(boQuaLoiCanhBao("dauLuiBan", null)) : Promise.resolve(null),
    // Mốc dữ liệu lúc dựng khung: trang đang mở so với nó để biết khi nào cần tự đổi số.
    docMocDuLieu().catch(boQuaLoiCanhBao("mocDuLieu", null)),
  ]);

  return (
    <DateRangeProvider luaChonDaLuu={luaChonDaLuu ? chuanHoaLuaChonDaLuu(luaChonDaLuu) : null}>
      <ShellChrome
        shopName={shop.shopName}
        missingCostCount={missingCostCount}
        dataSyncHasError={dataErrorKinds.length > 0}
        syncHasBacklog={bronzeBacklog}
        trungMocBronzeTien={canhBaoTrungMocBanner(trungMocBronze)}
        saoLuuCoVanDe={trangThaiSaoLuu ? saoLuuCanBaoDong(trangThaiSaoLuu.muc) : false}
        lechGiaVon={tinHieu.lechGiaVon}
        soKhoanVayCoKyCho={tinHieu.soKhoanVayCoKyCho}
        phieuNhapChuaGhi={tinHieu.phieuNhapChuaGhi}
        canhBaoSapCanQuy={tinHieu.canhBaoSapCanQuy}
        hrefDuocPhep={hrefDuocPhep(nd)}
        nguoiDung={{ email: nd.email, tenHienThi: nd.tenHienThi }}
        choPhepDongBo={coQuyen(nd, "cai-dat:sua")}
        choPhepDuyetGiaVon={coQuyen(nd, "san-pham:sua") && coGiaVon}
        dangLuiBanTu={dangLuiBanTu}
        // Dòng dải vàng đã có trong "Việc cần làm" của người xem ⇒ ẩn trên `/tai-chinh` (thuần, theo quyền — không truy vấn).
        anNhacTaiTaiChinh={[...loaiNhacCoTrongViecCanLam(quyenTaiChinh(nd))]}
      >
        <TuLamMoiKhiCoDuLieuMoi mocLucDung={mocLucDung} />
        {children}
      </ShellChrome>
    </DateRangeProvider>
  );
}
