using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
class Launcher : Form {
    Process child;
    readonly TextBox logs = new TextBox { Multiline=true, ReadOnly=true, Dock=DockStyle.Fill, ScrollBars=ScrollBars.Vertical };
    readonly TextBox port = new TextBox { Text="13450", Width=70 };
    readonly Button start = new Button { Text="启动服务", Width=100 };
    readonly Button stop = new Button { Text="停止服务", Width=100, Enabled=false };
    readonly bool smoke;
    [STAThread] static void Main(string[] args) {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try { Application.Run(new Launcher(Array.IndexOf(args,"--smoke-test") >= 0)); }
        catch(Exception e) {
            if(Array.IndexOf(args,"--smoke-test")>=0) File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"smoke-result.json"),e.ToString());
            else MessageBox.Show(e.ToString(),"ProjectWar");
        }
    }
    Launcher(bool test) {
        smoke=test;
        var cfg=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"cfg.json");
        if(File.Exists(cfg)) {
            var match=System.Text.RegularExpressions.Regex.Match(File.ReadAllText(cfg),"\"port\"\\s*:\\s*(\\d+)");
            if(match.Success)port.Text=match.Groups[1].Value;
        }
        if(smoke) {
            var timeout=new System.Windows.Forms.Timer { Interval=20000 };
            timeout.Tick += (s,e) => { timeout.Stop(); File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"smoke-result.json"),"Timed out: "+logs.Text); Close(); };
            timeout.Start();
        }
        var version=System.Reflection.Assembly.GetExecutingAssembly().GetName().Version.ToString(3);
        StartPosition=FormStartPosition.CenterScreen;
        Text="ProjectWar \u670d\u52a1\u7aef v"+version; ClientSize=new Size(680,450);
        var bar=new FlowLayoutPanel { Dock=DockStyle.Top, Height=40 };
        bar.Controls.Add(new Label { Text="监听端口", Width=70 }); bar.Controls.Add(port); bar.Controls.Add(start); bar.Controls.Add(stop);
        Controls.Add(logs); Controls.Add(bar);
        Controls.Add(new Label {Name="serverVersion",Text="ProjectWar Server  v"+version,Dock=DockStyle.Top,Height=28,Padding=new Padding(8,5,0,0)});
        start.Click += (s,e) => { int n; if(!int.TryParse(port.Text,out n)||n<1||n>65535) { MessageBox.Show("端口需为 1–65535"); return; } File.WriteAllText(cfg,"{\n  \"port\": "+n+"\n}\n"); Run("server.js",port.Text,"0.0.0.0"); };
        stop.Click += (s,e) => Stop();
        if(smoke) Shown += (s,e) => Run("server.js","0","127.0.0.1");
        FormClosed += (s,e) => Stop();
    }
    void Run(string script,string listenPort,string host) {
        if(child!=null && !child.HasExited) return;
        var info=new ProcessStartInfo(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"runtime","node.exe"),script) {
            WorkingDirectory=AppDomain.CurrentDomain.BaseDirectory, UseShellExecute=false, CreateNoWindow=true, RedirectStandardOutput=true, RedirectStandardError=true
        };
        info.EnvironmentVariables["PORT"]=listenPort; info.EnvironmentVariables["HOST"]=host;
        child=new Process { StartInfo=info, EnableRaisingEvents=true };
        child.OutputDataReceived += (s,e) => { if(e.Data!=null && !IsDisposed) BeginInvoke(new Action(() => Output(e.Data))); };
        child.ErrorDataReceived += (s,e) => { if(e.Data!=null && !IsDisposed) BeginInvoke(new Action(() => Output(e.Data))); };
        child.Exited += (s,e) => { if(!IsDisposed) BeginInvoke(new Action(() => { start.Enabled=true; stop.Enabled=false; logs.AppendText("服务已停止\r\n"); })); };
        try { child.Start(); child.BeginOutputReadLine(); child.BeginErrorReadLine(); start.Enabled=false; stop.Enabled=true; }
        catch(Exception e) { MessageBox.Show(e.Message,"ProjectWar"); }
    }
    void Output(string text) {
        logs.AppendText(text+"\r\n");
        if(smoke && text.Contains("http://")) { File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"smoke-result.json"),Text+"\r\n"+text); Close(); }
    }
    void Stop() {
        if(child!=null) { try { if(!child.HasExited) { child.Kill(); child.WaitForExit(3000); } } catch {} child.Dispose(); child=null; }
        start.Enabled=true; stop.Enabled=false;
    }
}
