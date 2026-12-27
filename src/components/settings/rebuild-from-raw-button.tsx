"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { dungLaiTuKhoTho } from "@/lib/actions/data-admin";
import { getLatestSync } from "@/lib/actions/sync";
import { LOI_DUNG_LAI_THAT_BAI, type LatestSync } from "@/lib/actions/sync-types";

/** Nhịp hỏi nhật ký đồng bộ — cùng nhịp với nút "Đồng bộ ngay". */
const POLL_MS = 5000;

/** Trần chờ; khớp mốc `withSyncLog` chuyển log RUNNING treo thành ERROR (15 phút). */
const TIMEOUT_MS = 15 * 60_000;

/**
 * Lời gọi đã ném mà ngần này lượt hỏi ĐƯỢC vẫn không thấy dòng mang mã ⇒ lượt chưa từng chạy. Server mở dòng nhật ký
 * ngay khi nhận việc, nên ba nhịp (khoảng 15 giây) là dư cho một yêu cầu đã tới nơi.
 */
const SO_LUOT_HOI_KHONG_CO_DONG = 3;

/**
 * Lời gọi đã ném mà ngần này lượt hỏi LIÊN TIẾP cũng hỏng (mất mạng hẳn, tab mở từ trước lần deploy) ⇒ thôi theo dõi và
 * mở khoá hộp thoại. Lúc này KHÔNG biết gì về lượt chạy, nên không được nói là chưa chạy hay đã hỏng.
 */
const SO_LUOT_HOI_LOI_LIEN_TIEP = 6;

/** Hạn của một lượt hỏi sau khi lời gọi đã ném — quá hạn tính như lỗi mạng, để một lượt treo không chặn mọi nhịp sau. */
const HAN_MOT_LUOT_HOI_MS = 10_000;

/** Lời hứa `p`, nhưng bị từ chối nếu quá `ms` chưa xong. */
function coHan<T>(p: Promise<T>, ms: number): Promise<T> {
  let hen: ReturnType<typeof setTimeout>;
  const hetHan = new Promise<never>((_, tuChoi) => {
    hen = setTimeout(() => tuChoi(new Error("Quá hạn chờ")), ms);
  });
  return Promise.race([p, hetHan]).finally(() => clearTimeout(hen));
}

/**
 * "Dựng lại từ kho thô" — đọc lại bản gốc trong kho thô để dựng lại đơn hàng và số liệu Tiền đã về.
 * KHÔNG dựng lại sản phẩm/tồn kho (tồn do đồng bộ + webhook lo, xem `dungLaiGiaoDichTuKhoTho`).
 *
 * CHỈ 1 bước xác nhận (không gõ tên shop): lượt dựng lại chỉ upsert, không xoá gì và chạy lại được
 * bao nhiêu lần cũng ra cùng kết quả — chốt nặng tay ở đây chỉ làm chủ shop ngại bấm đúng nút cần
 * bấm khi số liệu thiếu.
 *
 * KẾT LUẬN THEO NHẬT KÝ, KHÔNG theo lời gọi: lượt quét cả bảng có thể chạy quá ~100s và bị
 * Cloudflare cắt kết nối, lúc đó lời gọi báo lỗi trong khi server vẫn đang chạy. Nên sau khi bấm,
 * component poll đúng dòng `SyncLog` mang MÃ của lần bấm này (đã hết RUNNING) — lượt đêm, "Đồng bộ ngay" và
 * lượt dựng lại khác ghi cùng kind, không lọc là lấy nhầm kết cục của họ. Cố ý không so `startedAt` (giờ server)
 * với đồng hồ máy khách: lệch giờ là kết luận sai hoặc chờ hết 15 phút.
 * Lời gọi NÉM (mất mạng, Cloudflare cắt) thì chỉ báo nhẹ rồi theo dõi tiếp bằng mã, tới khi có kết cục thật hoặc
 * chắc là lượt chưa từng tới server (`SO_LUOT_HOI_KHONG_CO_DONG`), hoặc không theo dõi được nữa
 * (`SO_LUOT_HOI_LOI_LIEN_TIEP`).
 * Dựng lại là MỘT request, một dòng (khác nút "Đồng bộ ngay": workflow nhiều trang, phải chờ dòng bước
 * cuối). Lời gọi về trước thì dùng luôn số liệu chi tiết của nó; hai đường về
 * cùng lúc thì `luotTheoDoi` bảo đảm chỉ báo 1 lần.
 *
 * Nút bị khoá khi có lượt đồng bộ / dựng lại đang chạy (server cũng từ chối lượt thứ hai).
 */
export function RebuildFromRawButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [latest, setLatest] = useState<LatestSync>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Mã của lần bấm đang theo dõi; null = đã kết luận. */
  const luotTheoDoi = useRef<string | null>(null);

  const clearTimers = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    pollRef.current = null;
    timeoutRef.current = null;
  }, []);

  const napTrangThai = useCallback(() => {
    void getLatestSync("PANCAKE")
      .then((r) => setLatest(r.ok ? r.data : null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    napTrangThai();
    return clearTimers;
  }, [napTrangThai, clearTimers]);

  // Nút đang khoá vì một lượt PANCAKE khác: hỏi lại đều tới khi lượt đó xong, không thì chữ "Đang chạy…" kẹt tới lúc
  // tải lại trang.
  const luotKhacDangChay = !running && latest?.status === "RUNNING";
  useEffect(() => {
    if (!luotKhacDangChay) return;
    const hoi = setInterval(napTrangThai, POLL_MS);
    return () => clearInterval(hoi);
  }, [luotKhacDangChay, napTrangThai]);

  /** Chốt kết quả 1 lần duy nhất — lời gọi và vòng poll có thể cùng về, và phản hồi muộn của lần bấm
   * trước không được kết luận thay lần bấm sau. Luôn nạp lại trạng thái khoá nút theo MỌI lượt. */
  const ketLuan = useCallback(
    (maLuot: string, bao: () => void) => {
      if (luotTheoDoi.current !== maLuot) return;
      luotTheoDoi.current = null;
      clearTimers();
      setRunning(false);
      napTrangThai();
      bao();
    },
    [clearTimers, napTrangThai],
  );

  const dangKhoa = running || latest?.status === "RUNNING";

  function handleOpenChange(next: boolean) {
    // Đang chạy thì không cho đóng — đóng dialog không huỷ được lượt đã gửi đi.
    if (running) return;
    setOpen(next);
    if (next) napTrangThai(); // lượt đồng bộ đêm có thể vừa bắt đầu sau lần nạp trước
  }

  function handleConfirm() {
    const maLuot = crypto.randomUUID();
    luotTheoDoi.current = maLuot;
    setRunning(true);

    let loiGoiDaNem = false;
    let soLuotKhongCoDong = 0;
    let soLuotLoiLienTiep = 0;
    // Mỗi lúc chỉ MỘT lượt hỏi: Next xếp hàng server action, các lượt hỏi gửi trong lúc lời gọi dựng lại còn treo sẽ
    // dồn lại rồi về một loạt — đếm loạt đó là kết luận "chưa chạy" chỉ sau tích tắc. Giữ mã của lượt đang hỏi (0 = rảnh)
    // để lượt cũ về muộn không nhả chỗ của lượt mới.
    let luotDangHoi = 0;
    let maLuotHoi = 0;

    pollRef.current = setInterval(() => {
      if (luotDangHoi !== 0) return;
      const luotNay = ++maLuotHoi;
      luotDangHoi = luotNay;
      const hoiSauKhiNem = loiGoiDaNem;
      const hoi = getLatestSync("PANCAKE", maLuot);
      // Trước khi ném thì KHÔNG đặt hạn: lượt hỏi chờ sau lời gọi dựng lại là bình thường.
      void (hoiSauKhiNem ? coHan(hoi, HAN_MOT_LUOT_HOI_MS) : hoi)
        .then((r) => {
          soLuotLoiLienTiep = 0;
          if (!r.ok) {
            // Hết phiên / mất quyền: hỏi tiếp cũng không ra kết cục, đừng giữ hộp thoại tới hết 15 phút.
            if (hoiSauKhiNem) ketLuan(maLuot, () => toast.error(`Không đọc được nhật ký đồng bộ: ${r.error}`));
            return;
          }
          const l = r.data;
          if (!l) {
            if (hoiSauKhiNem && ++soLuotKhongCoDong >= SO_LUOT_HOI_KHONG_CO_DONG) {
              ketLuan(maLuot, () => toast.error("Lượt dựng lại chưa chạy trên máy chủ (mất kết nối lúc gửi) — bấm lại khi cần"));
            }
            return;
          }
          if (l.status === "RUNNING") return;
          ketLuan(maLuot, () => {
            if (l.status === "OK") {
              toast.success("Đã dựng lại xong — xem chi tiết ở khu Kết nối & Đồng bộ");
              setOpen(false);
              router.refresh();
            } else {
              toast.error(LOI_DUNG_LAI_THAT_BAI);
            }
          });
        })
        .catch(() => {
          // Lỗi mạng / quá hạn: không biết gì về lượt chạy, nhịp sau hỏi lại.
          if (hoiSauKhiNem && ++soLuotLoiLienTiep >= SO_LUOT_HOI_LOI_LIEN_TIEP) {
            ketLuan(maLuot, () =>
              toast.error(
                "Không theo dõi được lượt dựng lại, nó có thể vẫn đang chạy trên máy chủ — tải lại trang hoặc xem nhật ký ở khu Kết nối & Đồng bộ",
              ),
            );
          }
        })
        .finally(() => {
          if (luotDangHoi === luotNay) luotDangHoi = 0;
        });
    }, POLL_MS);

    timeoutRef.current = setTimeout(() => {
      ketLuan(maLuot, () =>
        toast.error("Lượt dựng lại chưa kết thúc — xem nhật ký ở khu Kết nối & Đồng bộ"),
      );
    }, TIMEOUT_MS);

    // KHÔNG await: mất kết nối giữa chừng không có nghĩa là lượt chạy thất bại, vòng poll ở trên mới
    // là căn cứ kết luận.
    void dungLaiTuKhoTho(maLuot)
      .then((res) => {
        if (!res.ok) {
          ketLuan(maLuot, () => toast.error(res.error));
          return;
        }
        const d = res.data;
        ketLuan(maLuot, () => {
          toast.success(
            `Đã dựng lại ${d.ordersUpserted} đơn và ${d.adsExpensesUpserted} dòng chi tiêu quảng cáo; ` +
              `Tiền đã về: ${d.settlementsUpserted} sao kê, ${d.adsUpserted} khoản quảng cáo, ` +
              `${d.paymentsUpserted} lệnh rút tiền, ${d.shopeeUpserted} dòng ví Shopee; ` +
              `Quảng cáo TikTok: ${d.hoaDonAdsUpserted} hoá đơn, ${d.tinDungAdsUpserted} dòng tín dụng tặng`,
          );
          if (d.soCanhBao > 0) {
            toast.warning(`${d.soCanhBao} cảnh báo: ${d.canhBao.join(" · ")}`);
          }
          setOpen(false);
          router.refresh();
        });
      })
      .catch(() => {
        // Lời gọi ném (mất mạng, Cloudflare cắt kết nối quá ~100s) KHÔNG nói gì về lượt chạy: báo nhẹ rồi để vòng hỏi
        // theo mã kết luận. Không kẹt tới 15 phút: lượt chưa từng tới server thì vòng hỏi tự nhận ra.
        if (luotTheoDoi.current !== maLuot) return;
        loiGoiDaNem = true;
        luotDangHoi = 0; // lượt hỏi gửi trước lúc ném có thể treo theo — đừng để nó chặn các nhịp sau
        toast.info("Mất kết nối với lượt dựng lại — đang theo dõi tiếp kết quả trên máy chủ");
      });
  }

  return (
    <>
      <Button type="button" variant="outline" disabled={dangKhoa} onClick={() => handleOpenChange(true)}>
        {dangKhoa ? "Đang chạy…" : "Dựng lại từ kho thô"}
      </Button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Dựng lại từ kho thô</DialogTitle>
            <DialogDescription>
              Đọc lại toàn bộ bản gốc đang lưu trong kho thô và dựng lại đơn hàng, số liệu Tiền đã về
              cùng chi tiêu quảng cáo.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2 text-sm text-muted-foreground">
            <p>
              Không xóa gì và bấm lại nhiều lần cũng an toàn. Giá vốn nhập tay, chi phí nhập tay và
              cài đặt giữ nguyên.
            </p>
            <p>
              Sản phẩm và tồn kho <strong className="text-ink">không</strong> bị lượt này chạm tới —
              tồn kho do đồng bộ và webhook Pancake giữ cho khớp.
            </p>
            <p>
              Đơn cũ hơn khoảng thời gian kho thô còn giữ thì không dựng lại được — phần đó chỉ phục
              hồi bản sao lưu mới có. Chi phí nhập tay cũng không dựng lại được.
            </p>
            {running && (
              <p className="text-warning">
                Đang chạy, có thể mất vài phút — đóng trang cũng không sao, lượt chạy vẫn tiếp tục và
                kết quả được ghi vào nhật ký đồng bộ.
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={running}
              onClick={() => handleOpenChange(false)}
            >
              Hủy
            </Button>
            <Button type="button" disabled={running} onClick={handleConfirm}>
              {running ? "Đang dựng lại…" : "Dựng lại"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
