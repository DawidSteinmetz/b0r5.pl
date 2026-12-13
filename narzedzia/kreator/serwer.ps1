# Próba kreatora bez PHP: pliki gry i udawane api/ (tylko tyle, ile trzeba do wejścia nowego gracza, kreatora i karty postaci).
# Uruchomienie: .claude/launch.json → "kreator" (port 8796), adres http://localhost:8796/index.html, login: nowy, kod: AAAA-AAAA, hasło dowolne.
# Stan (konto i karta) żyje w pamięci serwera. Adresy do ustawiania: /proba/nowy (konto bez karty), /proba/mg (karta od MG bez awatara), /proba/otwarta, /proba/panel (wejście jako MG), /proba/gracz (powrót na konto gracza), /proba/premium (przydział pancerza złoconego: jest, nie ma), /proba/wyloguj, /proba/swiat (gra właściwa ↔ „Od proklamacji”).
# Zasad EotE tu nie ma: sprawdza je dopiero api/kreator.php na prawdziwym serwerze.
param([int]$Port = 8796, [string]$Root = (Resolve-Path "$PSScriptRoot\..\..").Path)
$l = New-Object System.Net.HttpListener
$l.Prefixes.Add("http://localhost:$Port/")
$l.Start()
Write-Host "Kreator: http://localhost:$Port/index.html  ($Root)"
$typy = @{ '.js' = 'text/javascript'; '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css'; '.json' = 'application/json'; '.svg' = 'image/svg+xml'; '.webp' = 'image/webp'; '.png' = 'image/png'; '.otf' = 'font/otf'; '.webmanifest' = 'application/json' }
$s = @{ zalogowany = $false; imie = 'Nowy Gracz'; karta = $null; otwarty = $false; mg = $false; ostatni = '' }
$kartaMg = '{"wersja":1,"tryb":"gracz","imie":"Tara Vos","gatunek":"czlowiek","kariera":"kadet","specjalizacje":["mowca"],"cechy":{"krzepa":2,"zwinnosc":3,"intelekt":2,"spryt":2,"wola":3,"prezencja":3},"umiejetnosci":{"dyscyplina":{"ranga":2,"wK":true}},"talenty":[],"kredyty":900,"bronie":[],"pd":{"zdobyte":20},"pochodne":{},"wyglad":{},"historia":{},"ekwipunek":"","pancerz":{"nazwa":"Mundur","pancerz":0,"obrona":0},"zobowiazanie":{"typ":"Rodzina","wartosc":10,"opis":""},"motywacja":{"typ":"Sprawa","szczegol":"Wiara","opis":""}}'
function Get-Zrodlo { if (-not $s.karta) { 'brak' } elseif ($s.otwarty) { 'otwarta' } elseif ($s.karta.awatar) { 'kreator' } else { 'mg' } }
function Get-Konto { @{ id = 'u1'; login = $(if ($s.mg) { 'mg' } else { 'nowy' }); rola = $(if ($s.mg) { 'mg' } else { 'gracz' }); postac = $s.imie; frakcja = 'Niezrzeszeni'; oddzial = ''; ranga = ''; poziom = 1 } }
while ($l.IsListening) {
  $c = $l.GetContext()
  $sciezka = [Uri]::UnescapeDataString($c.Request.Url.AbsolutePath.TrimStart('/'))
  $kod = 200; $o = $null
  if ($sciezka -like 'proba/*') {
    switch ($sciezka.Substring(6)) {
      'nowy' { $s.karta = $null; $s.otwarty = $false; $s.imie = 'Nowy Gracz'; $s.mg = $false }
      'mg' { $s.karta = $kartaMg | ConvertFrom-Json; $s.otwarty = $false; $s.imie = 'Tara Vos'; $s.mg = $false }
      'gracz' { $s.mg = $false }
      'otwarta' { $s.otwarty = $true }
      'premium' { $s.stroje = $(if ($s.stroje) { @() } else { @('pancerz_zlocony') }) }
      'panel' { $s.mg = $true; $s.zalogowany = $true }
      'wyloguj' { $s.zalogowany = $false; $s.mg = $false }
      'swiat' { $s.swiat = $(if ($s.swiat) { '' } else { 'i1' }) }
    }
    $o = @{ ok = $true; zrodlo = (Get-Zrodlo); ostatni = $s.ostatni }
  } elseif ($sciezka -eq 'api/' -or $sciezka -eq 'api/index.php') {
    $a = $c.Request.QueryString['a']; $w = $null
    if ($c.Request.HttpMethod -eq 'POST') { $r = New-Object IO.StreamReader($c.Request.InputStream, [Text.Encoding]::UTF8); $w = $r.ReadToEnd() | ConvertFrom-Json }
    $c.Response.Headers['X-Swiat'] = $(if ($s.swiat) { 'i1;Od%20proklamacji' } else { 'gra;Gra' })
    if ($s.swiat) { $c.Response.Headers['X-Zegar'] = 'i1;' + [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() + ';60' }
    $podany = $c.Request.Headers['X-Swiat']
    if ($w -and $podany -and $podany -ne $(if ($s.swiat) { 'i1' } else { 'gra' })) { $kod = 409; $o = @{ blad = 'W innej karcie przeglądarki wybrano inny świat.' } }
    elseif ($a -eq 'stan') { $o = @{ uzytkownik = $(if ($s.zalogowany) { Get-Konto } else { $null }); mgIstnieje = $true; instancja = $(if ($s.swiat) { @{ kod = 'i1'; nazwa = 'Od proklamacji'; zegar = $null } } else { $null }) } }
    elseif ($a -in 'zaloguj', 'zaproszenie_aktywuj', 'konto_zaloz') { $s.zalogowany = $true; if ($a -eq 'konto_zaloz') { $s.karta = $null; $s.imie = $w.login; $s.login = $w.login }; $o = @{ uzytkownik = (Get-Konto); nowe_konto = ($a -ne 'zaloguj') } }
    elseif ($a -eq 'wyloguj') { $s.zalogowany = $false; $o = @{ ok = $true } }
    elseif (-not $s.zalogowany) { $kod = 401; $o = @{ blad = 'Wymagane logowanie.' } }
    elseif ($a -eq 'kreator_stan') { $z = Get-Zrodlo; $o = @{ konto = 'u1'; imie = $(if ($s.imie -eq $s.login) { '' } else { $s.imie }); zrodlo = $z; plec = 'm'; garderoba = (-not $s.mg -and $z -in 'kreator', 'mg' -and [bool]$s.stroje); stroje = @($s.stroje | Where-Object { $_ }); moze = (-not $s.mg -and $z -in 'brak', 'otwarta'); imie_stale = [bool]$s.karta; karta = $s.karta; wyglad = $s.karta.awatar; czysc = [bool]$s.czysc; otwarto = "$($s.otwarto)" } }
    elseif ($a -eq 'kreator_zapisz') {
      $s.ostatni = $w | ConvertTo-Json -Depth 12 -Compress
      if ((Get-Zrodlo) -notin 'brak', 'otwarta') { $kod = 409; $o = @{ blad = 'Twoja postać jest już zatwierdzona. Zmiany wprowadza MG.' } }
      else { $k = $w.karta; $k | Add-Member awatar $w.wyglad -Force; $s.karta = $k; $s.otwarty = $false; $s.imie = $k.imie; $o = @{ ok = $true; imie = $k.imie; wyprawa = $null } }
    }
    elseif ($a -eq 'kreator_przebierz') {
      if ((Get-Zrodlo) -notin 'kreator', 'mg' -or -not $s.stroje) { $kod = 403; $o = @{ blad = 'Garderoba jest dla graczy ze strojem premium i zatwierdzoną postacią.' } }
      else { $s.ostatni = $w | ConvertTo-Json -Depth 12 -Compress; $s.karta | Add-Member awatar $w.wyglad -Force; $o = @{ ok = $true } }
    }
    elseif ($a -eq 'mg_stroj_ustaw') { if ($w.stroj -eq 'pancerz_zlocony') { $s.stroje = $(if ($w.ma) { @('pancerz_zlocony') } else { @() }) }; $o = @{ ok = $true } }
    elseif ($a -eq 'mg_kreator_otworz') {
      $s.otwarty = [bool]$w.otwarty; $s.ostatni = $w | ConvertTo-Json -Compress; $o = @{ ok = $true }
      if ($null -ne $w.pd) {
        if (-not $s.karta) { $s.karta = $kartaMg | ConvertFrom-Json }
        $s.karta.pd.zdobyte = $w.pd; $s.czysc = [bool]$w.czysc; $s.otwarto = [string][DateTime]::UtcNow.Ticks
        if ($null -ne $w.stopien) { $s.karta.kariera = 'kadet'; $s.karta | Add-Member poziom_kariery $w.stopien -Force }
      }
    }
    elseif ($a -eq 'mg_eote_zapisz') {
      $s.ostatni = $w | ConvertTo-Json -Depth 12 -Compress
      if ($w.uid) { $s.karta = $w.eote; $o = @{ ok = $true; uid = 'u1' } } else { $o = @{ ok = $true; osoba_id = 7; nowy = $true } }
    }
    elseif ($a -eq 'mg_uzytkownicy') { $o = @{ uzytkownicy = @(@{ id = 'u1'; login = 'nowy'; rola = 'gracz'; postac = $s.imie; frakcja = 'Niezrzeszeni'; poziom = 1; gotowosc = @{ konto = 'aktywne'; pozycja = $true; przewodnik = 'nie'; postac = (Get-Zrodlo); awatar = [bool]$s.karta.awatar; stroje = @(@{ kod = 'mundur_bialy'; nazwa = 'Biały mundur'; ma = $false }, @{ kod = 'pancerz_zlocony'; nazwa = 'Pancerz złocony'; ma = [bool]$s.stroje }) } }) } }
    elseif ($a -eq 'mg_karty') { $o = @{ postacie = @(@{ uid = 'u1'; postac = $s.imie; karta = @{} }); npc = @(); budynki = @(); lokacje = @(); planety = @(); floty = @() } }
    elseif ($a -eq 'mg_eote') { $o = @{ eote = $s.karta } }
    elseif ($a -eq 'karta') {
      $k = @{ pozycja = @{ planeta = ''; wspolrzedne = ''; miejsce = ''; budynek = '' }; status = @{ stan = 'czysty' }; dokumenty = @(); statystyki = @{}; reputacja = @(); kontakty = @(); ekwipunek = @(); notatki = ''; gotowka = 0 }
      if ($s.karta) { $k.eote = $s.karta }
      $o = @{ karta = $k; planeta = $null; budynek = $null; saldo = 0; firmy = @(); scena = @{ scena = 'kosmos' } }
    }
    elseif ($a -eq 'ustawienie') { $o = @{ wartosc = $null } }
    else { $kod = 404; $o = @{ blad = 'Próba: tej części serwera tu nie ma.' } }
  }
  if ($null -ne $o) { $b = [Text.Encoding]::UTF8.GetBytes(($o | ConvertTo-Json -Depth 14 -Compress)); $c.Response.ContentType = 'application/json'; $c.Response.StatusCode = $kod }
  else {
    if ($sciezka -eq '' -or $sciezka.EndsWith('/')) { $sciezka += 'index.html' }
    $plik = [IO.Path]::GetFullPath((Join-Path $Root $sciezka)); $e = [IO.Path]::GetExtension($plik)
    if ($plik.StartsWith("$Root\") -and $typy[$e] -and (Test-Path -LiteralPath $plik -PathType Leaf)) { $b = [IO.File]::ReadAllBytes($plik); $c.Response.ContentType = $typy[$e]; $c.Response.Headers['Cache-Control'] = 'no-cache' }
    else { $c.Response.StatusCode = 404; $b = [byte[]]@() }
  }
  try { $c.Response.OutputStream.Write($b, 0, $b.Length); $c.Response.Close() } catch { }
}
