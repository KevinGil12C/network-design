import { lazy, Suspense, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cable,
  CheckCircle2,
  Info,
  Layers,
  ListOrdered,
  Network,
  ShieldCheck,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import type { Notification } from './types/network';
import { useI18n } from './i18n';
import { PROJECT } from './data/project';
import { useNetworkStore } from './store/useNetworkStore';
import { TopBar } from './components/layout/TopBar';
import { LeftToolbox } from './components/layout/LeftToolbox';
import { RightInspector } from './components/layout/RightInspector';
import { NetworkCanvas } from './components/canvas/NetworkCanvas';
import { PacketMonitorConsole } from './components/canvas/PacketMonitorConsole';

const RackView = lazy(() =>
  import('./components/rack/RackView').then((module) => ({ default: module.RackView })),
);
const IpamTableView = lazy(() =>
  import('./components/tools/IpamTableView').then((module) => ({ default: module.IpamTableView })),
);
const CreditsModal = lazy(() =>
  import('./components/tools/CreditsModal').then((module) => ({ default: module.CreditsModal })),
);
const CheatsheetModal = lazy(() =>
  import('./components/tools/CheatsheetModal').then((module) => ({ default: module.CheatsheetModal })),
);
const VlsmCalculatorModal = lazy(() =>
  import('./components/tools/VlsmCalculatorModal').then((module) => ({
    default: module.VlsmCalculatorModal,
  })),
);
const DeviceDesktopModal = lazy(() =>
  import('./components/desktop/DeviceDesktopModal').then((module) => ({
    default: module.DeviceDesktopModal,
  })),
);
const WelcomeModal = lazy(() =>
  import('./components/layout/WelcomeModal').then((module) => ({ default: module.WelcomeModal })),
);
const LabModal = lazy(() =>
  import('./components/tools/LabModal').then((module) => ({ default: module.LabModal })),
);
const LessonModal = lazy(() =>
  import('./components/tools/LessonModal').then((module) => ({ default: module.LessonModal })),
);
const ReportModal = lazy(() =>
  import('./components/tools/ReportModal').then((module) => ({ default: module.ReportModal })),
);
const SnapshotModal = lazy(() =>
  import('./components/tools/SnapshotModal').then((module) => ({ default: module.SnapshotModal })),
);

const WELCOME_KEY = 'network-design:welcome:v1';
const THEME_KEY = 'network-design:theme:v1';

const NOTIFICATION_STYLE: Record<Notification['type'], string> = {
  success: 'border-ink-700 bg-ink-900 text-zinc-100 border-l-2 border-l-green-500',
  warning: 'border-ink-700 bg-ink-900 text-zinc-100 border-l-2 border-l-yellow-500',
  error: 'border-ink-700 bg-ink-900 text-zinc-100 border-l-2 border-l-red-500',
  info: 'border-ink-700 bg-ink-900 text-zinc-100 border-l-2 border-l-brand-500',
};

const NOTIFICATION_ICON: Record<Notification['type'], typeof Info> = {
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
  info: Info,
};

const NOTIFICATION_ICON_COLOR: Record<Notification['type'], string> = {
  success: 'text-green-500',
  warning: 'text-yellow-500',
  error: 'text-red-500',
  info: 'text-brand-500',
};

const VIEW_KEY = {
  logical: 'view.logical',
  rack: 'view.rack',
  ipam: 'view.ipam',
} as const;

function StatusBar() {
  const { t } = useI18n();
  const devices = useNetworkStore((s) => s.devices);
  const links = useNetworkStore((s) => s.links);
  const zones = useNetworkStore((s) => s.zones);
  const view = useNetworkStore((s) => s.view);
  const simMode = useNetworkStore((s) => s.simMode);
  const lastPacket = useNetworkStore((s) => s.lastPacket);
  const issues = devices.filter((device) => device.status !== 'ok').length;

  return (
    <footer className="z-20 flex h-6 shrink-0 items-center gap-3 border-t border-ink-700 bg-ink-900 px-3 font-mono text-[10px] text-zinc-500">
      <span className="flex items-center gap-1.5 text-zinc-300">
        <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
        {t('status.ready')}
      </span>
      <span className="hidden h-3 w-px bg-ink-700 sm:block" />
      <span className="hidden items-center gap-1 sm:flex">
        <Network size={10} />
        {t('status.devices', { count: devices.length })}
      </span>
      <span className="flex items-center gap-1">
        <Cable size={10} />
        {t('status.links', { count: links.length })}
      </span>
      <span className="flex items-center gap-1">
        <Layers size={10} />
        {t('status.zones', { count: zones.length })}
      </span>
      {issues > 0 ? (
        <span className="flex items-center gap-1 text-yellow-500">
          <AlertTriangle size={10} />
          {t('status.warnings', { count: issues })}
        </span>
      ) : null}
      {lastPacket ? (
        <span
          className={`hidden items-center gap-1 md:flex ${lastPacket.success ? 'text-green-500' : 'text-red-500'}`}
        >
          <Activity size={10} />
          {t(lastPacket.success ? 'status.pdu.ok' : 'status.pdu.failed')}
        </span>
      ) : null}
      <span className="ml-auto hidden items-center gap-1.5 lg:flex">
        {simMode === 'realtime' ? <Zap size={10} /> : <ListOrdered size={10} />}
        {t(VIEW_KEY[view])} · {t(simMode === 'realtime' ? 'status.realtime' : 'status.step')}
      </span>
      <span className="flex items-center gap-1">
        <ShieldCheck size={10} />
        MIT · {PROJECT.handle}
      </span>
    </footer>
  );
}

function NotificationStack() {
  const { t } = useI18n();
  const notifications = useNetworkStore((s) => s.notifications);
  const dismissNotification = useNetworkStore((s) => s.dismissNotification);

  return (
    <div className="pointer-events-none fixed right-3 top-12 z-[60] flex w-full max-w-sm flex-col gap-1.5">
      {notifications.map((notification) => {
        const Icon = NOTIFICATION_ICON[notification.type];
        return (
          <div
            key={notification.id}
            className={`pointer-events-auto flex items-start gap-2 rounded border px-3 py-2 shadow-panel animate-floatIn ${NOTIFICATION_STYLE[notification.type]}`}
          >
            <Icon size={14} className={`mt-0.5 shrink-0 ${NOTIFICATION_ICON_COLOR[notification.type]}`} />
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold">{notification.title}</p>
              {notification.message ? (
                <p className="mt-0.5 text-[10px] leading-snug text-zinc-400">{notification.message}</p>
              ) : null}
            </div>
            <button
              type="button"
              className="shrink-0 rounded p-0.5 text-zinc-500 transition hover:text-white"
              onClick={() => dismissNotification(notification.id)}
              aria-label={t('notification.close')}
            >
              <X size={12} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export default function App() {
  const { t } = useI18n();
  const view = useNetworkStore((s) => s.view);
  const desktopDeviceId = useNetworkStore((s) => s.desktopDeviceId);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [welcomeOpen, setWelcomeOpen] = useState(() => {
    try {
      return localStorage.getItem(WELCOME_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [vlsmOpen, setVlsmOpen] = useState(false);
  const [cheatsheetOpen, setCheatsheetOpen] = useState(false);
  const [labOpen, setLabOpen] = useState(false);
  const [lessonsOpen, setLessonsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const modalsOpen =
    welcomeOpen ||
    creditsOpen ||
    vlsmOpen ||
    cheatsheetOpen ||
    labOpen ||
    lessonsOpen ||
    reportOpen ||
    snapshotOpen;

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'light') root.classList.add('light');
    else root.classList.remove('light');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const closeWelcome = () => {
    setWelcomeOpen(false);
    try {
      localStorage.setItem(WELCOME_KEY, '1');
    } catch {
      return;
    }
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const editing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;
      if (editing || modalsOpen || desktopDeviceId) return;

      const state = useNetworkStore.getState();
      const key = event.key.toLowerCase();

      if ((event.ctrlKey || event.metaKey) && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) state.redo();
        else state.undo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && key === 'y') {
        event.preventDefault();
        state.redo();
        return;
      }
      if (event.key === 'Escape') {
        state.setTool('select');
        state.clearSelection();
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (state.selectedDeviceId) {
          event.preventDefault();
          state.deleteDevice(state.selectedDeviceId);
        } else if (state.selectedLinkId) {
          event.preventDefault();
          state.deleteLink(state.selectedLinkId);
        } else if (state.selectedZoneId) {
          event.preventDefault();
          state.deleteZone(state.selectedZoneId);
        } else if (state.selectedNoteId) {
          event.preventDefault();
          state.deleteNote(state.selectedNoteId);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [desktopDeviceId, modalsOpen]);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <TopBar
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenCredits={() => setCreditsOpen(true)}
        onOpenVlsm={() => setVlsmOpen(true)}
        onOpenCheatsheet={() => setCheatsheetOpen(true)}
        onOpenLabs={() => setLabOpen(true)}
        onOpenLessons={() => setLessonsOpen(true)}
        onOpenReport={() => setReportOpen(true)}
        onOpenSnapshots={() => setSnapshotOpen(true)}
        onOpenWelcome={() => setWelcomeOpen(true)}
      />

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {view === 'logical' ? <LeftToolbox onOpenLabs={() => setLabOpen(true)} /> : null}
        <main className="relative min-w-0 flex-1 overflow-hidden">
          <Suspense
            fallback={
              <div className="flex h-full items-center justify-center font-mono text-[11px] text-zinc-500">
                {t('app.loading')}
              </div>
            }
          >
            {view === 'logical' ? <NetworkCanvas /> : null}
            {view === 'rack' ? <RackView /> : null}
            {view === 'ipam' ? <IpamTableView /> : null}
          </Suspense>
        </main>
        {view === 'logical' ? <RightInspector /> : null}
      </div>

      <PacketMonitorConsole />
      <StatusBar />
      <NotificationStack />
      <Suspense fallback={null}>
        {desktopDeviceId ? <DeviceDesktopModal /> : null}
        {welcomeOpen ? <WelcomeModal open onClose={closeWelcome} /> : null}
        {creditsOpen ? <CreditsModal open onClose={() => setCreditsOpen(false)} /> : null}
        {vlsmOpen ? <VlsmCalculatorModal open onClose={() => setVlsmOpen(false)} /> : null}
        {cheatsheetOpen ? <CheatsheetModal open onClose={() => setCheatsheetOpen(false)} /> : null}
        {labOpen ? <LabModal open onClose={() => setLabOpen(false)} /> : null}
        {lessonsOpen ? <LessonModal open onClose={() => setLessonsOpen(false)} /> : null}
        {reportOpen ? <ReportModal open onClose={() => setReportOpen(false)} /> : null}
        {snapshotOpen ? <SnapshotModal open onClose={() => setSnapshotOpen(false)} /> : null}
      </Suspense>
    </div>
  );
}
