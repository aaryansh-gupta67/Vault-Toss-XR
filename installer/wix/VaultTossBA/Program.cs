using WixToolset.BootstrapperApplicationApi;

namespace VaultTossBA;

public static class Program
{
    [STAThread]
    public static int Main()
    {
        var application = new VaultTossBootstrapper();
        ManagedBootstrapperApplication.Run(application);
        return 0;
    }
}
