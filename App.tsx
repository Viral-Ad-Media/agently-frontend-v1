import React, { lazy, Suspense, useEffect, useState } from "react";
import { setFeatureFlags, useFeatureFlag } from "./lib/featureFlags";
import { Routes, Route, Navigate } from "react-router-dom";
import {
  AgentConfig,
  BusinessProfile,
  ChatMessage,
  ChatbotConfig,
  Lead,
  WorkspaceBootstrap,
} from "./types";
import { api, ApiError } from "./services/api";
import {
  clearSessionToken,
  getSessionToken,
  isSessionTokenExpired,
  setSessionToken,
} from "./services/session";
import { AppLoading, MainLayout, PublicLayout } from "./components/Shell";
import StableRouter, {
  RouteCommitBoundary,
} from "./components/StableRouter";
import CallSimulator from "./components/CallSimulator";
import WebcallBadge from "./components/WebcallBadge";
import { WebcallProvider } from "./contexts/WebcallContext";
// THE TOUR. It was written last round but never imported by anything, which is
// why onboarding a test user produced no walkthrough at all.
// ─────────────────────────────────────────────────────────────────────────
import { PageTour, usePageTour } from "./lib/productTour";
import { subscribeToOrgRealtime } from "./services/realtime";
import ErrorModalHost from "./components/ErrorModalHost";

const ROUTE_CHUNK_RELOAD_PREFIX = "agently:route-chunk-reload:";
const ROUTE_CHUNK_STALL_MS = 12000;

/**
 * Recover once from a stale route chunk after a production deployment.
 *
 * A browser tab can keep an older app shell open while a new Vercel deployment
 * replaces the hashed lazy-route files. In that state React Router updates the
 * hash, but the new route import fails and React can leave the previous screen
 * visible. Reloading once fetches the current index and current chunk map.
 */
function lazyRoute<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  routeKey: string,
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    const reloadKey = `${ROUTE_CHUNK_RELOAD_PREFIX}${routeKey}`;
    try {
      const loading = importer();
      // A download can stall without ever failing. The first time, treat that
      // as a failure so the reload below runs; after that, just keep waiting.
      const firstTry =
        typeof window !== "undefined" &&
        !window.sessionStorage.getItem(reloadKey);
      let stallTimer: ReturnType<typeof setTimeout> | undefined;
      const module = await (firstTry
        ? Promise.race([
            loading,
            new Promise<never>((_, reject) => {
              stallTimer = setTimeout(
                () => reject(new Error(`Loading ${routeKey} stalled`)),
                ROUTE_CHUNK_STALL_MS,
              );
            }),
          ]).finally(() => clearTimeout(stallTimer))
        : loading);
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem(reloadKey);
      }
      return module;
    } catch (error) {
      if (typeof window !== "undefined") {
        try {
          if (!window.sessionStorage.getItem(reloadKey)) {
            window.sessionStorage.setItem(reloadKey, "1");
            window.location.reload();
            return await new Promise<never>(() => {});
          }
          window.sessionStorage.removeItem(reloadKey);
        } catch {
          // Storage can be unavailable in strict privacy modes. Surface the
          // original import error rather than hiding it behind another error.
        }
      }
      throw error;
    }
  });
}

const Login = lazyRoute(() => import("./pages/Login"), "login");
const ForgotPassword = lazyRoute(
  () => import("./pages/ForgotPassword"),
  "forgot-password",
);
const AcceptInvite = lazyRoute(
  () => import("./pages/AcceptInvite"),
  "accept-invite",
);
const Features = lazyRoute(() => import("./pages/Features"), "features");
const LandingPage = lazyRoute(() => import("./pages/LandingPage"), "landing-page");
const About = lazyRoute(() => import("./pages/About"), "about");
const Contact = lazyRoute(() => import("./pages/Contact"), "contact");
const FAQs = lazyRoute(() => import("./pages/FAQs"), "faqs");
const Pricing = lazyRoute(() => import("./pages/Pricing"), "pricing");
const Terms = lazyRoute(() => import("./pages/Terms"), "terms");
const Privacy = lazyRoute(() => import("./pages/Privacy"), "privacy");
const Blog = lazyRoute(() => import("./pages/Blog"), "blog");
const BlogPost = lazyRoute(() => import("./pages/BlogPost"), "blog-post");
const SuperAdmin = lazyRoute(() => import("./pages/SuperAdmin"), "super-admin");

/*
 * Signed-in screens load on demand too. They used to be bundled into the entry
 * file, so a first visit to the home page downloaded the whole dashboard
 * before anything appeared, and one stalled file meant a blank page.
 */
const workspacePages = {
  AgentSettings: () => import("./pages/AgentSettings"),
  Billing: () => import("./pages/Billing"),
  Dashboard: () => import("./pages/Dashboard"),
  KnowledgeBases: () => import("./pages/KnowledgeBases"),
  LeadsInbox: () => import("./pages/LeadsInbox"),
  FrontDesk: () => import("./pages/FrontDesk"),
  Messenger: () => import("./pages/Messenger"),
  Notifications: () => import("./pages/Notifications"),
  Onboarding: () => import("./pages/Onboarding"),
  OutreachScheduler: () => import("./pages/OutreachScheduler"),
  PhoneNumbers: () => import("./pages/PhoneNumbers"),
  Settings: () => import("./pages/Settings"),
  Team: () => import("./pages/Team"),
  Integrations: () => import("./pages/Integrations"),
  Bookings: () => import("./pages/Bookings"),
  Operator: () => import("./pages/Operator"),
};
const AgentSettings = lazyRoute(workspacePages.AgentSettings, "agent-settings");
const Billing = lazyRoute(workspacePages.Billing, "billing");
const Dashboard = lazyRoute(workspacePages.Dashboard, "dashboard");
const KnowledgeBases = lazyRoute(workspacePages.KnowledgeBases, "knowledge-bases");
const LeadsInbox = lazyRoute(workspacePages.LeadsInbox, "leads-inbox");
const FrontDesk = lazyRoute(workspacePages.FrontDesk, "front-desk");
const Messenger = lazyRoute(workspacePages.Messenger, "messenger");
const Notifications = lazyRoute(workspacePages.Notifications, "notifications");
const Onboarding = lazyRoute(workspacePages.Onboarding, "onboarding");
const OutreachScheduler = lazyRoute(workspacePages.OutreachScheduler, "outreach-scheduler");
const PhoneNumbers = lazyRoute(workspacePages.PhoneNumbers, "phone-numbers");
const Settings = lazyRoute(workspacePages.Settings, "settings");
const Team = lazyRoute(workspacePages.Team, "team");
const Integrations = lazyRoute(workspacePages.Integrations, "integrations");
const Bookings = lazyRoute(workspacePages.Bookings, "bookings");
const Operator = lazyRoute(workspacePages.Operator, "operator");

/** Fetch the other screens one at a time once signed in, so navigation stays instant. */
async function prefetchWorkspacePages() {
  for (const load of Object.values(workspacePages)) {
    try {
      await load();
    } catch {
      return; // offline or a new release: the screen itself retries when opened
    }
  }
}

function hasPasswordResetTokenInUrl() {
  if (typeof window === "undefined") return false;
  const href = window.location.href || "";
  const hash = window.location.hash || "";
  const search = window.location.search || "";
  return (
    /(?:[?&#]|%3F|%26)(resetToken|token)=/i.test(href) ||
    /(?:[?&])(resetToken|token)=/i.test(search) ||
    /(?:[?&])(resetToken|token)=/i.test(hash)
  );
}

interface ProtectedRouteProps {
  children: React.ReactNode;
  isInitializing: boolean;
  user: WorkspaceBootstrap["user"] | null;
  org: WorkspaceBootstrap["organization"] | null;
  onLogout: () => void;
  onGenerateFaqs: React.ComponentProps<typeof Onboarding>["onGenerateFaqs"];
  onOnboardingComplete: React.ComponentProps<typeof Onboarding>["onComplete"];
}

/**
 * Keep the authenticated route wrapper at module scope.
 *
 * Defining this component inside App creates a new component type every time
 * workspace state changes. React then unmounts and remounts MainLayout and the
 * active page, which is especially disruptive when realtime refreshes overlap
 * a route transition in production.
 */
const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  isInitializing,
  user,
  org,
  onLogout,
  onGenerateFaqs,
  onOnboardingComplete,
}) => {
  if (isInitializing) return <AppLoading />;
  if (!user) return <Navigate to="/login" replace />;
  if (!org) return <AppLoading />;

  if (!org.profile.onboarded) {
    return (
      <Onboarding
        businessName={org.profile.name}
        onGenerateFaqs={onGenerateFaqs}
        onComplete={onOnboardingComplete}
      />
    );
  }

  return (
    <MainLayout org={org} user={user} onLogout={onLogout}>
      <Suspense
        fallback={
          <div className="flex min-h-[24rem] items-center justify-center" role="status" aria-label="Loading">
            <span className="h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-500" />
          </div>
        }
      >
        {children}
      </Suspense>
    </MainLayout>
  );
};

/**
 * Tours only run for signed-in, onboarded users, so the caller gates this with
 * `enabled` rather than the host living inside the authenticated subtree —
 * that subtree remounts on every navigation and tab switch, which used to tear
 * the tour down mid-run. usePageTour subscribes to the hash itself, so the
 * host works fine from outside <Routes>. Progress is localStorage-only for
 * now: no fetch, no route polling.
 */
const ProductTourHost: React.FC<{ enabled: boolean }> = ({ enabled }) =>
  /*
   * The hook must not run until the tenant is actually eligible.
   *
   * A brand-new signup lands on /dashboard but renders Onboarding, because the
   * org is not onboarded yet. When usePageTour lived here unconditionally it
   * still armed against /dashboard during onboarding and burned its
   * once-per-session flag before the user could ever see a tour — which is why
   * brand-new tenants, the entire audience for this thing, got nothing. Gating
   * the MOUNT rather than the render means the hook first runs the moment
   * onboarding completes.
   */
  enabled ? <ActiveProductTour /> : null;

const ActiveProductTour: React.FC = () => {
  const tour = usePageTour();
  if (!tour.open || !tour.page) return null;
  return (
    <PageTour
      page={tour.page}
      steps={tour.steps}
      open={tour.open}
      onClose={tour.close}
    />
  );
};

const App: React.FC = () => {
  // Super Admin kill switch for calendar/Calendly booking (lib/featureFlags.ts).
  const calendarFeatureOn = useFeatureFlag("calendar");
  const [workspace, setWorkspace] = useState<WorkspaceBootstrap | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [startupError, setStartupError] = useState("");
  const [logoutError,setLogoutError]=useState('');
  const [creditAlert, setCreditAlert] = useState<{
    message: string;
    balanceUsd?: number;
    minimumRequiredUsd?: number;
    action?: string;
    topUpPath?: string;
  } | null>(null);

  /*
   * A session token exists the moment login succeeds, but `user` only lands
   * once the workspace bootstrap resolves. Route guards looking at
   * user/isInitializing alone saw a brief signed-out-looking gap and
   * redirected to /login, which forwarded to /dashboard — losing deep links.
   */
  const authPending = isInitializing || Boolean(getSessionToken());
  const user = workspace?.user ?? null;
  const org = workspace?.organization ?? null;
  const calls = workspace?.calls ?? [];
  const leads = workspace?.leads ?? [];
  const conversation = workspace?.conversation ?? [];
  const dashboard = workspace?.dashboard ?? null;
  const knowledgeBases = workspace?.knowledgeBases ?? [];

  useEffect(() => {
    if (typeof window === "undefined") return;

    const readTokenFromUrl = () => {
      const candidates: string[] = [];
      candidates.push(window.location.search || "");
      // Reset links sent while the app routed on the fragment still arrive as
      // /#/forgot-password?resetToken=… The hash shim in index.tsx converts
      // those before React mounts, but an email client that rewrites the URL
      // can still deliver one here, so keep reading it.
      candidates.push(
        window.location.hash.includes("?")
          ? window.location.hash.slice(window.location.hash.indexOf("?"))
          : "",
      );

      for (const candidate of candidates) {
        const params = new URLSearchParams(candidate);
        const token = params.get("resetToken") || params.get("token");
        if (token) return token.trim().replace(/[\s.]+$/g, "");
      }
      return "";
    };

    const resetToken = readTokenFromUrl();
    const isAlreadyResetRoute =
      window.location.pathname.startsWith("/forgot-password") ||
      window.location.pathname.startsWith("/reset-password");
    /*
     * Team invitation links are /accept-invite?token=…, and `token` is also
     * one of the names a reset link may use. Without this exemption every
     * invitation was rewritten into /forgot-password?resetToken=… and the
     * invitee landed on a reset form holding a token that is not a reset
     * token — the invitation could never be accepted.
     */
    const isInvitationRoute =
      window.location.pathname.startsWith("/accept-invite");
    if (!resetToken || isAlreadyResetRoute || isInvitationRoute) return;

    const nextUrl = `${window.location.origin}/forgot-password?resetToken=${encodeURIComponent(resetToken)}`;
    // Still a full replace() rather than history.replaceState: the email client
    // opens /?resetToken=… before React mounts, and replacing the document is
    // what guarantees the router boots straight into the reset route.
    window.location.replace(nextUrl);
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent).detail || {};
      setCreditAlert({
        message:
          detail.message || "Usage credit is required before you can continue.",
        balanceUsd: Number(detail.balanceUsd || 0),
        minimumRequiredUsd: Number(detail.minimumRequiredUsd || 0),
        action: detail.action || "usage",
        topUpPath: detail.topUpPath || "/billing",
      });
    };
    window.addEventListener(
      "agently:billing-credit-required",
      handler as EventListener,
    );
    return () =>
      window.removeEventListener(
        "agently:billing-credit-required",
        handler as EventListener,
      );
  }, []);

  useEffect(() => {
    const handleAuthExpired = () => {
      clearSessionToken();
      setWorkspace(null);
      setStartupError("");
    };
    window.addEventListener("agently:auth-expired", handleAuthExpired);
    return () =>
      window.removeEventListener("agently:auth-expired", handleAuthExpired);
  }, []);

  /*
   * The server's own auth policy, fetched once.
   *
   * The resend cooldown is enforced server-side; asking for it rather than
   * hardcoding 60 means changing AUTH_RESEND_COOLDOWN_SECONDS does not leave
   * the button lying about how long the wait is.
   */
  const [authConfig, setAuthConfig] = useState<Awaited<
    ReturnType<typeof api.getAuthConfig>
  > | null>(null);

  useEffect(() => {
    let cancelled = false;
    void api
      .getAuthConfig()
      .then((config) => {
        if (!cancelled) setAuthConfig(config);
        setFeatureFlags(
          (config as { featureFlags?: Record<string, boolean> | null })
            ?.featureFlags,
        );
      })
      .catch(() => {
        // Non-fatal: the panel falls back to the documented default.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const applyWorkspace = (nextWorkspace: WorkspaceBootstrap) => {
    setFeatureFlags(nextWorkspace.featureFlags);
    setWorkspace(nextWorkspace);
    setStartupError("");
  };

  const loadWorkspace = async () => {
    const nextWorkspace = await api.bootstrap();
    applyWorkspace(nextWorkspace);
    return nextWorkspace;
  };

  useEffect(() => {
    const token = getSessionToken();
    if (!token) {
      setIsInitializing(false);
      return;
    }

    if (isSessionTokenExpired(token)) {
      clearSessionToken();
      setWorkspace(null);
      setIsInitializing(false);
      return;
    }

    let isMounted = true;

    const bootstrap = async () => {
      try {
        const nextWorkspace = await api.bootstrap();
        if (isMounted) applyWorkspace(nextWorkspace);
      } catch (error) {
        const isInvalidSession =
          error instanceof ApiError && error.status === 401;
        if (isInvalidSession || isSessionTokenExpired(token)) {
          clearSessionToken();
          if (isMounted) {
            setWorkspace(null);
            setStartupError("");
          }
        } else if (isMounted) {
          setStartupError(
            error instanceof Error
              ? error.message
              : "Agently could not load your workspace. Your login is still valid.",
          );
        }
      } finally {
        if (isMounted) setIsInitializing(false);
      }
    };

    void bootstrap();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!org?.id) return;
    const id = window.setTimeout(() => void prefetchWorkspacePages(), 4000);
    return () => window.clearTimeout(id);
  }, [org?.id]);

  const realtimeDebounceRef = React.useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const workspaceRefreshPromiseRef =
    React.useRef<Promise<WorkspaceBootstrap> | null>(null);
  useEffect(() => {
    if (!org?.id) return;
    const unsubscribe = subscribeToOrgRealtime(org.id, {
      onWallet: (balanceUsd) => {
        window.dispatchEvent(
          new CustomEvent("agently:wallet-refresh", {
            detail: Number.isFinite(Number(balanceUsd))
              ? { organizationId: org.id, balanceUsd: Number(balanceUsd) }
              : { organizationId: org.id },
          }),
        );
      },
      onAny: () => {
        if (realtimeDebounceRef.current)
          clearTimeout(realtimeDebounceRef.current);
        realtimeDebounceRef.current = setTimeout(() => {
          if (typeof document !== "undefined" && document.hidden) return;
          void refreshWorkspace().catch((error) => {
            if (!(error instanceof ApiError) || error.status !== 401) {
              console.warn(
                "[workspace] realtime refresh skipped:",
                error instanceof Error ? error.message : error,
              );
            }
          });
        }, 3000);
      },
    });
    return () => {
      unsubscribe();
      if (realtimeDebounceRef.current)
        clearTimeout(realtimeDebounceRef.current);
    };
  }, [org?.id]);

  /*
   * Authentication is two steps now, and only the second one produces a token.
   *
   * handleLogin and handleRegister deliberately do NOT touch session storage:
   * what they return is a challenge, not a session. Storing anything here was
   * the old bug — the client treated "we sent you something" as "you are signed
   * in", which is how the magic-link flow ended up bypassing the mailbox
   * entirely.
   */
  const handleLogin = async (email: string, password: string) => {
    const response = await api.login(email, password);
    // Only the temporary app-review account gets a session straight away.
    if ("token" in response) {
      setSessionToken(response.token);
      await loadWorkspace();
      return null;
    }
    return response;
  };

  const handleRegister = async (payload: {
    name: string;
    companyName: string;
    email: string;
    password: string;
  }) => api.register(payload);

  /** Step 2 of signup. The first point at which a session exists. */
  const handleVerifyEmail = async (pendingToken: string, code: string) => {
    const response = await api.verifyEmail(pendingToken, code);
    setSessionToken(response.token);
    await loadWorkspace();
  };

  /** Step 2 of sign-in. */
  const handleVerifyLoginOtp = async (pendingToken: string, code: string) => {
    const response = await api.verifyLoginOtp(pendingToken, code);
    setSessionToken(response.token);
    await loadWorkspace();
  };

  const handleResendCode = async (pendingToken: string) =>
    api.resendAuthCode(pendingToken);

  const handleAcceptInvitation = async (token: string) => {
    const response = await api.acceptInvitation(token);
    setSessionToken(response.token);
    await loadWorkspace();
    return { mustSetPassword: response.mustSetPassword };
  };

  const handleLogout = async () => {
    try {
      if (getSessionToken()) {
        await api.logout();
      }
    } catch (error) {
      if(!(error instanceof ApiError && error.status===401)) {
        setLogoutError('Sign-out could not be confirmed. Your session is still open. Please retry.');
        return;
      }
    }
    setLogoutError('');
    clearSessionToken();
    setWorkspace(null);
  };

  const retryWorkspaceInitialization = async () => {
    setIsInitializing(true);
    try {
      await loadWorkspace();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearSessionToken();
        setWorkspace(null);
        setStartupError("");
      } else {
        setStartupError(
          error instanceof Error
            ? error.message
            : "Agently could not load your workspace. Your login is still valid.",
        );
      }
    } finally {
      setIsInitializing(false);
    }
  };

  const refreshWorkspace = async () => {
    // Production realtime events and user actions can request a refresh at the
    // same time. Collapse them into one bootstrap request so route changes are
    // never competing with several full-workspace responses.
    if (!workspaceRefreshPromiseRef.current) {
      workspaceRefreshPromiseRef.current = loadWorkspace().finally(() => {
        workspaceRefreshPromiseRef.current = null;
      });
    }
    await workspaceRefreshPromiseRef.current;
  };

  const requireWorkspace = () => {
    if (!workspace || !org) {
      throw new Error("Workspace is not ready yet.");
    }
    return { workspace, org };
  };

  const handleGenerateFaqs = async (website: string) => {
    return api.generateOnboardingFaqs(website);
  };
  /*
   * Per-page tours. Each page introduces itself once, the first time it is
   * opened, and never again. Replaces the single 45-step journey that
   * reappeared on every dashboard visit.
   */
  /*
   * usePageTour now tracks the HashRouter location itself. It previously
   * received window.location.hash read during THIS component's render, but App
   * sits outside <Router> and does not re-render on navigation — so the hook
   * kept whichever route was current when App last rendered. That is why tours
   * fired on the wrong page, or never fired at all after the first navigation.
   */
  // The tour mounts as <ProductTourHost /> below, outside RouteCommitBoundary
  // so navigation cannot tear it down. No /api/tour/state call, no route poll.

  const handleOnboardingComplete = async (
    profile: BusinessProfile,
    agent: AgentConfig,
  ) => {
    await api.completeOnboarding(profile, agent);
    // first dashboard render after onboarding triggers the dashboard page tour

    // Move the user out of onboarding immediately after the API confirms
    // completion. The follow-up bootstrap refresh will load the full saved
    // agent/chatbot/KB state, but this optimistic update prevents a short-lived
    // cached org row from rendering step 1 again.
    setWorkspace((currentWorkspace) => {
      if (!currentWorkspace) return currentWorkspace;
      return {
        ...currentWorkspace,
        organization: {
          ...currentWorkspace.organization,
          profile: {
            ...currentWorkspace.organization.profile,
            ...profile,
            onboarded: true,
          },
        },
      };
    });

    try {
      await refreshWorkspace();
    } catch (error) {
      console.warn(
        "[onboarding] workspace refresh after completion failed:",
        error instanceof Error ? error.message : error,
      );
    }
  };

  const handleUpdateAgent = async (updates: Partial<AgentConfig>) => {
    await api.updateAgent(updates);
    await refreshWorkspace();
  };

  const handleCreateVoiceAgent = async (payload?: Partial<AgentConfig>) => {
    await api.createVoiceAgent(payload);
    await refreshWorkspace();
  };

  const handleActivateVoiceAgent = async (voiceAgentId: string) => {
    await api.activateVoiceAgent(voiceAgentId);
    await refreshWorkspace();
  };

  const handleDeleteVoiceAgent = async (voiceAgentId: string) => {
    await api.deleteVoiceAgent(voiceAgentId);
    await refreshWorkspace();
  };

  const handleAssignVoiceAgentKnowledgeBase = async (
    knowledgeBaseId: string,
    voiceAgentId: string,
  ) => {
    await api.assignVoiceAgentKnowledgeBase(knowledgeBaseId, voiceAgentId);
    await refreshWorkspace();
  };

  const handleAssignChatbotKnowledgeBase = async (
    knowledgeBaseId: string,
    chatbotId: string,
  ) => {
    await api.assignChatbotKnowledgeBase(knowledgeBaseId, chatbotId);
    await refreshWorkspace();
  };

  const handleUpdateRules = async (
    ruleUpdates: Partial<AgentConfig["rules"]>,
  ) => {
    const { org: currentOrg } = requireWorkspace();
    await api.updateAgent({
      rules: {
        ...currentOrg.agent.rules,
        ...ruleUpdates,
      },
    });
    await refreshWorkspace();
  };

  const handleAddFaq = async () => {
    await api.createFaq(
      "New FAQ question",
      "Add the answer your agent should use.",
    );
    await refreshWorkspace();
  };

  const handleUpdateFaq = async (
    faqId: string,
    updates: { question?: string; answer?: string },
  ) => {
    await api.updateFaq(faqId, updates);
    await refreshWorkspace();
  };

  const handleRemoveFaq = async (faqId: string) => {
    await api.removeFaq(faqId);
    await refreshWorkspace();
  };

  const handleSyncFaqs = async (website?: string) => {
    const { org: currentOrg } = requireWorkspace();
    await api.syncFaqs(website || currentOrg.profile.website);
    await refreshWorkspace();
  };

  const handleImportChatbotFaqs = async (
    chatbotId: string,
    website: string,
  ): Promise<void> => {
    await api.importChatbotWebsite(chatbotId, website);
    await refreshWorkspace();
  };

  const handleRestartAgent = async () => {
    const response = await api.restartAgent();
    window.alert(response.message);
  };

  const handleCreateChatbot = async () => {
    await api.createChatbot();
    await refreshWorkspace();
  };

  const handleUpdateChatbot = async (
    chatbotId: string,
    updates: Partial<ChatbotConfig>,
  ) => {
    await api.updateChatbot(chatbotId, updates);
    await refreshWorkspace();
  };

  const handleActivateChatbot = async (chatbotId: string) => {
    await api.activateChatbot(chatbotId);
    await refreshWorkspace();
  };

  const handleDeleteChatbot = async (chatbotId: string) => {
    await api.deleteChatbot(chatbotId);
    await refreshWorkspace();
  };

  const handleSendMessage = async (
    message: string,
    chatbotId?: string,
  ): Promise<ChatMessage> => {
    const response = await api.sendMessengerMessage(message, chatbotId);
    setWorkspace((currentWorkspace) =>
      currentWorkspace
        ? { ...currentWorkspace, conversation: response.conversation }
        : currentWorkspace,
    );
    return response.assistantMessage;
  };

  const handleResetConversation = async (chatbotId?: string) => {
    const response = await api.resetMessenger(chatbotId);
    setWorkspace((currentWorkspace) =>
      currentWorkspace
        ? { ...currentWorkspace, conversation: response.conversation }
        : currentWorkspace,
    );
  };

  const handleUpdateLead = async (leadId: string, updates: Partial<Lead>) => {
    // Pipeline stage lives on the CRM endpoint: PATCH /api/leads/:id ignores
    // crmStage, so dragging a card or "Convert to deal" used to snap back on
    // refresh. The CRM route validates the stage and logs a stage_change.
    const { crmStage, ...rest } = updates;
    if (crmStage !== undefined) {
      await api.updateCrmLead(leadId, { crm_stage: crmStage });
    }
    if (Object.keys(rest).length) {
      await api.updateLead(leadId, rest);
    }
  };

  const handleCreateLead = async (
    payload: Pick<Lead, "name" | "email" | "phone" | "reason">,
  ) => {
    await api.createLead(payload);
    await refreshWorkspace();
  };

  const handleExportLeads = async () => {
    await api.exportLeadsCsv();
  };

  const handleImportLeadsCsv = async (csv: string) => {
    await api.importLeadsCsv(csv);
    await refreshWorkspace();
  };

  const handleDeleteLead = async (leadId: string) => {
    await (api as any).deleteLead(leadId);
    await refreshWorkspace();
  };

  const handleBulkDeleteLeads = async (leadIds: string[]) => {
    await (api as any).bulkDeleteLeads(leadIds);
    await refreshWorkspace();
  };

  const handleInviteMember = async (
    email: string,
    role: "Admin" | "Viewer",
    name: string,
  ) => {
    await api.inviteMember(email, role, name);
    await refreshWorkspace();
  };

  const handleRemoveMember = async (memberId: string) => {
    await api.removeMember(memberId);
    await refreshWorkspace();
  };

  const handleUpdatePlan = async (plan: "Starter" | "Pro") => {
    await api.updatePlan(plan);
    await refreshWorkspace();
  };

  const handleCancelPlan = async () => {
    await api.cancelPlan();
    await refreshWorkspace();
  };

  const handleDownloadInvoice = async (invoiceId: string) => {
    await api.downloadInvoice(invoiceId);
  };

  const handleContactSales = async () => {
    const { workspace: currentWorkspace } = requireWorkspace();
    await api.submitContactSales({
      name: currentWorkspace.user.name,
      email: currentWorkspace.user.email,
      companyName: currentWorkspace.organization.profile.name,
      expectedVolume: `${currentWorkspace.organization.subscription.usage.calls} monthly calls`,
      message: `Interested in a custom SaaS plan for ${currentWorkspace.organization.profile.name}.`,
    });
    window.alert("Sales inquiry sent successfully.");
  };

  const handleDownloadCallReport = async (callId: string) => {
    await api.downloadCallReport(callId);
  };

  const handleSaveSettings = async (settings: {
    timezone: string;
    phoneNumber: string;
    account?: { name?: string; email?: string };
    businessProfile?: {
      name?: string;
      industry?: string;
      website?: string;
      location?: string;
    };
  }) => {
    const saved = await api.updateSettings(settings);
    setWorkspace((currentWorkspace) => {
      if (!currentWorkspace) return currentWorkspace;
      const savedBusinessProfile =
        saved.businessProfile || settings.businessProfile || {};
      return {
        ...currentWorkspace,
        user: saved.account
          ? { ...currentWorkspace.user, ...saved.account }
          : currentWorkspace.user,
        organization: {
          ...currentWorkspace.organization,
          settings: {
            ...currentWorkspace.organization.settings,
            timezone:
              saved.timezone || currentWorkspace.organization.settings.timezone,
            phoneNumber:
              saved.phoneNumber ??
              currentWorkspace.organization.settings.phoneNumber,
            twilio:
              saved.twilio || currentWorkspace.organization.settings.twilio,
          },
          profile: {
            ...currentWorkspace.organization.profile,
            ...savedBusinessProfile,
            timezone:
              saved.timezone || currentWorkspace.organization.profile.timezone,
          },
          phoneNumber:
            saved.phoneNumber ?? currentWorkspace.organization.phoneNumber,
        },
      };
    });

    // Settings.tsx types onSave as returning the saved settings. This function
    // updated local state and then returned nothing, so its inferred type was
    // Promise<void>. api.updateSettings already gives us the saved record —
    // handing it back costs nothing and is strictly more useful than void.
    return saved;
  };

  const handleChangePassword = async (payload: {
    currentPassword: string;
    newPassword: string;
  }) => {
    /*
     * Changing a password revokes every session for the account, including the
     * one this tab is holding. The API hands back a replacement token for
     * exactly that reason; storing it is what keeps the user in Settings
     * instead of bouncing them to the sign-in form a second later.
     */
    const response = await api.changePassword(payload);
    if (response?.token) setSessionToken(response.token);
  };

  const protectedRouteProps: Omit<ProtectedRouteProps, "children"> = {
    isInitializing,
    user,
    org,
    onLogout: handleLogout,
    onGenerateFaqs: handleGenerateFaqs,
    onOnboardingComplete: handleOnboardingComplete,
  };

  if (isInitializing) {
    return <AppLoading />;
  }

  if (getSessionToken() && !workspace && startupError) {
    return (
      <div className="min-h-screen bg-slate-100 px-6 py-12 flex items-center justify-center">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <i className="fa-sharp fa-solid fa-cloud-exclamation" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            Workspace temporarily unavailable
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {startupError}
          </p>
          <p className="mt-2 text-xs leading-5 text-slate-500">
            Agently has kept your login session. Retrying will not sign you out
            or remove any data.
          </p>
          <div className="mt-6 flex gap-3">
            <button
              type="button"
              onClick={() => void retryWorkspaceInitialization()}
              className="flex-1 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Log out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    // WebcallProvider wraps the router (not the other way around) precisely
    // because every route below independently remounts MainLayout on
    // navigation (see contexts/WebcallContext.tsx) — anything owning live
    // call state has to live outside that remount boundary to survive it.
    <WebcallProvider>
      {logoutError&&<div role="alert" className="fixed right-5 top-5 z-[100] max-w-sm rounded-xl border border-red-200 bg-white p-4 text-sm text-red-800 shadow-lg">{logoutError}<button type="button" onClick={()=>void handleLogout()} className="ml-3 font-semibold underline">Retry sign-out</button></div>}
      <StableRouter>
        <RouteCommitBoundary fallback={<AppLoading />}>
          <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/admin" element={<SuperAdmin />} />
          <Route
            path="/blog"
            element={
              <PublicLayout>
                <Blog />
              </PublicLayout>
            }
          />
          <Route
            path="/blog/:slug"
            element={
              <PublicLayout>
                <BlogPost />
              </PublicLayout>
            }
          />
          <Route
            path="/about"
            element={
              <PublicLayout>
                <About />
              </PublicLayout>
            }
          />
          <Route
            path="/contact"
            element={
              <PublicLayout>
                <Contact />
              </PublicLayout>
            }
          />
          <Route
            path="/faqs"
            element={
              <PublicLayout>
                <FAQs />
              </PublicLayout>
            }
          />
          <Route
            path="/pricing"
            element={
              <PublicLayout>
                <Pricing />
              </PublicLayout>
            }
          />
          <Route
            path="/terms"
            element={
              <PublicLayout>
                <Terms />
              </PublicLayout>
            }
          />
          <Route
            path="/privacy"
            element={
              <PublicLayout>
                <Privacy />
              </PublicLayout>
            }
          />
          <Route
            path="/login"
            element={
              user ? (
                <Navigate to="/dashboard" />
              ) : (
                <Login
                  onLogin={handleLogin}
                  onRegister={handleRegister}
                  onVerifyEmail={handleVerifyEmail}
                  onVerifyLoginOtp={handleVerifyLoginOtp}
                  onResendCode={handleResendCode}
                  resendCooldownSeconds={authConfig?.resendCooldownSeconds ?? 60}
                />
              )
            }
          />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ForgotPassword />} />
          <Route
            path="/accept-invite"
            element={
              <AcceptInvite
                onAccept={handleAcceptInvitation}
                onSetPassword={(newPassword) =>
                  handleChangePassword({ currentPassword: "", newPassword })
                }
              />
            }
          />
          <Route
            path="/features"
            element={
              <PublicLayout>
                <Features />
              </PublicLayout>
            }
          />
          <Route
            path="/dashboard"
            element={
              org && dashboard ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <Dashboard org={org} dashboard={dashboard} />
                </ProtectedRoute>
              ) : user || authPending ? (
                // org can be null both while bootstrapping AND briefly after,
                // while the workspace loads. Only a genuinely signed-OUT user
                // should be redirected: sending a signed-in one to /login
                // bounced them straight on to /dashboard, losing the route
                // they actually asked for.
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          <Route
            path="/operator"
            element={
              org ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <Operator org={org} user={user} />
                </ProtectedRoute>
              ) : user || authPending ? (
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          <Route
            path="/agent"
            element={
              org ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <AgentSettings
                    org={org}
                    onUpdateAgent={handleUpdateAgent}
                    onCreateVoiceAgent={handleCreateVoiceAgent}
                    onActivateVoiceAgent={handleActivateVoiceAgent}
                    onDeleteVoiceAgent={handleDeleteVoiceAgent}
                    knowledgeBases={knowledgeBases}
                    onAssignKnowledgeBase={handleAssignVoiceAgentKnowledgeBase}
                    onUpdateRules={handleUpdateRules}
                    onAddFaq={handleAddFaq}
                    onUpdateFaq={handleUpdateFaq}
                    onRemoveFaq={handleRemoveFaq}
                    onSyncFaqs={handleSyncFaqs}
                    onRestartAgent={handleRestartAgent}
                  />
                </ProtectedRoute>
              ) : user || authPending ? (
                // org can be null both while bootstrapping AND briefly after,
                // while the workspace loads. Only a genuinely signed-OUT user
                // should be redirected: sending a signed-in one to /login
                // bounced them straight on to /dashboard, losing the route
                // they actually asked for.
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          <Route
            path="/messenger"
            element={
              org ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <Messenger
                    org={org}
                    messages={conversation}
                    onSendMessage={handleSendMessage}
                    onResetConversation={handleResetConversation}
                    onCreateChatbot={handleCreateChatbot}
                    onUpdateChatbot={handleUpdateChatbot}
                    onImportChatbotFaqs={handleImportChatbotFaqs}
                    onActivateChatbot={handleActivateChatbot}
                    onDeleteChatbot={handleDeleteChatbot}
                    knowledgeBases={knowledgeBases}
                    onAssignKnowledgeBase={handleAssignChatbotKnowledgeBase}
                  />
                </ProtectedRoute>
              ) : user || authPending ? (
                // org can be null both while bootstrapping AND briefly after,
                // while the workspace loads. Only a genuinely signed-OUT user
                // should be redirected: sending a signed-in one to /login
                // bounced them straight on to /dashboard, losing the route
                // they actually asked for.
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          <Route
            path="/calls"
            element={
              org ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <PhoneNumbers
                    org={org}
                    calls={calls}
                    onDownloadReport={handleDownloadCallReport}
                    onAgentUpdated={() => void refreshWorkspace()}
                    initialTab="calls"
                  />
                </ProtectedRoute>
              ) : user || authPending ? (
                // org can be null both while bootstrapping AND briefly after,
                // while the workspace loads. Only a genuinely signed-OUT user
                // should be redirected: sending a signed-in one to /login
                // bounced them straight on to /dashboard, losing the route
                // they actually asked for.
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          <Route
            path="/outreach"
            element={
              org ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <OutreachScheduler
                    org={org}
                    leads={leads}
                    onChanged={() => void refreshWorkspace()}
                  />
                </ProtectedRoute>
              ) : user || authPending ? (
                // org can be null both while bootstrapping AND briefly after,
                // while the workspace loads. Only a genuinely signed-OUT user
                // should be redirected: sending a signed-in one to /login
                // bounced them straight on to /dashboard, losing the route
                // they actually asked for.
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          <Route
            path="/notifications"
            element={
              org ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <Notifications />
                </ProtectedRoute>
              ) : user || authPending ? (
                // org can be null both while bootstrapping AND briefly after,
                // while the workspace loads. Only a genuinely signed-OUT user
                // should be redirected: sending a signed-in one to /login
                // bounced them straight on to /dashboard, losing the route
                // they actually asked for.
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          <Route
            path="/leads"
            element={
              org ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <LeadsInbox
                    leads={leads}
                    onRefresh={refreshWorkspace}
                    onUpdateLead={handleUpdateLead}
                    onDeleteLead={handleDeleteLead}
                    onBulkDeleteLeads={handleBulkDeleteLeads}
                    onCreateLead={handleCreateLead}
                    onImportCsv={handleImportLeadsCsv}
                    onExport={handleExportLeads}
                  />
                </ProtectedRoute>
              ) : user || authPending ? (
                // org can be null both while bootstrapping AND briefly after,
                // while the workspace loads. Only a genuinely signed-OUT user
                // should be redirected: sending a signed-in one to /login
                // bounced them straight on to /dashboard, losing the route
                // they actually asked for.
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          <Route
            path="/frontdesk"
            element={
              org ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <FrontDesk />
                </ProtectedRoute>
              ) : user || authPending ? (
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          <Route
            path="/team"
            element={
              org ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <Team
                    org={org}
                    currentUser={user}
                    onInvite={handleInviteMember}
                    onRemoveMember={handleRemoveMember}
                  />
                </ProtectedRoute>
              ) : user || authPending ? (
                // org can be null both while bootstrapping AND briefly after,
                // while the workspace loads. Only a genuinely signed-OUT user
                // should be redirected: sending a signed-in one to /login
                // bounced them straight on to /dashboard, losing the route
                // they actually asked for.
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          <Route
            path="/integrations"
            element={
              org ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <Integrations user={user} />
                </ProtectedRoute>
              ) : user || authPending ? (
                // org can be null both while bootstrapping AND briefly after,
                // while the workspace loads. Only a genuinely signed-OUT user
                // should be redirected: sending a signed-in one to /login
                // bounced them straight on to /dashboard, losing the route
                // they actually asked for.
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          {/*
            * The merged bookings feed: every appointment across every
            * connected calendar account, on one page. Same org-gate as
            * /integrations -- it reads the organization's appointments, so it
            * must not render before the workspace resolves.
            */}
          <Route
            path="/bookings"
            element={
              org && !calendarFeatureOn ? (
                <Navigate to="/dashboard" replace />
              ) : org ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <Bookings user={user} />
                </ProtectedRoute>
              ) : user || authPending ? (
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          <Route
            path="/billing"
            element={
              org ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <Billing
                    org={org}
                    onUpdatePlan={handleUpdatePlan}
                    onCancelPlan={handleCancelPlan}
                    onDownloadInvoice={handleDownloadInvoice}
                    onContactSales={handleContactSales}
                  />
                </ProtectedRoute>
              ) : user || authPending ? (
                // org can be null both while bootstrapping AND briefly after,
                // while the workspace loads. Only a genuinely signed-OUT user
                // should be redirected: sending a signed-in one to /login
                // bounced them straight on to /dashboard, losing the route
                // they actually asked for.
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          <Route
            path="/phone-numbers"
            element={
              org ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <PhoneNumbers
                    org={org}
                    calls={calls}
                    onDownloadReport={handleDownloadCallReport}
                    onAgentUpdated={() => void refreshWorkspace()}
                  />
                </ProtectedRoute>
              ) : user || authPending ? (
                // org can be null both while bootstrapping AND briefly after,
                // while the workspace loads. Only a genuinely signed-OUT user
                // should be redirected: sending a signed-in one to /login
                // bounced them straight on to /dashboard, losing the route
                // they actually asked for.
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          {[
            "/knowledge-bases",
            "/knowledge-base",
            "/knowledgebases",
            "/knowledgebase",
            "/business-knowledge-bases",
            "/business-knowledge-base",
            "/businessknowledgebases",
            "/businessknowledgebase",
          ].map((path) => (
            <Route
              key={path}
              path={path}
              element={
                org ? (
                  <ProtectedRoute {...protectedRouteProps}>
                    <KnowledgeBases
                      org={org}
                      initialKnowledgeBases={knowledgeBases}
                      onChanged={() => void refreshWorkspace()}
                    />
                  </ProtectedRoute>
                ) : (
                  <Navigate to="/login" />
                )
              }
            />
          ))}
          <Route
            path="/settings"
            element={
              org ? (
                <ProtectedRoute {...protectedRouteProps}>
                  <Settings
                    org={org}
                    user={user}
                    onSave={handleSaveSettings}
                    onRequestPasswordReset={api.requestPasswordReset}
                    onChangePassword={handleChangePassword}
                  />
                </ProtectedRoute>
              ) : user || authPending ? (
                // org can be null both while bootstrapping AND briefly after,
                // while the workspace loads. Only a genuinely signed-OUT user
                // should be redirected: sending a signed-in one to /login
                // bounced them straight on to /dashboard, losing the route
                // they actually asked for.
                <AppLoading />
              ) : (
                <Navigate to="/login" />
              )
            }
          />
          <Route
            path="*"
            element={
              hasPasswordResetTokenInUrl() ? (
                <ForgotPassword />
              ) : (
                <Navigate to="/" replace />
              )
            }
          />
        </Routes>
      </RouteCommitBoundary>

      {/*
        Mounted OUTSIDE RouteCommitBoundary on purpose.
        Every route below independently remounts MainLayout, and switching a
        tab (Phone Numbers "Numbers" -> "Buy Number") goes through the router.
        While the tour host lived inside that boundary, any such remount tore
        it down mid-tour and restarted it from step 1. Up here it survives
        navigation and keeps its place.
      */}
      <ProductTourHost
        enabled={Boolean(user && org?.profile?.onboarded)}
      />
      {/* Every error, on every page, opens this one popup (lib/errorModal). */}
      <ErrorModalHost />

      {creditAlert && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#232f3e]/55 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-[2rem] border border-[#ff5527]/20 bg-[#fffaf1] shadow-[0_30px_90px_rgba(35,47,62,0.28)]">
            <div className="border-b border-[#232f3e]/10 bg-white/70 px-6 py-5">
              <p className="text-[10px] font-black uppercase tracking-[0.24em] text-[#ff5527]">
                Usage credit required
              </p>
              <h3 className="mt-2 text-2xl font-medium tracking-[-0.045em] text-[#232f3e]">
                Top up your wallet to continue
              </h3>
            </div>
            <div className="space-y-4 px-6 py-5 text-[#232f3e]">
              <p className="text-sm leading-6 text-[#232f3e]/70">
                {creditAlert.message}
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/80 p-4 ring-1 ring-[#232f3e]/8">
                  <p className="text-[10px] font-black uppercase tracking-widest text-[#232f3e]/40">
                    Balance
                  </p>
                  <p className="mt-1 text-xl font-black">
                    ${Number(creditAlert.balanceUsd || 0).toFixed(2)}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/80 p-4 ring-1 ring-[#232f3e]/8">
                  <p className="text-[10px] font-black uppercase tracking-widest text-[#232f3e]/40">
                    Required
                  </p>
                  <p className="mt-1 text-xl font-black">
                    ${Number(creditAlert.minimumRequiredUsd || 0).toFixed(2)}
                  </p>
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <a
                  href={creditAlert.topUpPath || "/billing"}
                  onClick={() => setCreditAlert(null)}
                  className="flex-1 rounded-2xl bg-[#ff5527] px-4 py-3 text-center text-sm font-black text-white shadow-[0_16px_36px_rgba(255,85,39,0.24)]"
                >
                  Go to billing
                </a>
                <button
                  type="button"
                  onClick={() => setCreditAlert(null)}
                  className="rounded-2xl border border-[#232f3e]/12 bg-white px-4 py-3 text-sm font-black text-[#232f3e]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      </StableRouter>
      <CallSimulator />
      <WebcallBadge />
    </WebcallProvider>
  );
};

export default App;
