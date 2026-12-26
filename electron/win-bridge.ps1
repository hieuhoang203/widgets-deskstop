param([int]$ParentPid = 0)

$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::InputEncoding  = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

# Single pre-compiled cached DLL for Icons, Core Audio, Media Keys, PDH CPU, and Parent Watchdog.
# Compiles ONCE on first launch; subsequent launches & Windows reboots load in ~30ms without csc.exe!
$script:cacheDir = Join-Path $env:LOCALAPPDATA 'GlassWidgetsAura'
$script:bridgeDll = Join-Path $script:cacheDir 'WinBridge.v3.dll'

$script:bridgeCSharp = @"
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using Microsoft.Win32;

namespace WinIconBridge {
    [ComImport]
    [Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b")]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IShellItemImageFactory {
        [PreserveSig]
        int GetImage(SIZE size, int flags, out IntPtr phbm);
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct SIZE {
        public int cx;
        public int cy;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct BITMAP {
        public int bmType;
        public int bmWidth;
        public int bmHeight;
        public int bmWidthBytes;
        public ushort bmPlanes;
        public ushort bmBitsPixel;
        public IntPtr bmBits;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct BITMAPINFOHEADER {
        public uint biSize;
        public int biWidth;
        public int biHeight;
        public ushort biPlanes;
        public ushort biBitCount;
        public uint biCompression;
        public uint biSizeImage;
        public int biXPelsPerMeter;
        public int biYPelsPerMeter;
        public uint biClrUsed;
        public uint biClrImportant;
    }

    public static class IconExtractor {
        [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = true)]
        static extern int SHCreateItemFromParsingName(
            [MarshalAs(UnmanagedType.LPWStr)] string pszPath,
            IntPtr pbc,
            ref Guid riid,
            [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory ppv);

        [DllImport("gdi32.dll")]
        static extern bool DeleteObject(IntPtr hObject);

        [DllImport("gdi32.dll")]
        static extern int GetObject(IntPtr hgdiobj, int cbBuffer, out BITMAP lpvObject);

        [DllImport("gdi32.dll")]
        static extern int GetDIBits(IntPtr hdc, IntPtr hbmp, uint uStartScan, uint cScanLines, byte[] lpvBits, ref BITMAPINFOHEADER lpbi, uint uUsage);

        [DllImport("user32.dll")]
        static extern IntPtr GetDC(IntPtr hWnd);

        [DllImport("user32.dll")]
        static extern int ReleaseDC(IntPtr hWnd, IntPtr hDC);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        static extern uint PrivateExtractIcons(
            string szFileName, int nIconIndex, int cxIcon, int cyIcon,
            IntPtr[] phicon, uint[] piconid, uint nIcons, uint flags);

        [DllImport("user32.dll")]
        static extern bool DestroyIcon(IntPtr hIcon);

        private static string NormalizePath(string raw) {
            if (string.IsNullOrWhiteSpace(raw)) return "";
            string s = raw.Trim().Trim('"');
            s = Environment.ExpandEnvironmentVariables(s).Replace('/', '\\');
            return s;
        }

        private static bool HasVisiblePixels(Bitmap bmp) {
            if (bmp == null || bmp.Width <= 0 || bmp.Height <= 0) return false;
            var rect = new Rectangle(0, 0, bmp.Width, bmp.Height);
            BitmapData data = null;
            try {
                data = bmp.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
                int len = Math.Abs(data.Stride) * bmp.Height;
                byte[] buf = new byte[len];
                Marshal.Copy(data.Scan0, buf, 0, len);
                for (int i = 3; i < len; i += 16) {
                    if (buf[i] > 16) return true;
                }
                return false;
            } catch {
                return false;
            } finally {
                if (data != null) bmp.UnlockBits(data);
            }
        }

        private static string BitmapToPngDataUrl(Bitmap bmp) {
            if (!HasVisiblePixels(bmp)) return "";
            using (var ms = new MemoryStream()) {
                bmp.Save(ms, ImageFormat.Png);
                return "data:image/png;base64," + Convert.ToBase64String(ms.ToArray());
            }
        }

        private static string HBitmapToPngDataUrl(IntPtr hBmp) {
            if (hBmp == IntPtr.Zero) return "";
            try {
                BITMAP bm;
                if (GetObject(hBmp, Marshal.SizeOf(typeof(BITMAP)), out bm) == 0 || bm.bmWidth <= 0 || bm.bmHeight <= 0)
                    return "";

                int w = bm.bmWidth;
                int h = bm.bmHeight;
                var bih = new BITMAPINFOHEADER {
                    biSize = (uint)Marshal.SizeOf(typeof(BITMAPINFOHEADER)),
                    biWidth = w,
                    biHeight = -h,
                    biPlanes = 1,
                    biBitCount = 32,
                    biCompression = 0
                };
                byte[] pixels = new byte[w * h * 4];
                IntPtr hdc = GetDC(IntPtr.Zero);
                int got = 0;
                try {
                    got = GetDIBits(hdc, hBmp, 0, (uint)h, pixels, ref bih, 0);
                } finally {
                    ReleaseDC(IntPtr.Zero, hdc);
                }
                if (got == 0) return "";

                bool hasAlpha = false;
                bool hasColor = false;
                for (int i = 0; i < pixels.Length; i += 4) {
                    if (pixels[i + 3] > 0) hasAlpha = true;
                    if (pixels[i] > 0 || pixels[i + 1] > 0 || pixels[i + 2] > 0) hasColor = true;
                }
                if (!hasAlpha && !hasColor) return "";
                if (!hasAlpha) {
                    for (int i = 3; i < pixels.Length; i += 4) pixels[i] = 255;
                }

                using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
                    var rect = new Rectangle(0, 0, w, h);
                    var data = bmp.LockBits(rect, ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
                    Marshal.Copy(pixels, 0, data.Scan0, pixels.Length);
                    bmp.UnlockBits(data);
                    using (var ms = new MemoryStream()) {
                        bmp.Save(ms, ImageFormat.Png);
                        return "data:image/png;base64," + Convert.ToBase64String(ms.ToArray());
                    }
                }
            } finally {
                DeleteObject(hBmp);
            }
        }

        private static string LoadImageFile(string filePath, int maxSize) {
            try {
                using (var img = Image.FromFile(filePath)) {
                    int w = img.Width;
                    int h = img.Height;
                    if (w <= 0 || h <= 0) return "";
                    int tw = w;
                    int th = h;
                    if (w > maxSize || h > maxSize) {
                        double scale = Math.Min((double)maxSize / w, (double)maxSize / h);
                        tw = Math.Max(1, (int)Math.Round(w * scale));
                        th = Math.Max(1, (int)Math.Round(h * scale));
                    }
                    using (var bmp = new Bitmap(tw, th, PixelFormat.Format32bppArgb)) {
                        using (var g = Graphics.FromImage(bmp)) {
                            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                            g.SmoothingMode = SmoothingMode.HighQuality;
                            g.Clear(Color.Transparent);
                            g.DrawImage(img, 0, 0, tw, th);
                        }
                        return BitmapToPngDataUrl(bmp);
                    }
                }
            } catch {
                return "";
            }
        }

        public static string ExtractByResource(string filePath, int iconIndex, int size) {
            string p = NormalizePath(filePath);
            if (string.IsNullOrEmpty(p) || !File.Exists(p)) return "";
            string ext = Path.GetExtension(p).ToLowerInvariant();
            if (ext == ".png" || ext == ".jpg" || ext == ".jpeg" || ext == ".bmp") {
                return LoadImageFile(p, size);
            }
            try {
                IntPtr[] hIcons = new IntPtr[1];
                uint[] ids = new uint[1];
                uint count = PrivateExtractIcons(p, iconIndex, size, size, hIcons, ids, 1, 0);
                if ((count == 0 || hIcons[0] == IntPtr.Zero) && iconIndex != 0) {
                    count = PrivateExtractIcons(p, 0, size, size, hIcons, ids, 1, 0);
                }
                if (count > 0 && hIcons[0] != IntPtr.Zero) {
                    try {
                        using (var ic = Icon.FromHandle(hIcons[0]))
                        using (var bmp = ic.ToBitmap()) {
                            return BitmapToPngDataUrl(bmp);
                        }
                    } finally {
                        DestroyIcon(hIcons[0]);
                    }
                }
            } catch {}
            return "";
        }

        public static string ExtractShellIcon(string path, int size) {
            string p = NormalizePath(path);
            if (string.IsNullOrEmpty(p)) return "";
            try {
                Guid iid = new Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b");
                IShellItemImageFactory factory;
                int hr = SHCreateItemFromParsingName(p, IntPtr.Zero, ref iid, out factory);
                if (hr == 0 && factory != null) {
                    try {
                        IntPtr hBmp = IntPtr.Zero;
                        hr = factory.GetImage(new SIZE { cx = size, cy = size }, 0x04 | 0x01, out hBmp);
                        if (hr != 0 || hBmp == IntPtr.Zero) {
                            hr = factory.GetImage(new SIZE { cx = size, cy = size }, 0x01, out hBmp);
                        }
                        if (hr == 0 && hBmp != IntPtr.Zero) {
                            string url = HBitmapToPngDataUrl(hBmp);
                            if (!string.IsNullOrEmpty(url)) return url;
                        }
                    } finally {
                        Marshal.ReleaseComObject(factory);
                    }
                }
            } catch {}
            return "";
        }

        public static string ExtractAssociatedFallback(string path) {
            string p = NormalizePath(path);
            if (string.IsNullOrEmpty(p) || !File.Exists(p)) return "";
            try {
                using (var ic = Icon.ExtractAssociatedIcon(p)) {
                    if (ic == null) return "";
                    using (var bmp = ic.ToBitmap()) {
                        return BitmapToPngDataUrl(bmp);
                    }
                }
            } catch {
                return "";
            }
        }

        public static string CleanCoverThumbnail(byte[] rawBytes, int maxSize, bool isSpotify, bool isBrowser) {
            if (rawBytes == null || rawBytes.Length < 32) return "";
            try {
                using (var ms = new MemoryStream(rawBytes))
                using (var src = new Bitmap(ms)) {
                    int w = src.Width;
                    int h = src.Height;
                    if (w < 8 || h < 8) return "";

                    // Convert to 32bppArgb for fast LockBits inspection
                    using (var argb = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
                        using (var g0 = Graphics.FromImage(argb)) {
                            g0.DrawImage(src, 0, 0, w, h);
                        }

                        var fullRect = new Rectangle(0, 0, w, h);
                        var bd = argb.LockBits(fullRect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
                        byte[] px = new byte[w * h * 4];
                        try {
                            int stride = bd.Stride;
                            for (int y = 0; y < h; y++) {
                                Marshal.Copy(IntPtr.Add(bd.Scan0, y * stride), px, y * w * 4, w * 4);
                            }
                        } finally {
                            argb.UnlockBits(bd);
                        }

                        // Detect generic browser fallback icon (e.g. Chrome's 256x256 circular blue logo sent when a webpage has no mediaSession.artwork)
                        if (isBrowser && w == h && w <= 256) {
                            byte aTL = px[(1 * w + 1) * 4 + 3];
                            byte aTR = px[(1 * w + (w - 2)) * 4 + 3];
                            byte aBL = px[((h - 2) * w + 1) * 4 + 3];
                            byte aBR = px[((h - 2) * w + (w - 2)) * 4 + 3];
                            if (aTL < 20 && aTR < 20 && aBL < 20 && aBR < 20) {
                                int cIdx = ((h / 2) * w + (w / 2)) * 4;
                                byte cB = px[cIdx], cG = px[cIdx + 1], cR = px[cIdx + 2], cA = px[cIdx + 3];
                                // Chrome blue (#4285F4) or Edge teal/blue circular app icon fallback
                                bool isChromeCenter = (cA > 200 && cR >= 35 && cR <= 95 && cG >= 105 && cG <= 165 && cB >= 215);
                                if (isChromeCenter) {
                                    return "__PLACEHOLDER__";
                                }
                            }
                        }

                        int cropLeft = 0, cropTop = 0, cropRight = w - 1, cropBottom = h - 1;
                        bool cropped = false;

                        // Case 1 (Spotify Desktop only): Transparent side margins + bottom "Spotify" watermark logo
                        if (isSpotify) {
                            int probeY = h / 3;
                            byte leftAlpha = px[(probeY * w + 1) * 4 + 3];
                            byte rightAlpha = px[(probeY * w + (w - 2)) * 4 + 3];
                            if (leftAlpha < 40 && rightAlpha < 40) {
                                int l = -1, r = -1;
                                for (int x = 0; x < w; x++) {
                                    if (px[(probeY * w + x) * 4 + 3] > 200) {
                                        if (l < 0) l = x;
                                        r = x;
                                    }
                                }
                                if (l >= 0 && r - l >= w * 0.45) {
                                    int midX = (l + r) / 2;
                                    int t = -1, b = -1;
                                    for (int y = 0; y < h; y++) {
                                        byte a = px[(y * w + midX) * 4 + 3];
                                        if (a > 200) {
                                            if (t < 0) t = y;
                                            b = y;
                                        } else if (t >= 0 && (y - t) > h * 0.45) {
                                            break;
                                        }
                                    }
                                    if (t >= 0 && b - t >= h * 0.45) {
                                        cropLeft = Math.Min(r, l + 1);
                                        cropRight = Math.Max(cropLeft, r - 1);
                                        cropTop = Math.Min(b, t + 1);
                                        cropBottom = Math.Max(cropTop, b - 1);
                                        cropped = true;
                                    }
                                }
                            }
                        }

                        // Case 2 (All sources, e.g. YouTube 4:3 hqdefault.jpg 480x360): Trim solid black top & bottom letterbox bars
                        if (!cropped && h >= 120) {
                            Func<int, bool> isBlackRow = (int y) => {
                                int darkCount = 0;
                                int samples = 24;
                                for (int i = 0; i < samples; i++) {
                                    int x = (i * (w - 1)) / (samples - 1);
                                    int idx = (y * w + x) * 4;
                                    if (px[idx + 3] > 200 && px[idx] < 12 && px[idx + 1] < 12 && px[idx + 2] < 12) darkCount++;
                                }
                                return darkCount >= samples - 1;
                            };

                            int maxBar = (int)(h * 0.22);
                            int topBar = 0;
                            while (topBar < maxBar && isBlackRow(topBar)) topBar++;
                            int botBar = 0;
                            while (botBar < maxBar && isBlackRow(h - 1 - botBar)) botBar++;

                            if (topBar >= 8 && botBar >= 8 && Math.Abs(topBar - botBar) <= 12) {
                                cropTop = topBar;
                                cropBottom = h - 1 - botBar;
                                cropped = true;
                            }
                        }

                        int cw = cropRight - cropLeft + 1;
                        int ch = cropBottom - cropTop + 1;

                        // If no cropping needed and already compact, return original bytes directly (preserves PNG transparency & WebP!)
                        if (!cropped && w <= maxSize && h <= maxSize && rawBytes.Length <= 220000) {
                            return "";
                        }

                        int tw = cw;
                        int th = ch;
                        if (cw > maxSize || ch > maxSize) {
                            double sc = Math.Min((double)maxSize / cw, (double)maxSize / ch);
                            tw = Math.Max(1, (int)Math.Round(cw * sc));
                            th = Math.Max(1, (int)Math.Round(ch * sc));
                        }

                        // Preserve transparency if not Spotify-cropped and corners are transparent
                        bool hasTrans = (px[3] < 240);
                        using (var outBmp = new Bitmap(tw, th, hasTrans ? PixelFormat.Format32bppArgb : PixelFormat.Format24bppRgb)) {
                            using (var g = Graphics.FromImage(outBmp)) {
                                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                                g.SmoothingMode = SmoothingMode.HighQuality;
                                g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                                if (hasTrans) g.Clear(Color.Transparent);
                                g.DrawImage(argb, new Rectangle(0, 0, tw, th), new Rectangle(cropLeft, cropTop, cw, ch), GraphicsUnit.Pixel);
                            }
                            using (var outMs = new MemoryStream()) {
                                if (hasTrans) {
                                    outBmp.Save(outMs, ImageFormat.Png);
                                    return "data:image/png;base64," + Convert.ToBase64String(outMs.ToArray());
                                }
                                outBmp.Save(outMs, ImageFormat.Jpeg);
                                return "data:image/jpeg;base64," + Convert.ToBase64String(outMs.ToArray());
                            }
                        }
                    }
                }
            } catch {
                return "";
            }
        }

        public static string ExtractBestIcon(string itemPath, string iconPath, int iconIndex, string targetPath, int size) {
            string pItem = NormalizePath(itemPath);
            string pIcon = NormalizePath(iconPath);
            string pTarget = NormalizePath(targetPath);

            // 1. Explicit IconLocation from .lnk / .url (handles .ico, .dll,-27, .exe,0, .png cleanly without shortcut arrow)
            if (!string.IsNullOrEmpty(pIcon) && File.Exists(pIcon)) {
                string res = ExtractByResource(pIcon, iconIndex, size);
                if (!string.IsNullOrEmpty(res)) return res;
            }

            // 2. Direct .ico file on disk
            if (!string.IsNullOrEmpty(pItem) && pItem.EndsWith(".ico", StringComparison.OrdinalIgnoreCase) && File.Exists(pItem)) {
                string res = ExtractByResource(pItem, 0, size);
                if (!string.IsNullOrEmpty(res)) return res;
            }

            // 3. Shortcut TargetPath (.exe / .dll / .ico) — crisp 96px icon without shortcut arrow
            if (!string.IsNullOrEmpty(pTarget) && File.Exists(pTarget)) {
                string ext = Path.GetExtension(pTarget).ToLowerInvariant();
                if (ext == ".exe" || ext == ".ico" || ext == ".dll" || ext == ".scr") {
                    string res = ExtractByResource(pTarget, 0, size);
                    if (!string.IsNullOrEmpty(res)) return res;
                }
            }

            // 4. Windows Shell IShellItemImageFactory on the item itself (UWP/Store apps, PIDL Control Panel/Run/This PC, MSI shortcuts, .url, folders, files)
            if (!string.IsNullOrEmpty(pItem)) {
                string res = ExtractShellIcon(pItem, size);
                if (!string.IsNullOrEmpty(res)) return res;
            }

            // 5. Shell icon on targetPath if itemPath failed
            if (!string.IsNullOrEmpty(pTarget) && (File.Exists(pTarget) || Directory.Exists(pTarget))) {
                string res = ExtractShellIcon(pTarget, size);
                if (!string.IsNullOrEmpty(res)) return res;
            }

            // 6. Final fallback: ExtractAssociatedIcon
            string fb = ExtractAssociatedFallback(pItem);
            if (!string.IsNullOrEmpty(fb)) return fb;
            return ExtractAssociatedFallback(pTarget);
        }
    }
}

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

    public class AudioSnapshot {
        public int Volume;
        public bool Muted;
        public string DeviceName;
    }

    public class AudioController {
        private static string _cachedDeviceName = "Default Audio Output";

        [DllImport("ole32.dll")]
        static extern int PropVariantClear(ref PropVariant pvar);

        private static void SafeRelease(object comObj) {
            if (comObj != null && Marshal.IsComObject(comObj)) {
                try { Marshal.ReleaseComObject(comObj); } catch {}
            }
        }

        public static AudioSnapshot ReadSnapshot(bool refreshDeviceName) {
            var snap = new AudioSnapshot { Volume = 50, Muted = false, DeviceName = _cachedDeviceName };
            object enumObj = null;
            IMMDevice dev = null;
            object volObj = null;
            object storeObj = null;
            try {
                enumObj = new MMDeviceEnumeratorComObject();
                var enumerator = (IMMDeviceEnumerator)enumObj;
                enumerator.GetDefaultAudioEndpoint(0, 1, out dev);
                if (dev == null) return snap;

                Guid iid = typeof(IAudioEndpointVolume).GUID;
                dev.Activate(ref iid, 23, IntPtr.Zero, out volObj);
                var vol = volObj as IAudioEndpointVolume;
                if (vol != null) {
                    float level;
                    vol.GetMasterVolumeLevelScalar(out level);
                    snap.Volume = (int)Math.Round(level * 100.0);
                    bool muted;
                    vol.GetMute(out muted);
                    snap.Muted = muted;
                }

                if (refreshDeviceName) {
                    dev.OpenPropertyStore(0, out storeObj);
                    var store = storeObj as IPropertyStore;
                    if (store != null) {
                        var key = new PropertyKey { fmtid = new Guid("A45C254E-DF1C-4EFD-8020-67D146A850E0"), pid = 14 };
                        PropVariant pv;
                        store.GetValue(ref key, out pv);
                        try {
                            if (pv.vt == 31 && pv.ptr != IntPtr.Zero) {
                                _cachedDeviceName = Marshal.PtrToStringUni(pv.ptr) ?? "Default Audio Output";
                                snap.DeviceName = _cachedDeviceName;
                            }
                        } finally {
                            PropVariantClear(ref pv);
                        }
                    }
                }
            } catch {} finally {
                SafeRelease(storeObj);
                SafeRelease(volObj);
                SafeRelease(dev);
                SafeRelease(enumObj);
            }
            return snap;
        }

        public static int GetVolume() { return ReadSnapshot(false).Volume; }
        public static bool GetMute() { return ReadSnapshot(false).Muted; }

        public static void SetVolume(int percent) {
            object enumObj = null;
            IMMDevice dev = null;
            object volObj = null;
            try {
                enumObj = new MMDeviceEnumeratorComObject();
                ((IMMDeviceEnumerator)enumObj).GetDefaultAudioEndpoint(0, 1, out dev);
                if (dev == null) return;
                Guid iid = typeof(IAudioEndpointVolume).GUID;
                dev.Activate(ref iid, 23, IntPtr.Zero, out volObj);
                var vol = volObj as IAudioEndpointVolume;
                if (vol == null) return;
                float clamped = Math.Max(0f, Math.Min(1f, percent / 100f));
                Guid ctx = Guid.Empty;
                vol.SetMasterVolumeLevelScalar(clamped, ref ctx);
                if (percent > 0) vol.SetMute(false, ref ctx);
            } catch {} finally {
                SafeRelease(volObj);
                SafeRelease(dev);
                SafeRelease(enumObj);
            }
        }

        public static bool ToggleMute() {
            object enumObj = null;
            IMMDevice dev = null;
            object volObj = null;
            try {
                enumObj = new MMDeviceEnumeratorComObject();
                ((IMMDeviceEnumerator)enumObj).GetDefaultAudioEndpoint(0, 1, out dev);
                if (dev == null) return false;
                Guid iid = typeof(IAudioEndpointVolume).GUID;
                dev.Activate(ref iid, 23, IntPtr.Zero, out volObj);
                var vol = volObj as IAudioEndpointVolume;
                if (vol == null) return false;
                bool muted;
                vol.GetMute(out muted);
                Guid ctx = Guid.Empty;
                vol.SetMute(!muted, ref ctx);
                return !muted;
            } catch { return false; } finally {
                SafeRelease(volObj);
                SafeRelease(dev);
                SafeRelease(enumObj);
            }
        }
    }

    public static class MediaKeyFallback {
        [DllImport("user32.dll")]
        static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

        public static void Press(byte vk) {
            try {
                keybd_event(vk, 0, 0, UIntPtr.Zero);
                keybd_event(vk, 0, 2, UIntPtr.Zero);
            } catch {}
        }
    }
}

namespace WinPerfBridge {
    [StructLayout(LayoutKind.Explicit)]
    struct PDH_FMT_COUNTERVALUE {
        [FieldOffset(0)] public uint CStatus;
        [FieldOffset(8)] public double doubleValue;
    }

    public class CpuMonitor {
        [DllImport("pdh.dll", CharSet = CharSet.Unicode)]
        static extern uint PdhOpenQuery(string szDataSource, IntPtr dwUserData, out IntPtr phQuery);
        [DllImport("pdh.dll", CharSet = CharSet.Unicode)]
        static extern uint PdhAddEnglishCounterW(IntPtr hQuery, string szFullCounterPath, IntPtr dwUserData, out IntPtr phCounter);
        [DllImport("pdh.dll")]
        static extern uint PdhCollectQueryData(IntPtr hQuery);
        [DllImport("pdh.dll")]
        static extern uint PdhGetFormattedCounterValue(IntPtr hCounter, uint dwFormat, out uint lpdwType, out PDH_FMT_COUNTERVALUE pValue);

        const uint PDH_FMT_DOUBLE = 0x00000200;
        const uint PDH_FMT_NOCAP100 = 0x00008000;

        private IntPtr _query = IntPtr.Zero;
        private IntPtr _utilCounter = IntPtr.Zero;
        private IntPtr _perfCounter = IntPtr.Zero;
        private double _baseMhz = 0;
        private bool _ready = false;

        public CpuMonitor() {
            try {
                object mhz = Registry.GetValue(@"HKEY_LOCAL_MACHINE\HARDWARE\DESCRIPTION\System\CentralProcessor\0", "~MHz", 0);
                if (mhz != null) _baseMhz = Convert.ToDouble(mhz);
            } catch {}

            try {
                if (PdhOpenQuery(null, IntPtr.Zero, out _query) == 0 && _query != IntPtr.Zero) {
                    uint r1 = PdhAddEnglishCounterW(_query, @"\Processor Information(_Total)\% Processor Utility", IntPtr.Zero, out _utilCounter);
                    if (r1 != 0) {
                        PdhAddEnglishCounterW(_query, @"\Processor(_Total)\% Processor Time", IntPtr.Zero, out _utilCounter);
                    }
                    PdhAddEnglishCounterW(_query, @"\Processor Information(_Total)\% Processor Performance", IntPtr.Zero, out _perfCounter);
                    PdhCollectQueryData(_query);
                    _ready = (_utilCounter != IntPtr.Zero);
                }
            } catch {}
        }

        public double[] Sample() {
            if (!_ready || _query == IntPtr.Zero) return new double[] { -1, -1 };
            try {
                PdhCollectQueryData(_query);
                double cpuPct = -1;
                double ghz = -1;
                uint t;
                PDH_FMT_COUNTERVALUE v;
                if (_utilCounter != IntPtr.Zero && PdhGetFormattedCounterValue(_utilCounter, PDH_FMT_DOUBLE, out t, out v) == 0 && v.CStatus <= 1) {
                    cpuPct = Math.Max(0.0, Math.Min(100.0, v.doubleValue));
                }
                if (_perfCounter != IntPtr.Zero && _baseMhz > 0 && PdhGetFormattedCounterValue(_perfCounter, PDH_FMT_DOUBLE | PDH_FMT_NOCAP100, out t, out v) == 0 && v.CStatus <= 1) {
                    ghz = (_baseMhz * (v.doubleValue / 100.0)) / 1000.0;
                } else if (_baseMhz > 0) {
                    ghz = _baseMhz / 1000.0;
                }
                return new double[] { cpuPct, ghz };
            } catch {
                return new double[] { -1, -1 };
            }
        }
    }

    public static class RuntimeHelper {
        [DllImport("kernel32.dll")]
        static extern bool SetProcessWorkingSetSize(IntPtr proc, IntPtr min, IntPtr max);

        public static void TrimMemory() {
            try {
                GC.Collect(1, GCCollectionMode.Optimized, false);
                SetProcessWorkingSetSize(Process.GetCurrentProcess().Handle, (IntPtr)(-1), (IntPtr)(-1));
            } catch {}
        }

        public static void WatchParent(int parentPid) {
            if (parentPid <= 0) return;
            var th = new Thread(() => {
                try {
                    var p = Process.GetProcessById(parentPid);
                    p.WaitForExit();
                } catch {}
                Environment.Exit(0);
            });
            th.IsBackground = true;
            th.Start();
        }
    }
}
"@

# Load cached DLL instantly (~30ms) or compile once and cache to disk
$script:dllLoaded = $false
if (Test-Path -LiteralPath $script:bridgeDll) {
    try {
        Add-Type -Path $script:bridgeDll
        $script:dllLoaded = $true
    } catch {
        $script:dllLoaded = $false
    }
}
if (-not $script:dllLoaded) {
    try {
        New-Item -ItemType Directory -Force -Path $script:cacheDir | Out-Null
        $tmpDll = "$script:bridgeDll.$PID.tmp.dll"
        Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition $script:bridgeCSharp -OutputAssembly $tmpDll
        Move-Item -LiteralPath $tmpDll -Destination $script:bridgeDll -Force -ErrorAction SilentlyContinue
        if (Test-Path -LiteralPath $script:bridgeDll) {
            Add-Type -Path $script:bridgeDll
            $script:dllLoaded = $true
        }
    } catch {
        # Fallback to in-memory compile if disk cache dir is unwritable
        Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition $script:bridgeCSharp
        $script:dllLoaded = $true
    }
}
$script:bridgeCSharp = $null

if ($ParentPid -gt 0) {
    try { [WinPerfBridge.RuntimeHelper]::WatchParent($ParentPid) } catch {}
}

# Try loading WinRT SMTC types for real Windows media control (Spotify, Chrome, Edge, VLC...)
$script:smtcAvailable = $false
$script:smtcManager = $null
$script:asStreamForReadMethod = $null
try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    })[0]
    $script:asStreamForReadMethod = [System.IO.WindowsRuntimeStreamExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsStreamForRead' -and $_.GetParameters().Count -eq 1
    } | Select-Object -First 1
    function Await-WinRT($WinRtTask, $ResultType) {
        $netTask = $asTaskGeneric.MakeGenericMethod($ResultType).Invoke($null, @($WinRtTask))
        $netTask.Wait(1500) | Out-Null
        if ($netTask.IsCompleted) { return $netTask.Result }
        return $null
    }
    [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime] | Out-Null
    [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
    [Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
    $script:smtcManager = Await-WinRT ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
    if ($null -ne $script:smtcManager) { $script:smtcAvailable = $true }
} catch {
    $script:smtcAvailable = $false
}

$script:cpuMon = $null
try {
    $script:cpuMon = New-Object WinPerfBridge.CpuMonitor
} catch {
    $script:cpuMon = $null
}

$script:pollCounter = 0

# Accurate per-interface Network byte counters (IPv4 + IPv6, excludes virtual/Hyper-V/WSL/VPN duplicate counting)
$script:virtualNicPattern = '(?i)(hyper-v|vethernet|virtualbox|vmware|wsl|loopback|pseudo|teredo|isatap|npcap|wan miniport|bluetooth|kernel debug|qos|filter|tap-windows|wintun|wireguard|openvpn|zerotier|tailscale|radmin|hamachi|nordlynx|cloudflarewarp|pritunl)'

function Get-ActiveNetworkInterfaces {
    $allUp = @([System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | Where-Object {
        $_.OperationalStatus -eq 'Up' -and
        $_.NetworkInterfaceType -ne 'Loopback' -and
        $_.NetworkInterfaceType -ne 'Tunnel'
    })
    $physical = @($allUp | Where-Object {
        ($_.Name -notmatch $script:virtualNicPattern) -and
        ($_.Description -notmatch $script:virtualNicPattern)
    })
    if ($physical.Count -gt 0) { return $physical }

    # Fallback for pure VM environments where only a virtual NIC carries traffic
    $withGw = @($allUp | Where-Object {
        try { $_.GetIPProperties().GatewayAddresses.Count -gt 0 } catch { $false }
    })
    if ($withGw.Count -gt 0) { return $withGw }
    return $allUp
}

function Get-NetSnapshot {
    $map = @{}
    foreach ($ni in (Get-ActiveNetworkInterfaces)) {
        try {
            $stats = $ni.GetIPStatistics()
            $map[$ni.Id] = @{
                rx = [long]$stats.BytesReceived
                tx = [long]$stats.BytesSent
            }
        } catch {}
    }
    return @{ map = $map; t = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
}

$script:prevNet = Get-NetSnapshot
$script:lastMediaKey = ""
$script:cachedCover = ""
$script:thumbRefreshLeft = 0
$script:activeMediaSession = $null

function Get-BatteryInfo {
    $ps = [System.Windows.Forms.SystemInformation]::PowerStatus
    if ($ps.BatteryChargeStatus -eq 'NoSystemBattery' -or $ps.BatteryLifePercent -gt 1.0 -or $ps.BatteryLifePercent -lt 0) {
        return @{ percent = $null; charging = $false }
    }
    $charging = ($ps.PowerLineStatus -eq 'Online')
    return @{ percent = [int][Math]::Round($ps.BatteryLifePercent * 100); charging = $charging }
}

function Get-ImageMimeType($bytes, $fallbackType) {
    if ($null -ne $bytes -and $bytes.Length -ge 12) {
        if ($bytes[0] -eq 0x89 -and $bytes[1] -eq 0x50 -and $bytes[2] -eq 0x4E -and $bytes[3] -eq 0x47) {
            return "image/png"
        }
        if ($bytes[0] -eq 0xFF -and $bytes[1] -eq 0xD8 -and $bytes[2] -eq 0xFF) {
            return "image/jpeg"
        }
        if ($bytes[0] -eq 0x52 -and $bytes[1] -eq 0x49 -and $bytes[2] -eq 0x46 -and $bytes[3] -eq 0x46 -and
            $bytes[8] -eq 0x57 -and $bytes[9] -eq 0x45 -and $bytes[10] -eq 0x42 -and $bytes[11] -eq 0x50) {
            return "image/webp"
        }
        if ($bytes[0] -eq 0x47 -and $bytes[1] -eq 0x49 -and $bytes[2] -eq 0x46 -and $bytes[3] -eq 0x38) {
            return "image/gif"
        }
        if ($bytes[0] -eq 0x42 -and $bytes[1] -eq 0x4D) {
            return "image/bmp"
        }
    }
    if (-not [string]::IsNullOrWhiteSpace($fallbackType) -and $fallbackType.StartsWith("image/")) {
        return $fallbackType
    }
    return "image/jpeg"
}

function Read-ThumbnailDataUrl($thumbRef, $sourceApp) {
    if ($null -eq $thumbRef -or $null -eq $script:asStreamForReadMethod) { return "" }
    $stream = $null
    $netStream = $null
    $ms = $null
    try {
        $stream = Await-WinRT ($thumbRef.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
        if ($null -eq $stream) { return "" }

        # Note: $stream is a WinRT __ComObject in PS 5.1; invoke AsStreamForRead via reflection directly on $stream
        $netStream = $script:asStreamForReadMethod.Invoke($null, @($stream))
        if ($null -eq $netStream) { return "" }
        $ms = New-Object System.IO.MemoryStream
        $netStream.CopyTo($ms)
        $bytes = $ms.ToArray()
        if ($bytes.Length -lt 32 -or $bytes.Length -gt 6291456) { return "" }

        $srcLower = if ($sourceApp) { $sourceApp.ToLowerInvariant() } else { "" }
        $isSpotify = $srcLower.Contains("spotify")
        $isBrowser = ($srcLower.Contains("chrome") -or $srcLower.Contains("edge") -or $srcLower.Contains("brave") -or $srcLower.Contains("firefox") -or $srcLower.Contains("opera") -or $srcLower.Contains("coccoc"))

        # Detect Chrome generic placeholder icon, crop Spotify watermark, trim YouTube 4:3 black bars, resize cleanly to <=256px
        $cleaned = [WinIconBridge.IconExtractor]::CleanCoverThumbnail($bytes, 256, $isSpotify, $isBrowser)
        if ($cleaned -eq "__PLACEHOLDER__") {
            return ""
        }
        if (-not [string]::IsNullOrEmpty($cleaned)) {
            return $cleaned
        }

        $mime = Get-ImageMimeType $bytes ""
        $b64 = [Convert]::ToBase64String($bytes)
        return "data:$mime;base64,$b64"
    } catch {
        return ""
    } finally {
        if ($null -ne $ms) { try { $ms.Dispose() } catch {} }
        if ($null -ne $netStream) { try { $netStream.Dispose() } catch {} }
        if ($null -ne $stream) { try { [System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($stream) | Out-Null } catch {} }
    }
}

function Get-BestMediaSession {
    if (-not $script:smtcAvailable -or $null -eq $script:smtcManager) { return $null }
    try {
        $cur = $script:smtcManager.GetCurrentSession()
        $all = @()
        try { $all = @($script:smtcManager.GetSessions()) } catch {}

        # Build ordered candidate list starting with CurrentSession (preserve multiple browser tabs/sessions!)
        $candidates = @()
        if ($null -ne $cur) { $candidates += $cur }
        foreach ($s in $all) {
            if ($null -eq $s) { continue }
            $already = $false
            foreach ($c in $candidates) {
                if ([object]::ReferenceEquals($c, $s)) {
                    $already = $true; break
                }
            }
            if (-not $already) { $candidates += $s }
        }
        if ($candidates.Count -eq 0) { return $null }

        $bestPlaying = $null
        $bestFallback = $null
        foreach ($s in $candidates) {
            try {
                $pb = $s.GetPlaybackInfo()
                $pr = Await-WinRT ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
                $t = if ($pr -and $pr.Title) { $pr.Title.Trim() } else { "" }
                if ([string]::IsNullOrWhiteSpace($t)) { continue }
                $isPlaying = ($pb -and ([int]$pb.PlaybackStatus -eq 4))
                if ($isPlaying) {
                    $bestPlaying = @{ session = $s; props = $pr; pb = $pb }
                    break
                }
                if ($null -eq $bestFallback) {
                    $bestFallback = @{ session = $s; props = $pr; pb = $pb }
                }
            } catch {}
        }
        if ($null -ne $bestPlaying) { return $bestPlaying }
        return $bestFallback
    } catch {
        return $null
    }
}

function Clean-ArtistName($raw) {
    if ([string]::IsNullOrWhiteSpace($raw)) { return "" }
    $s = $raw.Trim()
    # Strip YouTube Music auto-generated " - Topic" suffix
    $s = $s -replace '\s*-\s*Topic$', ''
    return $s.Trim()
}

function Get-MediaInfo {
    if (-not $script:smtcAvailable -or $null -eq $script:smtcManager) {
        $script:activeMediaSession = $null
        return @{ hasMedia = $false }
    }
    try {
        $picked = Get-BestMediaSession
        if ($null -eq $picked) {
            $script:activeMediaSession = $null
            return @{ hasMedia = $false }
        }

        $session = $picked.session
        $props   = $picked.props
        $pb      = $picked.pb
        $script:activeMediaSession = $session

        $title = if ($props -and $props.Title) { $props.Title.Trim() } else { "" }
        if ([string]::IsNullOrWhiteSpace($title)) { return @{ hasMedia = $false } }

        # Resolve artist/author across all SMTC metadata fields (YouTube, Spotify, Edge, Chrome, VLC, Podcasts...)
        $artist = Clean-ArtistName $props.Artist
        if ([string]::IsNullOrWhiteSpace($artist)) { $artist = Clean-ArtistName $props.AlbumArtist }
        if ([string]::IsNullOrWhiteSpace($artist)) { $artist = Clean-ArtistName $props.Subtitle }
        $album = if ($props.AlbumTitle) { $props.AlbumTitle.Trim() } else { "" }
        if ([string]::IsNullOrWhiteSpace($artist) -and -not [string]::IsNullOrWhiteSpace($album) -and $album -ne $title) {
            $artist = $album
        }

        $source = if ($session.SourceAppUserModelId) { $session.SourceAppUserModelId } else { "Windows Media" }
        $isPlaying = ($pb -and ([int]$pb.PlaybackStatus -eq 4)) # 4 = Playing

        $tl = $session.GetTimelineProperties()
        $durSec = 0.0
        $posSec = 0.0
        if ($tl) {
            $startSec = $tl.StartTime.TotalSeconds
            $endSec   = $tl.EndTime.TotalSeconds
            if ($endSec -le $startSec -and $tl.MaxSeekTime.TotalSeconds -gt $tl.MinSeekTime.TotalSeconds) {
                $startSec = $tl.MinSeekTime.TotalSeconds
                $endSec   = $tl.MaxSeekTime.TotalSeconds
            }
            $durSec = [Math]::Round([Math]::Max(0.0, ($endSec - $startSec)), 2)
            $rawPos = [Math]::Max(0.0, ($tl.Position.TotalSeconds - $startSec))
            if ($isPlaying -and $tl.LastUpdatedTime.Year -gt 2000) {
                $delta = ([DateTimeOffset]::UtcNow - $tl.LastUpdatedTime).TotalSeconds
                if ($delta -gt 0 -and $delta -lt 3600) {
                    $rawPos += $delta
                }
            }
            if ($durSec -gt 0) {
                $posSec = [Math]::Round([Math]::Min($durSec, $rawPos), 2)
            } else {
                $posSec = [Math]::Round($rawPos, 2)
            }
        }

        # Cache thumbnail per track, and refresh up to 6 times on track change so late-arriving YouTube/Chrome/Spotify art always updates
        $mediaKey = "$source|$title|$artist"
        if ($mediaKey -ne $script:lastMediaKey) {
            $script:lastMediaKey = $mediaKey
            $script:cachedCover = ""
            $script:thumbRefreshLeft = 6
        }
        if ($null -ne $props.Thumbnail -and ([string]::IsNullOrEmpty($script:cachedCover) -or $script:thumbRefreshLeft -gt 0)) {
            $freshCover = Read-ThumbnailDataUrl $props.Thumbnail $source
            if (-not [string]::IsNullOrEmpty($freshCover)) {
                $script:cachedCover = $freshCover
            }
            if ($script:thumbRefreshLeft -gt 0) { $script:thumbRefreshLeft-- }
        }

        $ctrls = if ($pb) { $pb.Controls } else { $null }
        $canPlayPause = if ($ctrls) { [bool]($ctrls.IsPlayEnabled -or $ctrls.IsPauseEnabled -or $ctrls.IsPlayPauseToggleEnabled) } else { $true }
        $canNext      = if ($ctrls) { [bool]$ctrls.IsNextEnabled } else { $true }
        $canPrev      = if ($ctrls) { [bool]$ctrls.IsPreviousEnabled } else { $true }
        $canSeek      = if ($ctrls) { [bool]$ctrls.IsPlaybackPositionEnabled } else { ($durSec -gt 0) }

        return @{
            hasMedia     = $true
            title        = $title
            artist       = $artist
            album        = $album
            source       = $source
            isPlaying    = $isPlaying
            durationSec  = $durSec
            positionSec  = $posSec
            sampledAtMs  = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
            coverUrl     = $script:cachedCover
            canPlayPause = $canPlayPause
            canNext      = $canNext
            canPrev      = $canPrev
            canSeek      = $canSeek
        }
    } catch {
        return @{ hasMedia = $false }
    }
}

function Invoke-MediaCommand($action, $value) {
    if (-not $script:smtcAvailable -or $null -eq $script:smtcManager) { return @{ ok = $false; reason = 'no-smtc' } }
    try {
        # Always pick the live session so reloaded browser tabs never hit a stale COM object
        $picked = Get-BestMediaSession
        $session = if ($null -ne $picked) { $picked.session } elseif ($null -ne $script:activeMediaSession) { $script:activeMediaSession } else { $script:smtcManager.GetCurrentSession() }
        if ($null -eq $session) { return @{ ok = $false; reason = 'no-session' } }

        $pb = $session.GetPlaybackInfo()
        $ctrls = if ($pb) { $pb.Controls } else { $null }
        $isPlaying = ($pb -and ([int]$pb.PlaybackStatus -eq 4))
        $ok = $false
        $reason = ''

        if ($action -eq 'toggle') {
            # Chrome/Edge respond most reliably to explicit TryPauseAsync / TryPlayAsync, with TryTogglePlayPauseAsync fallback
            if ($isPlaying) {
                if ($ctrls -and $ctrls.IsPauseEnabled) {
                    $r = Await-WinRT ($session.TryPauseAsync()) ([bool])
                    $ok = [bool]$r
                }
                if (-not $ok) {
                    $r = Await-WinRT ($session.TryTogglePlayPauseAsync()) ([bool])
                    $ok = [bool]$r
                }
            } else {
                if ($ctrls -and $ctrls.IsPlayEnabled) {
                    $r = Await-WinRT ($session.TryPlayAsync()) ([bool])
                    $ok = [bool]$r
                }
                if (-not $ok) {
                    $r = Await-WinRT ($session.TryTogglePlayPauseAsync()) ([bool])
                    $ok = [bool]$r
                }
            }
            if (-not $ok) {
                [WinAudioBridge.MediaKeyFallback]::Press(0xB3) # VK_MEDIA_PLAY_PAUSE
                $ok = $true
            }
        } elseif ($action -eq 'next') {
            if ($ctrls -and (-not $ctrls.IsNextEnabled)) {
                $ok = $false
                $reason = 'unsupported'
            } else {
                $r = Await-WinRT ($session.TrySkipNextAsync()) ([bool])
                $ok = [bool]$r
                if (-not $ok) {
                    [WinAudioBridge.MediaKeyFallback]::Press(0xB0) # VK_MEDIA_NEXT_TRACK
                    $ok = $true
                }
            }
        } elseif ($action -eq 'prev') {
            if ($ctrls -and (-not $ctrls.IsPreviousEnabled)) {
                $ok = $false
                $reason = 'unsupported'
            } else {
                $r = Await-WinRT ($session.TrySkipPreviousAsync()) ([bool])
                $ok = [bool]$r
                if (-not $ok) {
                    [WinAudioBridge.MediaKeyFallback]::Press(0xB1) # VK_MEDIA_PREV_TRACK
                    $ok = $true
                }
            }
        } elseif ($action -eq 'seek') {
            if ($ctrls -and (-not $ctrls.IsPlaybackPositionEnabled)) {
                $ok = $false
                $reason = 'unsupported'
            } else {
                $tl = $session.GetTimelineProperties()
                $baseSec = if ($tl) { $tl.StartTime.TotalSeconds } else { 0 }
                $ticks = [long](($baseSec + [double]$value) * 10000000)
                $r = Await-WinRT ($session.TryChangePlaybackPositionAsync($ticks)) ([bool])
                $ok = [bool]$r
            }
        }

        if ($ok) { Start-Sleep -Milliseconds 120 }
        return @{ ok = $ok; reason = $reason; media = (Get-MediaInfo) }
    } catch {
        return @{ ok = $false; reason = 'error' }
    }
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
            $curNet = Get-NetSnapshot
            $dt = [Math]::Max(0.2, ($curNet.t - $script:prevNet.t) / 1000.0)
            $rxDelta = [long]0
            $txDelta = [long]0
            foreach ($idKey in $curNet.map.Keys) {
                if ($script:prevNet.map.ContainsKey($idKey)) {
                    $prevEntry = $script:prevNet.map[$idKey]
                    $curEntry  = $curNet.map[$idKey]
                    $drx = $curEntry.rx - $prevEntry.rx
                    $dtx = $curEntry.tx - $prevEntry.tx
                    if ($drx -gt 0) { $rxDelta += $drx }
                    if ($dtx -gt 0) { $txDelta += $dtx }
                }
            }
            $downKbps = [int][Math]::Max(0, [Math]::Round($rxDelta / 1024.0 / $dt))
            $upKbps   = [int][Math]::Max(0, [Math]::Round($txDelta / 1024.0 / $dt))
            $script:prevNet = $curNet

            $cpuPct = $null
            $cpuGhz = $null
            if ($null -ne $script:cpuMon) {
                $cpuSample = $script:cpuMon.Sample()
                if ($cpuSample[0] -ge 0) { $cpuPct = [int][Math]::Round($cpuSample[0]) }
                if ($cpuSample[1] -gt 0) { $cpuGhz = [Math]::Round($cpuSample[1], 2) }
            }

            $script:pollCounter++
            $audioSnap = [WinAudioBridge.AudioController]::ReadSnapshot(($script:pollCounter -eq 1) -or (($script:pollCounter % 15) -eq 0))
            $bat = Get-BatteryInfo
            $res = @{
                cpuPercent      = $cpuPct
                cpuSpeedGhz     = $cpuGhz
                volume          = $audioSnap.Volume
                muted           = $audioSnap.Muted
                audioDevice     = $audioSnap.DeviceName
                netDownKbps     = $downKbps
                netUpKbps       = $upKbps
                batteryPercent  = $bat.percent
                batteryCharging = $bat.charging
                media           = (Get-MediaInfo)
            }
            if (($script:pollCounter % 60) -eq 0) {
                [WinPerfBridge.RuntimeHelper]::TrimMemory()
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
            $res = Invoke-MediaCommand $req.action $req.value
        } elseif ($cmd -eq 'icon') {
            $dataUrl = ""
            try {
                $targetPath = if ($req.targetPath) { [string]$req.targetPath } else { "" }
                $iconPath = if ($req.iconPath) { [string]$req.iconPath } else { "" }
                $iconIndex = if ($null -ne $req.iconIndex) { [int]$req.iconIndex } else { 0 }
                $dataUrl = [WinIconBridge.IconExtractor]::ExtractBestIcon([string]$req.path, $iconPath, $iconIndex, $targetPath, 96)
            } catch {}
            $res = @{ dataUrl = $dataUrl }
        } elseif ($cmd -eq 'iconsBatch') {
            $map = @{}
            try {
                foreach ($it in $req.items) {
                    $p = [string]$it.path
                    if ([string]::IsNullOrWhiteSpace($p)) { continue }
                    $ip = if ($it.iconPath) { [string]$it.iconPath } else { "" }
                    $ii = if ($null -ne $it.iconIndex) { [int]$it.iconIndex } else { 0 }
                    $tp = if ($it.targetPath) { [string]$it.targetPath } else { "" }
                    $url = [WinIconBridge.IconExtractor]::ExtractBestIcon($p, $ip, $ii, $tp, 96)
                    if (-not [string]::IsNullOrEmpty($url)) {
                        $map[$p] = $url
                    }
                }
            } catch {}
            [WinPerfBridge.RuntimeHelper]::TrimMemory()
            $res = @{ icons = $map }
        }

        $out = @{ id = $id; result = $res } | ConvertTo-Json -Compress -Depth 5
        Write-Output $out
    } catch {
        $errOut = @{ id = $req.id; error = $_.Exception.Message } | ConvertTo-Json -Compress
        Write-Output $errOut
    }
}
