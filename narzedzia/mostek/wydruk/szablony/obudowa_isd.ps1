# Obudowa pulpitu ISD (warstwa 1) z grafiki konsola_podwojna.png (1672 × 941):
#  - prostuje boczne rowki górnej płyty (w grafice płyta była lekko trapezowa: lewy rowek x 161 → 153, prawy 1515 → 1521
#    od góry do dołu) — każdy wiersz przesuwany odcinkami liniowo tak, by rowki stały pionowo (x 157 i 1518);
#  - powiększa do 3840 × 2160 (dwusześcienne) i zapisuje JPEG.
# Użycie: powershell -File obudowa_isd.ps1 <konsola_podwojna.png> <wyjście.jpg>
param([string]$Wej, [string]$Wyj)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
public static class Obudowa {
  // pionowe punkty kontrolne wiersza: (x źródła → x celu); poza nimi bez zmian
  public static Bitmap Prostuj(Bitmap src, int y0, int y1, int taper, double lA, double lB, double rA, double rB, int yA, int yB, double lT, double rT) {
    int W = src.Width, H = src.Height;
    var bd = src.LockBits(new Rectangle(0,0,W,H), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    var px = new int[W*H]; Marshal.Copy(bd.Scan0, px, 0, W*H); src.UnlockBits(bd);
    var o = (int[])px.Clone();
    for (int y = Math.Max(0, y0 - taper); y < Math.Min(H, y1 + taper); y++) {
      double s = y < y0 ? 1 - (double)(y0 - y) / taper : y >= y1 ? 1 - (double)(y - y1 + 1) / taper : 1;
      double t = (double)(y - yA) / (yB - yA);
      double lS = lA + (lB - lA) * t, rS = rA + (rB - rA) * t;          // rowki w źródle w tym wierszu
      double lD = lS + (lT - lS) * s, rD = rS + (rT - rS) * s;          // gdzie mają stanąć
      double[] dst = { 0, 40, lD, rD, W - 40, W - 1 }, srcX = { 0, 40, lS, rS, W - 40, W - 1 };
      for (int x = 0; x < W; x++) {
        int k = 0; while (k < 4 && x > dst[k + 1]) k++;
        double f = (x - dst[k]) / (dst[k + 1] - dst[k]);
        double sx = srcX[k] + f * (srcX[k + 1] - srcX[k]);
        int x0 = (int)Math.Floor(sx); double fx = sx - x0; int x1 = Math.Min(W - 1, x0 + 1); x0 = Math.Max(0, x0);
        int a = px[y*W + x0], b = px[y*W + x1];
        int R = (int)(((a>>16)&255)*(1-fx) + ((b>>16)&255)*fx + .5), G = (int)(((a>>8)&255)*(1-fx) + ((b>>8)&255)*fx + .5), B = (int)((a&255)*(1-fx) + (b&255)*fx + .5);
        o[y*W + x] = (255<<24) | (R<<16) | (G<<8) | B;
      }
    }
    var wy = new Bitmap(W, H, PixelFormat.Format32bppArgb);
    var ob = wy.LockBits(new Rectangle(0,0,W,H), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
    Marshal.Copy(o, 0, ob.Scan0, W*H); wy.UnlockBits(ob);
    return wy;
  }
}
'@
$src = [Drawing.Bitmap]::FromFile($Wej)
# górna płyta: rowki zmierzone w y 140 i 560; pełne prostowanie w y 115–580, wygaszanie 20 wierszy na brzegach
$p = [Obudowa]::Prostuj($src, 115, 580, 20, 161, 153, 1515, 1521, 140, 560, 157, 1518)
$src.Dispose()
$b = New-Object Drawing.Bitmap 3840, 2160
$g = [Drawing.Graphics]::FromImage($b); $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'
$at = New-Object Drawing.Imaging.ImageAttributes; $at.SetWrapMode('TileFlipXY')
$g.DrawImage($p, (New-Object Drawing.Rectangle 0, 0, 3840, 2160), 0, 0, $p.Width, $p.Height, 'Pixel', $at); $g.Dispose(); $p.Dispose()
$enc = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$ep = New-Object Drawing.Imaging.EncoderParameters 1; $ep.Param[0] = New-Object Drawing.Imaging.EncoderParameter ([Drawing.Imaging.Encoder]::Quality), ([long]88)
$b.Save($Wyj, $enc, $ep); $b.Dispose()
