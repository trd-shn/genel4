# Gamepower Warlord - read-only RAW INPUT monitor, Windows PowerShell 5.1
# Receives HID consumer-control events for VID 0600 / PID AA16 / MI 03 only.
# It never sends commands to a device, installs a driver, or saves reports.
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$code = @'
using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

public class GamepowerMonitor : Form {
    const int WM_INPUT = 0x00FF;
    const uint RID_INPUT = 0x10000003;
    const uint RIDI_DEVICENAME = 0x20000007;
    const uint RIDEV_INPUTSINK = 0x00000100;

    [StructLayout(LayoutKind.Sequential)]
    struct RAWINPUTDEVICE { public ushort page; public ushort usage; public uint flags; public IntPtr target; }
    [StructLayout(LayoutKind.Sequential)]
    struct RAWINPUTHEADER { public uint type; public uint size; public IntPtr device; public IntPtr wParam; }

    [DllImport("user32.dll", SetLastError=true)]
    static extern bool RegisterRawInputDevices(RAWINPUTDEVICE[] devices, uint count, uint size);
    [DllImport("user32.dll", SetLastError=true)]
    static extern uint GetRawInputData(IntPtr input, uint command, IntPtr data, ref uint size, uint headerSize);
    [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    static extern uint GetRawInputDeviceInfo(IntPtr device, uint command, IntPtr data, ref uint size);

    Label status = new Label();
    Label countLabel = new Label();
    int count = 0;
    bool registered = false;

    public GamepowerMonitor() {
        Text = "Gamepower tuş kontrolü";
        Size = new Size(550, 320);
        MinimumSize = new Size(550, 320);
        StartPosition = FormStartPosition.CenterScreen;
        Font = new Font("Segoe UI", 10);
        var instructions = new Label { Location = new Point(18, 16), AutoSize = false,
            Size = new Size(505, 108), Text = "Kulaklık bilgisayara takılı olsun. Önce ses açma tuşuna basın; sayı artıyorsa dinleme çalışıyor. Sonra Sıfırla'ya basın ve renk tuşunu deneyin. Sayıları bildirin.\n\nBu araç sadece ilgili arayüzün olaylarını sayar; hiçbir ayarı değiştirmez." };
        countLabel.Location = new Point(18, 135); countLabel.Size = new Size(500, 35);
        countLabel.Font = new Font("Segoe UI", 14, FontStyle.Bold);
        countLabel.Text = "Algılanan tuş olayı: 0";
        status.Location = new Point(18, 180); status.Size = new Size(500, 35);
        status.Text = "Dinleme hazırlanıyor...";
        var reset = new Button { Text = "Sıfırla", Location = new Point(18, 224), Size = new Size(120, 34) };
        reset.Click += delegate { count = 0; countLabel.Text = "Algılanan tuş olayı: 0"; };
        Controls.Add(instructions); Controls.Add(countLabel); Controls.Add(status); Controls.Add(reset);
    }
    protected override void OnHandleCreated(EventArgs e) {
        base.OnHandleCreated(e);
        var devices = new RAWINPUTDEVICE[] { new RAWINPUTDEVICE { page = 0x000c, usage = 0x0001, flags = RIDEV_INPUTSINK, target = Handle } };
        registered = RegisterRawInputDevices(devices, 1, (uint)Marshal.SizeOf(typeof(RAWINPUTDEVICE)));
        status.Text = registered ? "Dinleme açık." : "Dinleme başlatılamadı. Hata: " + Marshal.GetLastWin32Error();
    }
    static bool IsTarget(IntPtr device) {
        uint length = 0;
        if (GetRawInputDeviceInfo(device, RIDI_DEVICENAME, IntPtr.Zero, ref length) == 0xFFFFFFFF || length == 0 || length > 4096) return false;
        IntPtr buffer = Marshal.AllocHGlobal(checked((int)(length + 1) * 2));
        try {
            if (GetRawInputDeviceInfo(device, RIDI_DEVICENAME, buffer, ref length) == 0xFFFFFFFF) return false;
            string name = Marshal.PtrToStringUni(buffer) ?? "";
            return name.IndexOf("VID_0600&PID_AA16", StringComparison.OrdinalIgnoreCase) >= 0 &&
                   name.IndexOf("MI_03", StringComparison.OrdinalIgnoreCase) >= 0;
        } finally { Marshal.FreeHGlobal(buffer); }
    }
    protected override void WndProc(ref Message message) {
        if (message.Msg == WM_INPUT && registered) {
            try {
                uint size = 0, headerSize = (uint)Marshal.SizeOf(typeof(RAWINPUTHEADER));
                if (GetRawInputData(message.LParam, RID_INPUT, IntPtr.Zero, ref size, headerSize) == 0 && size >= headerSize && size <= 65536) {
                    IntPtr buffer = Marshal.AllocHGlobal((int)size);
                    try {
                        if (GetRawInputData(message.LParam, RID_INPUT, buffer, ref size, headerSize) != 0xFFFFFFFF) {
                            var header = (RAWINPUTHEADER)Marshal.PtrToStructure(buffer, typeof(RAWINPUTHEADER));
                            if (header.type == 2 && IsTarget(header.device)) {
                                count++;
                                countLabel.Text = "Algılanan tuş olayı: " + count;
                            }
                        }
                    } finally { Marshal.FreeHGlobal(buffer); }
                }
            } catch { status.Text = "Olay okunamadı; aracı kapatıp tekrar deneyin."; }
        }
        base.WndProc(ref message);
    }
}
'@

try {
    Add-Type -TypeDefinition $code -ReferencedAssemblies 'System.Windows.Forms', 'System.Drawing' -ErrorAction Stop
    [System.Windows.Forms.Application]::EnableVisualStyles()
    [System.Windows.Forms.Application]::Run((New-Object GamepowerMonitor))
} catch {
    [System.Windows.Forms.MessageBox]::Show("Kontrol aracı açılamadı.`n" + $_.Exception.Message, 'Gamepower tuş kontrolü') | Out-Null
}
