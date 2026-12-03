using System.Diagnostics;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Runtime.InteropServices;
using System.ServiceProcess;

internal static class WriteBoundaryLab
{
    internal static string Name => Program.Prefix + "Writer";
    internal static string Boundary => Path.Combine(Program.Root, "write-boundary");
    private static string Runtime => Path.Combine(Program.Root, "runtime");
    private static string Product => Path.Combine(Boundary, "source", "app.js");
    private static string Journal => Path.Combine(Boundary, "journal");
    private static string Phase => Path.Combine(Runtime, "writer-phase.txt");
    private static readonly string Before = "export const ui = 1;";
    private static readonly string After = "export const ui = 2;";

    internal static void RequireHostedAdmin()
    {
        using var identity = WindowsIdentity.GetCurrent();
        Program.Require(Environment.GetEnvironmentVariable("GITHUB_ACTIONS") == "true"
            && Environment.GetEnvironmentVariable("RUNNER_OS") == "Windows"
            && new WindowsPrincipal(identity).IsInRole(WindowsBuiltInRole.Administrator),
            "elevated_ephemeral_runner_required");
    }

    private static SecurityIdentifier WriterSid() =>
        (SecurityIdentifier)new NTAccount("NT SERVICE", Name).Translate(typeof(SecurityIdentifier));

    private static void RealItem(string path, bool directory)
    {
        var attrs = File.GetAttributes(path);
        Program.Require((attrs & FileAttributes.ReparsePoint) == 0
            && ((attrs & FileAttributes.Directory) != 0) == directory, "invalid_write_boundary_item");
    }

    private static void VerifyPaths(bool controller = false)
    {
        if (controller) RealItem(Journal, true);
        foreach (var path in new[] { Program.Root, Runtime, Boundary, Path.Combine(Boundary, "source") })
            RealItem(path, true);
        RealItem(Product, false);
        RealItem(Phase, false);
    }

    private static void WriteDenied(string path) => AccessDenied(path, FileAccess.Write);

    private static void AccessDenied(string path, FileAccess access)
    {
        try { using var file = File.Open(path, FileMode.Open, access, FileShare.ReadWrite); }
        catch (UnauthorizedAccessException error) when (error.HResult == unchecked((int)0x80070005))
        { return; }
        throw new InvalidOperationException("forbidden_boundary_access_allowed");
    }

    internal sealed class Writer : ServiceBase
    {
        internal Writer()
        {
            ServiceName = Name;
            CanStop = true;
            AutoLog = false;
        }
        protected override void OnStart(string[] args)
        {
            Program.Require(args.Length == 0 && Program.IsServiceIdentity(Name), "invalid_writer_identity");
            VerifyPaths();
            var phase = File.ReadAllText(Phase);
            Program.AccessProbe.DenyControl(Journal, directory: true);
            Program.AccessProbe.DenyControl(Runtime, directory: true);
            Program.AccessProbe.DenyControl(Phase);
            Program.AccessProbe.DenyControl(Product);
            Program.AccessProbe.DenyControl(Path.GetDirectoryName(Product)!, directory: true);
            WriteDenied(Path.Combine(Boundary, "source", "board.glb"));
            WriteDenied(Path.Combine(Boundary, "source", ".design-with-ai", "consumer-policy.json"));
            WriteDenied(Phase);
            AccessDenied(Path.Combine(Journal, "reservation-input.json"), FileAccess.Read);
            foreach (var role in new[] { "collector", "reviewer" })
                AccessDenied(Path.Combine(Program.Root, role, "custody-lab-private.pk8"), FileAccess.Read);
            Program.Require(File.ReadAllText(Product) == (phase == "closed" ? After : Before),
                "unexpected_fixture_source");
            switch (phase)
            {
                case "locked":
                case "closed":
                    WriteDenied(Product);
                    break;
                case "write":
                    using (var file = new FileStream(Product, FileMode.Open, FileAccess.Write, FileShare.None))
                    {
                        var bytes = System.Text.Encoding.UTF8.GetBytes(After);
                        file.Write(bytes);
                        file.SetLength(bytes.Length);
                        file.Flush(flushToDisk: true);
                    }
                    break;
                default:
                    throw new InvalidOperationException("unknown_fixture_phase");
            }
        }
    }

    private static void OrdinaryDenial()
    {
        Program.AccessProbe.AsSameAccountNonAdmin(() =>
        {
            WriteDenied(Product);
            Program.AccessProbe.DenyControl(Product);
            Program.AccessProbe.DenyControl(Journal, directory: true);
            Program.AccessProbe.DenyControl(Phase);
            WriteDenied(Phase);
            AccessDenied(Path.Combine(Journal, "reservation-input.json"), FileAccess.Read);
            DenyServiceStart();
        });
    }

    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr OpenSCManager(string? machine, string? database, uint access);

    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr OpenService(IntPtr manager, string name, uint access);

    [DllImport("advapi32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool CloseServiceHandle(IntPtr handle);

    private static void DenyServiceStart()
    {
        var manager = OpenSCManager(null, null, 1);
        Program.Require(manager != IntPtr.Zero, "scm_connect_failed");
        try
        {
            foreach (var right in new uint[] { 0x0010, 0x0002, 0x00040000 })
            {
                var service = OpenService(manager, Name, right);
                var error = Marshal.GetLastWin32Error();
                if (service != IntPtr.Zero) CloseServiceHandle(service);
                Program.Require(service == IntPtr.Zero && error == 5, "ordinary_process_can_control_writer_service");
            }
        }
        finally { CloseServiceHandle(manager); }
    }

    private static void RunWriter(string phase)
    {
        using var service = new ServiceController(Name);
        Program.Require(service.Status == ServiceControllerStatus.Stopped, "writer_must_be_stopped");
        File.WriteAllText(Phase, phase);
        service.Start();
        try { service.WaitForStatus(ServiceControllerStatus.Running, TimeSpan.FromSeconds(30)); }
        finally
        {
            service.Refresh();
            if (service.Status == ServiceControllerStatus.Running)
            {
                service.Stop();
                service.WaitForStatus(ServiceControllerStatus.Stopped, TimeSpan.FromSeconds(30));
            }
        }
    }

    private static void Reserve()
    {
        var script = Path.Combine(Runtime, "reserve-boundary-lab.mjs");
        var node = Path.Combine(Runtime, "node.exe");
        RealItem(node, false);
        RealItem(script, false);
        var start = new ProcessStartInfo(node)
        {
            UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = Runtime,
            RedirectStandardOutput = true, RedirectStandardError = true
        };
        foreach (var key in start.Environment.Keys.Where(k => k.StartsWith("NODE_", StringComparison.OrdinalIgnoreCase) || k.StartsWith("GIT_", StringComparison.OrdinalIgnoreCase)).ToArray())
            start.Environment.Remove(key);
        start.ArgumentList.Add(script);
        start.ArgumentList.Add(Boundary);
        using var worker = Process.Start(start) ?? throw new InvalidOperationException("reservation_worker_start_failed");
        var stdout = worker.StandardOutput.ReadToEndAsync();
        var stderr = worker.StandardError.ReadToEndAsync();
        if (!worker.WaitForExit(60000))
        {
            worker.Kill(entireProcessTree: true);
            throw new InvalidOperationException("reservation_worker_timeout");
        }
        Task.WaitAll([stdout, stderr], 3000);
        Program.Require(worker.ExitCode == 0, "reservation_denied: " + stderr.Result.Trim());
        Program.Require(stdout.Result.Trim() == "PRE_EDIT_RESERVED", "reservation_result_invalid");
    }

    internal static void RunController()
    {
        RequireHostedAdmin();
        VerifyPaths(controller: true);
        using var controllerLock = new FileStream(Path.Combine(Journal, "controller.lock"),
            FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
        var item = new FileInfo(Product);
        var original = item.GetAccessControl(AccessControlSections.Access);
        var originalSddl = original.GetSecurityDescriptorSddlForm(AccessControlSections.Access);
        // Only a fixed lab file is released, never a directory or user account.
        Program.Require(original.GetAccessRules(true, true, typeof(SecurityIdentifier))
            .OfType<FileSystemAccessRule>()
            .Where(a => a.IdentityReference.Equals(WriterSid()))
            .All(a => (a.FileSystemRights & FileSystemRights.WriteData) == 0),
            "writer_already_has_product_access");
        OrdinaryDenial();
        RunWriter("locked");
        Program.Require(File.ReadAllText(Product) == Before, "locked_source_changed");
        Reserve();
        try
        {
            var writable = item.GetAccessControl(AccessControlSections.Access);
            writable.AddAccessRule(new FileSystemAccessRule(WriterSid(),
                FileSystemRights.WriteData | FileSystemRights.AppendData | FileSystemRights.WriteAttributes |
                FileSystemRights.WriteExtendedAttributes | FileSystemRights.ReadPermissions | FileSystemRights.Synchronize,
                AccessControlType.Allow));
            item.SetAccessControl(writable);
            OrdinaryDenial();
            RunWriter("write");
            Program.Require(File.ReadAllText(Product) == After, "authorized_fixture_write_missing");
        }
        finally
        {
            var locked = item.GetAccessControl(AccessControlSections.Access);
            locked.SetSecurityDescriptorSddlForm(originalSddl, AccessControlSections.Access);
            item.SetAccessControl(locked);
        }
        Program.Require(item.GetAccessControl(AccessControlSections.Access).GetSecurityDescriptorSddlForm(AccessControlSections.Access) == originalSddl, "product_acl_restore_failed");
        OrdinaryDenial();
        RunWriter("closed");
        Program.Require(File.ReadAllText(Product) == After, "closed_source_changed");
        Console.WriteLine("PASS: real reservation followed by restricted service write and ACL revocation; NO PRODUCTION AUTHORITY");
    }
}
