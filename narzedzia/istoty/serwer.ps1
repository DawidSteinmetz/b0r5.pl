# Lokalny serwer do grafik istot: podaje pliki repo i zapisuje gotowe plansze (PUT z nagłówkiem X-Zapis, tylko assets/misje/istoty).
# Uruchomienie: .claude/launch.json → "istoty" (port 8797) → http://localhost:8797/narzedzia/istoty/szablony.html
param([int]$Port = 8797, [string]$Root = (Resolve-Path "$PSScriptRoot\..\..").Path)
$l = New-Object System.Net.HttpListener; $l.Prefixes.Add("http://localhost:$Port/"); $l.Start(); Write-Host "Istoty: http://localhost:$Port/ ($Root)"
$typy = @{ '.js' = 'text/javascript'; '.html' = 'text/html'; '.css' = 'text/css'; '.json' = 'application/json'; '.svg' = 'image/svg+xml'; '.webp' = 'image/webp'; '.png' = 'image/png' }
while ($l.IsListening) {
  $c = $l.GetContext(); $b = [byte[]]@()
  try {
    $plik = [IO.Path]::GetFullPath((Join-Path $Root ([Uri]::UnescapeDataString($c.Request.Url.AbsolutePath.TrimStart('/')))))
    if ($c.Request.HttpMethod -eq 'PUT') {
      if ($c.Request.Headers['X-Zapis'] -and $plik -like "$Root\assets\misje\istoty\*" -and $plik -match '\.(png|webp)$') {
        New-Item -ItemType Directory -Force (Split-Path $plik) | Out-Null; $s = [IO.File]::Create($plik); $c.Request.InputStream.CopyTo($s); $s.Close()
      } else { $c.Response.StatusCode = 403 }
    } elseif ($plik -match '\\(js|css|assets|narzedzia)\\' -and $plik -match '\.(js|html|css|json|svg|webp|png|mp3|ogg)$' -and $plik -like "$Root\*" -and (Test-Path $plik -PathType Leaf)) {
      $b = [IO.File]::ReadAllBytes($plik); $t = $typy[[IO.Path]::GetExtension($plik)]; $c.Response.ContentType = $(if ($t) { $t } else { 'application/octet-stream' }); $c.Response.Headers['Cache-Control'] = 'no-store'
    } else { $c.Response.StatusCode = 404 }
    $c.Response.OutputStream.Write($b, 0, $b.Length)
  } catch { }
  try { $c.Response.Close() } catch { }
}
