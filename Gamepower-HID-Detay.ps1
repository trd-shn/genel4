# Gamepower Warlord HID capability inspector, Windows PowerShell 5.1.
# Reads Windows' cached Raw Input device data for VID 0600 / PID AA16 only.
# Does not open the device for writing, send commands, change settings, or save data.
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$code = @'
using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

public class GamepowerHidCaps : Form {
    const uint RIDI_PREPARSEDDATA = 0x20000005;
    const uint RIDI_DEVICENAME = 0x20000007;
    const uint RIM_TYPEHID = 2;
    const uint HIDP_STATUS_SUCCESS = 0x00110000;
    [StructLayout(LayoutKind.Sequential)]
    struct RAWINPUTDEVICELIST { public IntPtr device; public uint type; }
    [StructLayout(LayoutKind.Sequential)]
    struct HIDP_CAPS {
        public ushort Usage, UsagePage, InputReportByteLength, OutputReportByteLength, FeatureReportByteLength;
        [MarshalAs(UnmanagedType.ByValArray, SizeConst=17)] public ushort[] Reserved;
        public ushort NumberLinkCollectionNodes, NumberInputButtonCaps, NumberInputValueCaps, NumberInputDataIndices;
        public ushort NumberOutputButtonCaps, NumberOutputValueCaps, NumberOutputDataIndices;
        public ushort NumberFeatureButtonCaps, NumberFeatureValueCaps, NumberFeatureDataIndices;
    }
    [DllImport("user32.dll", SetLastError=true)]
    static extern uint GetRawInputDeviceList(IntPtr list, ref uint count, uint size);
    [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    static extern uint GetRawInputDeviceInfo(IntPtr device, uint command, IntPtr data, ref uint size);
    [DllImport("hid.dll")]
    static extern int HidP_GetCaps(IntPtr preparsedData, out HIDP_CAPS caps);
    [DllImport("hid.dll")]
    static extern int HidP_GetButtonCaps(int reportType, IntPtr buttonCaps, ref ushort count, IntPtr preparsedData);
    [DllImport("hid.dll")]
    static extern int HidP_GetValueCaps(int reportType, IntPtr valueCaps, ref ushort count, IntPtr preparsedData);

    TextBox output = new TextBox();
    public GamepowerHidCaps() {
        Text = "Gamepower kontrol özellikleri - Detaylı sürüm";
        ClientSize = new Size(600, 390);
        MinimumSize = new Size(600, 390);
        StartPosition = FormStartPosition.CenterScreen;
        Font = new Font("Segoe UI", 10);
        var intro = new Label { Text = "Kulaklığı bilgisayara takın ve Tara'ya basın. Sonucu kopyalayıp gönderin. Bu araç cihaza komut göndermez.", Location = new Point(16, 14), Size = new Size(565, 56) };
        output.Location = new Point(16, 75); output.Size = new Size(565, 240);
        output.Multiline = true; output.ReadOnly = true; output.ScrollBars = ScrollBars.Vertical;
        output.Text = "Başlamak için Tara düğmesine basın.";
        var scan = new Button { Text = "Tara", Location = new Point(16, 330), Size = new Size(110, 35) };
        var copy = new Button { Text = "Sonucu kopyala", Location = new Point(140, 330), Size = new Size(160, 35) };
        scan.Click += delegate { try { output.Text = Scan(); } catch { output.Text = "Tarama tamamlanamadı. Kulaklığın bağlı olduğunu kontrol edin."; } };
        copy.Click += delegate { try { Clipboard.SetText(output.Text); } catch { MessageBox.Show("Kopyalanamadı; ekran görüntüsü gönderebilirsiniz."); } };
        Controls.Add(intro); Controls.Add(output); Controls.Add(scan); Controls.Add(copy);
    }
    static string DeviceName(IntPtr device) {
        uint count = 0;
        if (GetRawInputDeviceInfo(device, RIDI_DEVICENAME, IntPtr.Zero, ref count) == 0xFFFFFFFF || count == 0 || count > 4096) return "";
        IntPtr buffer = Marshal.AllocHGlobal(checked(((int)count + 1) * 2));
        try {
            if (GetRawInputDeviceInfo(device, RIDI_DEVICENAME, buffer, ref count) == 0xFFFFFFFF) return "";
            return Marshal.PtrToStringUni(buffer) ?? "";
        } finally { Marshal.FreeHGlobal(buffer); }
    }
    // Parse the public Windows HID capability structures, not report contents.
    // HIDP_BUTTON_CAPS and HIDP_VALUE_CAPS are both 72 bytes; Usage is at offset 56.
    static void AppendOutputCaps(StringBuilder result, IntPtr data, ushort number, bool buttons) {
        string title = buttons ? "Çıkış düğme" : "Çıkış değer";
        if (number == 0) { result.AppendLine(title + " tanımı: yok"); return; }
        if (number > 128) { result.AppendLine(title + " tanımı: çok fazla; okunmadı"); return; }
        const int capSize = 72;
        IntPtr buffer = Marshal.AllocHGlobal(number * capSize);
        try {
            ushort count = number;
            int status = buttons ? HidP_GetButtonCaps(1, buffer, ref count, data) : HidP_GetValueCaps(1, buffer, ref count, data);
            if ((uint)status != HIDP_STATUS_SUCCESS || count > number) { result.AppendLine(title + " tanımı okunamadı."); return; }
            for (int i = 0; i < count; i++) {
                IntPtr cap = IntPtr.Add(buffer, i * capSize);
                ushort page = unchecked((ushort)Marshal.ReadInt16(cap, 0));
                byte reportId = Marshal.ReadByte(cap, 2);
                bool isRange = Marshal.ReadByte(cap, 12) != 0;
                ushort first = unchecked((ushort)Marshal.ReadInt16(cap, 56));
                ushort last = isRange ? unchecked((ushort)Marshal.ReadInt16(cap, 58)) : first;
                result.AppendLine(title + ": sayfa 0x" + page.ToString("X4") + ", kullanım 0x" + first.ToString("X4") +
                    (isRange ? "-0x" + last.ToString("X4") : "") + ", rapor " + reportId);
            }
        } finally { Marshal.FreeHGlobal(buffer); }
    }
    static string Scan() {
        uint count = 0, size = (uint)Marshal.SizeOf(typeof(RAWINPUTDEVICELIST));
        if (GetRawInputDeviceList(IntPtr.Zero, ref count, size) == 0xFFFFFFFF || count > 4096) return "Windows aygıt listesi okunamadı.";
        if (count == 0) return "Windows HID aygıtı bildirmedi.";
        IntPtr list = Marshal.AllocHGlobal(checked((int)(count * size)));
        try {
            uint returned = GetRawInputDeviceList(list, ref count, size);
            if (returned == 0xFFFFFFFF) return "Aygıt listesi değişti; lütfen tekrar Tara'ya basın.";
            int found = 0;
            var result = new StringBuilder("Gamepower VID 0600 / PID AA16\r\n\r\n");
            for (int i = 0; i < returned; i++) {
                var item = (RAWINPUTDEVICELIST)Marshal.PtrToStructure(IntPtr.Add(list, checked((int)(i * size))), typeof(RAWINPUTDEVICELIST));
                if (item.type != RIM_TYPEHID) continue;
                string name = DeviceName(item.device);
                if (name.IndexOf("VID_0600&PID_AA16", StringComparison.OrdinalIgnoreCase) < 0) continue;
                found++;
                // Show only interface number, never the unique device path/serial.
                var match = System.Text.RegularExpressions.Regex.Match(name, @"MI_[0-9A-F]{2}", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
                result.AppendLine("HID arayüzü: " + (match.Success ? match.Value.ToUpperInvariant() : "bilinmiyor"));
                uint bytes = 0;
                if (GetRawInputDeviceInfo(item.device, RIDI_PREPARSEDDATA, IntPtr.Zero, ref bytes) == 0xFFFFFFFF || bytes == 0 || bytes > 65536) {
                    result.AppendLine("Özellikler okunamadı.\r\n"); continue;
                }
                IntPtr data = Marshal.AllocHGlobal((int)bytes);
                try {
                    if (GetRawInputDeviceInfo(item.device, RIDI_PREPARSEDDATA, data, ref bytes) == 0xFFFFFFFF) { result.AppendLine("Özellikler okunamadı.\r\n"); continue; }
                    HIDP_CAPS caps;
                    if ((uint)HidP_GetCaps(data, out caps) != HIDP_STATUS_SUCCESS) { result.AppendLine("HID bilgileri çözülemedi.\r\n"); continue; }
                    result.AppendLine("Kullanım sayfası: 0x" + caps.UsagePage.ToString("X4") + ", kullanım: 0x" + caps.Usage.ToString("X4"));
                    result.AppendLine("Giriş raporu: " + caps.InputReportByteLength + " bayt");
                    result.AppendLine("Çıkış raporu: " + caps.OutputReportByteLength + " bayt");
                    result.AppendLine("Özellik raporu: " + caps.FeatureReportByteLength + " bayt");
                    AppendOutputCaps(result, data, caps.NumberOutputButtonCaps, true);
                    AppendOutputCaps(result, data, caps.NumberOutputValueCaps, false);
                    result.AppendLine();
                } finally { Marshal.FreeHGlobal(data); }
            }
            if (found == 0) return "Hedef HID bulunamadı. Kulaklık bağlıysa Tara'ya tekrar basın.";
            result.AppendLine("Bu bilgiler tek başına ışığın kontrol edilip edilemeyeceğini göstermez.");
            return result.ToString();
        } finally { Marshal.FreeHGlobal(list); }
    }
}
'@
try {
    Add-Type -TypeDefinition $code -ReferencedAssemblies 'System.Windows.Forms', 'System.Drawing' -ErrorAction Stop
    [System.Windows.Forms.Application]::EnableVisualStyles()
    [System.Windows.Forms.Application]::Run((New-Object GamepowerHidCaps))
} catch {
    [System.Windows.Forms.MessageBox]::Show("Kontrol aracı açılamadı.`n" + $_.Exception.Message, 'Gamepower kontrol özellikleri') | Out-Null
}
