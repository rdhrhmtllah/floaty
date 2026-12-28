using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.MemoryMappedFiles;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Forms;

internal sealed class PipFullscreen : NativeWindow, IDisposable
{
    private const int Style = -16, ExtendedStyle = -20;
    private const int CaptionAndResizeFrame = 0x00C40000;
    private const int Topmost = 0x00000008, WindowMenu = 0x00080000, NoRedirectionBitmap = 0x00200000;
    private const uint OwnerWindow = 4, ShowEvent = 0x8002;
    private const uint FrameChanged = 0x0020, PreserveOrder = 0x0004, KeepFocus = 0x0010,
        SkipChanging = 0x0400;
    private const int Hotkey = 0x0312, HotkeyId = 1, FrameHotkeyId = 2, MinimizeHotkeyId = 3;
    private const int ToggleMessage = 0x8031, CleanMessage = 0x8032, MinimizeMessage = 0x8033,
        SizingMessage = 0x8034;
    private const string ToggleEventName = @"Local\PiPSenjaFullscreen.Toggle";
    private const string CleanEventName = @"Local\PiPSenjaFullscreen.Clean";
    private const string MinimizeEventName = @"Local\PiPSenjaFullscreen.Minimize";
    private const string SizingEventName = @"Local\PiPSenjaFullscreen.Sizing";
    private const string SizingMapName = @"Local\PiPSenjaFullscreen.SizingData";
    private const string SizingMutexName = @"Local\PiPSenjaFullscreen.SizingLock";
    private const int DragMode = 2, GrowMode = 3, CornerMode = 4, OpacityMode = 5, ListenMode = 6;
    private const int Layered = 0x00080000, ClickThrough = 0x00000020;
    private const int SnapDistance = 22, SnapMargin = 10;
    // Global shortcuts, active only while the extension has a PiP window open.
    private const int FirstKeyId = 10, ThroughKeyId = 16;
    private static readonly string[] KeyNames = { "ready", "play", "back", "forward", "louder", "quieter", "next",
        "through-on", "through-off", "full-on", "full-off" };
    private const string CommandName = @"Local\PiPSenjaFullscreen.Command.";
    private const int CommandSlots = 16;
    private const int FullOn = 9, FullOff = 10, PageOffset = 100000;
    private const int EdgeLeft = 1, EdgeTop = 2, EdgeRight = 4, EdgeBottom = 8;
    private const uint NoSize = 0x0001;
    // The browser only starts this program for the extensions listed in the host file.
    private const string ExtensionOrigin = "chrome-extension://";
    private readonly NotifyIcon tray;
    private readonly ContextMenuStrip menu;
    private readonly EventWaitHandle toggleEvent;
    private readonly RegisteredWaitHandle toggleListener;
    private readonly EventWaitHandle cleanEvent;
    private readonly RegisteredWaitHandle cleanListener;
    private readonly EventWaitHandle minimizeEvent;
    private readonly RegisteredWaitHandle minimizeListener;
    private readonly EventWaitHandle sizingEvent;
    private readonly RegisteredWaitHandle sizingListener;
    private readonly MemoryMappedFile sizingMap;
    private readonly Mutex sizingLock;
    private readonly System.Windows.Forms.Timer layoutTimer;
    private readonly System.Windows.Forms.Timer cleanTimer;
    private readonly System.Windows.Forms.Timer sizingTimer;
    private IntPtr expandedWindow;
    private uint expandedOwner;
    private int savedStyle;
    private Bounds savedBounds;
    private Bounds fullscreenMonitor;
    private IntPtr croppedWindow;
    private IntPtr originalRegion;
    private bool cleanFloating;
    private int cleanAttempts;
    private IntPtr minimizedWindow;
    private int pendingSizingWidth, pendingSizingHeight, sizingAttempts;
    private bool pendingUserResize;
    private readonly System.Windows.Forms.Timer dragTimer;
    private IntPtr dragWindow;
    private int dragAnchorX, dragAnchorY, dragStartLeft, dragStartTop;
    private int growEdge, growInsetLeft, growInsetTop, growInsetRight, growInsetBottom;
    private double growRatio;
    private Bounds growStart, growContent, growArea;
    private bool growing;
    private int dragInsetLeft, dragInsetTop, dragInsetRight, dragInsetBottom;
    private IntPtr fadedWindow;
    private int fadedStyle, fadedPercent = 100;
    private bool clickThrough;
    private Process listener;
    private EventWaitHandle commandEvent;
    private MemoryMappedFile commandMap;
    private readonly System.Windows.Forms.Timer listenerTimer;
    private readonly System.Windows.Forms.Timer watchTimer;
    // In case the announcement of a new window was missed.
    private readonly System.Windows.Forms.Timer scanTimer;
    private readonly ShowCallback showCallback;
    private IntPtr showHook, watchedWindow, plainWindow;
    private Bounds watchedContent;
    private int watchAttempts, settling;
    private bool keepBar, wasPressed;

    [STAThread]
    private static void Main(string[] args)
    {
        if (args.Length > 0)
        {
            if (args[0].StartsWith(ExtensionOrigin, StringComparison.Ordinal)) HandleBrowserMessage();
            return;
        }
        bool created;
        using (var single = new Mutex(true, @"Local\PiPSenjaFullscreen", out created))
        {
            if (!created) return;
            try { SetProcessDpiAwarenessContext(new IntPtr(-4)); }
            catch (EntryPointNotFoundException) { SetProcessDPIAware(); }
            Application.EnableVisualStyles();
            using (var helper = new PipFullscreen())
            {
                if (helper.Start()) Application.Run();
            }
        }
    }

    private static void HandleBrowserMessage()
    {
        bool accepted = false;
        try
        {
            using (var input = new BinaryReader(Console.OpenStandardInput(), Encoding.UTF8))
            {
                int length = input.ReadInt32();
                if (length > 0 && length <= 128)
                {
                    var body = Encoding.UTF8.GetString(input.ReadBytes(length));
                    if (body == "{\"action\":\"listen\"}")
                    {
                        RelayCommands(input);
                        return;
                    }
                    var corner = Regex.Match(body, @"^\{""action"":""corner"",""corner"":([0-3])\}$");
                    if (corner.Success)
                        accepted = SignalResidentHelper(SizingEventName, CornerMode, int.Parse(corner.Groups[1].Value));
                    var opacity = Regex.Match(body, @"^\{""action"":""opacity"",""percent"":([0-9]{2,3}),""through"":([01])\}$");
                    if (opacity.Success)
                        accepted = SignalResidentHelper(SizingEventName, OpacityMode,
                            int.Parse(opacity.Groups[1].Value), int.Parse(opacity.Groups[2].Value));
                    // Makes sure the helper runs, and tells whether it hides the bar of a PiP window by itself.
                    if (body == "{\"action\":\"wake\"}") accepted = SignalResidentHelper(null) && PlainPipOpen();
                    if (body == "{\"action\":\"toggle\"}") accepted = SignalResidentHelper(ToggleEventName);
                    if (body == "{\"action\":\"clean\"}") accepted = SignalResidentHelper(CleanEventName);
                    if (body == "{\"action\":\"minimize\"}") accepted = SignalResidentHelper(MinimizeEventName);
                    var size = Regex.Match(body, @"^\{""action"":""(aspect|resize)"",""width"":([0-9]{1,5}),""height"":([0-9]{1,5})\}$");
                    if (size.Success)
                    {
                        int width = int.Parse(size.Groups[2].Value);
                        int height = int.Parse(size.Groups[3].Value);
                        if (width > 0 && width <= 16384 && height > 0 && height <= 16384)
                            accepted = SignalResidentHelper(SizingEventName, size.Groups[1].Value == "resize" ? 1 : 0, width, height);
                    }
                    var grow = Regex.Match(body, @"^\{""action"":""grow"",""x"":(-?[0-9]{1,6}),""y"":(-?[0-9]{1,6}),""edge"":([0-9]{1,2}),""width"":([0-9]{1,5}),""height"":([0-9]{1,5})\}$");
                    if (grow.Success)
                        accepted = SignalResidentHelper(SizingEventName, GrowMode,
                            int.Parse(grow.Groups[1].Value), int.Parse(grow.Groups[2].Value),
                            int.Parse(grow.Groups[3].Value), int.Parse(grow.Groups[4].Value), int.Parse(grow.Groups[5].Value));
                    var drag = Regex.Match(body, @"^\{""action"":""drag"",""x"":(-?[0-9]{1,6}),""y"":(-?[0-9]{1,6})\}$");
                    if (drag.Success)
                        accepted = SignalResidentHelper(SizingEventName, DragMode,
                            int.Parse(drag.Groups[1].Value), int.Parse(drag.Groups[2].Value));
                }
            }
            using (var output = new BinaryWriter(Console.OpenStandardOutput(), Encoding.UTF8))
            {
                byte[] reply = Encoding.UTF8.GetBytes(accepted ? "{\"ok\":true}" : "{\"ok\":false}");
                output.Write(reply.Length);
                output.Write(reply);
                output.Flush();
            }
        }
        catch (IOException) {}
    }

    // Browser side of the global shortcuts: stays connected while PiP is open and passes each key on.
    private static void RelayCommands(BinaryReader input)
    {
        int own;
        using (var process = Process.GetCurrentProcess()) own = process.Id;
        var closed = new ManualResetEvent(false);
        var reader = new Thread(() =>
        {
            try { while (input.BaseStream.ReadByte() >= 0) {} }
            catch (IOException) {}
            catch (ObjectDisposedException) {}
            closed.Set();
        }) { IsBackground = true };
        reader.Start();
        using (var signal = new EventWaitHandle(false, EventResetMode.AutoReset, CommandName + own))
        using (var map = MemoryMappedFile.CreateNew(CommandName + own + ".Data", 4 + CommandSlots * 4))
        using (var data = map.CreateViewAccessor())
        using (var output = Console.OpenStandardOutput())
        {
            int seen = 0;
            var handles = new WaitHandle[] { closed, signal };
            // The shared request slot holds one request, so ask again until the helper answers.
            for (int attempt = 0; attempt < 6 && data.ReadInt32(0) == 0; attempt++)
            {
                SignalResidentHelper(SizingEventName, ListenMode, own);
                if (WaitHandle.WaitAny(handles, 700) == 0) return;
            }
            while (true)
            {
                int total = data.ReadInt32(0);
                for (seen = Math.Max(seen, total - CommandSlots); seen < total; seen++)
                {
                    int code = data.ReadInt32(4 + seen % CommandSlots * 4);
                    if (code < 0 || code >= KeyNames.Length) continue;
                    byte[] body = Encoding.UTF8.GetBytes("{\"key\":\"" + KeyNames[code] + "\"}");
                    try
                    {
                        output.Write(BitConverter.GetBytes(body.Length), 0, 4);
                        output.Write(body, 0, body.Length);
                        output.Flush();
                    }
                    catch (IOException) { return; }
                }
                if (WaitHandle.WaitAny(handles) == 0) return;
            }
        }
    }

    private static bool SignalResidentHelper(string eventName, int mode = 0, int width = 0, int height = 0,
        int third = 0, int fourth = 0, int fifth = 0)
    {
        EventWaitHandle target;
        bool wakeOnly = eventName == null;
        if (wakeOnly) eventName = CleanEventName;
        if (!EventWaitHandle.TryOpenExisting(eventName, out target))
        {
            string exe = typeof(PipFullscreen).Assembly.Location;
            try { using (Process.Start(new ProcessStartInfo(exe) { UseShellExecute = false })) {} }
            catch (System.ComponentModel.Win32Exception) { return false; }
            for (int i = 0; i < 35 && target == null; i++)
            {
                Thread.Sleep(60);
                EventWaitHandle.TryOpenExisting(eventName, out target);
            }
        }
        if (target == null) return false;
        using (target)
        {
            if (wakeOnly) return true;
            if (eventName != SizingEventName) return target.Set();
            using (var mutex = Mutex.OpenExisting(SizingMutexName))
            using (var map = MemoryMappedFile.OpenExisting(SizingMapName))
            using (var data = map.CreateViewAccessor())
            {
                try
                {
                    try { if (!mutex.WaitOne(400)) return false; }
                    catch (AbandonedMutexException) {}
                    data.Write(0, mode);
                    data.Write(4, width);
                    data.Write(8, height);
                    data.Write(12, third);
                    data.Write(16, fourth);
                    data.Write(20, fifth);
                }
                finally
                {
                    try { mutex.ReleaseMutex(); } catch (ApplicationException) {}
                }
            }
            return target.Set();
        }
    }

    private PipFullscreen()
    {
        CreateHandle(new CreateParams { Caption = "Floaty Helper", Parent = new IntPtr(-3) });
        toggleEvent = new EventWaitHandle(false, EventResetMode.AutoReset, ToggleEventName);
        IntPtr messageWindow = Handle;
        toggleListener = ThreadPool.RegisterWaitForSingleObject(toggleEvent,
            (state, elapsed) => PostMessage(messageWindow, ToggleMessage, IntPtr.Zero, IntPtr.Zero),
            null, Timeout.Infinite, false);
        cleanEvent = new EventWaitHandle(false, EventResetMode.AutoReset, CleanEventName);
        cleanListener = ThreadPool.RegisterWaitForSingleObject(cleanEvent,
            (state, elapsed) => PostMessage(messageWindow, CleanMessage, IntPtr.Zero, IntPtr.Zero),
            null, Timeout.Infinite, false);
        minimizeEvent = new EventWaitHandle(false, EventResetMode.AutoReset, MinimizeEventName);
        minimizeListener = ThreadPool.RegisterWaitForSingleObject(minimizeEvent,
            (state, elapsed) => PostMessage(messageWindow, MinimizeMessage, IntPtr.Zero, IntPtr.Zero),
            null, Timeout.Infinite, false);
        sizingMap = MemoryMappedFile.CreateOrOpen(SizingMapName, 24);
        sizingLock = new Mutex(false, SizingMutexName);
        sizingEvent = new EventWaitHandle(false, EventResetMode.AutoReset, SizingEventName);
        sizingListener = ThreadPool.RegisterWaitForSingleObject(sizingEvent,
            (state, elapsed) => PostMessage(messageWindow, SizingMessage, IntPtr.Zero, IntPtr.Zero),
            null, Timeout.Infinite, false);
        sizingTimer = new System.Windows.Forms.Timer { Interval = 120 };
        sizingTimer.Tick += (s, e) =>
        {
            if (ApplySizing() || --sizingAttempts <= 0) sizingTimer.Stop();
        };
        dragTimer = new System.Windows.Forms.Timer { Interval = 8 };
        dragTimer.Tick += (s, e) => FollowDrag();
        listenerTimer = new System.Windows.Forms.Timer { Interval = 500 };
        listenerTimer.Tick += (s, e) => { if (listener == null || listener.HasExited) StopListening(); };
        watchTimer = new System.Windows.Forms.Timer { Interval = 90 };
        watchTimer.Tick += (s, e) => WatchPlainPip();
        scanTimer = new System.Windows.Forms.Timer { Interval = 1000 };
        scanTimer.Tick += (s, e) => FindPlainPip();
        showCallback = (hook, kind, window, item, child, thread, time) =>
        {
            if (item == 0 && window != watchedWindow && IsPlainPip(window)) StartWatching(window);
        };
        cleanTimer = new System.Windows.Forms.Timer { Interval = 100 };
        cleanTimer.Tick += (s, e) =>
        {
            if (expandedWindow != IntPtr.Zero || CleanFloatingWindow() || --cleanAttempts <= 0)
                cleanTimer.Stop();
        };
        layoutTimer = new System.Windows.Forms.Timer { Interval = 100 };
        layoutTimer.Tick += (s, e) =>
        {
            layoutTimer.Stop();
            if (expandedWindow != IntPtr.Zero && IsWindow(expandedWindow))
                AlignFullscreen(expandedWindow);
            else if (cleanFloating && IsWindow(croppedWindow))
                HideFrame(croppedWindow);
        };
        menu = new ContextMenuStrip();
        menu.Items.Add("Layar penuh / kembali", null, (s, e) => Toggle());
        menu.Items.Add("Sembunyikan / tampilkan bar", null, (s, e) => ToggleFrame());
        menu.Items.Add("Minimalkan / tampilkan PiP", null, (s, e) => ToggleMinimized());
        menu.Items.Add("Matikan transparan dan tembus klik", null, (s, e) => Fade(100, false));
        menu.Items.Add("Kembalikan ukuran PiP", null, (s, e) => Restore());
        menu.Items.Add("Keluar dari Floaty", null, (s, e) => Application.ExitThread());
        tray = new NotifyIcon
        {
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath) ?? SystemIcons.Application,
            Text = "Floaty | Ctrl+Alt+F",
            ContextMenuStrip = menu
        };
        tray.DoubleClick += (s, e) => Toggle();
    }

    private bool Start()
    {
        tray.Visible = true;
        bool shortcut = RegisterHotKey(Handle, HotkeyId, 0x4003, (uint)Keys.F);
        RegisterHotKey(Handle, FrameHotkeyId, 0x4003, (uint)Keys.H);
        RegisterHotKey(Handle, MinimizeHotkeyId, 0x4003, (uint)Keys.M);
        showHook = SetWinEventHook(ShowEvent, ShowEvent, IntPtr.Zero, showCallback, 0, 0, 0);
        FindPlainPip();
        scanTimer.Start();
        // The browser starts the helper by itself, so it only speaks up when something is wrong.
        if (!shortcut) Tell("Ctrl+Alt+F sudah dipakai aplikasi lain. Klik dua kali ikon tray untuk mengubah ukuran PiP.");
        return true;
    }

    protected override void WndProc(ref Message message)
    {
        if (message.Msg == ToggleMessage ||
            (message.Msg == Hotkey && message.WParam.ToInt32() == HotkeyId))
            Toggle();
        if (message.Msg == Hotkey && message.WParam.ToInt32() == FrameHotkeyId)
            ToggleFrame();
        if (message.Msg == MinimizeMessage ||
            (message.Msg == Hotkey && message.WParam.ToInt32() == MinimizeHotkeyId))
            ToggleMinimized();
        if (message.Msg == Hotkey && message.WParam.ToInt32() >= FirstKeyId && message.WParam.ToInt32() < ThroughKeyId)
            SendCommand(message.WParam.ToInt32() - FirstKeyId + 1);
        if (message.Msg == Hotkey && message.WParam.ToInt32() == ThroughKeyId)
            Fade(fadedWindow != IntPtr.Zero && IsWindow(fadedWindow) ? fadedPercent : 100, !clickThrough);
        if (message.Msg == SizingMessage)
            ReadSizing();
        if (message.Msg == CleanMessage && (expandedWindow == IntPtr.Zero || !IsWindow(expandedWindow)))
        {
            expandedWindow = IntPtr.Zero;
            if (!CleanFloatingWindow())
            {
                // Dia can take a few seconds to attach the page to a new PiP window.
                cleanAttempts = 40;
                cleanTimer.Start();
            }
        }
        base.WndProc(ref message);
    }

    private void ReadSizing()
    {
        int mode = 0, first = 0, second = 0, third = 0, fourth = 0, fifth = 0;
        try
        {
            try { if (!sizingLock.WaitOne(80)) return; }
            catch (AbandonedMutexException) {}
            using (var data = sizingMap.CreateViewAccessor())
            {
                mode = data.ReadInt32(0);
                first = data.ReadInt32(4);
                second = data.ReadInt32(8);
                third = data.ReadInt32(12);
                fourth = data.ReadInt32(16);
                fifth = data.ReadInt32(20);
            }
        }
        finally
        {
            try { sizingLock.ReleaseMutex(); } catch (ApplicationException) {}
        }
        if (mode == DragMode)
        {
            StartDrag(first, second);
            return;
        }
        if (mode == GrowMode)
        {
            StartGrow(first, second, third, fourth, fifth);
            return;
        }
        if (mode == CornerMode)
        {
            MoveToCorner(first);
            return;
        }
        if (mode == OpacityMode)
        {
            Fade(Math.Max(20, Math.Min(100, first)), second == 1);
            return;
        }
        if (mode == ListenMode)
        {
            StartListening(first);
            return;
        }
        pendingUserResize = mode == 1;
        pendingSizingWidth = first;
        pendingSizingHeight = second;
        sizingTimer.Stop();
        if (!ApplySizing())
        {
            sizingAttempts = 30;
            sizingTimer.Start();
        }
    }

    private bool ApplySizing()
    {
        if (pendingSizingWidth <= 0 || pendingSizingHeight <= 0 ||
            (expandedWindow != IntPtr.Zero && IsWindow(expandedWindow))) return true;
        var window = FindTarget();
        Bounds outer, content;
        if (window == IntPtr.Zero || !GetWindowRect(window, out outer) || !FindPlayerRect(window, out content))
            return false;
        var monitor = new MonitorInfo { Size = Marshal.SizeOf(typeof(MonitorInfo)) };
        if (!GetMonitorInfo(MonitorFromWindow(window, 2), ref monitor)) return false;
        var screen = monitor.WorkArea;
        int left = Math.Max(0, content.Left - outer.Left);
        int top = Math.Max(0, content.Top - outer.Top);
        int right = Math.Max(0, outer.Right - content.Right);
        int bottom = Math.Max(0, outer.Bottom - content.Bottom);
        double ratio = (double)pendingSizingWidth / pendingSizingHeight;
        if (ratio < 0.15 || ratio > 8) return true;
        if (!pendingUserResize && Math.Abs(content.Width - content.Height * ratio) <= 2) return true;
        double width = pendingUserResize ? pendingSizingWidth : Math.Sqrt((double)content.Width * content.Height * ratio);
        double upper = Math.Min(screen.Width - left - right, (screen.Height - top - bottom) * ratio);
        if (upper <= 0) return true;
        double lower = Math.Min(upper, Math.Max(180, 96 * ratio));
        int wantedWidth = (int)Math.Round(Math.Max(lower, Math.Min(upper, width)));
        int wantedHeight = (int)Math.Round(wantedWidth / ratio);
        int windowWidth = wantedWidth + left + right;
        int windowHeight = wantedHeight + top + bottom;
        // A window parked at the right or bottom edge stays there when its size changes.
        int wantedLeft = Math.Abs(content.Right - (screen.Right - SnapMargin)) <= 12 ? outer.Right - windowWidth : outer.Left;
        int wantedTop = Math.Abs(content.Bottom - (screen.Bottom - SnapMargin)) <= 12 ? outer.Bottom - windowHeight : outer.Top;
        int x = Math.Max(screen.Left - left, Math.Min(wantedLeft, screen.Right + right - windowWidth));
        int y = Math.Max(screen.Top - top, Math.Min(wantedTop, screen.Bottom + bottom - windowHeight));
        if (!SetWindowPos(window, IntPtr.Zero, x, y, windowWidth, windowHeight,
            PreserveOrder | KeepFocus | SkipChanging)) return false;
        if (cleanFloating && croppedWindow == window)
        {
            HideFrame(window);
            layoutTimer.Stop();
            layoutTimer.Start();
        }
        return true;
    }

    private void StartListening(int process)
    {
        if (listener != null && !listener.HasExited && listener.Id == process) return;
        StopListening();
        try
        {
            listener = Process.GetProcessById(process);
            commandEvent = EventWaitHandle.OpenExisting(CommandName + process);
            commandMap = MemoryMappedFile.OpenExisting(CommandName + process + ".Data");
        }
        catch (Exception error)
        {
            if (!(error is ArgumentException || error is IOException || error is WaitHandleCannotBeOpenedException ||
                error is UnauthorizedAccessException || error is InvalidOperationException)) throw;
            StopListening();
            return;
        }
        // 0x4000 stops Play and Next from repeating while the keys are held.
        RegisterHotKey(Handle, FirstKeyId, 0x4003, (uint)Keys.P);
        RegisterHotKey(Handle, FirstKeyId + 1, 0x0003, (uint)Keys.Left);
        RegisterHotKey(Handle, FirstKeyId + 2, 0x0003, (uint)Keys.Right);
        RegisterHotKey(Handle, FirstKeyId + 3, 0x0003, (uint)Keys.Up);
        RegisterHotKey(Handle, FirstKeyId + 4, 0x0003, (uint)Keys.Down);
        RegisterHotKey(Handle, FirstKeyId + 5, 0x4003, (uint)Keys.N);
        RegisterHotKey(Handle, ThroughKeyId, 0x4003, (uint)Keys.T);
        listenerTimer.Start();
        SendCommand(0);
        SendCommand(expandedWindow != IntPtr.Zero && IsWindowVisible(expandedWindow) ? FullOn : FullOff);
    }

    private void StopListening()
    {
        listenerTimer.Stop();
        for (int id = FirstKeyId; id <= ThroughKeyId; id++) UnregisterHotKey(Handle, id);
        if (commandMap != null) commandMap.Dispose();
        if (commandEvent != null) commandEvent.Dispose();
        if (listener != null) listener.Dispose();
        commandMap = null;
        commandEvent = null;
        listener = null;
        // Never leave a window that ignores clicks without its shortcut.
        if (clickThrough && IsWindow(fadedWindow)) Fade(fadedPercent, false);
        clickThrough = false;
    }

    private void SendCommand(int code)
    {
        if (commandMap == null) return;
        using (var data = commandMap.CreateViewAccessor())
        {
            int total = data.ReadInt32(0);
            data.Write(4 + total % CommandSlots * 4, code);
            Thread.MemoryBarrier();
            data.Write(0, total + 1);
        }
        commandEvent.Set();
    }

    // Window opacity, and optionally letting clicks fall through to the window below.
    private void Fade(int percent, bool through)
    {
        var window = fadedWindow != IntPtr.Zero && IsWindow(fadedWindow) ? fadedWindow : FindTarget();
        if (window == IntPtr.Zero)
        {
            fadedWindow = IntPtr.Zero;
            fadedPercent = 100;
            clickThrough = false;
            return;
        }
        if (window != fadedWindow)
        {
            fadedWindow = window;
            fadedStyle = GetWindowLong(window, ExtendedStyle);
            fadedPercent = 100;
            clickThrough = false;
        }
        bool changed = through != clickThrough;
        fadedPercent = percent;
        clickThrough = through;
        int style = GetWindowLong(window, ExtendedStyle) & ~(Layered | ClickThrough);
        if (percent >= 100 && !through)
        {
            SetWindowLong(window, ExtendedStyle, style | (fadedStyle & (Layered | ClickThrough)));
            fadedWindow = IntPtr.Zero;
        }
        else
        {
            SetWindowLong(window, ExtendedStyle, style | Layered | (through ? ClickThrough : 0));
            SetLayeredWindowAttributes(window, 0, (byte)(percent * 255 / 100), 2);
        }
        if (changed) SendCommand(through ? 7 : 8);
    }

    // Distance from the window's outer edge to the part the user sees.
    private void ReadInsets(IntPtr window, Bounds outer)
    {
        Bounds content;
        dragInsetLeft = dragInsetTop = dragInsetRight = dragInsetBottom = 0;
        if (!cleanFloating || croppedWindow != window || !FindPlayerRect(window, out content)) return;
        dragInsetLeft = Math.Max(0, content.Left - outer.Left);
        dragInsetTop = Math.Max(0, content.Top - outer.Top);
        dragInsetRight = Math.Max(0, outer.Right - content.Right);
        dragInsetBottom = Math.Max(0, outer.Bottom - content.Bottom);
    }

    private void MoveToCorner(int corner)
    {
        var window = FindTarget();
        Bounds outer;
        var monitor = new MonitorInfo { Size = Marshal.SizeOf(typeof(MonitorInfo)) };
        if (window == IntPtr.Zero || window == expandedWindow || !GetWindowRect(window, out outer) ||
            !GetMonitorInfo(MonitorFromWindow(window, 2), ref monitor)) return;
        ReadInsets(window, outer);
        var area = monitor.WorkArea;
        int left = corner % 2 == 0 ? area.Left + SnapMargin - dragInsetLeft
            : area.Right - SnapMargin + dragInsetRight - outer.Width;
        int top = corner < 2 ? area.Top + SnapMargin - dragInsetTop
            : area.Bottom - SnapMargin + dragInsetBottom - outer.Height;
        SetWindowPos(window, IntPtr.Zero, left, top, 0, 0, NoSize | PreserveOrder | KeepFocus | SkipChanging);
    }

    // Pulls one axis of a dragged window to the screen edge when it comes close.
    private static int Snap(int position, int size, int insetStart, int insetEnd, int areaStart, int areaEnd)
    {
        int start = areaStart + SnapMargin - insetStart;
        int end = areaEnd - SnapMargin + insetEnd - size;
        if (Math.Abs(position - start) <= SnapDistance) return start;
        if (Math.Abs(position - end) <= SnapDistance) return end;
        return position;
    }

    // Moves the PiP window with the cursor while the left button stays down. The extension sends
    // where the press started, so the window keeps its offset under the cursor.
    // The extension counts from the corner of its page, marked by PageOffset, because Brave hides
    // the real screen position from pages.
    private static void FromPage(IntPtr window, ref int x, ref int y)
    {
        Bounds content;
        if (x < PageOffset || y < PageOffset || window == IntPtr.Zero || !FindPlayerRect(window, out content)) return;
        x += content.Left - PageOffset;
        y += content.Top - PageOffset;
    }

    private void StartDrag(int x, int y)
    {
        growing = false;
        var window = FindTarget();
        Bounds start;
        FromPage(window, ref x, ref y);
        if (window == IntPtr.Zero || window == expandedWindow || !GetWindowRect(window, out start) ||
            (GetAsyncKeyState(0x01) & 0x8000) == 0) return;
        Point cursor;
        if (!GetCursorPos(out cursor)) return;
        bool trusted = Math.Abs(cursor.X - x) < 240 && Math.Abs(cursor.Y - y) < 240;
        dragWindow = window;
        dragAnchorX = trusted ? x : cursor.X;
        dragAnchorY = trusted ? y : cursor.Y;
        dragStartLeft = start.Left;
        dragStartTop = start.Top;
        ReadInsets(window, start);
        dragTimer.Start();
        FollowDrag();
    }

    private void FollowDrag()
    {
        Point cursor;
        if (dragWindow == IntPtr.Zero || !IsWindow(dragWindow) || (GetAsyncKeyState(0x01) & 0x8000) == 0 ||
            !GetCursorPos(out cursor))
        {
            dragTimer.Stop();
            dragWindow = IntPtr.Zero;
            if (growing && cleanFloating)
            {
                layoutTimer.Stop();
                layoutTimer.Start();
            }
            growing = false;
            return;
        }
        if (growing)
        {
            FollowGrow(cursor.X - dragAnchorX, cursor.Y - dragAnchorY);
            return;
        }
        int left = dragStartLeft + cursor.X - dragAnchorX;
        int top = dragStartTop + cursor.Y - dragAnchorY;
        Bounds outer;
        var monitor = new MonitorInfo { Size = Marshal.SizeOf(typeof(MonitorInfo)) };
        // Holding Ctrl moves the window freely.
        if ((GetAsyncKeyState(0x11) & 0x8000) == 0 && GetWindowRect(dragWindow, out outer) &&
            GetMonitorInfo(MonitorFromPoint(cursor, 2), ref monitor))
        {
            var area = monitor.WorkArea;
            left = Snap(left, outer.Width, dragInsetLeft, dragInsetRight, area.Left, area.Right);
            top = Snap(top, outer.Height, dragInsetTop, dragInsetBottom, area.Top, area.Bottom);
        }
        SetWindowPos(dragWindow, IntPtr.Zero, left, top, 0, 0, NoSize | PreserveOrder | KeepFocus | SkipChanging);
    }

    // Resizes the PiP window from an edge or corner while the left button stays down, keeping the
    // video's aspect ratio and the opposite edge in place.
    private void StartGrow(int x, int y, int edge, int videoWidth, int videoHeight)
    {
        var window = FindTarget();
        Bounds outer, content;
        if (window == IntPtr.Zero || window == expandedWindow || (edge & 15) == 0 ||
            !GetWindowRect(window, out outer) || !FindPlayerRect(window, out content) ||
            (GetAsyncKeyState(0x01) & 0x8000) == 0) return;
        var monitor = new MonitorInfo { Size = Marshal.SizeOf(typeof(MonitorInfo)) };
        Point cursor;
        if (!GetMonitorInfo(MonitorFromWindow(window, 2), ref monitor) || !GetCursorPos(out cursor)) return;
        double ratio = videoWidth > 0 && videoHeight > 0 ? (double)videoWidth / videoHeight
            : (double)content.Width / content.Height;
        if (ratio < 0.15 || ratio > 8) return;
        FromPage(window, ref x, ref y);
        bool trusted = Math.Abs(cursor.X - x) < 240 && Math.Abs(cursor.Y - y) < 240;
        dragWindow = window;
        dragAnchorX = trusted ? x : cursor.X;
        dragAnchorY = trusted ? y : cursor.Y;
        growEdge = edge;
        growRatio = ratio;
        growStart = outer;
        growContent = content;
        growArea = monitor.WorkArea;
        growInsetLeft = Math.Max(0, content.Left - outer.Left);
        growInsetTop = Math.Max(0, content.Top - outer.Top);
        growInsetRight = Math.Max(0, outer.Right - content.Right);
        growInsetBottom = Math.Max(0, outer.Bottom - content.Bottom);
        growing = true;
        dragTimer.Start();
        FollowDrag();
    }

    private void FollowGrow(int dx, int dy)
    {
        bool horizontal = (growEdge & (EdgeLeft | EdgeRight)) != 0;
        bool vertical = (growEdge & (EdgeTop | EdgeBottom)) != 0;
        int sx = (growEdge & EdgeLeft) != 0 ? -1 : 1;
        int sy = (growEdge & EdgeTop) != 0 ? -1 : 1;
        double byWidth = growContent.Width + sx * dx;
        double byHeight = (growContent.Height + sy * dy) * growRatio;
        double width = horizontal && vertical
            ? (Math.Abs(byWidth - growContent.Width) >= Math.Abs(byHeight - growContent.Width) ? byWidth : byHeight)
            : horizontal ? byWidth : byHeight;
        int insetsX = growInsetLeft + growInsetRight;
        int insetsY = growInsetTop + growInsetBottom;
        double upper = Math.Min(growArea.Width - insetsX, (growArea.Height - insetsY) * growRatio);
        double lower = Math.Min(upper, Math.Max(160, 90 * growRatio));
        int contentWidth = (int)Math.Round(Math.Max(lower, Math.Min(upper, width)));
        int contentHeight = (int)Math.Round(contentWidth / growRatio);
        int windowWidth = contentWidth + insetsX;
        int windowHeight = contentHeight + insetsY;
        int left = (growEdge & EdgeLeft) != 0 ? growStart.Right - windowWidth : growStart.Left;
        int top = (growEdge & EdgeTop) != 0 ? growStart.Bottom - windowHeight : growStart.Top;
        if (!SetWindowPos(dragWindow, IntPtr.Zero, left, top, windowWidth, windowHeight,
            PreserveOrder | KeepFocus | SkipChanging)) return;
        if (cleanFloating && croppedWindow == dragWindow)
        {
            var visible = new Bounds { Left = left + growInsetLeft, Top = top + growInsetTop,
                Right = left + growInsetLeft + contentWidth, Bottom = top + growInsetTop + contentHeight };
            Crop(dragWindow, visible, new Bounds { Left = left, Top = top, Right = left + windowWidth, Bottom = top + windowHeight });
        }
    }

    private void Toggle()
    {
        if (expandedWindow != IntPtr.Zero && IsWindow(expandedWindow))
        {
            Restore();
            return;
        }
        expandedWindow = IntPtr.Zero;
        var window = FindTarget();
        Bounds original;
        uint owner;
        if (window == IntPtr.Zero || !GetWindowRect(window, out original) ||
            !IsBrowserPip(window, out owner))
        {
            Tell("Buka PiP di Noe, Dia, Brave, atau Chrome. Jika ada beberapa jendela PiP, klik jendela yang ingin diperbesar.");
            return;
        }
        var monitor = new MonitorInfo { Size = Marshal.SizeOf(typeof(MonitorInfo)) };
        if (!GetMonitorInfo(MonitorFromWindow(window, 2), ref monitor))
        {
            Tell("Layar tempat PiP berada tidak dapat dibaca.");
            return;
        }
        expandedWindow = window;
        expandedOwner = owner;
        savedBounds = original;
        savedStyle = GetWindowLong(window, Style);
        fullscreenMonitor = monitor.Screen;
        SetWindowLong(window, Style, savedStyle & ~CaptionAndResizeFrame);
        bool moved = AlignFullscreen(window);
        Bounds actual;
        if (!moved || !GetWindowRect(window, out actual) ||
            actual.Width < fullscreenMonitor.Width - 24 ||
            actual.Height < fullscreenMonitor.Height - 24)
        {
            Restore();
            Tell("Browser atau Windows membatasi ukuran jendela PiP ini. Ukuran awal dikembalikan.");
        }
        else
        {
            SendCommand(FullOn);
            layoutTimer.Stop();
            layoutTimer.Start();
        }
    }

    private bool AlignFullscreen(IntPtr window)
    {
        Bounds outer, content = new Bounds();
        bool measured = GetWindowRect(window, out outer) && FindPlayerRect(window, out content);
        if (!measured) content = outer;
        int left = Math.Max(0, content.Left - outer.Left);
        int top = Math.Max(0, content.Top - outer.Top);
        int right = Math.Max(0, outer.Right - content.Right);
        int bottom = Math.Max(0, outer.Bottom - content.Bottom);
        var screen = fullscreenMonitor;
        bool moved = SetWindowPos(window, IntPtr.Zero, screen.Left - left, screen.Top - top,
            screen.Width + left + right, screen.Height + top + bottom,
            PreserveOrder | KeepFocus | FrameChanged | SkipChanging);
        if (moved && measured && GetWindowRect(window, out outer))
            Crop(window, screen, outer);
        return moved;
    }

    private void ToggleFrame()
    {
        cleanTimer.Stop();
        if (expandedWindow != IntPtr.Zero) return;
        if (cleanFloating && IsWindow(croppedWindow))
        {
            keepBar = true;
            ResetCrop();
            return;
        }
        keepBar = false;
        CleanFloatingWindow();
    }

    // A site such as Google Meet can open its own PiP window, for which no extension asks to hide the bar.
    // Dia draws every PiP window without one, so do the same for each PiP window of Noe, Brave and Chrome.
    private static bool IsPlainPip(IntPtr window)
    {
        if (window == IntPtr.Zero || (GetWindowLong(window, ExtendedStyle) & Topmost) == 0 ||
            (GetWindowLong(window, Style) & WindowMenu) == 0 || GetWindow(window, OwnerWindow) != IntPtr.Zero) return false;
        var name = new StringBuilder(72);
        if (GetClassName(window, name, name.Capacity) == 0 ||
            !name.ToString().StartsWith("Chrome_WidgetWin_", StringComparison.Ordinal)) return false;
        uint owner;
        GetWindowThreadProcessId(window, out owner);
        return IsChromium(NameOfProcess(owner));
    }

    private static bool IsChromium(string process)
    {
        return Array.IndexOf(new[] { "noe", "brave", "chrome" }, process.ToLowerInvariant()) >= 0;
    }

    // Process.ProcessName reads the list of all processes each time, too heavy for a repeated check.
    private static string NameOfProcess(uint id)
    {
        IntPtr process = id == 0 ? IntPtr.Zero : OpenProcess(0x1000, false, id);
        if (process == IntPtr.Zero) return "";
        try
        {
            var path = new StringBuilder(1024);
            int length = path.Capacity;
            return QueryFullProcessImageName(process, 0, path, ref length) ? Path.GetFileNameWithoutExtension(path.ToString()) : "";
        }
        finally { CloseHandle(process); }
    }

    private static bool PlainPipOpen()
    {
        bool found = false;
        for (int attempt = 0; attempt < 15 && !found; attempt++)
        {
            if (attempt > 0) Thread.Sleep(100);
            EnumWindows((window, unused) => !(found = IsWindowVisible(window) && IsPlainPip(window)), IntPtr.Zero);
        }
        return found;
    }

    private void FindPlainPip()
    {
        if (watchedWindow != IntPtr.Zero && IsWindow(watchedWindow)) return;
        EnumWindows((window, unused) =>
        {
            if (!IsWindowVisible(window) || !IsPlainPip(window)) return true;
            StartWatching(window);
            return false;
        }, IntPtr.Zero);
    }

    private void StartWatching(IntPtr window)
    {
        watchedWindow = window;
        watchedContent = new Bounds();
        watchAttempts = 200;
        settling = 60;
        keepBar = false;
        // Quick at first, so that the bar is gone before it is noticed.
        watchTimer.Interval = 15;
        watchTimer.Start();
        WatchPlainPip();
    }

    private void WatchPlainPip()
    {
        var window = watchedWindow;
        if (!IsWindow(window))
        {
            watchTimer.Stop();
            watchedWindow = IntPtr.Zero;
            if (croppedWindow == window) ResetCrop();
            return;
        }
        // A window that was closed while it filled the screen.
        if (expandedWindow != IntPtr.Zero && !IsWindowVisible(expandedWindow)) expandedWindow = IntPtr.Zero;
        if (keepBar || expandedWindow != IntPtr.Zero || !IsWindowVisible(window) || IsIconic(window)) return;
        Bounds outer, content;
        bool measured = GetWindowRect(window, out outer) & FindPlayerRect(window, out content);
        bool pressed = GetAsyncKeyState(1) < 0, justPressed = pressed && !wasPressed;
        wasPressed = pressed;
        bool near = measured && NearEdge(content);
        if (near && justPressed && dragWindow == IntPtr.Zero) GrabEdge(window);
        // The window is being moved or sized.
        if (pressed) return;
        if (!measured)
        {
            // It is no PiP window after all.
            if (watchedContent.Width == 0 && --watchAttempts <= 0) { watchTimer.Stop(); watchedWindow = IntPtr.Zero; }
            return;
        }
        int pace = near || settling > 0 ? 15 : 90;
        if (settling > 0) settling--;
        if (watchTimer.Interval != pace) watchTimer.Interval = pace;
        bool hidden = cleanFloating && croppedWindow == window;
        bool changed = content.Left - outer.Left != watchedContent.Left || content.Top - outer.Top != watchedContent.Top ||
            content.Width != watchedContent.Width || content.Height != watchedContent.Height;
        // Chromium drops the cut when the window frame changes, for example right after PlainFrame.
        Bounds cut;
        bool lost = hidden && (GetWindowRgnBox(window, out cut) == 0 || cut.Top < content.Top - outer.Top ||
            HasMica(window));
        if (!hidden || changed || lost)
        {
            if (!hidden) PlainFrame(window, true);
            cleanFloating = HideFrame(window);
            if (!cleanFloating) PlainFrame(window, false);
            else PlainFrame(window, true);
        }
        watchedContent = new Bounds { Left = content.Left - outer.Left, Top = content.Top - outer.Top,
            Right = content.Right - outer.Left, Bottom = content.Bottom - outer.Top };
    }

    // Chromium keeps the outermost pixels of the page for its window frame. With the frame cut away nothing answers
    // there: the page gets no press and Windows does not size the window. So the helper sizes it from there.
    private static bool NearEdge(Bounds content)
    {
        Point cursor;
        if (!GetCursorPos(out cursor) || cursor.X < content.Left || cursor.X >= content.Right ||
            cursor.Y < content.Top || cursor.Y >= content.Bottom) return false;
        return Math.Min(Math.Min(cursor.X - content.Left, content.Right - cursor.X),
            Math.Min(cursor.Y - content.Top, content.Bottom - cursor.Y)) <= 32;
    }

    private void GrabEdge(IntPtr window)
    {
        Point cursor;
        IntPtr hit;
        if (!GetCursorPos(out cursor) || GetAncestor(WindowFromPoint(cursor), 2) != window ||
            SendMessageTimeout(window, 0x0084, IntPtr.Zero, new IntPtr((cursor.Y << 16) | (cursor.X & 0xffff)),
                2, 60, out hit) == IntPtr.Zero) return;
        // From HTLEFT (10) to HTBOTTOMRIGHT (17).
        int[] edges = { EdgeLeft, EdgeRight, EdgeTop, EdgeTop | EdgeLeft, EdgeTop | EdgeRight,
            EdgeBottom, EdgeBottom | EdgeLeft, EdgeBottom | EdgeRight };
        int index = hit.ToInt32() - 10;
        if (index >= 0 && index < edges.Length) StartGrow(cursor.X, cursor.Y, edges[index], 0, 0);
    }

    private bool CleanFloatingWindow()
    {
        var target = FindTarget();
        if (target == IntPtr.Zero || !HideFrame(target)) return false;
        cleanFloating = true;
        return true;
    }

    private void ToggleMinimized()
    {
        if (RestoreMinimized()) return;
        var target = FindTarget();
        if (target != IntPtr.Zero)
        {
            minimizedWindow = target;
            ShowWindow(target, 6);
        }
    }

    private bool RestoreMinimized()
    {
        var target = minimizedWindow;
        minimizedWindow = IntPtr.Zero;
        if (target == IntPtr.Zero || !IsWindow(target) || !IsIconic(target)) return false;
        ShowWindow(target, 9);
        layoutTimer.Start();
        return true;
    }

    private bool HideFrame(IntPtr window)
    {
        Bounds outer, content;
        return GetWindowRect(window, out outer) && FindPlayerRect(window, out content) &&
            Crop(window, content, outer);
    }

    private static bool FindPlayerRect(IntPtr window, out Bounds result)
    {
        Bounds best = new Bounds();
        EnumChildWindows(window, (child, unused) =>
        {
            if (!IsWindowVisible(child)) return true;
            var name = new StringBuilder(72);
            Bounds rect;
            if (GetClassName(child, name, name.Capacity) != 0 &&
                name.ToString() == "Chrome_RenderWidgetHostHWND" &&
                GetWindowRect(child, out rect) && rect.Width > 0 && rect.Height > 0 &&
                (long)rect.Width * rect.Height > (long)best.Width * best.Height)
                best = rect;
            return true;
        }, IntPtr.Zero);
        result = best;
        return best.Width > 0 && best.Height > 0;
    }

    private bool Crop(IntPtr window, Bounds target, Bounds outer)
    {
        if (croppedWindow != window)
        {
            LeaveCrop();
            croppedWindow = window;
            originalRegion = CreateRectRgn(0, 0, 0, 0);
            Bounds existing, player;
            if (originalRegion != IntPtr.Zero &&
                (GetWindowRgn(window, originalRegion) == 0 ||
                 (GetWindowRgnBox(window, out existing) != 0 && FindPlayerRect(window, out player) &&
                  existing.Top > 0 && Math.Abs(existing.Left - (player.Left - outer.Left)) <= 1 &&
                  Math.Abs(existing.Top - (player.Top - outer.Top)) <= 1 &&
                  Math.Abs(existing.Width - player.Width) <= 2 && Math.Abs(existing.Height - player.Height) <= 2)))
            {
                DeleteObject(originalRegion);
                originalRegion = IntPtr.Zero;
            }
        }
        // Rounded like other windows, but not when the picture fills the screen. One pixel less on each side:
        // at a scale such as 125% the outermost ones are not painted and show as a thin line.
        bool round = window == watchedWindow && window != expandedWindow;
        var region = round
            ? CreateRoundRectRgn(target.Left - outer.Left + 1, target.Top - outer.Top + 1,
                target.Right - outer.Left, target.Bottom - outer.Top, 18, 18)
            : CreateRectRgn(target.Left - outer.Left, target.Top - outer.Top,
                target.Right - outer.Left, target.Bottom - outer.Top);
        if (region == IntPtr.Zero) return false;
        if (SetWindowRgn(window, region, true) != 0) return true;
        DeleteObject(region);
        return false;
    }

    // Such windows have no surface of their own. Windows fills their frame with its Mica backdrop, also where it was
    // cut away: a dark bar would stay.
    private static bool HasMica(IntPtr window)
    {
        int backdrop;
        return (GetWindowLong(window, ExtendedStyle) & NoRedirectionBitmap) != 0 &&
            DwmGetWindowAttribute(window, 38, out backdrop, 4) == 0 && backdrop != 1;
    }

    // Windows draws its outline and shadow around the whole window, also where the bar was cut away.
    private void PlainFrame(IntPtr window, bool plain)
    {
        if (plain ? plainWindow == window && !HasMica(window) : plainWindow != window || window == IntPtr.Zero) return;
        if (plain && plainWindow != window && !IsPlainPip(plainWindow)) PlainFrame(plainWindow, false);
        int backdrop = plain ? 1 : 2;
        if ((GetWindowLong(window, ExtendedStyle) & NoRedirectionBitmap) != 0)
            DwmSetWindowAttribute(window, 38, ref backdrop, 4);
        int policy = plain ? 1 : 0, corners = plain ? 1 : 0, border = plain ? -2 : -1;
        DwmSetWindowAttribute(window, 2, ref policy, 4);
        DwmSetWindowAttribute(window, 33, ref corners, 4);
        DwmSetWindowAttribute(window, 34, ref border, 4);
        plainWindow = plain ? window : IntPtr.Zero;
    }

    // With PiP open in two browsers, the first window stays as it is while the second one is tidied.
    private void LeaveCrop()
    {
        if (!IsPlainPip(croppedWindow))
        {
            ResetCrop();
            return;
        }
        if (originalRegion != IntPtr.Zero) DeleteObject(originalRegion);
        originalRegion = IntPtr.Zero;
        croppedWindow = IntPtr.Zero;
        cleanFloating = false;
    }

    private void ResetCrop()
    {
        PlainFrame(plainWindow, false);
        if (croppedWindow == IntPtr.Zero || !IsWindow(croppedWindow) ||
            SetWindowRgn(croppedWindow, originalRegion, true) == 0)
        {
            if (originalRegion != IntPtr.Zero) DeleteObject(originalRegion);
        }
        originalRegion = IntPtr.Zero;
        croppedWindow = IntPtr.Zero;
        cleanFloating = false;
    }

    private static IntPtr FindTarget()
    {
        uint owner;
        var foreground = GetForegroundWindow();
        if (IsBrowserPip(foreground, out owner)) return foreground;
        IntPtr candidate = IntPtr.Zero;
        int matches = 0;
        EnumWindows((window, unused) =>
        {
            uint process;
            if (IsBrowserPip(window, out process))
            {
                candidate = window;
                matches++;
            }
            return matches < 2;
        }, IntPtr.Zero);
        return matches == 1 ? candidate : IntPtr.Zero;
    }

    // Document PiP windows: Brave, Chrome and Noe use Chromium widgets; Dia hosts them in a XAML window.
    private static bool IsBrowserPip(IntPtr window, out uint owner)
    {
        GetWindowThreadProcessId(window, out owner);
        Bounds bounds;
        if (owner == 0 || !IsWindowVisible(window) || IsZoomed(window) || IsIconic(window) ||
            (GetWindowLong(window, ExtendedStyle) & Topmost) == 0 ||
            !GetWindowRect(window, out bounds) || bounds.Width < 120 || bounds.Height < 70)
            return false;
        var windowClass = new System.Text.StringBuilder(96);
        if (GetClassName(window, windowClass, windowClass.Capacity) == 0) return false;
        string className = windowClass.ToString();
        string processName = NameOfProcess(owner);
        if (string.Equals(processName, "Dia", StringComparison.OrdinalIgnoreCase))
        {
            // Dia also uses topmost XAML windows for popups; a PiP window holds a page.
            Bounds content;
            return className == "BCNYXamlHostWindow" && FindPlayerRect(window, out content);
        }
        if (IsChromium(processName))
        {
            // The browser's own pages, menus and tips use the same class; only PiP stands alone with a window menu and a page.
            Bounds content;
            return className.StartsWith("Chrome_WidgetWin_", StringComparison.Ordinal) &&
                GetWindow(window, OwnerWindow) == IntPtr.Zero &&
                (GetWindowLong(window, Style) & WindowMenu) != 0 && FindPlayerRect(window, out content);
        }
        return false;
    }

    private void Restore()
    {
        layoutTimer.Stop();
        var window = expandedWindow;
        expandedWindow = IntPtr.Zero;
        SendCommand(FullOff);
        uint owner;
        if (window == IntPtr.Zero || !IsWindow(window) ||
            GetWindowThreadProcessId(window, out owner) == 0 || owner != expandedOwner) return;
        SetWindowLong(window, Style, savedStyle);
        SetWindowPos(window, IntPtr.Zero, savedBounds.Left, savedBounds.Top, savedBounds.Width,
            savedBounds.Height, PreserveOrder | KeepFocus | FrameChanged | SkipChanging);
        if (cleanFloating && croppedWindow == window)
        {
            HideFrame(window);
            layoutTimer.Start();
        }
        else if (croppedWindow == window)
            ResetCrop();
    }

    private void Tell(string message)
    {
        tray.ShowBalloonTip(3500, "Floaty", message, ToolTipIcon.Info);
    }

    public void Dispose()
    {
        watchTimer.Dispose();
        scanTimer.Dispose();
        if (showHook != IntPtr.Zero) UnhookWinEvent(showHook);
        StopListening();
        Fade(100, false);
        RestoreMinimized();
        Restore();
        ResetCrop();
        UnregisterHotKey(Handle, HotkeyId);
        UnregisterHotKey(Handle, FrameHotkeyId);
        UnregisterHotKey(Handle, MinimizeHotkeyId);
        layoutTimer.Dispose();
        cleanTimer.Dispose();
        sizingTimer.Dispose();
        dragTimer.Dispose();
        listenerTimer.Dispose();
        toggleListener.Unregister(null);
        toggleEvent.Dispose();
        cleanListener.Unregister(null);
        cleanEvent.Dispose();
        minimizeListener.Unregister(null);
        minimizeEvent.Dispose();
        sizingListener.Unregister(null);
        sizingEvent.Dispose();
        sizingMap.Dispose();
        sizingLock.Dispose();
        tray.Dispose();
        menu.Dispose();
        DestroyHandle();
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Bounds
    {
        public int Left, Top, Right, Bottom;
        public int Width { get { return Right - Left; } }
        public int Height { get { return Bottom - Top; } }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MonitorInfo
    {
        public int Size;
        public Bounds Screen, WorkArea;
        public uint Flags;
    }

    [DllImport("user32.dll")] private static extern bool SetProcessDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] private static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] private static extern bool PostMessage(IntPtr window, int message, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] private static extern bool RegisterHotKey(IntPtr window, int id, uint modifiers, uint key);
    [DllImport("user32.dll")] private static extern bool UnregisterHotKey(IntPtr window, int id);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] private static extern bool GetCursorPos(out Point point);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr window, out Bounds bounds);
    [DllImport("user32.dll")] private static extern bool IsWindow(IntPtr window);
    [DllImport("kernel32.dll")] private static extern IntPtr OpenProcess(uint access, bool inherit, uint id);
    [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    private static extern bool QueryFullProcessImageName(IntPtr process, uint flags, StringBuilder path, ref int length);
    [DllImport("dwmapi.dll")] private static extern int DwmGetWindowAttribute(IntPtr window, int attribute, out int value, int size);
    [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);
    [DllImport("gdi32.dll")] private static extern IntPtr CreateRoundRectRgn(int left, int top, int right, int bottom, int width, int height);
    private delegate void ShowCallback(IntPtr hook, uint kind, IntPtr window, int item, int child, uint thread, uint time);
    [DllImport("user32.dll")] private static extern IntPtr SetWinEventHook(uint first, uint last, IntPtr module,
        ShowCallback callback, uint process, uint thread, uint flags);
    [DllImport("user32.dll")] private static extern bool UnhookWinEvent(IntPtr hook);
    [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr window, uint relation);
    [DllImport("user32.dll")] private static extern IntPtr GetAncestor(IntPtr window, uint kind);
    [DllImport("user32.dll")] private static extern IntPtr WindowFromPoint(Point point);
    [DllImport("user32.dll", EntryPoint = "SendMessageTimeoutW")]
    private static extern IntPtr SendMessageTimeout(IntPtr window, uint message, IntPtr wParam, IntPtr lParam,
        uint flags, uint wait, out IntPtr result);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsZoomed(IntPtr window);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr window, int command);
    private delegate bool EnumWindowCallback(IntPtr window, IntPtr state);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowCallback callback, IntPtr state);
    [DllImport("user32.dll")] private static extern bool EnumChildWindows(IntPtr window, EnumWindowCallback callback, IntPtr state);
    [DllImport("user32.dll")] private static extern int GetWindowRgn(IntPtr window, IntPtr region);
    [DllImport("user32.dll")] private static extern int GetWindowRgnBox(IntPtr window, out Bounds region);
    [DllImport("user32.dll")] private static extern int SetWindowRgn(IntPtr window, IntPtr region, bool redraw);
    [DllImport("gdi32.dll")] private static extern IntPtr CreateRectRgn(int left, int top, int right, int bottom);
    [DllImport("gdi32.dll")] private static extern bool DeleteObject(IntPtr obj);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint owner);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetClassName(IntPtr window, System.Text.StringBuilder name, int capacity);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongW")]
    private static extern int GetWindowLong(IntPtr window, int index);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongW")]
    private static extern int SetWindowLong(IntPtr window, int index, int value);
    [DllImport("user32.dll")] private static extern IntPtr MonitorFromWindow(IntPtr window, uint flags);
    [DllImport("user32.dll")] private static extern IntPtr MonitorFromPoint(Point point, uint flags);
    [DllImport("user32.dll")]
    private static extern bool SetLayeredWindowAttributes(IntPtr window, uint color, byte alpha, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern bool GetMonitorInfo(IntPtr monitor, ref MonitorInfo info);
    [DllImport("user32.dll")]
    private static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int width, int height, uint flags);
}
