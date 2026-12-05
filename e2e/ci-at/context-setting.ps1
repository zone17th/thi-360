# Windows Settings UI on the disposable hosted runner only. No registry interface.
param([switch]$ReadbackOnly)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$evidence=[ordered]@{status='unavailable';phase='runner-scope';before=$null;verbosityBefore=$null;selectionIssued=$false}
try {
  if ($env:RUNNER_ENVIRONMENT -cne 'github-hosted' -or $env:GITHUB_REPOSITORY -cne 'zone17th/thi-360' -or
      $env:GITHUB_REF -cne 'refs/heads/ci/UNI-3017-at-6e93aefc' -or $env:GITHUB_RUN_ATTEMPT -cne '1') { throw 'scope' }
  $sid=(Get-Process -Id $PID).SessionId
  $npath=Join-Path $env:windir 'System32/Narrator.exe'
  $spath=Join-Path $env:windir 'ImmersiveControlPanel/SystemSettings.exe'
  foreach($file in @($npath,$spath)){
    $kind=if ($file -eq $npath){'narrator'}else{'settings'}
    $evidence.phase="$kind-installed"
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) {throw 'binary absent'}
    $evidence.phase="$kind-signature"
    $sig=Get-AuthenticodeSignature -LiteralPath $file
    if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '(?:^|, )O=Microsoft Corporation(?:,|$)'){throw 'signature'}
  }
  function ReaderGuard {
    $savedPhase=$evidence.phase
    $evidence.phase='reader-session'
    $np=@(Get-Process -Name Narrator -ErrorAction SilentlyContinue | Where-Object SessionId -eq $sid)
    if($sid -le 0 -or $np.Count -ne 1){throw 'actor'}
    $evidence.phase='reader-identity'
    if($np[0].Id -ne [int]$env:UIBASE_NARRATOR_PID -or $np[0].Path -ne $npath){throw 'actor'}
    $evidence.phase='reader-generation'
    if($np[0].StartTime.ToUniversalTime().Ticks.ToString() -cne $env:UIBASE_NARRATOR_START){throw 'actor'}
    $evidence.phase=$savedPhase
  }
  ReaderGuard
  $evidence.phase='automation-types'
  Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes,WindowsBase
  $evidence.phase='window-api'
  Add-Type 'using System; using System.Runtime.InteropServices; public static class ContextWindow { [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid); }'
  $prior=[ContextWindow]::GetForegroundWindow()
  $evidence.phase='settings-window'
  Start-Process 'ms-settings:easeofaccess-narrator'
  $watch=[Diagnostics.Stopwatch]::StartNew()
  do {
    $hw=[ContextWindow]::GetForegroundWindow()
    [uint32]$owner=0
    [void][ContextWindow]::GetWindowThreadProcessId($hw,[ref]$owner)
    $proc=Get-Process -Id $owner -ErrorAction SilentlyContinue
    if($hw -ne [IntPtr]::Zero -and $proc -and $proc.SessionId -eq $sid -and $proc.Path -eq $spath){break}
    Start-Sleep -Milliseconds 100
  }while($watch.ElapsedMilliseconds -lt 8000)
  if(!$proc -or $proc.SessionId -ne $sid -or $proc.Path -ne $spath -or (!$ReadbackOnly -and $hw -eq $prior)){throw 'foreground'}
  $procStart=$proc.StartTime.ToUniversalTime().Ticks.ToString()
  $root=[Windows.Automation.AutomationElement]::FromHandle($hw)
  function Guard {
    ReaderGuard
    if($watch.ElapsedMilliseconds -ge 18000 -or $proc.HasExited -or [ContextWindow]::GetForegroundWindow() -ne $hw -or
       $root.Current.ProcessId -ne $proc.Id -or $root.Current.NativeWindowHandle -ne $hw.ToInt32() -or
       ![Windows.Automation.Automation]::Compare($root,[Windows.Automation.AutomationElement]::FromHandle($hw))){throw 'lost'}
  }
  function Pattern($el,$id){$el.GetCurrentPattern($id)}
  function Combo([string]$label) {
    # URI activation can foreground the Settings shell before its page is populated.
    # Poll only for appearance under the original wall limit; duplicates are terminal.
    do {
      Guard
      $found=@($root.FindAll([Windows.Automation.TreeScope]::Descendants,
        [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::ControlTypeProperty,[Windows.Automation.ControlType]::ComboBox)) |
        Where-Object {$_.Current.ProcessId -eq $proc.Id -and $_.Current.IsEnabled -and
          ($_.Current.Name -ceq $label -or ($_.Current.LabeledBy -and $_.Current.LabeledBy.Current.ProcessId -eq $proc.Id -and $_.Current.LabeledBy.Current.Name -ceq $label))})
      if($found.Count -gt 1){throw 'unique setting'}
      if($found.Count -eq 1){return $found[0]}
      Start-Sleep -Milliseconds 100
    }while($watch.ElapsedMilliseconds -lt 18000)
    throw 'setting unavailable'
  }
  function ElementEqual($a,$b){[Windows.Automation.Automation]::Compare($a,$b)}
  function Selected($combo) {
    Guard
    $sel=Pattern $combo ([Windows.Automation.SelectionPattern]::Pattern)
    $choices=@($sel.GetSelection())
    if($sel.Current.CanSelectMultiple -or $choices.Count -ne 1){throw 'selection'}
    $choice=$choices[0]
    $ip=Pattern $choice ([Windows.Automation.SelectionItemPattern]::Pattern)
    if($choice.Current.ProcessId -ne $proc.Id -or !$ip.Current.IsSelected -or !(ElementEqual $ip.Current.SelectionContainer $combo)){throw 'selection owner'}
    return $choice.Current.Name
  }
  $contexts=@('No context','Immediate context','Immediate context name and type','Full context of new control','Full context of old and new controls')
  $verbs=@('1 - Text only','2 - Some control details','3 - All control details','4 - Some text details','5 - All text details')
  $ctxLabel='Context level for buttons and controls'
  $verbLabel='Verbosity level'
  $evidence.phase='unique-named-controls'
  $c=Combo $ctxLabel
  $v=Combo $verbLabel
  if(ElementEqual $v $c){throw 'same actor'}
  $evidence.phase='selected-values'
  $before=Selected $c
  if($before -cin $contexts){$evidence.before=$before}
  $verb=Selected $v
  if($verb -cin $verbs){$evidence.verbosityBefore=$verb}
  if($before -cnotin $contexts -or $verb -cnotin $verbs){throw 'unnamed'}
  function Emit([string]$status,[string]$after,[string]$postVerb) {
    [ordered]@{status=$status;before=$before;after=$after;verbosityBefore=$verb;verbosityAfter=$postVerb;settingsPid=$proc.Id;
      settingsStart=$procStart;session=$sid;narratorPid=[int]$env:UIBASE_NARRATOR_PID;narratorStart=$env:UIBASE_NARRATOR_START} | ConvertTo-Json -Compress
  }
  if($ReadbackOnly){
    $evidence.phase='independent-readback'
    Guard
    if($proc.Id.ToString() -cne $env:UIBASE_SETTINGS_PID -or $procStart -cne $env:UIBASE_SETTINGS_START -or
       $before -cne 'No context' -or $verb -cne $env:UIBASE_EXPECT_VERBOSITY){throw 'readback'}
    Emit 'confirmed' $before $verb;exit 0
  }
  if($before -ceq 'No context'){Emit 'already-no-context' $before $verb;exit 2}
  if($verb -ceq '1 - Text only'){Emit 'text-only' $before $verb;exit 2}
  $evidence.phase='owned-option'
  $expand=Pattern $c ([Windows.Automation.ExpandCollapsePattern]::Pattern)
  if($expand.Current.ExpandCollapseState -ne 'Collapsed'){throw 'initial expansion'}
  Guard
  $expand.Expand()
  $items=@($c.FindAll([Windows.Automation.TreeScope]::Descendants,
    [Windows.Automation.PropertyCondition]::new([Windows.Automation.AutomationElement]::NameProperty,'No context')))
  $targets=@($items | Where-Object {$_.Current.ProcessId -eq $proc.Id -and $_.Current.ControlType -eq [Windows.Automation.ControlType]::ListItem -and $_.Current.IsEnabled -and !$_.Current.IsOffscreen})
  if($targets.Count -ne 1){throw 'unique named target'}
  $pick=Pattern $targets[0] ([Windows.Automation.SelectionItemPattern]::Pattern)
  if(!(ElementEqual $pick.Current.SelectionContainer $c) -or $pick.Current.IsSelected -or (Selected $c) -cne $before -or (Selected $v) -cne $verb){throw 'changed'}
  Guard
  $evidence.phase='select-once'
  $evidence.selectionIssued=$true
  $pick.Select()
  if($expand.Current.ExpandCollapseState -eq 'Expanded'){Guard;$expand.Collapse()}
  # Rediscover both controls and read SelectionPattern/SelectionContainer again; do not infer success from Select().
  $evidence.phase='rediscovered-readback'
  $c2=Combo $ctxLabel
  $v2=Combo $verbLabel
  if(!(ElementEqual $c $c2) -or !(ElementEqual $v $v2)){throw 'replacement'}
  $after=Selected $c2
  $postVerb=Selected $v2
  Guard
  if($after -cne 'No context' -or $postVerb -cne $verb){throw 'readback'}
  Emit 'changed' $after $postVerb
  exit 0
} catch { $evidence | ConvertTo-Json -Compress; [Console]::Error.WriteLine('Named Settings selection unavailable'); exit 1 }
