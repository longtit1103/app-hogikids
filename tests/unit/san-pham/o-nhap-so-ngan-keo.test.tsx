// @vitest-environment jsdom
/**
 * Ô nhập số của ngăn kéo / Điền nhanh: nhận tiêu điểm là hiện số THÔ + chọn hết, nên gõ vào ô đã có số là THAY HẲN chứ
 * không nối đuôi ("76.000" + gõ "5000" từng ra "76.0005000" = 760.005.000 ₫, vẫn trông hợp lệ). Chuỗi nhóm nghìn sai chỗ
 * không bao giờ được đọc lại thành số lớn: báo lỗi, khoá Lưu. Mô phỏng gõ phím đúng như trình duyệt: chèn vào vùng chọn.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { docSoNhap, GIA_VON_TOI_DA, NGUONG_TOI_DA } from "@/components/san-pham/ngan-keo/ban-nhap-ngan-keo";
import { OnhapSoNganKeo, coNoiDung } from "@/components/san-pham/ngan-keo/o-nhap-so-ngan-keo";

afterEach(cleanup);

/** Ô điều khiển như cha thật: giữ chữ, tính `kieu` từ bộ đọc số. */
function Cha({ dau, toiDa = GIA_VON_TOI_DA, hienLoi = false, chuTinh = false }: { dau: string; toiDa?: number; hienLoi?: boolean; chuTinh?: boolean }) {
  const [chu, datChu] = useState(dau);
  return (
    <>
      <OnhapSoNganKeo
        nhan="Giá vốn mã X"
        chu={chu}
        daSua={chu !== dau}
        kieu={docSoNhap(chu, toiDa).loai === "loi" ? "loi" : "thuong"}
        toiDa={toiDa}
        placeholder="Chưa có"
        khiDoi={datChu}
        khiHuy={() => datChu(dau)}
        duoi={hienLoi && docSoNhap(chu, toiDa).loai === "loi" ? <span>Số không hợp lệ</span> : chuTinh ? <span>Mặc định 5</span> : null}
      />
      <input aria-label="ô khác" />
    </>
  );
}
const o = () => screen.getByLabelText("Giá vốn mã X") as HTMLInputElement;

/** Gõ như trình duyệt: chèn `chu` thay VÙNG CHỌN hiện tại (không chọn gì thì chèn tại con trỏ). */
function goPhim(el: HTMLInputElement, chu: string): void {
  const dau = el.selectionStart ?? el.value.length;
  const cuoi = el.selectionEnd ?? dau;
  fireEvent.change(el, { target: { value: el.value.slice(0, dau) + chu + el.value.slice(cuoi) } });
}

describe("nhận tiêu điểm", () => {
  it("số có dấu chấm nghìn: hiện số thô và chọn hết; gõ 5000 ⇒ 5000, rời ô ⇒ 5.000", () => {
    render(<Cha dau="76.000" />);
    expect(o().value).toBe("76.000");
    fireEvent.focus(o());
    expect(o().value).toBe("76000");
    expect([o().selectionStart, o().selectionEnd]).toEqual([0, 5]);
    goPhim(o(), "5000");
    expect(o().value).toBe("5000");
    fireEvent.blur(o());
    expect(o().value).toBe("5.000");
  });

  it("ô ngưỡng đang là 5: tiêu điểm tới rồi gõ 10 ⇒ 10 (không thành 510)", () => {
    render(<Cha dau="5" toiDa={NGUONG_TOI_DA} />);
    fireEvent.focus(o());
    expect([o().selectionStart, o().selectionEnd]).toEqual([0, 1]);
    goPhim(o(), "10");
    expect(o().value).toBe("10");
  });

  it("tiêu điểm đến bằng bàn phím thật (focus()) cũng chọn hết", () => {
    render(<Cha dau="1.250.000" />);
    act(() => o().focus());
    expect(o().value).toBe("1250000");
    expect([o().selectionStart, o().selectionEnd]).toEqual([0, 7]);
  });

  it("bấm chuột vào giữa ô: mouseup ngay sau tiêu điểm bị chặn nên vùng chọn không bị bỏ ⇒ gõ vẫn thay hết", () => {
    render(<Cha dau="76.000" />);
    fireEvent.mouseDown(o());
    fireEvent.focus(o());
    // `fireEvent` trả false khi sự kiện bị preventDefault.
    expect(fireEvent.mouseUp(o())).toBe(false);
    goPhim(o(), "5000");
    expect(o().value).toBe("5000");
    // Lần bấm kế tiếp (đang gõ dở) là đặt con trỏ bình thường, không chặn.
    expect(fireEvent.mouseUp(o())).toBe(true);
  });

  it("rời ô rồi quay lại: lại hiện số thô + chọn hết", () => {
    render(<Cha dau="76.000" />);
    fireEvent.focus(o());
    goPhim(o(), "80000");
    fireEvent.blur(o());
    expect(o().value).toBe("80.000");
    fireEvent.focus(o());
    expect(o().value).toBe("80000");
    expect([o().selectionStart, o().selectionEnd]).toEqual([0, 5]);
  });

  it("ô trống / chữ dán lạ: hiện nguyên văn, không tự sửa", () => {
    render(<Cha dau="" />);
    fireEvent.focus(o());
    expect(o().value).toBe("");
    fireEvent.change(o(), { target: { value: "76.0005000" } });
    expect(o().value).toBe("76.0005000");
    expect(o().getAttribute("aria-invalid")).toBe("true");
  });

  it("Esc ở ô đã sửa trả về số gốc ngay cả khi đang có tiêu điểm", () => {
    render(<Cha dau="76.000" />);
    fireEvent.focus(o());
    goPhim(o(), "5");
    fireEvent.keyDown(o(), { key: "Escape" });
    expect(o().value).toBe("76000");
  });
});

describe("câu báo lỗi dưới ô", () => {
  it("câu lỗi vừa hiện ⇒ cuộn tối thiểu cho nó hiện trọn trong vùng cuộn (thanh đáy hiện ra làm tụt nó khỏi mép); gõ tiếp ô đang lỗi không cuộn lại", () => {
    const cuon = vi.fn();
    const goc = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = cuon;
    try {
      render(<Cha dau="76.000" hienLoi />);
      expect(cuon).not.toHaveBeenCalled();
      o().focus(); // tiêu điểm THẬT (activeElement): đây là điều kiện cuộn
      fireEvent.focus(o());
      goPhim(o(), "x");
      expect(cuon).toHaveBeenCalledTimes(1);
      expect(cuon).toHaveBeenCalledWith({ block: "nearest" });
      expect((cuon.mock.contexts[0] as HTMLElement).textContent).toBe("Số không hợp lệ");
      goPhim(o(), "y");
      expect(cuon).toHaveBeenCalledTimes(1);
    } finally {
      Element.prototype.scrollIntoView = goc;
    }
  });
});

describe("chữ tĩnh dưới ô lúc ngăn kéo mới mở", () => {
  it("ô chưa sửa mà có chữ nhỏ ngay từ đầu KHÔNG kéo thân ngăn kéo xuống ô đó (tên, thẻ số, biểu đồ ở đầu phải còn thấy)", () => {
    const cuon = vi.fn();
    const goc = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = cuon;
    try {
      render(<Cha dau="76.000" chuTinh />);
      expect(cuon).not.toHaveBeenCalled();
    } finally {
      Element.prototype.scrollIntoView = goc;
    }
  });
});

describe("cuộn theo chữ dưới ô chỉ khi người dùng đang gõ ở chính ô đó và có chữ thật", () => {
  /** Hai ô + nút "Áp" như màn thật: bấm nút làm CẢ HAI ô bị sửa cùng lúc, tiêu điểm nằm ở nút. */
  function HaiOVaNutAp({ duoiPhang = false }: { duoiPhang?: boolean }) {
    const [chu, datChu] = useState<[string, string]>(["", ""]);
    return (
      <>
        {[0, 1].map((i) => (
          <OnhapSoNganKeo
            key={i}
            nhan={`Giá vốn mã ${i}`}
            chu={chu[i]}
            daSua={chu[i] !== ""}
            kieu="thuong"
            toiDa={GIA_VON_TOI_DA}
            placeholder="Chưa có"
            khiDoi={(c) => datChu((t) => (i === 0 ? [c, t[1]] : [t[0], c]))}
            khiHuy={() => datChu(["", ""])}
            duoi={
              duoiPhang ? (
                <>
                  {null}
                  {false}
                </>
              ) : (
                <span>Pancake: 50.000</span>
              )
            }
          />
        ))}
        <button type="button" onClick={() => datChu(["50.000", "50.000"])}>
          Áp
        </button>
      </>
    );
  }
  const voiCuon = (chay: (cuon: ReturnType<typeof vi.fn>) => void) => {
    const cuon = vi.fn();
    const goc = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = cuon;
    try {
      chay(cuon);
    } finally {
      Element.prototype.scrollIntoView = goc;
    }
  };

  it("bấm nút Áp làm mọi ô bị sửa cùng lúc mà tiêu điểm ở nút ⇒ KHÔNG ô nào cuộn", () => {
    voiCuon((cuon) => {
      render(<HaiOVaNutAp />);
      const nut = screen.getByRole("button", { name: "Áp" });
      nut.focus();
      act(() => {
        fireEvent.click(nut);
      });
      expect(screen.getAllByText("Pancake: 50.000")).toHaveLength(2);
      expect(cuon).not.toHaveBeenCalled();
    });
  });

  it("gõ vào đúng một ô (có tiêu điểm) ⇒ chỉ ô đó cuộn", () => {
    voiCuon((cuon) => {
      render(<HaiOVaNutAp />);
      const o1 = screen.getByLabelText("Giá vốn mã 1") as HTMLInputElement;
      o1.focus();
      fireEvent.focus(o1);
      goPhim(o1, "7");
      expect(cuon).toHaveBeenCalledTimes(1);
      expect((cuon.mock.contexts[0] as HTMLElement).id).toBe(o1.getAttribute("aria-describedby"));
    });
  });

  it("`duoi` là fragment mà mọi dòng bên trong đều rỗng ⇒ không cuộn, không dựng khung mô tả, ô không trỏ aria-describedby vào khoảng trống", () => {
    voiCuon((cuon) => {
      render(<HaiOVaNutAp duoiPhang />);
      const o0 = screen.getByLabelText("Giá vốn mã 0") as HTMLInputElement;
      o0.focus();
      fireEvent.focus(o0);
      goPhim(o0, "7");
      expect(cuon).not.toHaveBeenCalled();
      expect(o0.hasAttribute("aria-describedby")).toBe(false);
    });
  });

  it("coNoiDung: null/false/chuỗi rỗng/fragment rỗng ⇒ không; có chữ, có phần tử, fragment chứa phần tử ⇒ có", () => {
    expect(coNoiDung(null)).toBe(false);
    expect(coNoiDung(undefined)).toBe(false);
    expect(coNoiDung(false)).toBe(false);
    expect(coNoiDung("  ")).toBe(false);
    expect(coNoiDung(<>{null}{false}</>)).toBe(false);
    expect(coNoiDung(<><>{null}</></>)).toBe(false);
    expect(coNoiDung("chữ")).toBe(true);
    expect(coNoiDung(<span>x</span>)).toBe(true);
    expect(coNoiDung(<>{null}<span>x</span></>)).toBe(true);
  });
});

describe("đọc số: dấu nhóm nghìn phải đúng chỗ", () => {
  it("nhận số trần và số nhóm đúng (chấm, phẩy hoặc cách; đơn vị đ)", () => {
    for (const [chu, v] of [["5000", 5000], ["85.000", 85_000], ["85,000 đ", 85_000], ["85 000 ₫", 85_000], ["1.000.000", 1_000_000], ["0", 0], ["007", 7]] as const) {
      expect(docSoNhap(chu, 1e9), chu).toEqual({ loai: "so", v });
    }
  });

  it("nhóm sai chỗ KHÔNG được đoán thành số lớn: báo lỗi", () => {
    for (const chu of ["76.0005000", "76.00", "1.00", "10.0000", "1000.000", "1.000,000", "1,000.000", "1..000", ".000", "1.", "85.5", "12,34", "đ", "abc", "-5"]) {
      expect(docSoNhap(chu, 1e9), chu).toEqual({ loai: "loi" });
    }
  });

  it("vượt trần ⇒ lỗi; chỉ khoảng trắng ⇒ rỗng", () => {
    expect(docSoNhap("1.000.000.001", 1e9)).toEqual({ loai: "loi" });
    expect(docSoNhap("   ", 1e9)).toEqual({ loai: "rong" });
  });
});
