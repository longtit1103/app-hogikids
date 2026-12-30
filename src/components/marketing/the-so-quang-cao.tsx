/**
 * Bốn thẻ số của tab Quảng cáo, có so kỳ trước. Số lấy từ `tongQuangCao`; ở đây chỉ định dạng.
 * "Chi quảng cáo" là tiền trong Sổ chi phí; ba số còn lại dựa trên số TikTok tự báo nên bọc `<SoSanBao>`.
 */
import { huyHieuNeuCo, LuoiTheSo, TheSoMarketing } from "@/components/marketing/nguon-shop/the-so-marketing";
import { SoSanBao } from "@/components/marketing/so-san-bao";
import { formatSoDem, formatVnd } from "@/lib/format";
import type { TongQuangCao } from "@/lib/marketing/tong-quang-cao";

type MoTaThe = {
  khoa: keyof TongQuangCao;
  nhan: string;
  hoi: string;
  /** `null` = chi nhiều hay ít không tự nói lên tốt/xấu. */
  tangLaTot: boolean | null;
  sanBao: boolean;
  viet: (n: number) => React.ReactNode;
  /** Chữ nhỏ trước và sau số để thẻ đọc thành một câu. */
  cau?: readonly [string, string];
};

const MOT_LE = { minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;

const CAC_THE: readonly MoTaThe[] = [
  {
    khoa: "chi",
    nhan: "Chi quảng cáo",
    hoi: "Tiền quảng cáo mọi nguồn trong kỳ, lấy từ Sổ chi phí (đã gồm VAT).\nChưa trừ tín dụng TikTok tặng; Lãi/Lỗ mới trừ phần đó.",
    tangLaTot: null,
    sanBao: false,
    // In đủ số: đây là tiền thật trong sổ, "11 tr" trên điện thoại không đối chiếu được.
    viet: formatVnd,
  },
  {
    khoa: "donSan",
    nhan: "Đơn (sàn báo)",
    hoi: "Số đơn TikTok tự nhận là do quảng cáo GMV Max mang về, không phải đơn đếm từ Pancake.\nChỉ cần một chiến dịch thiếu số thì để “—”.",
    tangLaTot: true,
    sanBao: true,
    viet: formatSoDem,
  },
  {
    khoa: "chiMoiDon",
    nhan: "Chi mỗi đơn",
    hoi: "Tiền quảng cáo GMV Max (đã gồm VAT) chia cho đơn sàn báo.\nChỉ tính chiến dịch GMV Max nên không bằng Chi quảng cáo chia Đơn.",
    tangLaTot: false,
    sanBao: true,
    viet: (n) => formatVnd(Math.round(n)),
  },
  {
    khoa: "doanhSoMoiDong",
    nhan: "Doanh số trên mỗi đồng quảng cáo (sàn báo)",
    hoi: "Doanh số TikTok báo cho chiến dịch GMV Max, chia cho tiền thực trả cho các chiến dịch đó (đã gồm VAT).\nVì tính trên tiền gồm VAT nên thấp hơn cột ROI sàn ở bảng chiến dịch bên dưới.",
    tangLaTot: true,
    sanBao: true,
    viet: (n) => `${n.toLocaleString("vi-VN", MOT_LE)} đ`,
    cau: ["1 đ quảng cáo ra", "doanh số"],
  },
];

export function TheSoQuangCao({
  nay,
  naySo = null,
  truoc,
  ghiChu,
}: {
  nay: TongQuangCao;
  /** Số của kỳ này dùng để SO khi khác số in ra (kỳ có hôm nay: chỉ tính tới hôm qua). `null` = so bằng chính `nay`. */
  naySo?: TongQuangCao | null;
  /** `null` = không so được: vẫn hiện số kỳ này, bỏ mọi huy hiệu. */
  truoc: TongQuangCao | null;
  /** Câu nói đang so với kỳ nào, hoặc vì sao không so. */
  ghiChu: string;
}) {
  return (
    <section aria-label="Số tổng quảng cáo">
      <LuoiTheSo>
        {CAC_THE.map((the) => {
          const soNay = nay[the.khoa];
          const so = soNay === null ? "—" : the.viet(soNay);
          return (
            <TheSoMarketing
              key={the.khoa}
              khoa={the.khoa}
              nhan={the.nhan}
              hoi={the.hoi}
              cau={soNay === null ? undefined : the.cau}
              huyHieu={huyHieuNeuCo((naySo ?? nay)[the.khoa], truoc?.[the.khoa] ?? null, the.tangLaTot)}
            >
              {soNay !== null && the.sanBao ? <SoSanBao>{so}</SoSanBao> : so}
            </TheSoMarketing>
          );
        })}
      </LuoiTheSo>
      <p className="mt-2 text-xs text-tq-chu-phu">{ghiChu}</p>
    </section>
  );
}
