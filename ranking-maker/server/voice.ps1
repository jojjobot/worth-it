# The only place that actually talks to Windows' speech engines.
#
# Windows has TWO of them, and they sound nothing alike:
#
#   winrt - what Windows itself speaks through. On a computer where somebody has added a
#           natural voice, the neural readers (Aria, Guy, Christopher...) turn up HERE, and
#           they are the family the viral ranking videos are read by. On a computer where
#           nobody has, it hands back the same old David and Zira - so which engine
#           answered says nothing about how good the voice is, and this script deliberately
#           does not claim otherwise. voice.js decides that from the voice's own name.
#
#   sapi  - the classic Speech API. Always present on every Windows, always the old
#           robotic voices. This is the floor, never the first choice.
#
# Both are asked for the same thing and both write a plain WAV.
#
# The text is passed as a FILE, never on the command line. A hook line is somebody's own
# writing and can hold quotes, ampersands and apostrophes; a command line would mangle it
# at best. Same for the voice name and the output path, which arrive as parameters.
#
# This must be run by powershell.exe (Windows PowerShell 5.1), not pwsh - PowerShell 7
# cannot load WinRT types, so the natural voices would silently disappear.
param(
  [ValidateSet('list', 'speak')] [string]$Mode = 'list',
  [ValidateSet('winrt', 'sapi')] [string]$Engine = 'sapi',
  [string]$Voice = '',
  [string]$TextFile = '',
  [string]$OutFile = ''
)

$ErrorActionPreference = 'Stop'

# --- finding out what this computer can say ------------------------------------------

function Get-WinRtVoices {
  # A computer that cannot load the WinRT types at all is unusual but survivable, so this
  # answers with an empty list rather than an error.
  try {
    [void][Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media, ContentType = WindowsRuntime]
    return @([Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | ForEach-Object {
      [pscustomobject]@{
        engine = 'winrt'
        id     = [string]$_.Id
        name   = [string]$_.DisplayName
        gender = [string]$_.Gender
        locale = [string]$_.Language
      }
    })
  } catch {
    return @()
  }
}

function Get-SapiVoices {
  try {
    Add-Type -AssemblyName System.Speech
    $synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
    $found = @($synth.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object {
      [pscustomobject]@{
        engine = 'sapi'
        id     = [string]$_.VoiceInfo.Name
        name   = [string]$_.VoiceInfo.Name
        gender = [string]$_.VoiceInfo.Gender
        locale = [string]$_.VoiceInfo.Culture.Name
      }
    })
    $synth.Dispose()
    return $found
  } catch {
    return @()
  }
}

if ($Mode -eq 'list') {
  $all = @()
  $all += Get-WinRtVoices
  $all += Get-SapiVoices
  # An array of one comes back from ConvertTo-Json as a bare object, which the other side
  # would not recognise as a list at all - so it is always wrapped.
  Write-Output (ConvertTo-Json -InputObject @($all) -Depth 4 -Compress)
  exit 0
}

# --- saying something ------------------------------------------------------------------

if (-not (Test-Path -LiteralPath $TextFile)) { throw 'NO_TEXT' }
$text = Get-Content -Raw -Encoding UTF8 -LiteralPath $TextFile
if ([string]::IsNullOrWhiteSpace($text)) { throw 'NO_TEXT' }

if ($Engine -eq 'winrt') {
  [void][Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media, ContentType = WindowsRuntime]
  Add-Type -AssemblyName System.Runtime.WindowsRuntime

  # WinRT hands back its own kind of promise, which PowerShell has no keyword for. This is
  # the long-standing way through: borrow the AsTask that takes one argument, make it
  # generic over what we are waiting for, and wait on the ordinary .NET task that comes out.
  $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and
    $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  })[0]

  function Await-WinRt($operation, $resultType) {
    $asTask = $asTaskGeneric.MakeGenericMethod($resultType)
    $task = $asTask.Invoke($null, @($operation))
    [void]$task.Wait(-1)
    return $task.Result
  }

  $synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
  if ($Voice) {
    $picked = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices |
      Where-Object { $_.Id -eq $Voice -or $_.DisplayName -eq $Voice } |
      Select-Object -First 1
    if ($picked) { $synth.Voice = $picked }
  }

  $stream = Await-WinRt ($synth.SynthesizeTextToStreamAsync($text)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
  # $input is one of PowerShell's own automatic variables, so the reader gets its own name.
  $reader = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream.GetInputStreamAt(0))
  $file = [System.IO.File]::Create($OutFile)
  try {
    $reader.CopyTo($file)
  } finally {
    $file.Close()
    $reader.Close()
    $synth.Dispose()
  }
  exit 0
}

Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
if ($Voice) {
  # A voice that has been uninstalled since the list was taken is not worth failing over -
  # the default voice still says the words.
  try { $synth.SelectVoice($Voice) } catch { }
}
# Speed and loudness are deliberately left alone here and done afterwards with ffmpeg
# instead, so that every voice on every computer is shaped by exactly the same sums - and
# so that the number on the slider means the same thing whichever engine answered.
$synth.Rate = 0
$synth.Volume = 100
$synth.SetOutputToWaveFile($OutFile)
try {
  $synth.Speak($text)
} finally {
  $synth.SetOutputToNull()
  $synth.Dispose()
}
exit 0
