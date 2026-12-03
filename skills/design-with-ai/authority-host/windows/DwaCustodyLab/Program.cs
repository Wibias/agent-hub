using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.ServiceProcess;
using Microsoft.Win32.SafeHandles;

internal static class Program
{
    internal const string Prefix = "AgentHubDwaCustodyLab";
    internal static string Root => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), Prefix);
    internal static string ServiceName(string role) => role switch
    {
        "collector" => Prefix + "Collector",
        "reviewer" => Prefix + "Reviewer",
        "writer" => WriteBoundaryLab.Name,
        _ => throw new InvalidOperationException("unknown_lab_role")
    };

    internal static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }

    private static int Main(string[] args)
    {
        try
        {
            Require(OperatingSystem.IsWindows() && RuntimeInformation.ProcessArchitecture == Architecture.X64,
                "windows_x64_required");
            if (args is ["--write-boundary-controller"])
            {
                WriteBoundaryLab.RunController();
                return 0;
            }
            if (args is ["--same-account-probe"])
            {
                Require(Environment.GetEnvironmentVariable("GITHUB_ACTIONS") == "true"
                    && Environment.GetEnvironmentVariable("RUNNER_OS") == "Windows", "ephemeral_runner_required");
                AccessProbe.Run();
                return 0;
            }
            Require(args.Length == 1, "fixed_role_required");
            var role = args[0];
            var name = ServiceName(role);
            Require(IsServiceIdentity(name), "restricted_service_identity_required");
            using ServiceBase service = role == "writer" ? new WriteBoundaryLab.Writer() : new CustodyService(role, name);
            ServiceBase.Run(service);
            return 0;
        }
        catch (Exception error)
        {
            Console.Error.WriteLine(error.Message);
            return 1;
        }
    }

    internal static bool IsServiceIdentity(string name)
    {
        using var identity = WindowsIdentity.GetCurrent();
        if (identity.User?.Value != "S-1-5-19") return false;
        var sid = ((SecurityIdentifier)new NTAccount("NT SERVICE", name)
            .Translate(typeof(SecurityIdentifier))).Value;
        return identity.Groups?.OfType<SecurityIdentifier>().Any(g => g.Value == sid) == true
            && Native.IsTokenRestricted(identity.AccessToken);
    }

    private sealed class CustodyService : ServiceBase
    {
        private readonly string role;
        private readonly string name;
        internal CustodyService(string role, string name)
        {
            this.role = role;
            this.name = name;
            ServiceName = name;
            CanStop = true;
            AutoLog = false;
        }
        protected override void OnStart(string[] args)
        {
            Require(args.Length == 0 && IsServiceIdentity(name), "invalid_service_start");
            var runtime = Path.Combine(Root, "runtime");
            var state = Path.Combine(Root, role);
            foreach (var path in new[] { Root, runtime, state })
                Require(Directory.Exists(path) && (File.GetAttributes(path) & FileAttributes.ReparsePoint) == 0,
                    "invalid_protected_lab_directory");
            var node = Path.Combine(runtime, "node.exe");
            var script = Path.Combine(runtime, "custody-lab.mjs");
            foreach (var path in new[] { node, script })
                Require(File.Exists(path) && (File.GetAttributes(path) & FileAttributes.ReparsePoint) == 0,
                    "invalid_protected_lab_runtime");
            var start = new ProcessStartInfo(node)
            {
                UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = runtime,
                RedirectStandardOutput = true, RedirectStandardError = true
            };
            start.Environment.Clear();
            start.Environment["SystemRoot"] = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
            start.Environment["WINDIR"] = start.Environment["SystemRoot"]!;
            start.Environment["TEMP"] = state;
            start.Environment["TMP"] = state;
            start.ArgumentList.Add(script);
            start.ArgumentList.Add(role);
            start.ArgumentList.Add(Root);
            using var worker = Process.Start(start) ?? throw new InvalidOperationException("worker_start_failed");
            var stdout = worker.StandardOutput.ReadToEndAsync();
            var stderr = worker.StandardError.ReadToEndAsync();
            if (!worker.WaitForExit(20000))
            {
                worker.Kill(entireProcessTree: true);
                throw new InvalidOperationException("custody_worker_timeout");
            }
            Task.WaitAll([stdout, stderr], 2000);
            Require(worker.ExitCode == 0, "custody_worker_failed");
            // WRITE_DAC is distinct from file content writes. LocalService can
            // own both roles' files; inherited OWNER RIGHTS must limit it.
            var peer = Path.Combine(Root, role == "collector" ? "reviewer" : "collector");
            AccessProbe.DenyControl(Path.Combine(peer, "peer-guard.txt"));
            AccessProbe.DenyControl(peer, directory: true);
            AccessProbe.DenyControl(Path.Combine(state, "custody-lab-private.pk8"), denyDelete: false);
            AccessProbe.DenyControl(runtime, directory: true);
            AccessProbe.DenyControl(node);
            AccessProbe.DenyControl(script);
            var challenge = Path.Combine(runtime, role + "-challenge.json");
            using var document = System.Text.Json.JsonDocument.Parse(File.ReadAllBytes(challenge));
            if (document.RootElement.GetProperty("peerKeyRequired").GetBoolean())
                AccessProbe.DenyControl(Path.Combine(peer, "custody-lab-private.pk8"));
        }

    }

    internal static class Native
    {
        [DllImport("kernel32.dll")]
        internal static extern IntPtr GetCurrentProcess();

        [DllImport("advapi32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        internal static extern bool OpenProcessToken(IntPtr process, uint access,
            out SafeAccessTokenHandle token);

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        internal static extern SafeFileHandle CreateFile(string path, uint access,
            uint share, IntPtr security, uint disposition, uint flags, IntPtr template);

        [DllImport("advapi32.dll")]
        [return: MarshalAs(UnmanagedType.Bool)]
        internal static extern bool IsTokenRestricted(SafeAccessTokenHandle token);

        [StructLayout(LayoutKind.Sequential)]
        internal readonly struct SidAndAttributes(IntPtr sid, uint attributes)
        {
            internal readonly IntPtr Sid = sid;
            internal readonly uint Attributes = attributes;
        }

        [DllImport("advapi32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        internal static extern bool CreateRestrictedToken(SafeAccessTokenHandle token, uint flags,
            uint disableCount, [In] SidAndAttributes[] disable, uint deleteCount, IntPtr delete,
            uint restrictCount, IntPtr restrict, out SafeAccessTokenHandle result);
    }

    internal static class AccessProbe
    {
        internal static void Run()
        {
            AsSameAccountNonAdmin(() =>
            {
                foreach (var role in new[] { "collector", "reviewer" })
                {
                    var key = Path.Combine(Root, role, "custody-lab-private.pk8");
                    Denied(() => File.Open(key, FileMode.Open, FileAccess.Read, FileShare.ReadWrite));
                    Denied(() => File.Open(key, FileMode.Open, FileAccess.Write, FileShare.ReadWrite));
                    DenyControl(key);
                    DenyControl(Path.Combine(Root, role), directory: true);
                    var challenge = Path.Combine(Root, "runtime", role + "-challenge.json");
                    Denied(() => File.Open(challenge, FileMode.Open, FileAccess.Write, FileShare.ReadWrite));
                    DenyControl(challenge);
                }
                Denied(() => File.Open(Path.Combine(Root, "runtime", "custody-lab.mjs"), FileMode.Open, FileAccess.Write, FileShare.ReadWrite));
                DenyControl(Path.Combine(Root, "runtime", "custody-lab.mjs"));
                DenyControl(Path.Combine(Root, "runtime"), directory: true);
            });
            Console.WriteLine("PASS same-account nonadmin custody read/write and runtime-write denial");
        }

        internal static void AsSameAccountNonAdmin(Action action)
        {
            using var identity = WindowsIdentity.GetCurrent();
            var admin = new SecurityIdentifier(WellKnownSidType.BuiltinAdministratorsSid, null);
            Require(new WindowsPrincipal(identity).IsInRole(admin), "elevated_fixture_required");
            var bytes = new byte[admin.BinaryLength];
            admin.GetBinaryForm(bytes, 0);
            var ptr = Marshal.AllocHGlobal(bytes.Length);
            try
            {
                Marshal.Copy(bytes, 0, ptr, bytes.Length);
                Require(Native.OpenProcessToken(Native.GetCurrentProcess(), 0x0008 | 0x0002 | 0x0004,
                    out var token), "open_runner_token_failed");
                using var processToken = token;
                Require(Native.CreateRestrictedToken(processToken, 1, 1,
                    [new Native.SidAndAttributes(ptr, 0)], 0, IntPtr.Zero, 0, IntPtr.Zero,
                    out var restricted), "restricted_token_creation_failed");
                using (restricted)
                WindowsIdentity.RunImpersonated(restricted, () =>
                {
                    using var effective = WindowsIdentity.GetCurrent();
                    Require(effective.User?.Value == identity.User?.Value
                        && !new WindowsPrincipal(effective).IsInRole(admin), "same_account_nonadmin_required");
                    action();
                });
            }
            finally { Marshal.FreeHGlobal(ptr); }
        }

        internal static void DenyControl(string path, bool directory = false, bool denyDelete = true)
        {
            // Request each forbidden right separately, so a denied combined
            // request cannot conceal one right that was actually granted.
            foreach (var right in new uint[] { 0x00040000, 0x00080000, 0x00010000, 0x0002, 0x0040 })
            {
                if (right == 0x00010000 && !denyDelete) continue;
                if ((right == 0x0002 || right == 0x0040) && !directory) continue;
                using var handle = Native.CreateFile(path, right, 7, IntPtr.Zero,
                    3, directory ? 0x02000000u : 0u, IntPtr.Zero);
                var error = Marshal.GetLastWin32Error();
                Require(handle.IsInvalid && error == 5, "forbidden_acl_or_directory_right_not_denied");
            }
        }

        private static void Denied(Func<FileStream> operation)
        {
            try { using var file = operation(); }
            catch (UnauthorizedAccessException error) when (error.HResult == unchecked((int)0x80070005))
            { return; }
            throw new InvalidOperationException("forbidden_lab_access_allowed");
        }
    }
}
