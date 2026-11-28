import React, {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Organization, User } from "../types";
import { ICONS } from "@/constants";
import { voiceCallsApi } from "../services/voiceCallsApi";
import { api } from "../services/api";
import PlatformAssistant from "./PlatformAssistant";
import { useFeatureFlag } from "../lib/featureFlags";
import TopUpGateModal from "./TopUpGateModal";

const NAV_ITEMS: Array<{
  to: string;
  icon: string;
  label: string;
  tourId?: string;
  description: string;
}> = [
  {
    to: "/dashboard",
    tourId: "nav-dashboard",
    icon: "/nav/dashboard.png",
    label: "Dashboard",
    description: "Live performance and workload",
  },
  {
    to: "/phone-numbers",
    tourId: "nav-phone-numbers",
    icon: "/nav/phone-numbers.png",
    label: "Phone Numbers",
    description: "Search, purchase, and assign numbers",
  },
  {
    to: "/agent",
    tourId: "nav-agent",
    icon: "/nav/voice-agent.png",
    label: "Voice Agent",
    description: "Configure lines, scripts, and knowledge",
  },
  {
    to: "/messenger",
    tourId: "nav-messenger",
    icon: "/nav/chatbot-agent.png",
    label: "Chatbot Agent",
    description: "Widget design and chatbot knowledge",
  },
  {
    to: "/calls",
    tourId: "nav-calls",
    icon: "/nav/call-logs.png",
    label: "Call Logs",
    description: "Review transcripts, outcomes, and recordings",
  },
  {
    to: "/leads",
    tourId: "nav-leads",
    icon: "/nav/lead-crm.png",
    label: "Leads",
    description: "Contact capture and outreach scheduling",
  },
  {
    to: "/bookings",
    tourId: "nav-bookings",
    /*
     * A glyph, not a PNG. Every other item has a bespoke icon in public/nav/
     * and this one has none yet; SidebarLink treats a leading "/" as an image
     * path and anything else as a Font Awesome class, so this renders without
     * shipping a placeholder asset that would have to be redrawn later.
     */
    icon: "fa-sharp fa-solid fa-calendar-days",
    label: "Bookings",
    description: "Every appointment across your connected calendars",
  },
  {
    to: "/frontdesk",
    icon: "/nav/chatbot-agent.png",
    label: "Front Desk",
    description: "Chat inbox, quotes, and price list",
  },
  {
    to: "/settings",
    tourId: "nav-settings",
    icon: "/nav/settings.png",
    label: "Settings",
    description: "Workspace, team, billing, and phone setup",
  },
];

const PUBLIC_NAV_ITEMS = [
  { to: "/features", label: "Features" },
  { to: "/pricing", label: "Pricing" },
  { to: "/blog", label: "Blog" },
  { to: "/about", label: "About" },
  { to: "/faqs", label: "FAQs" },
  { to: "/contact", label: "Contact" },
];

type WalletMini = {
  balanceUsd: number;
  minimumRechargeUsd?: number;
  /** Signup-grant / top-up gate state; see agently-server lib/activation-gate.js */
  activation?: {
    signupGrantUsd?: number;
    minimumTopUpUsd?: number;
    hasCardOnFile?: boolean;
    requiresCard?: boolean;
  };
  status?: string;
  creditEnforcementMode?: string;
  autoChargeWalletEnabled?: boolean;
  minimums?: {
    callUsd?: number;
    chatUsd?: number;
    voicePreviewUsd?: number;
    knowledgeSyncUsd?: number;
    activeUsd?: number;
    hardStopBalanceUsd?: number;
    maxNegativeBalanceUsd?: number;
  };
  numberRetention?: {
    status?: string;
    openCase?: boolean;
    minimumRequiredUsd?: number;
    graceEndsAt?: string | null;
  } | null;
};

const formatWalletMoney = (value: number) => {
  const amount = Number.isFinite(value) ? value : 0;
  return `${amount < 0 ? "-" : ""}$${Math.abs(amount).toFixed(2)}`;
};

const walletCacheKey = (organizationId: string) =>
  `agently:wallet-mini:${organizationId}`;

const readWalletCache = (organizationId: string): WalletMini | null => {
  if (typeof window === "undefined" || !organizationId) return null;
  try {
    const raw = window.localStorage.getItem(walletCacheKey(organizationId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WalletMini;
    const balanceUsd = Number(parsed?.balanceUsd);
    if (!Number.isFinite(balanceUsd)) return null;
    return { ...parsed, balanceUsd };
  } catch {
    return null;
  }
};

const writeWalletCache = (organizationId: string, wallet: WalletMini) => {
  if (typeof window === "undefined" || !organizationId) return;
  try {
    window.localStorage.setItem(
      walletCacheKey(organizationId),
      JSON.stringify(wallet),
    );
  } catch {
    // Local storage is optional.
  }
};

const WalletCreditBadge: React.FC<{
  wallet: WalletMini | null;
  compact?: boolean;
}> = ({ wallet, compact = false }) => {
  const hasWallet = Boolean(
    wallet && Number.isFinite(Number(wallet.balanceUsd)),
  );
  const balance = hasWallet ? Number(wallet?.balanceUsd || 0) : null;
  const isNegative = Number(balance || 0) < 0;
  const isLow =
    hasWallet &&
    !isNegative &&
    Number(balance || 0) <
      Number(wallet?.minimums?.callUsd || wallet?.minimums?.activeUsd || 1);
  const tone = isNegative
    ? "border-red-200 bg-red-50 text-red-700"
    : isLow
      ? "border-amber-200 bg-amber-50 text-amber-700"
      : "border-emerald-200 bg-emerald-50 text-emerald-700";
  return (
    <Link
      to="/billing"
      className={`group inline-flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-xl border px-2 text-[11px] font-normal leading-none transition hover:-translate-y-0.5 hover:shadow-sm sm:justify-between sm:gap-3 sm:px-3.5 sm:text-[12px] ${tone} ${compact ? "w-full lg:w-auto lg:min-w-[8.75rem]" : "w-full sm:w-auto sm:min-w-[8.75rem]"}`}
      title="Usage credit balance"
    >
      <span className="inline-flex min-w-0 items-center gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white/70">
          <i className="fa-solid fa-wallet text-[11px]" />
        </span>
        <span className="hidden truncate md:inline">Usage credit</span>
      </span>
      <span className="shrink-0 tabular-nums">
        {hasWallet ? formatWalletMoney(Number(balance || 0)) : "—"}
      </span>
    </Link>
  );
};

const LowCreditTicker: React.FC<{ wallet: WalletMini | null }> = ({
  wallet,
}) => {
  if (!wallet) return null;
  const balance = Number(wallet.balanceUsd);
  if (!Number.isFinite(balance)) return null;
  const minimum = 3;
  const shouldShow = balance < minimum;
  if (!shouldShow) return null;
  return (
    <div className="border-y border-amber-200 bg-amber-50 text-[12px] font-medium text-amber-900">
      <style>{`@keyframes agentlyTicker{0%{transform:translateX(100%)}100%{transform:translateX(-100%)}}`}</style>
      <div className="relative h-8 overflow-hidden">
        <div
          className="absolute left-0 top-0 flex h-8 min-w-full items-center whitespace-nowrap px-6"
          style={{ animation: "agentlyTicker 45s linear infinite" }}
        >
          Usage credit is below the required minimum. Top up with at least{" "}
          {formatWalletMoney(minimum)} in Billing to keep phone numbers, calls,
          website assistants, Knowledge Base syncs and campaigns active.
        </div>
      </div>
    </div>
  );
};

const getPageMeta = (pathname: string) => {
  const pageMap: Record<string, { title: string; description: string }> = {
    "/dashboard": {
      title: "Command Center",
      description: "Track calls, leads, and efficiency from one place.",
    },
    "/agent": {
      title: "Voice Agent Studio",
      description:
        "Manage every inbound and outbound voice agent, their numbers, and their knowledge base.",
    },
    "/operator": {
      title: "Owner Operator",
      description: "Ask your selected agent about the business and review tasks before they run.",
    },
    "/phone-numbers": {
      title: "Phone Numbers",
      description:
        "Search, connect, and manage business numbers for your voice agents.",
    },
    "/features": {
      title: "Platform Features",
      description:
        "Review the full Agently feature set without leaving the workspace shell.",
    },
    "/messenger": {
      title: "Chatbot Agent Studio",
      description:
        "Customize every chatbot, sync knowledge, and control how your website assistant behaves.",
    },
    "/calls": {
      title: "Call Intelligence",
      description:
        "Review transcripts, outcomes, and downloadable reports across every conversation.",
    },
    "/notifications": {
      title: "Notifications",
      description: "Review alerts, follow-ups, and unanswered questions.",
    },
    "/outreach": {
      title: "Call Campaigns",
      description:
        "Create call-now, scheduled, and lead-backed campaigns for your agents.",
    },
    "/leads": {
      title: "Lead Workspace",
      description:
        "Sort, update, and export the leads your agents capture around the clock.",
    },
    "/team": {
      title: "Team Control",
      description:
        "Invite teammates, manage roles, and keep the right people looped into every workflow.",
    },
    "/billing": {
      title: "Billing & Usage",
      description:
        "Stay ahead of plan usage, invoices, and upgrade timing without leaving the dashboard.",
    },
    "/settings": {
      title: "Settings",
      description:
        "Control organization details, routing preferences, team access, billing, and business-number settings.",
    },
    "/knowledge-bases": {
      title: "Knowledge Bases",
      description: "Manage the information your agents can use.",
    },
  };

  return (
    pageMap[pathname] || {
      title: "Workspace",
      description: "Manage your AI agent workspace from a single place.",
    }
  );
};

const MenuButtonIcon: React.FC<{ open?: boolean }> = ({ open = false }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {open ? (
      <>
        <path d="M18 6 6 18" />
        <path d="m6 6 12 12" />
      </>
    ) : (
      <>
        <path d="M4 12h16" />
        <path d="M4 6h16" />
        <path d="M4 18h16" />
      </>
    )}
  </svg>
);

const PublicBrand: React.FC<{ inverted?: boolean; compact?: boolean }> = ({
  inverted = false,
  compact = false,
}) => {
  return (
    <div className="flex items-center gap-2">
      <img
        src="/agently-mark.png"
        alt=""
        className={`${compact ? "h-8 sm:h-9" : "h-10 sm:h-11"} w-auto object-contain`}
        loading="eager"
      />
      <span
        className={`${compact ? "text-xl sm:text-2xl" : "text-2xl sm:text-3xl"} font-bold ${inverted ? "text-white" : "text-slate-900"}`}
      >
        Agently
      </span>
    </div>
  );
};

const AppLoading: React.FC = () => (
  <div className="agently-loader-screen">
    <div className="agently-loader-frame" role="status" aria-live="polite">
      <div className="agently-loader-orbit" aria-hidden="true">
        <img
          src="/agently-mark.png"
          alt=""
          className="agently-loader-mark"
        />
      </div>
      <p className="agently-loader-wordmark" aria-hidden="true">
        Agently
      </p>
      <div className="agently-loader-line" aria-hidden="true">
        <span />
      </div>
      <p className="agently-loader-copy">Preparing your workspace</p>
    </div>
  </div>
);

const SidebarLink: React.FC<{
  to: string;
  icon: string;
  label: string;
  description: string;
  /** Stable DOM hook for the product tour. Without it Driver has no anchor. */
  tourId?: string;
  onNavigate?: () => void;
}> = memo(({ to, icon, label, description, tourId, onNavigate }) => {
  const location = useLocation();
  const isActive = location.pathname === to;

  const isImageIcon = icon.startsWith("/");

  return (
    <Link
      to={to}
      title={description}
      data-tour={tourId}
      onClick={onNavigate}
      className={`group relative flex h-10 items-center gap-3 px-7 text-[13px] font-normal tracking-[0.001em] transition-all duration-200 ${
        isActive
          ? "bg-[#25292e] text-[#d9d7d0] before:absolute before:left-0 before:top-0 before:h-full before:w-1 before:bg-[#f15a24]"
          : "text-[#94A3B8] hover:bg-[#25292e]/65 hover:text-[#E2E8F0]"
      }`}
    >
      <span className="flex h-5 w-5 shrink-0 items-center justify-center opacity-95 transition duration-200 group-hover:opacity-100">
        {isImageIcon ? (
          <img
            src={icon}
            alt=""
            aria-hidden="true"
            className="h-5 w-5 object-contain"
            loading="eager"
          />
        ) : (
          <i className={`${icon} text-base`} />
        )}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </Link>
  );
});
SidebarLink.displayName = "SidebarLink";

type TenantNotification = {
  id: string;
  type: string;
  title: string;
  body?: string;
  entity_type?: string;
  entity_id?: string;
  voice_agent_id?: string;
  call_record_id?: string;
  is_read?: boolean;
  created_at?: string;
  metadata?: Record<string, unknown>;
};

const getNotificationArray = (payload: unknown): TenantNotification[] => {
  if (!payload || typeof payload !== "object") return [];
  const record = payload as Record<string, unknown>;
  const candidate =
    record.notifications || record.data || record.items || record.results;
  if (!Array.isArray(candidate)) return [];
  return candidate
    .filter(
      (item): item is Record<string, unknown> =>
        Boolean(item) && typeof item === "object" && !Array.isArray(item),
    )
    .map((item) => ({
      id: String(item.id || ""),
      type: String(item.type || "notification"),
      title: String(item.title || "Notification"),
      body: typeof item.body === "string" ? item.body : "",
      entity_type:
        typeof item.entity_type === "string"
          ? item.entity_type
          : typeof item.entityType === "string"
            ? item.entityType
            : "",
      entity_id:
        typeof item.entity_id === "string"
          ? item.entity_id
          : typeof item.entityId === "string"
            ? item.entityId
            : "",
      voice_agent_id:
        typeof item.voice_agent_id === "string"
          ? item.voice_agent_id
          : typeof item.voiceAgentId === "string"
            ? item.voiceAgentId
            : "",
      call_record_id:
        typeof item.call_record_id === "string"
          ? item.call_record_id
          : typeof item.callRecordId === "string"
            ? item.callRecordId
            : "",
      is_read: Boolean(item.is_read ?? item.isRead),
      created_at:
        typeof item.created_at === "string"
          ? item.created_at
          : typeof item.createdAt === "string"
            ? item.createdAt
            : "",
      metadata:
        item.metadata &&
        typeof item.metadata === "object" &&
        !Array.isArray(item.metadata)
          ? (item.metadata as Record<string, unknown>)
          : {},
    }))
    .filter((item) => item.id);
};

const getUnreadCountValue = (payload: unknown): number => {
  if (!payload || typeof payload !== "object") return 0;
  const record = payload as Record<string, unknown>;
  const value =
    record.unreadCount ?? record.unread_count ?? record.count ?? record.total;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(0, numeric) : 0;
};

const formatNotificationTime = (value?: string) => {
  if (!value) return "Just now";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
};

const getNotificationTarget = (notification: TenantNotification): string => {
  const entityType = String(notification.entity_type || "").toLowerCase();
  const type = String(notification.type || "").toLowerCase();
  // e.g. business verification decisions -> /phone-numbers?verification=<id>
  const path = notification.metadata?.path;
  if (typeof path === "string" && path.startsWith("/")) return path;
  const callId =
    notification.call_record_id ||
    (entityType.includes("call") ? notification.entity_id : "");
  if (
    callId ||
    entityType.includes("call") ||
    type.includes("call") ||
    type.includes("recording") ||
    type.includes("transcript")
  ) {
    return callId ? `/calls?callId=${encodeURIComponent(callId)}` : "/calls";
  }
  if (entityType.includes("lead") || type.includes("lead")) return "/leads";
  if (entityType.includes("schedule") || type.includes("schedule"))
    return "/outreach";
  return "/notifications";
};

const NotificationBell: React.FC = () => {
  const navigate = useNavigate();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<TenantNotification[]>([]);

  const refreshUnread = async () => {
    try {
      const payload =
        await voiceCallsApi.notifications.getUnreadNotificationCount();
      setUnreadCount(getUnreadCountValue(payload));
    } catch {
      setUnreadCount(0);
    }
  };

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const payload = await voiceCallsApi.notifications.getNotifications({
        limit: 8,
      });
      const next = getNotificationArray(payload).slice(0, 8);
      setNotifications(next);
      setUnreadCount(
        next.filter((item) => !item.is_read).length || unreadCount,
      );
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshUnread();
    const interval = window.setInterval(() => void refreshUnread(), 60000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (open) void loadNotifications();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        panelRef.current &&
        !panelRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  const handleOpenNotification = async (notification: TenantNotification) => {
    if (!notification.is_read) {
      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id ? { ...item, is_read: true } : item,
        ),
      );
      setUnreadCount((current) => Math.max(0, current - 1));
      void voiceCallsApi.notifications
        .markNotificationRead(notification.id)
        .catch(() => undefined);
    }
    setOpen(false);
    navigate(getNotificationTarget(notification));
  };

  const markAllRead = async () => {
    setNotifications((current) =>
      current.map((item) => ({ ...item, is_read: true })),
    );
    setUnreadCount(0);
    await voiceCallsApi.notifications
      .markAllNotificationsRead()
      .catch(() => undefined);
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-[#d9d7d0] bg-[#f6f5f1] text-[#475569] shadow-sm transition hover:border-[#f15a24]/35 hover:text-[#f15a24] sm:h-11 sm:w-11"
        aria-label="Open notifications"
      >
        <i className="fa-solid fa-bell text-sm" />
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-black leading-none text-white ring-2 ring-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="fixed left-4 right-4 top-[7.85rem] z-[120] mx-auto max-h-[calc(100dvh-9rem)] w-auto max-w-[24rem] overflow-hidden rounded-[1.5rem] border border-slate-200 bg-white shadow-[0_24px_80px_rgba(15,23,42,0.18)] sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:max-h-none sm:w-[min(22rem,calc(100vw-2rem))] sm:max-w-none">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <p className="text-sm font-black text-slate-900">Notifications</p>
              <p className="text-[11px] font-semibold text-[#101216]/44">
                Latest workspace alerts
              </p>
            </div>
            <button
              type="button"
              onClick={() => void markAllRead()}
              disabled={!unreadCount}
              className="rounded-full border border-slate-200 px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500 transition hover:border-amber-200 hover:text-indigo-600 disabled:opacity-40"
            >
              Read all
            </button>
          </div>

          <div className="max-h-[min(22rem,calc(100dvh-14rem))] overflow-y-auto p-2 sm:max-h-[22rem]">
            {loading ? (
              <div className="p-6 text-center text-xs font-bold text-slate-400">
                Loading alerts...
              </div>
            ) : notifications.length ? (
              notifications.map((notification) => (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => void handleOpenNotification(notification)}
                  className={`w-full rounded-2xl px-3 py-3 text-left transition hover:bg-slate-50 ${notification.is_read ? "opacity-75" : "bg-amber-50/60"}`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-1 h-2.5 w-2.5 rounded-full ${notification.is_read ? "bg-slate-200" : "bg-amber-400"}`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-black text-slate-900">
                        {notification.title}
                      </p>
                      {notification.body ? (
                        <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                          {notification.body}
                        </p>
                      ) : null}
                      <p className="mt-2 text-[10px] font-black uppercase tracking-widest text-slate-400">
                        {formatNotificationTime(notification.created_at)}
                      </p>
                    </div>
                  </div>
                </button>
              ))
            ) : (
              <div className="p-6 text-center">
                <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <i className="fa-regular fa-bell" />
                </div>
                <p className="text-sm font-black text-slate-800">
                  No notifications yet
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  New call, lead, recording, and schedule alerts will appear
                  here.
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setOpen(false);
              navigate("/notifications");
            }}
            className="w-full border-t border-slate-100 px-4 py-3 text-center text-[10px] font-black uppercase tracking-widest text-indigo-600 transition hover:bg-slate-50"
          >
            View all notifications
          </button>
        </div>
      ) : null}
    </div>
  );
};

interface MainLayoutProps {
  children: React.ReactNode;
  org: Organization;
  user: User;
  onLogout: () => void;
}

const MainLayout: React.FC<MainLayoutProps> = ({
  children,
  org,
  user,
  onLogout,
}) => {
  const location = useLocation();
  /*
   * Pages an invited member can see but not use. The server enforces the same
   * rules (Viewer = read-only everywhere; billing, team management and
   * workspace settings = owner only); this overlay just greys the page out
   * and says why. Settings and Team are handled inside those pages, because a
   * member still needs Settings for their own password and devices.
   */
  const lockedPage = (() => {
    if (user.role !== "Owner" && location.pathname === "/billing") {
      return {
        title: "Owner only",
        body: "Billing, cards and top-ups are managed by the account owner.",
      };
    }
    if (
      user.role === "Viewer" &&
      ["/agent", "/phone-numbers", "/outreach"].includes(location.pathname)
    ) {
      return {
        title: "Read-Only Access",
        body: "Your Viewer role doesn't allow editing. Ask the account owner to make changes.",
      };
    }
    return null;
  })();
  const calendarFeatureOn = useFeatureFlag("calendar");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [operatorAgentId, setOperatorAgentId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(`agently:owner-operator-agent:${org.id}`) || "";
    } catch {
      return "";
    }
  });
  const [walletMini, setWalletMini] = useState<WalletMini | null>(() =>
    readWalletCache(org.id),
  );
  const walletRequestInFlight = useRef(false);
  const contentViewportRef = useRef<HTMLElement | null>(null);

  const refreshWalletMini = async () => {
    if (walletRequestInFlight.current) return;
    walletRequestInFlight.current = true;
    try {
      const summary = (await api.getBillingSummary()) as {
        wallet?: WalletMini;
      };
      if (summary?.wallet) {
        const nextWallet = {
          ...summary.wallet,
          balanceUsd: Number(summary.wallet.balanceUsd || 0),
        };
        setWalletMini(nextWallet);
        writeWalletCache(org.id, nextWallet);
      }
    } catch {
      // Billing should not break the app shell.
    } finally {
      walletRequestInFlight.current = false;
    }
  };

  useEffect(() => {
    const cachedWallet = readWalletCache(org.id);
    if (cachedWallet) setWalletMini(cachedWallet);
    void refreshWalletMini();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshWalletMini();
    }, 30000);
    const handler = (event: Event) => {
      const detail =
        (event as CustomEvent<{ organizationId?: string; balanceUsd?: number }>)
          .detail || {};
      if (detail.organizationId !== org.id) {
        void refreshWalletMini();
        return;
      }
      const nextBalance = Number(detail?.balanceUsd);
      if (Number.isFinite(nextBalance)) {
        setWalletMini((current) => {
          const nextWallet = {
            ...(current || { balanceUsd: nextBalance }),
            balanceUsd: nextBalance,
          };
          writeWalletCache(org.id, nextWallet);
          return nextWallet;
        });
      }
      void refreshWalletMini();
    };
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refreshWalletMini();
    };
    const refreshOnFocus = () => void refreshWalletMini();

    window.addEventListener("agently:wallet-refresh", handler);
    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("agently:wallet-refresh", handler);
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [org.id]);

  useLayoutEffect(() => {
    setMobileNavOpen(false);
    // A modal or drawer from the previous page must never leave the document
    // scroll-locked after its route unmounts. Production navigation can expose
    // this more often because pages and network requests resolve at different speeds.
    document.body.style.overflow = "";
    document.body.style.paddingRight = "";
    document.documentElement.style.overflow = "";
    const activeElement = document.activeElement;
    if (
      activeElement instanceof HTMLElement &&
      activeElement !== document.body
    ) {
      activeElement.blur();
    }
    const frame = window.requestAnimationFrame(() => {
      contentViewportRef.current?.scrollTo({ top: 0, left: 0 });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname]);

  useEffect(() => {
    const syncOperatorAgent = () => {
      try {
        setOperatorAgentId(
          window.localStorage.getItem(`agently:owner-operator-agent:${org.id}`) || "",
        );
      } catch {
        setOperatorAgentId("");
      }
    };
    syncOperatorAgent();
    window.addEventListener("storage", syncOperatorAgent);
    window.addEventListener("agently:operator-agent-changed", syncOperatorAgent);
    return () => {
      window.removeEventListener("storage", syncOperatorAgent);
      window.removeEventListener("agently:operator-agent-changed", syncOperatorAgent);
    };
  }, [location.pathname, org.id]);

  const activeVoiceAgent =
    org.voiceAgents.find((agent) => agent.id === operatorAgentId) ||
    org.voiceAgents.find((agent) => agent.id === org.activeVoiceAgentId) ||
    org.agent;
  const basePageMeta = getPageMeta(location.pathname);
  const pageMeta = location.pathname === "/operator"
    ? { ...basePageMeta, title: activeVoiceAgent.name || "Your agent" }
    : basePageMeta;

  return (
    <div
      data-agently-route={location.pathname}
      className="ag-workspace relative h-[100dvh] overflow-hidden bg-[#f6f5f1] text-[#101216]"
    >
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top_left,rgba(241,90,36,0.10),transparent_30%),radial-gradient(circle_at_bottom_right,rgba(15,23,42,0.06),transparent_28%)]" />
      <div className="relative flex h-full min-h-0 overflow-hidden">
        <div
          className={`fixed inset-0 z-30 bg-slate-950/45 backdrop-blur-sm transition-opacity duration-200 md:hidden ${
            mobileNavOpen
              ? "pointer-events-auto opacity-100"
              : "pointer-events-none opacity-0"
          }`}
          onClick={() => setMobileNavOpen(false)}
        />

        <aside
          className={`fixed inset-y-0 left-0 z-40 w-[min(16.25rem,calc(100vw-1rem))] transform transition-transform duration-300 md:w-[16.25rem] md:translate-x-0 ${
            mobileNavOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex h-full min-h-0 flex-col overflow-hidden border-r border-[#25292e] bg-[#07101c]">
            <div className="flex items-center justify-between px-7 pb-5 pt-7">
              <Link to="/dashboard" className="flex min-w-0 items-center gap-2">
                <img
                  src="/agently-mark.png"
                  alt=""
                  className="h-8 w-auto flex-shrink-0 object-contain"
                  loading="eager"
                />
                <span className="truncate text-xl font-bold text-white">
                  Agently
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[#334155] text-[#94A3B8] md:hidden"
                aria-label="Close navigation"
                data-tour="menu-close"
              >
                <MenuButtonIcon open />
              </button>
            </div>

            <nav className="shrink-0 space-y-1 overflow-visible">
              {NAV_ITEMS.filter(
                (item) => item.to !== "/bookings" || calendarFeatureOn,
              ).map((item) => (
                <SidebarLink
                  key={item.to}
                  {...item}
                  onNavigate={() => setMobileNavOpen(false)}
                />
              ))}
            </nav>

            <div className="mt-auto space-y-2.5 px-7 pb-6 pt-5">
              <button
                onClick={onLogout}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#334155] px-4 py-2.5 text-[12px] font-medium uppercase tracking-[0.06em] text-[#94A3B8] transition hover:border-red-400/45 hover:text-red-300"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" x2="9" y1="12" y2="12" />
                </svg>
                Sign Out
              </button>
            </div>
          </div>
        </aside>

        {/* min-w-0 must apply at every width, not just md+. This column is a
            flex item in a row container that is `overflow-hidden`; without the
            reset it keeps its automatic min-width (its own min-content width),
            so any nowrap content stretches it past the viewport and the excess
            is clipped rather than scrolled. */}
        <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col md:ml-[16.25rem]">
          <div className="flex h-full min-h-0 w-full flex-col">
            <header className="agently-app-topbar sticky top-0 z-[24] flex-shrink-0 overflow-visible border-b border-slate-200 bg-[#f6f5f1]">
              <div className="agently-app-topbar-inner flex min-h-[68px] w-full flex-col gap-2 overflow-visible px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between lg:gap-6 lg:px-7 xl:px-8">
                <div className="flex min-w-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(true)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#d9d7d0] bg-white text-[#101216] shadow-sm md:hidden"
                    aria-label="Open navigation"
                    data-tour="menu-toggle"
                  >
                    <MenuButtonIcon />
                  </button>

                  <div className="min-w-0 flex-1">
                    <h1 className="agently-topbar-title overflow-visible py-1 text-[clamp(1.35rem,1.08rem+0.8vw,1.7rem)] font-medium leading-[1.32] tracking-[-0.025em] text-[#101216]">
                      {pageMeta.title}
                    </h1>
                  </div>
                </div>

                <div className="agently-topbar-actions grid w-full min-w-0 grid-cols-[minmax(0,1.2fr)_2.75rem_minmax(0,0.95fr)_minmax(0,1fr)] items-center justify-center gap-2 sm:gap-2.5 lg:flex lg:w-auto lg:justify-end">
                  <span
                    data-tour="topbar-credit"
                    className="contents-safe inline-flex min-w-0 justify-center"
                  >
                    <WalletCreditBadge wallet={walletMini} compact />
                  </span>
                  <span
                    data-tour="topbar-notifications"
                    className="inline-flex min-w-0 justify-center"
                  >
                    <NotificationBell />
                  </span>

                  <Link
                    to="/operator"
                    data-tour="topbar-agent"
                    className="inline-flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-xl border border-[#d9d7d0] bg-[#f6f5f1] px-2 text-[11px] font-normal leading-none text-[#101216] shadow-sm transition hover:border-[#f15a24] sm:max-w-[15rem] sm:justify-start sm:gap-2 sm:px-3.5 sm:text-[12px]"
                    aria-label={`Talk to ${activeVoiceAgent.name}`}
                    title={`Talk to ${activeVoiceAgent.name}`}
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 sm:h-2.5 sm:w-2.5" />
                    <span className="min-w-0 truncate">
                      {activeVoiceAgent.name}
                    </span>
                    <span className="hidden shrink-0 text-[#5a5b61] sm:inline">
                      active
                    </span>
                  </Link>

                  {/*
                    The workspace chip names the knowledge base the agents
                    speak from, so it now opens Knowledge Bases rather than
                    Settings — the page where that name is actually managed.
                  */}
                  <Link
                    to="/knowledge-bases"
                    data-tour="topbar-workspace"
                    className="inline-flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-xl bg-[#f15a24] px-2 text-[11px] font-normal leading-none text-white shadow-[0_10px_22px_rgba(241,90,36,0.18)] transition hover:bg-[#b63a0e] sm:max-w-[16rem] sm:justify-start sm:gap-2 sm:px-4 sm:text-[12px]"
                    title={`${org.profile.name || user.name} — open knowledge bases`}
                  >
                    <span className="min-w-0 truncate">
                      {org.profile.name || user.name}
                    </span>
                    <i className="fa-solid fa-chevron-down hidden shrink-0 text-[11px] text-white/80 sm:inline" />
                  </Link>
                </div>
              </div>
            </header>
            <LowCreditTicker wallet={walletMini} />

            {/*
              The pale strip that used to sit across the bottom of every page
              was this element's own bottom padding (pb-8 / md:pb-10) painting
              the #f6f5f1 shell background below the last card, clipping the
              final table row. Padding is now 0 and the only bottom inset is
              the device safe area, so content scrolls flush to the viewport
              edge on every route.
            */}
            <main
              ref={contentViewportRef}
              className="custom-scrollbar mx-auto w-full min-w-0 max-w-full flex-1 overflow-y-auto px-4 pb-0 pt-4 sm:px-5 md:pt-5 lg:px-6 xl:px-8"
              style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
            >
              {lockedPage ? (
                <div className="relative">
                  <div className="absolute inset-0 z-10 rounded-3xl bg-white/70 backdrop-blur-[2px] flex items-start justify-center pt-24 pointer-events-auto">
                    <div className="mx-4 max-w-sm rounded-2xl border border-slate-200 bg-white px-5 py-5 text-center shadow-xl sm:px-8 sm:py-6">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-4">
                        <svg
                          width="20"
                          height="20"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="text-slate-500"
                        >
                          <rect width="11" height="11" x="3" y="11" rx="2" />
                          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                        </svg>
                      </div>
                      <p className="font-black text-slate-900 mb-1">
                        {lockedPage.title}
                      </p>
                      <p className="text-xs text-slate-400">
                        {lockedPage.body}
                      </p>
                    </div>
                  </div>
                  <div
                    key={`${location.key}:${location.pathname}:${location.search}`}
                    className="pointer-events-none min-w-0 select-none opacity-40"
                  >
                    {children}
                  </div>
                </div>
              ) : (
                <div
                  key={`${location.key}:${location.pathname}:${location.search}`}
                  className="min-w-0"
                >
                  {children}
                </div>
              )}
            </main>
          </div>
        </div>
      </div>

      {/*
        Floating Agently support assistant. Mounted in MainLayout only: it is
        an in-product help channel for signed-in tenants, and deliberately does
        not appear on the public marketing pages.
      */}
      <PlatformAssistant organizationId={org.id} />

      {/*
        Explains the activation gate when the server refuses a gated action.
        Mounted once here so every gated action is covered by one modal.
      */}
      <TopUpGateModal
        signupGrantUsd={walletMini?.activation?.signupGrantUsd}
        minimumTopUpUsd={
          walletMini?.activation?.minimumTopUpUsd ??
          walletMini?.minimumRechargeUsd
        }
      />
    </div>
  );
};

const PublicLayout: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#E8EDF4] text-[#101216]">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top_left,rgba(15,23,42,0.04),transparent_26%),radial-gradient(circle_at_bottom_right,rgba(241,90,36,0.10),transparent_25%)]" />

      <header className="sticky top-0 z-40 px-3 py-3 sm:px-5">
        <div className="mx-auto max-w-7xl rounded-full border border-[#101216]/10 bg-[#f6f5f1]/90 px-3 py-2 shadow-[0_14px_46px_rgba(15,23,42,0.08)] backdrop-blur-xl sm:px-4">
          <div className="flex items-center justify-between gap-4">
            <Link to="/" aria-label="Agently home" className="shrink-0">
              <PublicBrand compact />
            </Link>

            <nav className="hidden items-center gap-1 lg:flex">
              {PUBLIC_NAV_ITEMS.map((item) => {
                const isActive = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`rounded-full px-3.5 py-2 text-[13px] font-normal leading-none transition ${
                      isActive
                        ? "bg-[#101216] text-[#f6f5f1]"
                        : "text-[#101216]/66 hover:bg-[#101216]/[0.055] hover:text-[#101216]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="hidden items-center gap-2 lg:flex">
              <Link
                to="/login"
                className="rounded-full px-4 py-2 text-[13px] font-normal leading-none text-[#101216]/66 transition hover:bg-[#101216]/[0.055] hover:text-[#101216]"
              >
                Login
              </Link>
              <Link
                to="/login"
                className="rounded-full bg-[#f15a24] px-4 py-2.5 text-[13px] font-medium leading-none text-white shadow-[0_12px_26px_rgba(241,90,36,0.22)] transition hover:-translate-y-px hover:bg-[#b63a0e]"
              >
                Start trial
              </Link>
            </div>

            <button
              type="button"
              onClick={() => setMobileNavOpen((current) => !current)}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#101216]/10 bg-white/70 text-[#101216]/72 shadow-sm lg:hidden"
              aria-label="Toggle navigation"
            >
              <MenuButtonIcon open={mobileNavOpen} />
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="mx-auto mt-3 max-w-7xl rounded-[1.75rem] border border-[#101216]/10 bg-[#f6f5f1]/96 p-4 shadow-[0_24px_80px_rgba(15,23,42,0.12)] backdrop-blur-xl lg:hidden">
            <nav className="grid gap-2">
              {PUBLIC_NAV_ITEMS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="rounded-2xl px-4 py-3 text-sm font-normal text-[#101216]/72 transition hover:bg-[#101216]/[0.055] hover:text-[#101216]"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Link
                to="/login"
                className="rounded-2xl border border-[#101216]/10 px-4 py-3 text-center text-sm font-normal text-[#101216]/72"
              >
                Login
              </Link>
              <Link
                to="/login"
                className="rounded-2xl bg-[#f15a24] px-4 py-3 text-center text-sm font-medium text-white"
              >
                Start trial
              </Link>
            </div>
          </div>
        )}
      </header>

      <main className="relative">{children}</main>

      <footer className="relative border-t border-white/10 bg-[#101216] text-[#f6f5f1]">
        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:grid lg:grid-cols-[1.1fr_1.35fr] lg:gap-10 lg:px-10 lg:py-16">
          <div className="max-w-md">
            <PublicBrand inverted />
            <h2 className="font-display mt-8 max-w-sm text-[clamp(1.7rem,2.7vw,2.3rem)] font-medium leading-[1.12] tracking-[-0.04em] text-[#f6f5f1]">
              Every conversation, answered and followed through.
            </h2>
            <p className="mt-4 max-w-sm text-base font-normal leading-[1.35] text-[#f6f5f1]/68">
              AI voice agents, chatbots, follow-up workflows, and call
              intelligence in one workspace.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {["Inbound", "Outbound", "Chat", "CRM handoff"].map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-[#f6f5f1]/12 bg-[#f6f5f1]/[0.07] px-3 py-1.5 text-xs font-normal text-[#f6f5f1]/72"
                >
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-10 grid gap-7 sm:grid-cols-3 lg:mt-0">
            <div>
              <h4 className="text-xs font-medium uppercase tracking-[0.18em] text-[#f6f5f1]/44">
                Product
              </h4>
              <div className="mt-4 space-y-3">
                <Link
                  to="/features"
                  className="-my-1.5 block py-1.5 text-sm font-normal text-[#f6f5f1]/72 transition hover:text-white"
                >
                  Features
                </Link>
                <Link
                  to="/pricing"
                  className="-my-1.5 block py-1.5 text-sm font-normal text-[#f6f5f1]/72 transition hover:text-white"
                >
                  Pricing
                </Link>
                <Link
                  to="/login"
                  className="-my-1.5 block py-1.5 text-sm font-normal text-[#f6f5f1]/72 transition hover:text-white"
                >
                  Start trial
                </Link>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-medium uppercase tracking-[0.18em] text-[#f6f5f1]/44">
                Company
              </h4>
              <div className="mt-4 space-y-3">
                <Link
                  to="/about"
                  className="-my-1.5 block py-1.5 text-sm font-normal text-[#f6f5f1]/72 transition hover:text-white"
                >
                  About
                </Link>
                <Link
                  to="/contact"
                  className="-my-1.5 block py-1.5 text-sm font-normal text-[#f6f5f1]/72 transition hover:text-white"
                >
                  Contact
                </Link>
                <Link
                  to="/faqs"
                  className="-my-1.5 block py-1.5 text-sm font-normal text-[#f6f5f1]/72 transition hover:text-white"
                >
                  FAQs
                </Link>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-medium uppercase tracking-[0.18em] text-[#f6f5f1]/44">
                Legal
              </h4>
              <div className="mt-4 space-y-3">
                <Link
                  to="/privacy"
                  className="-my-1.5 block py-1.5 text-sm font-normal text-[#f6f5f1]/72 transition hover:text-white"
                >
                  Privacy Policy
                </Link>
                <Link
                  to="/terms"
                  className="-my-1.5 block py-1.5 text-sm font-normal text-[#f6f5f1]/72 transition hover:text-white"
                >
                  Terms of Service
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="mx-auto flex max-w-7xl flex-col gap-3 border-t border-[#f6f5f1]/12 px-5 py-4 text-xs font-normal text-[#f6f5f1]/48 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-10">
          <p>© {currentYear} Agently. All rights reserved.</p>
          <p>Voice, chat, CRM, and call intelligence for modern teams.</p>
        </div>
      </footer>
    </div>
  );
};

export { AppLoading, MainLayout, PublicLayout };
