using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;

namespace VaultTossBA;

public partial class InstallerWindow : Window
{
    private readonly bool _isUninstall;
    private readonly string _installPath;
    private Storyboard? _indeterminateStoryboard;
    private bool _isIndeterminate = true;

    public event EventHandler? FinishClicked;

    public InstallerWindow(bool isUninstall, string installPath)
    {
        _isUninstall = isUninstall;
        _installPath = installPath;

        InitializeComponent();
        ApplyEmbeddedInterIfAvailable();

        TitleText.Text = "Vault Toss";
        Title = "Vault Toss";
        LocationText.Text = installPath;
        StatusText.Text = isUninstall ? "Uninstalling Vault Toss..." : "Installing files...";
        PercentText.Text = "0%";

        Loaded += (_, _) => StartIndeterminateAnimation();
    }

    public void SetStatus(string message, bool indeterminate)
    {
        StatusText.Text = message;
        if (indeterminate)
        {
            StartIndeterminateAnimation();
        }
    }

    public void SetProgress(int percent)
    {
        var clamped = Math.Clamp(percent, 0, 100);
        PercentText.Text = $"{clamped}%";

        if (clamped > 0 && _isIndeterminate)
        {
            StopIndeterminateAnimation();
        }

        var trackWidth = ProgressTrack.ActualWidth > 0 ? ProgressTrack.ActualWidth : 424;
        var targetWidth = trackWidth * (clamped / 100.0);

        var animation = new DoubleAnimation
        {
            To = targetWidth,
            Duration = TimeSpan.FromMilliseconds(180),
            EasingFunction = new QuadraticEase { EasingMode = EasingMode.EaseOut }
        };
        ProgressFill.BeginAnimation(WidthProperty, animation);
    }

    public void ShowFinished(bool uninstalled)
    {
        StopIndeterminateAnimation();

        var trackWidth = ProgressTrack.ActualWidth > 0 ? ProgressTrack.ActualWidth : 424;
        ProgressFill.BeginAnimation(WidthProperty, null);
        ProgressFill.Width = trackWidth;
        PercentText.Text = "100%";

        if (uninstalled)
        {
            StatusText.Text = "Vault Toss has been uninstalled";
            FooterNote.Text = $"Removed cleanly from {_installPath}.";
        }
        else
        {
            StatusText.Text = "Vault Toss is installed";
            FooterNote.Text = "Installed permanently to Program Files.";
        }

        FinishButton.Content = "Finish";
        ActionRow.Visibility = Visibility.Visible;
        FinishButton.Focus();
    }

    public void ShowError(string message)
    {
        StopIndeterminateAnimation();
        StatusText.Text = message;
        PercentText.Text = "";
        FooterNote.Text = _isUninstall
            ? "You can retry uninstalling from Windows Installed apps."
            : "Close the installer and try running setup again.";
        FinishButton.Content = "Close";
        ActionRow.Visibility = Visibility.Visible;
        FinishButton.Focus();
    }

    private void StartIndeterminateAnimation()
    {
        _isIndeterminate = true;
        IndeterminateBar.Visibility = Visibility.Visible;
        ProgressFill.Width = 0;

        if (_indeterminateStoryboard != null)
        {
            _indeterminateStoryboard.Begin(this, true);
            return;
        }

        var trackWidth = ProgressTrack.ActualWidth > 0 ? ProgressTrack.ActualWidth : 424;
        var anim = new DoubleAnimation
        {
            From = -156,
            To = trackWidth + 16,
            Duration = TimeSpan.FromSeconds(1.25),
            RepeatBehavior = RepeatBehavior.Forever,
            EasingFunction = new SineEase { EasingMode = EasingMode.EaseInOut }
        };

        Storyboard.SetTarget(anim, IndeterminateTransform);
        Storyboard.SetTargetProperty(anim, new PropertyPath(TranslateTransform.XProperty));

        _indeterminateStoryboard = new Storyboard();
        _indeterminateStoryboard.Children.Add(anim);
        _indeterminateStoryboard.Begin(this, true);
    }

    private void StopIndeterminateAnimation()
    {
        _isIndeterminate = false;
        _indeterminateStoryboard?.Stop(this);
        IndeterminateBar.Visibility = Visibility.Collapsed;
    }

    private void ApplyEmbeddedInterIfAvailable()
    {
        try
        {
            var probe = Application.GetResourceStream(
                new Uri("pack://application:,,,/Fonts/Inter-Regular.ttf", UriKind.Absolute));
            if (probe != null)
            {
                FontFamily = new FontFamily(
                    new Uri("pack://application:,,,/Fonts/"),
                    "./#Inter, Inter, Segoe UI");
            }
        }
        catch
        {
            // Fall back cleanly to system-installed Inter or Segoe UI.
            FontFamily = new FontFamily("Inter, Segoe UI");
        }
    }

    private void OnWindowDrag(object sender, MouseButtonEventArgs e)
    {
        if (e.ButtonState == MouseButtonState.Pressed)
        {
            DragMove();
        }
    }

    private void OnFinishClick(object sender, RoutedEventArgs e)
    {
        FinishClicked?.Invoke(this, EventArgs.Empty);
    }
}
