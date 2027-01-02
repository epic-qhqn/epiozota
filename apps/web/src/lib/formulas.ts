type Subject = { id: string; name: string; groups: [string, string[]][] };
const m = String.raw;
export const SUBJECTS: Subject[] = [
  { id: "toan", name: "Toán", groups: [
    ["Đại số", [m`$x=\dfrac{-b\pm\sqrt{b^2-4ac}}{2a}$`, m`$\log_a(bc)=\log_a b+\log_a c$`, m`$u_n=u_1+(n-1)d$ và $u_n=u_1q^{n-1}$`, m`$C_n^k=\dfrac{n!}{k!(n-k)!}$`]],
    ["Giải tích", [m`$(x^n)'=nx^{n-1}$, $(\sin x)'=\cos x$, $(e^x)'=e^x$`, m`$\int x^n\,dx=\dfrac{x^{n+1}}{n+1}+C\ (n\ne -1)$`]],
    ["Hình học", [m`$V_{chóp}=\dfrac13Bh$, $V_{cầu}=\dfrac43\pi R^3$`, m`$d(M,(P))=\dfrac{|Ax_0+By_0+Cz_0+D|}{\sqrt{A^2+B^2+C^2}}$`]],
  ] },
  { id: "ly", name: "Vật lý", groups: [
    ["Cơ học", [m`$v=v_0+at$, $s=v_0t+\dfrac12at^2$`, m`$F=ma$, $W_đ=\dfrac12mv^2$`]],
    ["Nhiệt và khí", [m`$Q=mc\Delta T$, $\Delta U=A+Q$`, m`$pV=nRT$`]],
    ["Điện và từ", [m`$I=\dfrac{U}{R}$, $P=UI$`, m`$F=BIl\sin\alpha$, $\Phi=BS\cos\alpha$`]],
    ["Hạt nhân", [m`$E=mc^2$, $N=N_0\,2^{-t/T}$`]],
  ] },
  { id: "hoa", name: "Hóa học", groups: [
    ["Tính toán", [m`$n=\dfrac{m}{M}$, $n_{khí}=\dfrac{V}{24{,}79}$ (25 °C, 1 bar)`, m`$C_M=\dfrac{n}{V}$, $C\%=\dfrac{m_{ct}}{m_{dd}}\cdot100\%$`, m`$pH=-\log[H^+]$`]],
  ] },
  { id: "sinh", name: "Sinh học", groups: [
    ["Di truyền", [m`$N=2A+2G$, chiều dài $L=\dfrac{N}{2}\cdot 3{,}4$ Å`, m`$H=2A+3G$`, m`Số ADN con sau $k$ lần nhân đôi: $2^k$`, m`Hardy–Weinberg: $p^2+2pq+q^2=1$`]],
  ] },
  { id: "tin", name: "Tin học", groups: [
    ["Dữ liệu", [m`1 byte = 8 bit, 1 KB = 1024 byte`, m`Ảnh: dung lượng (bit) = rộng × cao × số bit mỗi điểm ảnh`]],
    ["Độ phức tạp", [m`Tìm kiếm tuần tự $O(n)$, tìm kiếm nhị phân $O(\log n)$`, m`Sắp xếp nổi bọt $O(n^2)$, sắp xếp trộn $O(n\log n)$`]],
  ] },
];
