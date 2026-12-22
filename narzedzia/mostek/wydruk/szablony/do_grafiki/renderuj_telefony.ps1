Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
$drawingDir = Split-Path ([System.Drawing.Bitmap].Assembly.Location)
$refs = @([System.Drawing.Bitmap].Assembly.Location, [System.Drawing.Rectangle].Assembly.Location)
$refs += Get-ChildItem -LiteralPath $drawingDir -Filter 'System.Private.Windows*.dll' | ForEach-Object FullName
Add-Type -ReferencedAssemblies $refs -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class PhoneTemplate {
  static byte[] Read(Bitmap b, out BitmapData d) {
    d=b.LockBits(new Rectangle(0,0,b.Width,b.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
    byte[] a=new byte[b.Width*b.Height*4]; Marshal.Copy(d.Scan0,a,0,a.Length); return a;
  }
  static void Unlock(Bitmap b, BitmapData d){b.UnlockBits(d);}
  static void DrawPiece(Graphics g, Bitmap src, Rectangle source, Rectangle dest) {
    g.DrawImage(src,dest,source,GraphicsUnit.Pixel);
  }
  static void PasteMaskPiece(Graphics g, Bitmap src, Rectangle source, Rectangle dest) {
    g.DrawImage(src,dest,source,GraphicsUnit.Pixel);
  }
  static void DrawCoolingSpine(Graphics g, Rectangle r) {
    using(LinearGradientBrush b=new LinearGradientBrush(new Point(r.X,r.Y),new Point(r.X,r.Bottom),Color.FromArgb(255,38,53,65),Color.FromArgb(255,25,36,46)))
      g.FillRectangle(b,r);
    // A restrained structural join gives the extended phone layout a continuous bridge console feel.
    using(Pen shadow=new Pen(Color.FromArgb(100,5,11,16),8)) g.DrawLine(shadow,r.X+12,r.Y,r.Right-12,r.Y);
    using(Pen seam=new Pen(Color.FromArgb(55,166,190,204),2)) g.DrawLine(seam,r.X+22,r.Y+9,r.Right-22,r.Y+9);
    using(Pen edge=new Pen(Color.FromArgb(40,4,9,13),5)) {
      g.DrawLine(edge,r.X+8,r.Y,r.X+8,r.Bottom);
      g.DrawLine(edge,r.Right-8,r.Y,r.Right-8,r.Bottom);
    }
    using(Pen glint=new Pen(Color.FromArgb(30,190,213,225),2)) {
      g.DrawLine(glint,r.X+13,r.Y+12,r.X+13,r.Bottom-12);
      g.DrawLine(glint,r.Right-13,r.Y+12,r.Right-13,r.Bottom-12);
    }
  }
  static void PunchControls(Bitmap tlo, Bitmap mask) {
    BitmapData td,md; byte[] a=Read(tlo,out td),m=Read(mask,out md);
    for(int i=0;i<a.Length;i+=4) a[i+3]=(byte)((a[i+3]*(255-m[i+2])+127)/255);
    Marshal.Copy(a,0,td.Scan0,a.Length); Unlock(tlo,td); Unlock(mask,md);
  }
  static void MakePreview(Bitmap tlo, Bitmap mask, string path) {
    int w=tlo.Width,h=tlo.Height; using(Bitmap view=new Bitmap(w,h,PixelFormat.Format32bppArgb)) {
      using(Graphics g=Graphics.FromImage(view)) { g.Clear(Color.FromArgb(255,10,15,20)); g.DrawImageUnscaled(tlo,0,0); }
      BitmapData vd,md; byte[] v=Read(view,out vd),m=Read(mask,out md);
      for(int y=0;y<h;y++)for(int x=0;x<w;x++) { int i=(y*w+x)*4; int a=m[i+2]; if(a==0)continue;
        bool light=((x/24+y/24)&1)==0; byte c=(byte)(light?218:198);
        double t=a/255.0; v[i]=(byte)(v[i]*(1-t)+c*t); v[i+1]=(byte)(v[i+1]*(1-t)+c*t); v[i+2]=(byte)(v[i+2]*(1-t)+c*t); v[i+3]=255;
      }
      Marshal.Copy(v,0,vd.Scan0,v.Length); Unlock(view,vd); Unlock(mask,md); view.Save(path,ImageFormat.Png);
    }
  }
  public static void Render(string source,string maskPath,string folder,string id,int height) {
    const int W=2160, srcX=1220, srcY=270, srcW=1400, panelW=1960;
    const double scale=1.4; int topH=(int)Math.Round(1060*scale), bridgeH=(int)Math.Round(height*.72)-topH-(int)Math.Round(520*scale), bottomH=(int)Math.Round(520*scale);
    int x=(W-panelW)/2, y=(height-(topH+bridgeH+bottomH))/2;
    Rectangle topSrc=new Rectangle(srcX,srcY,srcW,1060), bridgeSrc=new Rectangle(srcX,1330,srcW,40), bottomSrc=new Rectangle(srcX,1370,srcW,520);
    Rectangle topDst=new Rectangle(x,y,panelW,topH), bridgeDst=new Rectangle(x,y+topH,panelW,bridgeH), bottomDst=new Rectangle(x,y+topH+bridgeH,panelW,bottomH);
    using(Bitmap s=new Bitmap(source)) using(Bitmap sm=new Bitmap(maskPath))
    using(Bitmap t=new Bitmap(W,height,PixelFormat.Format32bppArgb)) using(Bitmap m=new Bitmap(W,height,PixelFormat.Format32bppArgb)) {
      using(Graphics g=Graphics.FromImage(t)) {
        g.CompositingMode=CompositingMode.SourceCopy;
        using(LinearGradientBrush bg=new LinearGradientBrush(new Point(0,0),new Point(0,height),Color.FromArgb(255,11,17,23),Color.FromArgb(255,23,31,38))) g.FillRectangle(bg,0,0,W,height);
        g.CompositingMode=CompositingMode.SourceOver; g.InterpolationMode=InterpolationMode.HighQualityBicubic; g.PixelOffsetMode=PixelOffsetMode.HighQuality;
        DrawPiece(g,s,topSrc,topDst); DrawCoolingSpine(g,bridgeDst); DrawPiece(g,s,bottomSrc,bottomDst);
      }
      using(Graphics g=Graphics.FromImage(m)) {
        g.Clear(Color.Black); g.InterpolationMode=InterpolationMode.HighQualityBicubic; g.PixelOffsetMode=PixelOffsetMode.HighQuality;
        PasteMaskPiece(g,sm,topSrc,topDst); PasteMaskPiece(g,sm,bridgeSrc,bridgeDst); PasteMaskPiece(g,sm,bottomSrc,bottomDst);
      }
      PunchControls(t,m);
      Directory.CreateDirectory(folder);
      string tlo=Path.Combine(folder,id+"_tlo.png"), mask=Path.Combine(folder,id+"_maska.png");
      t.Save(tlo,ImageFormat.Png); m.Save(mask,ImageFormat.Png);
      MakePreview(t,m,Path.Combine(folder,id+"_wzor.png"));
    }
  }
}
'@

$root = $PSScriptRoot
$src = Join-Path $root 'pojedyncze'
foreach ($ratio in @(@{Name='telefon_19_5_9'; Height=4680}, @{Name='telefon_20_9'; Height=4800})) {
  $dest = Join-Path $src $ratio.Name
  Get-ChildItem -LiteralPath $src -Filter '*_tlo.png' | ForEach-Object {
    $id = $_.BaseName -replace '_tlo$',''
    $mask = Join-Path $src ($id+'_maska.png')
    [PhoneTemplate]::Render($_.FullName,$mask,$dest,$id,$ratio.Height)
    Write-Output (Join-Path $dest ($id+'_tlo.png'))
  }
}
