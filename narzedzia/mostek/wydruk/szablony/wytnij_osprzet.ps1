# Wycina elementy osprzętu ISD z arkuszy na magentowym tle (#FF00FF).
# Każdy spójny kształt -> osobny PNG z przezroczystością (magenta usunięta, obwódka odbarwiona).
# Użycie: powershell -File wytnij_osprzet.ps1 <folder_z_arkuszami> <folder_wyjscia>
# Pliki wyjściowe: <arkusz>_NN.png (kolejność: wiersze z góry na dół, w wierszu od lewej)
# oraz <arkusz>.txt z listą: nazwa x y szer wys.
param([string]$Wej, [string]$Wyj)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
public static class Osprzet {
  // alfa z „magentowości”: k = min(R,B) - G ; tło ~255, metal/plastik ~0
  static double Alfa(int r, int g, int b) {
    double k = Math.Min(r, b) - g;
    double lo = 70, hi = 190;
    if (k <= lo) return 1; if (k >= hi) return 0;
    return 1 - (k - lo) / (hi - lo);
  }
  public static List<int[]> Tnij(string plik, string wyj, string nazwa, int minPole) {
    var src = new Bitmap(plik);
    int W = src.Width, H = src.Height;
    var bd = src.LockBits(new Rectangle(0,0,W,H), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    var px = new int[W*H]; Marshal.Copy(bd.Scan0, px, 0, W*H); src.UnlockBits(bd); src.Dispose();
    var a = new double[W*H];
    for (int i=0;i<W*H;i++){ int c=px[i]; a[i]=Alfa((c>>16)&255,(c>>8)&255,c&255); }
    var lab = new int[W*H]; var boxes = new List<int[]>(); int n=0;
    var st = new Stack<int>();
    for (int i=0;i<W*H;i++){
      if (lab[i]!=0 || a[i]<0.5) continue;
      n++; int x0=W,y0=H,x1=0,y1=0,pole=0; st.Push(i); lab[i]=n;
      while (st.Count>0){ int p=st.Pop(); int x=p%W, y=p/W; pole++;
        if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y;
        int[] s={p-1,p+1,p-W,p+W}; bool[] ok={x>0,x<W-1,y>0,y<H-1};
        for(int j=0;j<4;j++) if(ok[j]&&lab[s[j]]==0&&a[s[j]]>=0.5){lab[s[j]]=n;st.Push(s[j]);}
      }
      if (pole>=minPole) boxes.Add(new int[]{x0,y0,x1,y1,n});
    }
    // kolejność: wiersze (środek y w pasie 1/3 wysokości najmniejszego), potem x
    boxes.Sort((p,q)=>{ int cy1=(p[1]+p[3])/2, cy2=(q[1]+q[3])/2;
      bool wiersz = Math.Abs(cy1-cy2) < Math.Min(p[3]-p[1],q[3]-q[1])/2;
      if (!wiersz) return cy1.CompareTo(cy2); return p[0].CompareTo(q[0]); });
    var wynik = new List<int[]>(); int nr=0;
    foreach (var bx in boxes){ nr++;
      int pad=3, X0=Math.Max(0,bx[0]-pad), Y0=Math.Max(0,bx[1]-pad), X1=Math.Min(W-1,bx[2]+pad), Y1=Math.Min(H-1,bx[3]+pad);
      int w=X1-X0+1, h=Y1-Y0+1; var o=new int[w*h];
      for(int y=0;y<h;y++) for(int x=0;x<w;x++){
        int p=(Y0+y)*W+(X0+x); double al=a[p];
        // tylko piksele tego kształtu lub jego miękkiej obwódki
        if (lab[p]!=0 && lab[p]!=bx[4]) al=0;
        if (al<=0.004){ o[y*w+x]=0; continue; }
        int c=px[p]; double r=(c>>16)&255, g=(c>>8)&255, b=c&255;
        if (al<1){ r=(r-(1-al)*255)/al; b=(b-(1-al)*255)/al; g=g/al; }
        // odbarwienie resztek magenty: R i B nie wyżej niż max(G, drugi)+...
        double lim = Math.Max(g, Math.Min(r,b)) ; double m=Math.Min(r,b);
        if (m>g+8 && al<1){ double d=m-g; r-=d*0.8; b-=d*0.8; }
        int R=(int)Math.Max(0,Math.Min(255,r)), G=(int)Math.Max(0,Math.Min(255,g)), B=(int)Math.Max(0,Math.Min(255,b));
        o[y*w+x]=((int)(al*255+0.5)<<24)|(R<<16)|(G<<8)|B;
      }
      var bm=new Bitmap(w,h,PixelFormat.Format32bppArgb);
      var ob=bm.LockBits(new Rectangle(0,0,w,h),ImageLockMode.WriteOnly,PixelFormat.Format32bppArgb);
      Marshal.Copy(o,0,ob.Scan0,w*h); bm.UnlockBits(ob);
      string plikW = System.IO.Path.Combine(wyj, nazwa+"_"+nr.ToString("00")+".png");
      bm.Save(plikW, ImageFormat.Png); bm.Dispose();
      wynik.Add(new int[]{nr,X0,Y0,w,h});
    }
    return wynik;
  }
}
'@
New-Item -ItemType Directory -Force $Wyj | Out-Null
Get-ChildItem $Wej -Filter 'osprzet_*.png' | ForEach-Object {
  $n = $_.BaseName
  $l = [Osprzet]::Tnij($_.FullName, $Wyj, $n, 1500)
  ($l | ForEach-Object { '{0}_{1:00} {2} {3} {4} {5}' -f $n, $_[0], $_[1], $_[2], $_[3], $_[4] }) | Set-Content -Encoding utf8 (Join-Path $Wyj "$n.txt")
  "$n : $($l.Count) elementów"
}
