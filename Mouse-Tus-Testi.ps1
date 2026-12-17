# Mouse button test: only events delivered to the test panel are displayed.
# No system-wide hooks, keyboard capture, files, network, device changes or drivers.
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$code = @'
using System;
using System.Drawing;
using System.Windows.Forms;

public class MouseTestWindow : Form {
    Label result;
    public MouseTestWindow() {
        Text = "Mouse tuş testi";
        ClientSize = new Size(630, 430);
        MinimumSize = new Size(600, 400);
        StartPosition = FormStartPosition.CenterScreen;
        Font = new Font("Segoe UI", 10);
        var instruction = new Label {
            Dock = DockStyle.Top, Height = 72, Padding = new Padding(14, 12, 14, 0),
            Text = "İmleci aşağıdaki mavi alana getir; mouse tuşlarına tek tek bas veya tekerleği çevir. Son tuş üstte görünür."
        };
        result = new Label {
            Dock = DockStyle.Top, Height = 52, Padding = new Padding(14, 8, 14, 0),
            Font = new Font("Segoe UI", 14, FontStyle.Bold), Text = "Bekleniyor..."
        };
        var area = new MouseTestArea();
        area.Dock = DockStyle.Fill;
        area.Report += ShowResult;
        Controls.Add(area);
        Controls.Add(result);
        Controls.Add(instruction);
    }
    void ShowResult(string message) { result.Text = message; }
}

public class MouseTestArea : Panel {
    public event Action<string> Report;
    public MouseTestArea() {
        BackColor = Color.FromArgb(25, 62, 105);
        SetStyle(ControlStyles.Selectable, true);
        TabStop = true;
        Cursor = Cursors.Cross;
    }
    protected override void OnPaint(PaintEventArgs e) {
        base.OnPaint(e);
        using (var font = new Font("Segoe UI", 18, FontStyle.Bold)) {
            TextRenderer.DrawText(e.Graphics, "TEST ALANI\n\nMouse tuşlarına burada basın", font, ClientRectangle,
                Color.White, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.WordBreak);
        }
    }
    static string ButtonName(MouseButtons button) {
        switch (button) {
            case MouseButtons.Left: return "Sol tuş";
            case MouseButtons.Right: return "Sağ tuş";
            case MouseButtons.Middle: return "Orta tuş / tekerleğe basma";
            case MouseButtons.XButton1: return "Yan tuş 1 (XButton1)";
            case MouseButtons.XButton2: return "Yan tuş 2 (XButton2)";
            default: return "Diğer mouse tuşu: " + button.ToString();
        }
    }
    void Display(string message) { var handler = Report; if (handler != null) handler(message); }
    protected override void OnMouseEnter(EventArgs e) { base.OnMouseEnter(e); Focus(); }
    protected override void OnMouseDown(MouseEventArgs e) { base.OnMouseDown(e); Focus(); Display("Basıldı: " + ButtonName(e.Button)); }
    protected override void OnMouseUp(MouseEventArgs e) { base.OnMouseUp(e); Display("Bırakıldı: " + ButtonName(e.Button)); }
    protected override void OnMouseWheel(MouseEventArgs e) {
        base.OnMouseWheel(e);
        if (e.Delta > 0) Display("Tekerlek: Yukarı");
        else if (e.Delta < 0) Display("Tekerlek: Aşağı");
    }
}
'@
try {
    Add-Type -TypeDefinition $code -ReferencedAssemblies 'System.Windows.Forms', 'System.Drawing' -ErrorAction Stop
    [System.Windows.Forms.Application]::EnableVisualStyles()
    [System.Windows.Forms.Application]::Run((New-Object MouseTestWindow))
} catch {
    [System.Windows.Forms.MessageBox]::Show("Test açılamadı.`n" + $_.Exception.Message, 'Mouse tuş testi') | Out-Null
}
