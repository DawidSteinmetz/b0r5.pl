# Lokalny serwer plików js/, gm/, css/, assets/, kreator/, narzedzia/planety/ do sprawdzania modułów JS w przeglądarce (bez Node, PHP i Pythona).
# Uruchomienie: .claude/launch.json → "pliki-js" (port 8799). Strona testowa: http://localhost:8799/ —
# w konsoli: await import('/js/system.js') zgłosi każdy błąd składni w całym łańcuchu importów. API (PHP) tu nie działa.
param([int]$Port = 8799, [string]$Root = 'D:\b0rs.pl')
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
$l.Start()
Write-Host "Serwer plikow na http://localhost:$Port/"
$typy = @{ '.js' = 'text/javascript'; '.html' = 'text/html'; '.css' = 'text/css'; '.json' = 'application/json'; '.svg' = 'image/svg+xml'; '.webp' = 'image/webp'; '.png' = 'image/png' }
while ($l.IsListening) {
  $c = $l.GetContext()
  $sciezka = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath.TrimStart('/'))
  if ($sciezka -eq '') { $sciezka = 'proba.html' }
  $plik = Join-Path $Root $sciezka
  if ($sciezka -eq 'proba.html') {
    $b = [Text.Encoding]::UTF8.GetBytes('<!doctype html><meta charset="utf-8"><title>proba</title><body>proba</body>')
    $c.Response.ContentType = 'text/html'
  } elseif ((Test-Path $plik -PathType Leaf) -and ($plik -like "$Root\js\*" -or $plik -like "$Root\gm\*" -or $plik -like "$Root\css\*" -or $plik -like "$Root\assets\*" -or $plik -like "$Root\narzedzia\planety\*" -or $plik -like "$Root\kreator\*" -or $plik -like "$Root\narzedzia\misje\*")) {
    $b = [IO.File]::ReadAllBytes($plik)
    $e = [IO.Path]::GetExtension($plik)
    $c.Response.ContentType = $(if ($typy[$e]) { $typy[$e] } else { 'application/octet-stream' })
  } else { $c.Response.StatusCode = 404; $b = [byte[]]@() }
  $c.Response.OutputStream.Write($b, 0, $b.Length)
  $c.Response.Close()
}
