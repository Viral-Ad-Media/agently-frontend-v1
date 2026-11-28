import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import AppModal from "../components/AppModal";
import { voiceCallsApi } from "../services/voiceCallsApi";
import { reportError } from "../lib/errorModal";

type NotificationRecord = {
  id: string;
  type: string;
  title: string;
  body: string;
  entityType: string;
  entityId: string;
  voiceAgentId?: string;
  callRecordId?: string;
  isRead: boolean;
  createdAt: string;
  metadata: Record<string, unknown>;
};

type ToastState = { message: string; tone: "success" | "error" } | null;
type BulkAction = "read" | "unread" | "delete";

const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  business_verification_approved: "Verification approved",
  business_verification_rejected: "Verification not approved",
  call_completed: "Call completed",
  quote_needs_approval: "Quote needs approval",
  quote_accepted: "Quote accepted",
  chat_message: "Chat message",
  call_failed: "Call failed",
  message_captured: "Message captured",
  lead_requested_follow_up: "Follow-up requested",
  unanswered_question_captured: "Unanswered question",
  transfer_requested: "Transfer requested",
  opt_out_requested: "Opt-out requested",
  recording_ready: "Recording ready",
  transcript_ready: "Transcript ready",
  schedule_completed: "Schedule completed",
  schedule_failed: "Schedule failed",
};

const PAGE_SIZE = 12;
const HIDDEN_NOTIFICATION_TYPES = new Set([
  "call_completed",
  "schedule_completed",
  "recording_ready",
  "transcript_ready",
]);

const shouldShowNotificationType = (type: string) =>
  !HIDDEN_NOTIFICATION_TYPES.has(String(type || "").toLowerCase());

const truncateText = (value: string, maxLength = 220) => {
  const text = String(value || "")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, Math.max(0, maxLength - 1)).trim()}…`;
};

const getString = (value: unknown, fallback = "") =>
  typeof value === "string" ? value : value == null ? fallback : String(value);

const isNetworkError = (error: unknown) => {
  const message =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error || "").toLowerCase();
  return (
    !navigator.onLine ||
    message.includes("failed to fetch") ||
    message.includes("networkerror") ||
    message.includes("network request failed")
  );
};

const getFriendlyError = (error: unknown, fallback: string) => {
  if (isNetworkError(error)) {
    return "You are currently not connected to the internet. Please connect to the internet and try again.";
  }
  return error instanceof Error ? error.message : fallback;
};

const normalizeNotification = (value: unknown): NotificationRecord | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const id = getString(raw.id).trim();
  if (!id) return null;

  const metadata =
    raw.metadata &&
    typeof raw.metadata === "object" &&
    !Array.isArray(raw.metadata)
      ? (raw.metadata as Record<string, unknown>)
      : {};

  const type = getString(raw.type, "notification");
  if (!shouldShowNotificationType(type)) return null;

  return {
    id,
    type,
    title: getString(raw.title, "Notification"),
    body: truncateText(getString(raw.body), 220),
    entityType: getString(raw.entity_type || raw.entityType),
    entityId: getString(raw.entity_id || raw.entityId),
    voiceAgentId:
      getString(raw.voice_agent_id || raw.voiceAgentId) || undefined,
    callRecordId:
      getString(raw.call_record_id || raw.callRecordId) || undefined,
    isRead: Boolean(raw.is_read ?? raw.isRead),
    createdAt: getString(raw.created_at || raw.createdAt),
    metadata,
  };
};

const getNotificationArray = (payload: unknown): NotificationRecord[] => {
  if (!payload || typeof payload !== "object") return [];
  const record = payload as Record<string, unknown>;
  const candidate =
    record.notifications || record.data || record.items || record.results;
  const list = Array.isArray(candidate) ? candidate : [];
  return list
    .map(normalizeNotification)
    .filter((item): item is NotificationRecord => Boolean(item));
};

const getUnreadCount = (payload: unknown): number => {
  if (!payload || typeof payload !== "object") return 0;
  const record = payload as Record<string, unknown>;
  const value = Number(
    record.unreadCount ?? record.unread_count ?? record.count ?? 0,
  );
  return Number.isFinite(value) ? Math.max(0, value) : 0;
};

const getNotificationTarget = (notification: NotificationRecord) => {
  const entityType = notification.entityType.toLowerCase();
  const type = notification.type.toLowerCase();
  // Business verification decisions open Phone Numbers on that country, with
  // numbers already listed when approved (one click from buying).
  const path = notification.metadata?.path;
  if (typeof path === "string" && path.startsWith("/")) return path;
  if (entityType === "business_verification" && notification.entityId) {
    return `/phone-numbers?verification=${encodeURIComponent(notification.entityId)}`;
  }
  const callId =
    notification.callRecordId ||
    (entityType.includes("call") ? notification.entityId : "");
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
  return "";
};

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
};

const getTypeLabel = (type: string) =>
  NOTIFICATION_TYPE_LABELS[type] || type.replace(/_/g, " ");

const toneForType = (type: string) => {
  const lower = type.toLowerCase();
  if (lower.includes("failed") || lower.includes("opt_out"))
    return "bg-red-50 text-red-600 border-red-100";
  if (lower.includes("completed") || lower.includes("ready"))
    return "bg-emerald-50 text-emerald-600 border-emerald-100";
  if (
    lower.includes("question") ||
    lower.includes("follow") ||
    lower.includes("message")
  )
    return "bg-amber-50 text-amber-700 border-amber-100";
  return "bg-indigo-50 text-indigo-600 border-indigo-100";
};

const Notifications: React.FC = () => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState<BulkAction | null>(null);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState<ToastState>(null);
  const [deleteTarget, setDeleteTarget] = useState<NotificationRecord | null>(
    null,
  );
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const mountedRef = useRef(true);
  const loadRequestRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string, tone: "success" | "error" = "success") => {
      if (!mountedRef.current) return;
      if (tone === "error") return reportError(message);
      setToast({ message, tone });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) setToast(null);
        toastTimerRef.current = null;
      }, 3500);
    },
    [],
  );

  const loadNotifications = useCallback(async () => {
    const requestId = ++loadRequestRef.current;
    if (mountedRef.current) setLoading(true);
    try {
      const [listPayload, countPayload] = await Promise.all([
        voiceCallsApi.notifications.getNotifications({ limit: 100 }),
        voiceCallsApi.notifications.getUnreadNotificationCount(),
      ]);
      if (!mountedRef.current || requestId !== loadRequestRef.current) return;
      const next = getNotificationArray(listPayload);
      setNotifications(next);
      setUnreadCount(
        getUnreadCount(countPayload) ||
          next.filter((item) => !item.isRead).length,
      );
      setSelectedIds(new Set());
    } catch (error) {
      if (!mountedRef.current || requestId !== loadRequestRef.current) return;
      showToast(
        getFriendlyError(error, "Could not load notifications."),
        "error",
      );
    } finally {
      if (mountedRef.current && requestId === loadRequestRef.current) {
        setLoading(false);
      }
    }
  }, [showToast]);

  useEffect(() => {
    mountedRef.current = true;
    void loadNotifications();
    return () => {
      mountedRef.current = false;
      loadRequestRef.current += 1;
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [loadNotifications]);

  useEffect(() => {
    setPage(1);
    setSelectedIds(new Set());
  }, [filter]);

  const visibleNotifications = useMemo(() => {
    return filter === "unread"
      ? notifications.filter((item) => !item.isRead)
      : notifications;
  }, [filter, notifications]);

  const totalPages = Math.max(
    1,
    Math.ceil(visibleNotifications.length / PAGE_SIZE),
  );
  const pagedNotifications = visibleNotifications.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  );
  const pageIds = useMemo(
    () => pagedNotifications.map((item) => item.id),
    [pagedNotifications],
  );
  const selectedCount = selectedIds.size;
  const selectedOnPage =
    pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));

  const recomputeUnread = (items: NotificationRecord[]) =>
    items.filter((item) => !item.isRead).length;

  const toggleSelected = (id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const togglePageSelection = () => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (selectedOnPage) pageIds.forEach((id) => next.delete(id));
      else pageIds.forEach((id) => next.add(id));
      return next;
    });
  };

  const applyLocalBulk = (ids: string[], action: BulkAction) => {
    setNotifications((current) => {
      let next = current;
      if (action === "delete")
        next = current.filter((item) => !ids.includes(item.id));
      if (action === "read")
        next = current.map((item) =>
          ids.includes(item.id) ? { ...item, isRead: true } : item,
        );
      if (action === "unread")
        next = current.map((item) =>
          ids.includes(item.id) ? { ...item, isRead: false } : item,
        );
      setUnreadCount(recomputeUnread(next));
      return next;
    });
  };

  const runBulkAction = async (action: BulkAction) => {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    setBulkBusy(action);
    applyLocalBulk(ids, action);
    setSelectedIds(new Set());
    try {
      await voiceCallsApi.notifications.bulkUpdateNotifications({
        notificationIds: ids,
        action,
      });
      showToast(
        action === "delete"
          ? "Selected notifications deleted."
          : action === "read"
            ? "Selected notifications marked as read."
            : "Selected notifications marked as unread.",
      );
    } catch (error) {
      showToast(
        getFriendlyError(error, "Could not update selected notifications."),
        "error",
      );
      await loadNotifications();
    } finally {
      setBulkBusy(null);
      setBulkDeleteOpen(false);
    }
  };

  const markRead = async (notification: NotificationRecord) => {
    if (notification.isRead) return;
    setBusyId(notification.id);
    setNotifications((current) => {
      const next = current.map((item) =>
        item.id === notification.id ? { ...item, isRead: true } : item,
      );
      setUnreadCount(recomputeUnread(next));
      return next;
    });
    try {
      await voiceCallsApi.notifications.markNotificationRead(notification.id);
    } catch (error) {
      showToast(
        getFriendlyError(error, "Could not mark notification read."),
        "error",
      );
      await loadNotifications();
    } finally {
      setBusyId(null);
    }
  };

  const markUnread = async (notification: NotificationRecord) => {
    if (!notification.isRead) return;
    setBusyId(notification.id);
    setNotifications((current) => {
      const next = current.map((item) =>
        item.id === notification.id ? { ...item, isRead: false } : item,
      );
      setUnreadCount(recomputeUnread(next));
      return next;
    });
    try {
      await voiceCallsApi.notifications.markNotificationUnread(notification.id);
    } catch (error) {
      showToast(
        getFriendlyError(error, "Could not mark notification unread."),
        "error",
      );
      await loadNotifications();
    } finally {
      setBusyId(null);
    }
  };

  const openRelated = async (notification: NotificationRecord) => {
    await markRead(notification);
    const target = getNotificationTarget(notification);
    if (target) navigate(target);
  };

  const markAllRead = async () => {
    setNotifications((current) =>
      current.map((item) => ({ ...item, isRead: true })),
    );
    setUnreadCount(0);
    try {
      await voiceCallsApi.notifications.markAllNotificationsRead();
      showToast("All notifications marked as read.");
    } catch (error) {
      showToast(
        getFriendlyError(error, "Could not mark all notifications read."),
        "error",
      );
      await loadNotifications();
    }
  };

  const deleteNotification = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setBusyId(target.id);
    setDeleteTarget(null);
    setNotifications((current) => {
      const next = current.filter((item) => item.id !== target.id);
      setUnreadCount(recomputeUnread(next));
      return next;
    });
    setSelectedIds((current) => {
      const next = new Set(current);
      next.delete(target.id);
      return next;
    });
    try {
      await voiceCallsApi.notifications.deleteNotification(target.id);
      showToast("Notification deleted.");
    } catch (error) {
      showToast(
        getFriendlyError(error, "Could not delete notification."),
        "error",
      );
      await loadNotifications();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="animate-fade-up space-y-6">
      {toast ? (
        <div
          className={`fixed right-5 top-5 z-[500] rounded-2xl px-5 py-3 text-sm font-black text-white shadow-xl ${toast.tone === "success" ? "bg-emerald-600" : "bg-red-600"}`}
        >
          {toast.message}
        </div>
      ) : null}

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:rounded-2xl sm:p-4">
          <p className="truncate text-[8px] font-black uppercase tracking-[0.14em] text-slate-400 sm:text-[10px] sm:tracking-[0.2em]">
            Total alerts
          </p>
          <p className="mt-1 text-xl font-black leading-none text-slate-900 sm:mt-2 sm:text-2xl">
            {notifications.length}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-amber-100 bg-amber-50 p-3 shadow-sm sm:rounded-2xl sm:p-4">
          <p className="truncate text-[8px] font-black uppercase tracking-[0.14em] text-amber-700 sm:text-[10px] sm:tracking-[0.2em]">
            Unread
          </p>
          <p className="mt-1 text-xl font-black leading-none text-amber-700 sm:mt-2 sm:text-2xl">
            {unreadCount}
          </p>
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:rounded-2xl sm:p-4">
          <p className="truncate text-[8px] font-black uppercase tracking-[0.14em] text-slate-400 sm:text-[10px] sm:tracking-[0.2em]">
            Latest
          </p>
          <p className="mt-1 truncate text-[10px] font-bold leading-tight text-slate-700 sm:mt-2 sm:text-sm">
            {notifications[0]
              ? formatDate(notifications[0].createdAt)
              : "No alerts yet"}
          </p>
        </div>
      </div>

      <div className="rounded-[2rem] border border-slate-200 bg-white shadow-sm">
        {/* Refresh stays top-right at every width. All/Unread/Mark-all-read
            move to their own compact row below instead of competing with
            the title for space on mobile. */}
        <div className="border-b border-slate-100 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-black text-slate-900 sm:text-xl">
                Notifications
              </h2>
              <p className="mt-1 hidden text-sm text-slate-500 sm:block">
                Actionable alerts for follow-ups, messages, unanswered
                questions, and schedules.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadNotifications()}
              disabled={loading}
              aria-label="Refresh notifications"
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 px-3 text-[10px] font-black uppercase tracking-widest text-slate-500 transition hover:border-amber-200 hover:text-indigo-600 disabled:opacity-40 sm:h-10 sm:px-4"
            >
              {loading ? "Refreshing…" : "Refresh"}
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`rounded-xl px-3 py-1.5 text-[10px] font-black uppercase tracking-widest transition ${filter === "all" ? "bg-slate-900 text-white" : "border border-slate-200 text-slate-500 hover:bg-slate-50"}`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilter("unread")}
              className={`rounded-xl px-3 py-1.5 text-[10px] font-black uppercase tracking-widest transition ${filter === "unread" ? "bg-slate-900 text-white" : "border border-slate-200 text-slate-500 hover:bg-slate-50"}`}
            >
              Unread
            </button>
            <button
              type="button"
              onClick={() => void markAllRead()}
              disabled={!unreadCount}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500 transition hover:border-amber-200 hover:text-indigo-600 disabled:opacity-40"
            >
              Mark all read
            </button>
          </div>
        </div>

        {selectedCount > 0 ? (
          <div className="flex flex-col gap-3 border-b border-slate-100 bg-amber-50/70 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-amber-700">
                <input
                  type="checkbox"
                  checked={selectedOnPage}
                  onChange={togglePageSelection}
                  className="h-4 w-4 rounded border-amber-300"
                />
                Select page
              </label>
              <span className="text-xs font-bold text-amber-700">
                {selectedCount} selected
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void runBulkAction("read")}
                disabled={bulkBusy !== null}
                className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-[10px] font-black uppercase tracking-widest text-slate-600 hover:border-amber-300 disabled:opacity-40"
              >
                Mark read
              </button>
              <button
                type="button"
                onClick={() => void runBulkAction("unread")}
                disabled={bulkBusy !== null}
                className="rounded-xl border border-amber-200 bg-white px-3 py-2 text-[10px] font-black uppercase tracking-widest text-slate-600 hover:border-amber-300 disabled:opacity-40"
              >
                Mark unread
              </button>
              <button
                type="button"
                onClick={() => setBulkDeleteOpen(true)}
                disabled={bulkBusy !== null}
                className="rounded-xl border border-red-100 bg-white px-3 py-2 text-[10px] font-black uppercase tracking-widest text-red-500 hover:bg-red-50 disabled:opacity-40"
              >
                Delete selected
              </button>
            </div>
          </div>
        ) : null}

        {loading ? (
          <div className="p-12 text-center text-sm font-bold text-slate-400">
            Loading notifications...
          </div>
        ) : pagedNotifications.length ? (
          <div className="divide-y divide-slate-100">
            {pagedNotifications.map((notification) => {
              const target = getNotificationTarget(notification);
              return (
                // Compact row instead of a spacious card: tighter padding,
                // smaller text, icon-only actions — same info, less space.
                <div
                  key={notification.id}
                  className={`flex items-start gap-2.5 p-3 transition sm:p-4 ${notification.isRead ? "bg-white" : "bg-amber-50/40"}`}
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.has(notification.id)}
                    onChange={() => toggleSelected(notification.id)}
                    className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300"
                  />
                  <button
                    type="button"
                    onClick={() => void openRelated(notification)}
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notification.isRead ? "bg-slate-200" : "bg-amber-400"}`}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${toneForType(notification.type)}`}
                        >
                          {getTypeLabel(notification.type)}
                        </span>
                        <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">
                          {formatDate(notification.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-sm font-black text-slate-900">
                        {notification.title}
                      </p>
                      {notification.body ? (
                        <p className="mt-0.5 line-clamp-1 text-xs leading-5 text-slate-500">
                          {notification.body}
                        </p>
                      ) : null}
                      {target ? (
                        <p className="mt-1 text-[10px] font-bold text-indigo-600">
                          Open related{" "}
                          {target.startsWith("/calls?")
                            ? "call"
                            : target.replace("/", "")}
                        </p>
                      ) : null}
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1">
                    {notification.isRead ? (
                      <button
                        type="button"
                        onClick={() => void markUnread(notification)}
                        disabled={busyId === notification.id}
                        aria-label="Mark unread"
                        title="Mark unread"
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-amber-200 hover:text-indigo-600 disabled:opacity-40"
                      >
                        <i className="fa-sharp fa-solid fa-envelope text-[10px]" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void markRead(notification)}
                        disabled={busyId === notification.id}
                        aria-label="Mark read"
                        title="Mark read"
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-amber-200 hover:text-indigo-600 disabled:opacity-40"
                      >
                        <i className="fa-sharp fa-solid fa-envelope-open text-[10px]" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(notification)}
                      disabled={busyId === notification.id}
                      aria-label="Delete"
                      title="Delete"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-red-100 text-red-500 transition hover:bg-red-50 disabled:opacity-40"
                    >
                      <i className="fa-sharp fa-solid fa-trash-can text-[10px]" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-14 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <i className="fa-regular fa-bell text-xl" />
            </div>
            <p className="text-lg font-black text-slate-900">
              No notifications found
            </p>
            <p className="mt-2 text-sm text-slate-500">
              Actionable alerts will appear here when leads request follow-up,
              leave messages, ask unanswered questions, or schedules need
              attention.
            </p>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-100 p-5">
          <p className="text-xs font-bold text-slate-400">
            Showing{" "}
            {visibleNotifications.length ? (page - 1) * PAGE_SIZE + 1 : 0}–
            {Math.min(page * PAGE_SIZE, visibleNotifications.length)} of{" "}
            {visibleNotifications.length}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={page <= 1}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-black text-slate-500 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() =>
                setPage((current) => Math.min(totalPages, current + 1))
              }
              disabled={page >= totalPages}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-black text-slate-500 transition hover:bg-slate-50 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      <AppModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete notification?"
        description="This alert will be removed from your notification center."
        size="sm"
        footer={
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-black text-slate-600 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void deleteNotification()}
              disabled={Boolean(deleteTarget && busyId === deleteTarget.id)}
              className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-black text-white transition hover:bg-red-700 disabled:opacity-50"
            >
              Delete
            </button>
          </div>
        }
      >
        <p className="text-sm text-slate-600">
          {deleteTarget?.title || "This notification"} will be deleted. This
          will not delete the related call, lead, or schedule.
        </p>
      </AppModal>

      <AppModal
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        title="Delete selected notifications?"
        description="Selected alerts will be removed from your notification center."
        size="sm"
        footer={
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setBulkDeleteOpen(false)}
              className="flex-1 rounded-xl border border-slate-200 py-3 text-sm font-black text-slate-600 transition hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void runBulkAction("delete")}
              disabled={bulkBusy === "delete"}
              className="flex-1 rounded-xl bg-red-600 py-3 text-sm font-black text-white transition hover:bg-red-700 disabled:opacity-50"
            >
              Delete selected
            </button>
          </div>
        }
      >
        <p className="text-sm text-slate-600">
          {selectedCount} notification{selectedCount === 1 ? "" : "s"} will be
          deleted. Related calls, leads, and schedules will remain available.
        </p>
      </AppModal>
    </div>
  );
};

export default Notifications;
