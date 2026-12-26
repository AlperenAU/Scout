using System;
using System.IO;
using System.Windows.Forms;
using System.Drawing;
using System.Diagnostics;
using System.Reflection;

[assembly:AssemblyTitle("Scout")]
[assembly:AssemblyDescription("Personal job search and application tracker")]
[assembly:AssemblyVersion("1.3.0.0")]
[assembly:AssemblyProduct("Scout")]

internal static class ScoutLauncher {
    static Process server;
    static NotifyIcon tray;
    static bool closing;
    static string folder = AppDomain.CurrentDomain.BaseDirectory;
    static string VersionArgument(string executable) {
        return Path.GetFileName(executable).Equals("py.exe", StringComparison.OrdinalIgnoreCase) ? "-3 " : "";
    }
    static bool SupportsScout(string executable) {
        if (!File.Exists(executable)) return false;
        var check = new ProcessStartInfo(executable,
            VersionArgument(executable) + "-I -S -c \"import sys; sys.exit(sys.version_info < (3, 10))\"");
        check.UseShellExecute = false;
        check.CreateNoWindow = true;
        try {
            using (var probe = Process.Start(check)) {
                return probe.WaitForExit(5000) && probe.ExitCode == 0;
            }
        } catch (System.ComponentModel.Win32Exception) {
            return false;
        }
    }
    static string FindPython() {
        // Keep existing MSYS2 installs working. Never search the downloads folder by default.
        const string msys = @"C:\msys64\ucrt64\bin\python.exe";
        if (SupportsScout(msys)) return msys;
        string path = Environment.GetEnvironmentVariable("PATH") ?? "";
        foreach (string name in new[] { "py.exe", "python.exe" }) {
            foreach (string item in path.Split(';')) {
                string directory = item.Trim().Trim('"');
                if (directory.Length < 3 || directory[1] != ':' || directory[2] != '\\') continue;
                string candidate = Path.Combine(directory, name);
                if (SupportsScout(candidate)) return candidate;
            }
        }
        throw new IOException("Scout requires Python 3.10 or newer. Install Python for Windows, enable PATH and restart Scout.");
    }
    static void Open(object sender, EventArgs e) {
        // Opening the launcher a second time reuses the existing local dashboard.
        Process.Start(Application.ExecutablePath);
    }
    static void Quit(object sender, EventArgs e) {
        closing = true;
        if (tray != null) tray.Visible = false;
        if (server != null && !server.HasExited) {
            try { server.StandardInput.Close(); server.WaitForExit(4000); } catch (IOException) {}
        }
        Application.Exit();
    }
    static void Check(object sender, EventArgs e) {
        if (!server.HasExited || closing) return;
        closing = true;
        if (server.ExitCode != 0) MessageBox.Show("Scout could not start. Close any older copy of Scout and try again. For diagnostics, open Start Scout.cmd in the application folder.", "Scout", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        Application.Exit();
    }
    [STAThread]
    static int Main() {
        Application.EnableVisualStyles();
        try {
            string script = Path.Combine(folder,"scout.py");
            if (!File.Exists(script)) throw new IOException("Keep Scout.exe inside the Scout folder. Use a shortcut to launch it elsewhere.");
            string python = FindPython();
            string version = VersionArgument(python);
            var info = new ProcessStartInfo(python, version + "-B -s \"" + script + "\" --managed");
            info.WorkingDirectory = folder;
            info.UseShellExecute = false;
            info.CreateNoWindow = true;
            info.RedirectStandardInput = true;
            server = Process.Start(info);
            if (server.WaitForExit(650) && server.ExitCode == 0) return 0;
            using (tray = new NotifyIcon())
            using (Icon icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath))
            using (var menu = new ContextMenuStrip())
            using (var timer = new Timer()) {
                tray.Icon = icon;
                tray.Text = "Scout · Job search";
                menu.Items.Add("Open Scout", null, Open);
                menu.Items.Add("Exit Scout", null, Quit);
                tray.ContextMenuStrip = menu;
                tray.DoubleClick += Open;
                tray.Visible = true;
                timer.Interval = 700;
                timer.Tick += Check;
                timer.Start();
                Application.Run();
                tray.Visible = false;
            }
            return 0;
        } catch (Exception e) {
            MessageBox.Show(e.Message,"Scout",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        } finally {
            if (server != null) { server.StandardInput.Dispose(); server.Dispose(); }
        }
    }
}
