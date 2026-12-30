using System.Windows.Interop;
using System.Windows.Threading;
using WixToolset.BootstrapperApplicationApi;

namespace VaultTossBA;

public sealed class VaultTossBootstrapper : BootstrapperApplication
{
    private const string InstallPath = @"C:\Program Files\Vault Toss";

    private IBootstrapperCommand? _command;
    private Dispatcher? _dispatcher;
    private InstallerWindow? _window;
    private IntPtr _windowHandle = IntPtr.Zero;
    private LaunchAction _action = LaunchAction.Install;
    private int _exitCode;
    private bool _finished;
    private bool _hasError;
    private bool _isPassiveOrSilent;
    private bool _msiPresent;

    protected override void OnCreate(CreateEventArgs args)
    {
        base.OnCreate(args);
        _command = args.Command;
        _isPassiveOrSilent = _command.Display != Display.Full;

        _action = _command.Action switch
        {
            LaunchAction.Uninstall => LaunchAction.Uninstall,
            LaunchAction.Repair => LaunchAction.Repair,
            _ => LaunchAction.Install
        };
    }

    protected override void Run()
    {
        if (_isPassiveOrSilent)
        {
            Engine.Detect();
            Dispatcher.Run();
            Engine.Quit(_exitCode);
            return;
        }

        _dispatcher = Dispatcher.CurrentDispatcher;

        if (System.Windows.Application.Current == null)
        {
            _ = new System.Windows.Application
            {
                ShutdownMode = System.Windows.ShutdownMode.OnExplicitShutdown
            };
        }

        _window = new InstallerWindow(_action == LaunchAction.Uninstall, InstallPath);
        _window.FinishClicked += (_, _) => _window.Close();
        _window.Closed += (_, _) => _dispatcher.InvokeShutdown();

        _window.Show();
        _windowHandle = new WindowInteropHelper(_window).Handle;

        Engine.Detect();
        Dispatcher.Run();

        Engine.Quit(_exitCode);
    }

    protected override void OnDetectPackageComplete(DetectPackageCompleteEventArgs args)
    {
        base.OnDetectPackageComplete(args);
        if (string.Equals(args.PackageId, "VaultTossMsi", StringComparison.OrdinalIgnoreCase))
        {
            _msiPresent = args.State == PackageState.Present;
        }
    }

    protected override void OnDetectComplete(DetectCompleteEventArgs args)
    {
        base.OnDetectComplete(args);

        if (args.Status < 0)
        {
            _exitCode = args.Status;
            ShowError("Setup could not check your system.");
            return;
        }

        // If user re-runs Setup.exe while uninstall is requested, honor uninstall;
        // otherwise install directly to C:\Program Files\Vault Toss.
        var targetAction = _action == LaunchAction.Uninstall
            ? LaunchAction.Uninstall
            : _action == LaunchAction.Repair
                ? LaunchAction.Repair
                : LaunchAction.Install;

        if (targetAction == LaunchAction.Uninstall && !_msiPresent && _command?.Action == LaunchAction.Uninstall)
        {
            ShowFinished(uninstalled: true);
            return;
        }

        Engine.Plan(targetAction);
    }

    protected override void OnPlanComplete(PlanCompleteEventArgs args)
    {
        base.OnPlanComplete(args);

        if (args.Status < 0)
        {
            _exitCode = args.Status;
            ShowError("Setup could not prepare Vault Toss.");
            return;
        }

        Dispatch(() =>
        {
            _window?.SetStatus(
                _action == LaunchAction.Uninstall
                    ? "Uninstalling Vault Toss..."
                    : "Installing files...",
                indeterminate: true);
        });

        Engine.Apply(_windowHandle);
    }

    protected override void OnProgress(ProgressEventArgs args)
    {
        base.OnProgress(args);
        // Intentionally never forwards filenames or package paths to the UI.
        UpdatePercent(args.OverallPercentage);
    }

    protected override void OnExecuteProgress(ExecuteProgressEventArgs args)
    {
        base.OnExecuteProgress(args);
        // Intentionally never forwards filenames or action descriptions to the UI.
        UpdatePercent(args.OverallPercentage);
    }

    protected override void OnCacheAcquireProgress(CacheAcquireProgressEventArgs args)
    {
        base.OnCacheAcquireProgress(args);
        UpdatePercent(args.OverallPercentage);
    }

    protected override void OnError(ErrorEventArgs args)
    {
        base.OnError(args);
        _hasError = true;
    }

    protected override void OnApplyComplete(ApplyCompleteEventArgs args)
    {
        base.OnApplyComplete(args);
        _exitCode = args.Status;

        if (_isPassiveOrSilent)
        {
            _dispatcher?.InvokeShutdown();
            Engine.Quit(_exitCode);
            return;
        }

        if (args.Status < 0 || _hasError)
        {
            var verb = _action == LaunchAction.Uninstall ? "uninstall" : "install";
            ShowError($"Unable to complete {verb}. Please try again.");
            return;
        }

        ShowFinished(_action == LaunchAction.Uninstall);
    }

    private void UpdatePercent(int overallPercentage)
    {
        if (_finished || _isPassiveOrSilent) return;
        var clamped = Math.Clamp(overallPercentage, 0, 100);
        Dispatch(() => _window?.SetProgress(clamped));
    }

    private void ShowFinished(bool uninstalled)
    {
        _finished = true;

        if (_isPassiveOrSilent)
        {
            _dispatcher?.InvokeShutdown();
            Engine.Quit(_exitCode);
            return;
        }

        Dispatch(() => _window?.ShowFinished(uninstalled));
    }

    private void ShowError(string message)
    {
        _finished = true;

        if (_isPassiveOrSilent)
        {
            _dispatcher?.InvokeShutdown();
            Engine.Quit(_exitCode);
            return;
        }

        Dispatch(() => _window?.ShowError(message));
    }

    private void Dispatch(Action action)
    {
        if (_dispatcher == null || _dispatcher.HasShutdownStarted) return;
        _dispatcher.BeginInvoke(action);
    }
}
