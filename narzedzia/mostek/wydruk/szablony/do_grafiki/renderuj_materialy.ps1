Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
$drawingDir = Split-Path ([System.Drawing.Bitmap].Assembly.Location)
$refs = @([System.Drawing.Bitmap].Assembly.Location, [System.Drawing.Rectangle].Assembly.Location, (Join-Path $drawingDir 'System.Private.Windows.GdiPlus.dll'))
$refs += Get-ChildItem -LiteralPath $drawingDir -Filter 'System.Private.Windows*.dll' | ForEach-Object FullName
Add-Type -ReferencedAssemblies $refs -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class ConsoleFinish {
  static byte[] Read(Bitmap b, out BitmapData d) {
    d=b.LockBits(new Rectangle(0,0,b.Width,b.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
    byte[] a=new byte[b.Width*b.Height*4]; Marshal.Copy(d.Scan0,a,0,a.Length); return a;
  }
  static void Write(Bitmap b, byte[] a, BitmapData d) { Marshal.Copy(a,0,d.Scan0,a.Length); b.UnlockBits(d); }
  static byte Clamp(double x) { return (byte)Math.Max(0,Math.Min(255,(int)Math.Round(x))); }
  static double Lerp(double a,double b,double t){return a+(b-a)*t;}
  static double Smooth(double t){return t*t*(3-2*t);}
  static double Noise(double[,] g,double x,double y) {
    int w=g.GetLength(0),h=g.GetLength(1); double gx=x*(w-1),gy=y*(h-1);
    int ix=Math.Min(w-2,(int)gx),iy=Math.Min(h-2,(int)gy); double fx=Smooth(gx-ix),fy=Smooth(gy-iy);
    return Lerp(Lerp(g[ix,iy],g[ix+1,iy],fx),Lerp(g[ix,iy+1],g[ix+1,iy+1],fx),fy);
  }
  public static void Render(string src,string dst,int seed) {
    using(Bitmap input=new Bitmap(src)) using(Bitmap baseBmp=new Bitmap(input.Width,input.Height,PixelFormat.Format32bppArgb)) {
      using(Graphics g=Graphics.FromImage(baseBmp)) g.DrawImageUnscaled(input,0,0);
      int w=baseBmp.Width,h=baseBmp.Height; BitmapData bd; byte[] px=Read(baseBmp,out bd);
      Random r=new Random(seed); double[,] clouds=new double[44,28],mid=new double[260,150];
      for(int y=0;y<28;y++)for(int x=0;x<44;x++) clouds[x,y]=r.NextDouble()*2-1;
      for(int y=0;y<150;y++)for(int x=0;x<260;x++) mid[x,y]=r.NextDouble()*2-1;
      uint state=((uint)seed*747796405U+2891336453U);
      for(int y=0;y<h;y++)for(int x=0;x<w;x++) {
        int i=(y*w+x)*4; byte a=px[i+3]; if(a==0) continue;
        double lum=.2126*px[i+2]+.7152*px[i+1]+.0722*px[i];
        double cloud=Noise(clouds,(double)x/(w-1),(double)y/(h-1));
        double grain=Noise(mid,(double)x/(w-1),(double)y/(h-1));
        state^=state<<13;state^=state>>17;state^=state<<5; double fine=((state&65535)/32767.5)-1;
        double brush=Math.Sin(y*.21 + grain*1.5)*.42;
        double highlight=2.2*Math.Exp(-Math.Pow((((double)y/h)-.22)/.17,2));
        double v=lum*1.08 + 2 + cloud*.85 + grain*.48 + fine*.22 + brush*.55 + highlight*.45;
        // Clean shipyard-fresh blue-gray bridge metal with subtle industrial grain.
        px[i]=Clamp(v-3.0); px[i+1]=Clamp(v+1.0); px[i+2]=Clamp(v+6.0);
      }
      Write(baseBmp,px,bd);
      Directory.CreateDirectory(Path.GetDirectoryName(dst)); baseBmp.Save(dst,ImageFormat.Png);
    }
  }
}
'@

$root = $PSScriptRoot
$out = Join-Path $root 'gotowe_fotorealistyczne'
$n = 0
$bases = @((Get-Item -LiteralPath (Join-Path $root 'podwojne'))) + @((Get-Item -LiteralPath (Join-Path $root 'pojedyncze'))) + @(Get-ChildItem -LiteralPath (Join-Path $root 'pojedyncze') -Directory -Recurse)
$bases | ForEach-Object {
  $folder = $_
  Get-ChildItem -LiteralPath $folder.FullName -Filter '*_tlo.png' | ForEach-Object {
    $n++
    $relative = $folder.FullName.Substring($root.Length).TrimStart([char]'\',[char]'/')
    $destFolder = Join-Path $out $relative
    $dest = Join-Path $destFolder ($_.BaseName -replace '_tlo$','_grafika.png')
    [ConsoleFinish]::Render($_.FullName,$dest,($n*7919))
    Write-Output $dest
  }
}

