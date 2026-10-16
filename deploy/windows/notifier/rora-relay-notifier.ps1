<#
  rora-relay owner notifier for the Windows laptop.

  Reads the board's owner-attention feed (GET /v1/owner/attention) with this laptop's existing relay credential
  (token_file from the relay config; never printed or logged), rings a local alarm and shows the reason with a
  dashboard link, for: actionable blockers, owner decisions waiting (e.g. Backend live) and final delivery.

  It is READ-ONLY toward the board. "Acknowledge" and "Snooze" only silence the alarm on this laptop; it never resolves
  a blocker, confirms a gate, approves anything, retries a task or posts a message. It uses no Codex model turns and does
  not change the Windows volume (if the laptop is muted, the window still appears).

  Usage:
    powershell -NoProfile -ExecutionPolicy Bypass -File rora-relay-notifier.ps1           # run (normally via the scheduled task)
    powershell -NoProfile -ExecutionPolicy Bypass -File rora-relay-notifier.ps1 -Check    # one read of the feed, then exit
    powershell -NoProfile -ExecutionPolicy Bypass -File rora-relay-notifier.ps1 -Test     # one labelled audible test alarm
#>
param(
  [string]$Config = (Join-Path $HOME '.config\rora-relay\config.json'),
  [switch]$Check,
  [switch]$Test,
  [int]$PollSeconds = 15,
  [int]$RingSeconds = 120,
  [int]$ReRingMinutes = 10,
  [int]$MaxEpisodes = 3,
  [string]$Sound = $(if ($env:WINDIR) { Join-Path $env:WINDIR 'Media\Alarm01.wav' } else { '' })
)
$ErrorActionPreference = 'Stop'

$StateDir = Join-Path $(if ($env:LOCALAPPDATA) { $env:LOCALAPPDATA } else { [IO.Path]::GetTempPath() }) 'rora-relay-notifier'
New-Item -ItemType Directory -Force -Path $StateDir | Out-Null
$StatePath = Join-Path $StateDir 'state.json'
$LogPath = Join-Path $StateDir 'notifier.log'
function Log([string]$m) { Add-Content -Path $LogPath -Value ('{0} {1}' -f (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ'), $m) }

# ---------- configuration and credential (the token is read per request and never shown) ----------
$cfg = Get-Content -Raw -Path $Config | ConvertFrom-Json
function Expand-Home([string]$p) { if ($p -and $p.StartsWith('~')) { return (Join-Path $HOME $p.Substring(1).TrimStart('/', '\')) } return $p }
$Board = ([string]$cfg.board_url).TrimEnd('/')
$TokenFile = if ($cfg.PSObject.Properties['token_file'] -and $cfg.token_file) { Expand-Home ([string]$cfg.token_file) } else { Join-Path (Split-Path $Config) 'token' }
$Dashboard = "$Board/"
function Get-Feed([int64]$after) {
  $tok = (Get-Content -Raw -Path $TokenFile).Trim()
  return Invoke-RestMethod -Method Get -Uri "$Board/v1/owner/attention?after=$after&wait=0" -Headers @{ Authorization = "Bearer $tok" } -TimeoutSec 15
}

if ($Check) {
  try { $f = Get-Feed 0; Write-Output ('feed ok: {0} events, {1} still open, dashboard {2}' -f @($f.items).Count, @($f.open).Count, $Dashboard); Log 'check: feed ok'; exit 0 }
  catch { Write-Output ('feed NOT reachable: {0}' -f $_.Exception.Message); Log ('check failed: ' + $_.Exception.Message); exit 1 }
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

# ---------- single instance ----------
$mutex = New-Object System.Threading.Mutex($false, 'Local\rora-relay-notifier')
if (-not $Test -and -not $mutex.WaitOne(0)) { Log 'another notifier instance is running; exiting'; exit 0 }

# ---------- local state: feed cursor and acknowledged keys (duplicate suppression) ----------
$State = @{ cursor = [int64]0; acked = @{}; fresh = $true }
if (-not $Test -and (Test-Path $StatePath)) {
  try {
    $j = Get-Content -Raw -Path $StatePath | ConvertFrom-Json
    $State.cursor = [int64]$j.cursor; $State.fresh = $false
    if ($j.acked) { foreach ($p in $j.acked.PSObject.Properties) { $State.acked[$p.Name] = [string]$p.Value } }
  } catch { Log ('state unreadable, starting fresh: ' + $_.Exception.Message) }
}
function Save-State {
  if ($Test) { return }
  $cut = (Get-Date).ToUniversalTime().AddDays(-14).ToString('o'); $keep = @{}
  foreach ($k in @($State.acked.Keys)) { if ($State.acked[$k] -gt $cut) { $keep[$k] = $State.acked[$k] } }
  $State.acked = $keep
  (@{ cursor = $State.cursor; acked = $keep } | ConvertTo-Json -Depth 4) | Set-Content -Encoding UTF8 -Path $StatePath
}

# ---------- alarm sound (local only; volume untouched) ----------
$Player = $null
if ($Sound -and (Test-Path $Sound)) { $Player = New-Object System.Media.SoundPlayer $Sound; try { $Player.Load() } catch { $Player = $null } }
$script:Ringing = $false
function Start-Ring { if ($script:Ringing) { return }; $script:Ringing = $true; if ($Player) { $Player.PlayLooping() } }
function Stop-Ring { if (-not $script:Ringing) { return }; $script:Ringing = $false; if ($Player) { $Player.Stop() } }

# ---------- active alerts ----------
# key -> @{ item; episodes; ringUntil; nextRing; snoozedUntil }
$Active = [ordered]@{}
$Labels = @{ blocker = 'ACTION NEEDED'; decision = 'DECISION NEEDED'; delivered = 'DELIVERED'; approval = 'APPROVAL NEEDED'; test = 'TEST' }
function Add-Alert($item) {
  if ($Active.Contains($item.key)) { return }
  $Active[$item.key] = @{ item = $item; episodes = 0; ringUntil = [datetime]::MinValue; nextRing = (Get-Date); snoozedUntil = [datetime]::MinValue }
  Log ('alert: {0} {1} {2}' -f $item.kind, $item.key, $item.short)
}

# ---------- window ----------
$form = New-Object System.Windows.Forms.Form
$form.Text = 'Rora Relay - owner attention'; $form.Width = 720; $form.Height = 470; $form.TopMost = $true
$form.StartPosition = 'CenterScreen'; $form.FormBorderStyle = 'FixedDialog'; $form.MaximizeBox = $false
$head = New-Object System.Windows.Forms.Label; $head.Left = 12; $head.Top = 10; $head.Width = 680; $head.Height = 28
$head.Font = New-Object System.Drawing.Font('Segoe UI', 13, [System.Drawing.FontStyle]::Bold)
$list = New-Object System.Windows.Forms.ListBox; $list.Left = 12; $list.Top = 44; $list.Width = 680; $list.Height = 110; $list.Font = New-Object System.Drawing.Font('Segoe UI', 10)
$detail = New-Object System.Windows.Forms.TextBox; $detail.Left = 12; $detail.Top = 160; $detail.Width = 680; $detail.Height = 170
$detail.Multiline = $true; $detail.ReadOnly = $true; $detail.ScrollBars = 'Vertical'; $detail.Font = New-Object System.Drawing.Font('Segoe UI', 10)
$link = New-Object System.Windows.Forms.LinkLabel; $link.Left = 12; $link.Top = 338; $link.Width = 680; $link.Text = "Open the dashboard: $Dashboard"
$link.add_LinkClicked({ Start-Process $Dashboard })
$btnAck = New-Object System.Windows.Forms.Button; $btnAck.Left = 12; $btnAck.Top = 372; $btnAck.Width = 230; $btnAck.Height = 40; $btnAck.Text = 'Silence / Acknowledge'
$btnS15 = New-Object System.Windows.Forms.Button; $btnS15.Left = 252; $btnS15.Top = 372; $btnS15.Width = 140; $btnS15.Height = 40; $btnS15.Text = 'Snooze 15 min'
$btnS60 = New-Object System.Windows.Forms.Button; $btnS60.Left = 402; $btnS60.Top = 372; $btnS60.Width = 140; $btnS60.Height = 40; $btnS60.Text = 'Snooze 1 hour'
$btnDash = New-Object System.Windows.Forms.Button; $btnDash.Left = 552; $btnDash.Top = 372; $btnDash.Width = 140; $btnDash.Height = 40; $btnDash.Text = 'Open dashboard'
$btnDash.add_Click({ Start-Process $Dashboard })
$form.Controls.AddRange(@($head, $list, $detail, $link, $btnAck, $btnS15, $btnS60, $btnDash))

function Show-Selected {
  $i = $list.SelectedIndex; $keys = @($Active.Keys)
  if ($i -lt 0 -or $i -ge $keys.Count) { $detail.Text = ''; return }
  $it = $Active[$keys[$i]].item
  $detail.Text = ("{0}`r`n`r`n{1}`r`n`r`nRaised {2} (board time). Acknowledging silences this alarm only; act on the dashboard." -f $it.short, ([string]$it.full -replace "`n", "`r`n"), $it.created_at)
}
$list.add_SelectedIndexChanged({ Show-Selected })
$script:Sig = ''
function Refresh-Window {
  $visible = @($Active.Keys | Where-Object { $Active[$_]['snoozedUntil'] -le (Get-Date) })
  if ($visible.Count -eq 0) { if ($form.Visible) { $form.Hide() }; $script:Sig = ''; return }
  $sig = (@($Active.Keys) -join '|') + "|$($script:Ringing)"
  if ($sig -eq $script:Sig -and $form.Visible) { return }                      # redraw only when something changed
  $script:Sig = $sig
  $sel = $list.SelectedIndex
  $list.BeginUpdate(); $list.Items.Clear()
  foreach ($k in @($Active.Keys)) { $it = $Active[$k].item; $lab = $Labels[[string]$it.kind]; if (-not $lab) { $lab = [string]$it.kind }; [void]$list.Items.Add(('[{0}] {1}' -f $lab, $it.short)) }
  $list.EndUpdate()
  if ($list.Items.Count -gt 0) { $list.SelectedIndex = [Math]::Max(0, [Math]::Min($sel, $list.Items.Count - 1)) }
  $head.Text = if ($script:Ringing) { ('{0} item(s) need you - alarm ringing' -f $Active.Count) } else { ('{0} item(s) need you' -f $Active.Count) }
  if (-not $form.Visible) { $form.Show(); $form.Activate() }
}
function Silence-All([string]$why, [int]$snoozeMinutes) {
  $now = Get-Date; $n = $Active.Count
  foreach ($k in @($Active.Keys)) {
    $a = $Active[$k]
    if ($snoozeMinutes -gt 0) { $a['snoozedUntil'] = $now.AddMinutes($snoozeMinutes); $a['ringUntil'] = $now; $a['nextRing'] = $a['snoozedUntil'] }
    else { $State.acked[$k] = $now.ToUniversalTime().ToString('o'); $Active.Remove($k) }
  }
  Stop-Ring; Log ("{0} ({1} item(s))" -f $why, $n); Save-State; $script:Sig = ''; Refresh-Window
}
$btnAck.add_Click({
  if ($Test) { Log ('TEST acknowledged by the user ("I heard it") at {0:o}' -f (Get-Date).ToUniversalTime()); Set-Content -Path (Join-Path $StateDir 'test-result.txt') -Value ('heard-and-acknowledged {0:o}' -f (Get-Date).ToUniversalTime()); Stop-Ring; $form.Close(); [System.Windows.Forms.Application]::Exit(); return }
  Silence-All 'acknowledged (alarm silenced locally; nothing changed on the board)' 0
})
$btnS15.add_Click({ Silence-All 'snoozed 15 min' 15 })
$btnS60.add_Click({ Silence-All 'snoozed 1 hour' 60 })
$form.add_FormClosing({ param($s, $e) if (-not $Test -and $e.CloseReason -eq 'UserClosing') { $e.Cancel = $true; Silence-All 'window closed: snoozed 15 min' 15 } })

# ---------- ringing schedule: bounded episodes per alert ----------
$ringTimer = New-Object System.Windows.Forms.Timer; $ringTimer.Interval = 1000
$ringTimer.add_Tick({
  $now = Get-Date; $any = $false
  foreach ($k in @($Active.Keys)) {
    $a = $Active[$k]
    if ($a['snoozedUntil'] -gt $now) { continue }
    if ($a['ringUntil'] -le $now -and $a['nextRing'] -le $now -and $a['episodes'] -lt $MaxEpisodes) {
      $a['episodes'] = $a['episodes'] + 1; $a['ringUntil'] = $now.AddSeconds($RingSeconds); $a['nextRing'] = $a['ringUntil'].AddMinutes($ReRingMinutes)
      Log ('ring {0}/{1}: {2}' -f $a['episodes'], $MaxEpisodes, $k)
    }
    if ($a['ringUntil'] -gt $now) { $any = $true }
  }
  if ($any) { Start-Ring } else { Stop-Ring }
  if ($Active.Count -gt 0) { Refresh-Window } elseif ($form.Visible) { $form.Hide() }
  if ($Test -and $Active.Count -gt 0 -and ((Get-Date) - $script:TestStarted).TotalMinutes -gt 3) { Log 'TEST not acknowledged within 3 minutes'; Stop-Ring; [System.Windows.Forms.Application]::Exit() }
})

# ---------- tray icon: status, test, open dashboard ----------
$tray = New-Object System.Windows.Forms.NotifyIcon; $tray.Icon = [System.Drawing.SystemIcons]::Information; $tray.Visible = $true
$tray.Text = 'Rora Relay notifier: starting'
$menu = New-Object System.Windows.Forms.ContextMenuStrip
[void]$menu.Items.Add('Open dashboard', $null, { Start-Process $Dashboard })
[void]$menu.Items.Add('Show alerts', $null, { foreach ($k in @($Active.Keys)) { $Active[$k]['snoozedUntil'] = [datetime]::MinValue }; $script:Sig = ''; Refresh-Window })
$tray.ContextMenuStrip = $menu

# ---------- polling (read-only) ----------
$script:Down = $null
$pollTimer = New-Object System.Windows.Forms.Timer; $pollTimer.Interval = [Math]::Max(5, $PollSeconds) * 1000
$poll = {
  try {
    $f = Get-Feed $State.cursor
    if ($script:Down) { Log ('board reachable again (down since {0:o})' -f $script:Down); $script:Down = $null }
    $cutoff = (Get-Date).ToUniversalTime().AddHours(-24).ToString('o')
    foreach ($it in @($f.items)) {
      if ([int64]$it.seq -gt $State.cursor) { $State.cursor = [int64]$it.seq }
      if (-not $it.alarm -or -not $it.open) { continue }
      if ($State.acked.ContainsKey([string]$it.key)) { continue }                  # duplicate suppression
      if ($State.fresh -and [string]$it.created_at -lt $cutoff) { continue }       # first run: ignore stale history
      Add-Alert $it
    }
    $State.fresh = $false
    $open = @{}; foreach ($k in @($f.open)) { $open[[string]$k] = $true }
    foreach ($k in @($Active.Keys)) { if (-not $open.ContainsKey($k)) { Log ('handled elsewhere, alarm stopped: ' + $k); $Active.Remove($k) } }
    Save-State
    $tray.Text = ('Rora Relay notifier: watching ({0} open) {1:HH:mm}' -f $Active.Count, (Get-Date))
  } catch {
    if (-not $script:Down) { $script:Down = (Get-Date).ToUniversalTime(); Log ('board not reachable: ' + $_.Exception.Message) }
    $tray.Text = ('Rora Relay notifier: board unreachable since {0:HH:mm}' -f $script:Down.ToLocalTime())
  }
}
$pollTimer.add_Tick($poll)

if ($Test) {
  $btnAck.Text = 'I heard it (acknowledge)'
  $script:TestStarted = Get-Date
  $MaxEpisodes = 1; $RingSeconds = 60
  Add-Alert ([pscustomobject]@{ key = ('test:' + (Get-Date).ToUniversalTime().ToString('o')); kind = 'test'; alarm = $true; open = $true;
    short = 'TEST: Rora Relay notifier test alarm - no action needed'; full = 'This is the one-time audible test of the laptop alarm. If you can hear it, click "I heard it (acknowledge)". Nothing on the board changes.';
    created_at = (Get-Date).ToUniversalTime().ToString('o') })
  Log 'TEST alarm started'
} else {
  Log ('notifier started (board {0}, poll {1}s, ring {2}s x{3}, re-ring {4} min, sound {5})' -f $Board, $PollSeconds, $RingSeconds, $MaxEpisodes, $ReRingMinutes, $(if ($Player) { 'wav' } else { 'none: window only' }))
  & $poll
  $pollTimer.Start()
}
$ringTimer.Start()
[System.Windows.Forms.Application]::Run()
$tray.Visible = $false; $tray.Dispose()
