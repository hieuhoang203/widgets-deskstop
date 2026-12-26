$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::InputEncoding  = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

# Compile Win32 Core Audio COM wrapper once
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

namespace WinAudioBridge {
    [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioEndpointVolume {
        int RegisterControlChangeNotify(IntPtr pNotify);
        int UnregisterControlChangeNotify(IntPtr pNotify);
        int GetChannelCount(out int pnChannelCount);
        int SetMasterVolumeLevel(float fLevelDB, ref Guid pguidEventContext);
        int SetMasterVolumeLevelScalar(float fLevel, ref Guid pguidEventContext);
        int GetMasterVolumeLevel(out float pfLevelDB);
        int GetMasterVolumeLevelScalar(out float pfLevel);
        int SetChannelVolumeLevel(uint nChannel, float fLevelDB, ref Guid pguidEventContext);
        int SetChannelVolumeLevelScalar(uint nChannel, float fLevel, ref Guid pguidEventContext);
        int GetChannelVolumeLevel(uint nChannel, out float pfLevelDB);
        int GetChannelVolumeLevelScalar(uint nChannel, out float pfLevel);
        int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid pguidEventContext);
        int GetMute(out bool pbMute);
    }

    [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice {
        int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
        int OpenPropertyStore(int stgmAccess, [MarshalAs(UnmanagedType.IUnknown)] out object ppProperties);
        int GetId([MarshalAs(UnmanagedType.LPWStr)] out string ppstrId);
    }

    [Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore {
        int GetCount(out int cProps);
        int GetAt(int iProp, out PropertyKey pkey);
        int GetValue(ref PropertyKey key, out PropVariant pv);
    }

    [StructLayout(LayoutKind.Sequential)]
    struct PropertyKey {
        public Guid fmtid;
        public uint pid;
    }

    [StructLayout(LayoutKind.Explicit)]
    struct PropVariant {
        [FieldOffset(0)] public ushort vt;
        [FieldOffset(8)] public IntPtr ptr;
    }

    [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator {
        int EnumAudioEndpoints(int dataFlow, int dwStateMask, out IntPtr ppDevices);
        int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
    }

    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    class MMDeviceEnumeratorComObject {}

    public class AudioController {
        private static IMMDevice GetDefaultDevice() {
            var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
            IMMDevice dev;
            enumerator.GetDefaultAudioEndpoint(0, 1, out dev);
            return dev;
        }

        private static IAudioEndpointVolume GetVolumeInterface() {
            var dev = GetDefaultDevice();
            if (dev == null) return null;
            Guid iid = typeof(IAudioEndpointVolume).GUID;
            object obj;
            dev.Activate(ref iid, 23, IntPtr.Zero, out obj);
            return obj as IAudioEndpointVolume;
        }

        public static int GetVolume() {
            try {
                var vol = GetVolumeInterface();
                if (vol == null) return 50;
                float level;
                vol.GetMasterVolumeLevelScalar(out level);
                return (int)Math.Round(level * 100.0);
            } catch { return 50; }
        }

        public static bool GetMute() {
            try {
                var vol = GetVolumeInterface();
                if (vol == null) return false;
                bool muted;
                vol.GetMute(out muted);
                return muted;
            } catch { return false; }
        }

        public static void SetVolume(int percent) {
            try {
                var vol = GetVolumeInterface();
                if (vol == null) return;
                float clamped = Math.Max(0f, Math.Min(1f, percent / 100f));
                Guid ctx = Guid.Empty;
                vol.SetMasterVolumeLevelScalar(clamped, ref ctx);
                if (percent > 0) vol.SetMute(false, ref ctx);
            } catch {}
        }

        public static bool ToggleMute() {
            try {
                var vol = GetVolumeInterface();
                if (vol == null) return false;
                bool muted;
                vol.GetMute(out muted);
                Guid ctx = Guid.Empty;
                vol.SetMute(!muted, ref ctx);
                return !muted;
            } catch { return false; }
        }

        public static string GetDeviceName() {
            try {
                var dev = GetDefaultDevice();
                if (dev == null) return "Default Audio Output";
                object storeObj;
                dev.OpenPropertyStore(0, out storeObj);
                var store = storeObj as IPropertyStore;
                if (store == null) return "Default Audio Output";
                var key = new PropertyKey { fmtid = new Guid("A45C254E-DF1C-4EFD-8020-67D146A850E0"), pid = 14 };
                PropVariant pv;
                store.GetValue(ref key, out pv);
                if (pv.vt == 31 && pv.ptr != IntPtr.Zero) {
                    return Marshal.PtrToStringUni(pv.ptr) ?? "Default Audio Output";
                }
                return "Default Audio Output";
            } catch { return "Default Audio Output"; }
        }
    }
}
"@

# Try loading WinRT SMTC types for real Windows media control (Spotify, Chrome, Edge, VLC...)
$script:smtcAvailable = $false
$script:smtcManager = $null
try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    })[0]
    function Await-WinRT($WinRtTask, $ResultType) {
        $netTask = $asTaskGeneric.MakeGenericMethod($ResultType).Invoke($null, @($WinRtTask))
        $netTask.Wait(1200) | Out-Null
        if ($netTask.IsCompleted) { return $netTask.Result }
        return $null
    }
    [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime] | Out-Null
    $script:smtcManager = Await-WinRT ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
    if ($null -ne $script:smtcManager) { $script:smtcAvailable = $true }
} catch {
    $script:smtcAvailable = $false
}

# Network byte counters state
function Get-NetTotals {
    $rx = [long]0
    $tx = [long]0
    foreach ($ni in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
        if ($ni.OperationalStatus -eq 'Up' -and $ni.NetworkInterfaceType -ne 'Loopback') {
            $stats = $ni.GetIPv4Statistics()
            $rx += $stats.BytesReceived
            $tx += $stats.BytesSent
        }
    }
    return @{ rx = $rx; tx = $tx; t = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
}

$script:prevNet = Get-NetTotals
$script:lastMediaKey = ""
$script:cachedCover = ""

function Get-BatteryInfo {
    $ps = [System.Windows.Forms.SystemInformation]::PowerStatus
    if ($ps.BatteryChargeStatus -eq 'NoSystemBattery' -or $ps.BatteryLifePercent -gt 1.0 -or $ps.BatteryLifePercent -lt 0) {
        return @{ percent = $null; charging = $false }
    }
    $charging = ($ps.PowerLineStatus -eq 'Online')
    return @{ percent = [int][Math]::Round($ps.BatteryLifePercent * 100); charging = $charging }
}

function Get-MediaInfo {
    if (-not $script:smtcAvailable -or $null -eq $script:smtcManager) {
        return @{ hasMedia = $false }
    }
    try {
        $session = $script:smtcManager.GetCurrentSession()
        if ($null -eq $session) { return @{ hasMedia = $false } }

        $props = Await-WinRT ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
        $pb = $session.GetPlaybackInfo()
        $tl = $session.GetTimelineProperties()

        $title = if ($props -and $props.Title) { $props.Title } else { "" }
        if ([string]::IsNullOrWhiteSpace($title)) { return @{ hasMedia = $false } }

        $artist = if ($props.Artist) { $props.Artist } else { "" }
        $album  = if ($props.AlbumTitle) { $props.AlbumTitle } else { "" }
        $source = if ($session.SourceAppUserModelId) { $session.SourceAppUserModelId } else { "Windows Media" }
        $isPlaying = ($pb -and $pb.PlaybackStatus -eq 4) # 4 = Playing

        $durSec = 0
        $posSec = 0
        if ($tl) {
            $durSec = [int][Math]::Max(0, $tl.EndTime.TotalSeconds)
            $posSec = [int][Math]::Max(0, $tl.Position.TotalSeconds)
            if ($isPlaying -and $tl.LastUpdatedTime.Year -gt 2000) {
                $delta = ([DateTimeOffset]::UtcNow - $tl.LastUpdatedTime).TotalSeconds
                if ($delta -gt 0 -and $delta -lt 3600) {
                    $posSec = [int][Math]::Min($durSec, $posSec + $delta)
                }
            }
        }

        # Cache thumbnail per track, but RETRY if previous poll had empty cover (YouTube/Spotify often populate thumbnail 1-2s after track change)
        $mediaKey = "$title|$artist|$album"
        if ($mediaKey -ne $script:lastMediaKey) {
            $script:lastMediaKey = $mediaKey
            $script:cachedCover = ""
        }
        if ([string]::IsNullOrEmpty($script:cachedCover) -and $null -ne $props.Thumbnail) {
            try {
                [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
                [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
                $stream = Await-WinRT ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
                if ($null -ne $stream -and $stream.Size -gt 0 -and $stream.Size -lt 3145728) {
                    $size = [uint32]$stream.Size
                    $reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
                    $loadOp = $reader.LoadAsync($size)
                    $loadTask = $asTaskGeneric.MakeGenericMethod([uint32]).Invoke($null, @($loadOp))
                    $loadTask.Wait(1200) | Out-Null
                    $bytes = New-Object byte[] $size
                    $reader.ReadBytes($bytes)
                    $b64 = [Convert]::ToBase64String($bytes)
                    $ctype = if ($stream.ContentType) { $stream.ContentType } else { "image/jpeg" }
                    $script:cachedCover = "data:$ctype;base64,$b64"
                    $reader.Dispose()
                    $stream.Dispose()
                }
            } catch {}
        }

        return @{
            hasMedia    = $true
            title       = $title
            artist      = $artist
            album       = $album
            source      = $source
            isPlaying   = $isPlaying
            durationSec = $durSec
            positionSec = $posSec
            coverUrl    = $script:cachedCover
        }
    } catch {
        return @{ hasMedia = $false }
    }
}

function Invoke-MediaCommand($action, $value) {
    if (-not $script:smtcAvailable -or $null -eq $script:smtcManager) { return $false }
    try {
        $session = $script:smtcManager.GetCurrentSession()
        if ($null -eq $session) { return $false }
        if ($action -eq 'toggle') {
            $session.TryTogglePlayPauseAsync() | Out-Null
            return $true
        } elseif ($action -eq 'next') {
            $session.TrySkipNextAsync() | Out-Null
            return $true
        } elseif ($action -eq 'prev') {
            $session.TrySkipPreviousAsync() | Out-Null
            return $true
        } elseif ($action -eq 'seek') {
            $ticks = [long]([double]$value * 10000000)
            $session.TryChangePlaybackPositionAsync($ticks) | Out-Null
            return $true
        }
    } catch {}
    return $false
}

# Signal ready
Write-Output '{"ready":true}'

# Persistent JSON-line RPC loop
while ($true) {
    $line = [Console]::In.ReadLine()
    if ($null -eq $line) { break }
    if ([string]::IsNullOrWhiteSpace($line)) { continue }

    try {
        $req = $line | ConvertFrom-Json
        $id = $req.id
        $cmd = $req.cmd
        $res = $null

        if ($cmd -eq 'poll') {
            $curNet = Get-NetTotals
            $dt = [Math]::Max(0.2, ($curNet.t - $script:prevNet.t) / 1000.0)
            $downKbps = [int][Math]::Max(0, [Math]::Round(($curNet.rx - $script:prevNet.rx) / 1024.0 / $dt))
            $upKbps   = [int][Math]::Max(0, [Math]::Round(($curNet.tx - $script:prevNet.tx) / 1024.0 / $dt))
            $script:prevNet = $curNet

            $bat = Get-BatteryInfo
            $res = @{
                volume         = [WinAudioBridge.AudioController]::GetVolume()
                muted          = [WinAudioBridge.AudioController]::GetMute()
                audioDevice    = [WinAudioBridge.AudioController]::GetDeviceName()
                netDownKbps    = $downKbps
                netUpKbps      = $upKbps
                batteryPercent = $bat.percent
                batteryCharging = $bat.charging
                media          = (Get-MediaInfo)
            }
        } elseif ($cmd -eq 'setVolume') {
            [WinAudioBridge.AudioController]::SetVolume([int]$req.value)
            $res = @{
                volume = [WinAudioBridge.AudioController]::GetVolume()
                muted  = [WinAudioBridge.AudioController]::GetMute()
            }
        } elseif ($cmd -eq 'toggleMute') {
            $m = [WinAudioBridge.AudioController]::ToggleMute()
            $res = @{
                volume = [WinAudioBridge.AudioController]::GetVolume()
                muted  = $m
            }
        } elseif ($cmd -eq 'media') {
            $ok = Invoke-MediaCommand $req.action $req.value
            $res = @{ ok = $ok }
        } elseif ($cmd -eq 'icon') {
            $dataUrl = ""
            try {
                $targetPath = [string]$req.path
                if (Test-Path -LiteralPath $targetPath) {
                    $ic = [System.Drawing.Icon]::ExtractAssociatedIcon($targetPath)
                    if ($null -ne $ic) {
                        $bmp = $ic.ToBitmap()
                        $ms = New-Object System.IO.MemoryStream
                        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
                        $b64 = [Convert]::ToBase64String($ms.ToArray())
                        $dataUrl = "data:image/png;base64,$b64"
                        $ms.Dispose()
                        $bmp.Dispose()
                        $ic.Dispose()
                    }
                }
            } catch {}
            $res = @{ dataUrl = $dataUrl }
        }

        $out = @{ id = $id; result = $res } | ConvertTo-Json -Compress -Depth 5
        Write-Output $out
    } catch {
        $errOut = @{ id = $req.id; error = $_.Exception.Message } | ConvertTo-Json -Compress
        Write-Output $errOut
    }
}
