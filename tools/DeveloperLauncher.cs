using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;
class DeveloperLauncher {
 static string root=AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar);
 static string url="http://127.0.0.1:4174";
 static bool Ready(){try{var request=(HttpWebRequest)WebRequest.Create(url+"/developer-status");request.Timeout=500;using(var response=request.GetResponse())using(var reader=new StreamReader(response.GetResponseStream())){var hash=SHA256.Create().ComputeHash(Encoding.UTF8.GetBytes(root.ToLowerInvariant()));var id=BitConverter.ToString(hash).Replace("-","").ToLowerInvariant().Substring(0,16);return reader.ReadToEnd().Contains(id);}}catch{return false;}}
 [STAThread] static void Main(){try{if(!Ready()){var node=Path.Combine(root,"runtime","node.exe");if(!File.Exists(node))node="node.exe";var start=new ProcessStartInfo(node,"\""+Path.Combine(root,"client.js")+"\""){WorkingDirectory=root,UseShellExecute=false,CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden};start.EnvironmentVariables["PORT"]="4174";Process.Start(start);for(int i=0;i<60&&!Ready();i++)Thread.Sleep(150);if(!Ready())throw new Exception("无法启动本地编辑服务。请确认已安装 Node.js，且 4174 端口未被其他项目占用。");}Process.Start(new ProcessStartInfo(url){UseShellExecute=true});}catch(Exception e){MessageBox.Show(e.Message,"ProjectWar 开发版",MessageBoxButtons.OK,MessageBoxIcon.Error);}}
}
