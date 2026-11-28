import React, { useEffect, useMemo, useRef, useState } from "react";
import FeatureFlagsAdmin from "../components/admin/FeatureFlagsAdmin";
import NumberCountriesAdmin from "../components/admin/NumberCountriesAdmin";
import { Link } from "react-router-dom";
import BlogContent from "../components/BlogContent";
import PlatformAssistantAdmin from "../components/admin/PlatformAssistantAdmin";
import TourAdmin from "../components/admin/TourAdmin";
import BillingPricingAdmin from "../components/admin/BillingPricingAdmin";
import TenantEconomicsAdmin from "../components/admin/TenantEconomicsAdmin";
import SharedInfraAdmin from "../components/admin/SharedInfraAdmin";
import {
  adminApi,
  getAdminToken,
  type BlogPostInput,
  type SuperAdminMetrics,
  type SuperAdminUser,
} from "../services/adminApi";
import type {
  BlogBlock,
  BlogPost,
  BlogStatus,
  BlogTemplateKey,
} from "../services/blogApi";
import { useErrorModal } from "../lib/errorModal";

type AdminTab =
  | "overview"
  | "users"
  | "pricing"
  | "economics"
  | "infrastructure"
  | "blog"
  | "assistant"
  | "tour"
  | "features"
  | "countries";
type BlogWorkspaceTab = "build" | "automation";

const createId = () =>
  globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;

const TEMPLATE_PRESETS: Record<
  BlogTemplateKey,
  { label: string; description: string; blocks: BlogBlock[] }
> = {
  product_update: {
    label: "Product update",
    description:
      "A strong release announcement with a summary, feature detail, and supporting visual.",
    blocks: [
      {
        id: createId(),
        type: "paragraph",
        text: "Start with a clear summary of what changed and why it matters to Agently customers.",
      },
      { id: createId(), type: "heading", text: "What is new" },
      {
        id: createId(),
        type: "paragraph",
        text: "Explain the update in practical terms. Focus on the customer outcome rather than internal implementation details.",
      },
      { id: createId(), type: "image", url: "", alt: "", caption: "" },
      {
        id: createId(),
        type: "heading",
        text: "What this means for your team",
      },
      {
        id: createId(),
        type: "paragraph",
        text: "Close with the actions customers can now take and what to expect next.",
      },
    ],
  },
  editorial: {
    label: "Editorial",
    description:
      "A thoughtful article with a strong point of view, supporting sections, and a pull quote.",
    blocks: [
      {
        id: createId(),
        type: "paragraph",
        text: "Open with the problem, observation, or market change the article will explore.",
      },
      { id: createId(), type: "heading", text: "The real issue" },
      {
        id: createId(),
        type: "paragraph",
        text: "Develop the main idea with useful examples and a clear point of view.",
      },
      {
        id: createId(),
        type: "quote",
        text: "Use this block for the most memorable sentence in the article.",
      },
      { id: createId(), type: "heading", text: "A better way forward" },
      {
        id: createId(),
        type: "paragraph",
        text: "End with practical advice readers can apply immediately.",
      },
    ],
  },
  guide: {
    label: "Practical guide",
    description:
      "A structured how-to article with steps, a visual, and a concise conclusion.",
    blocks: [
      {
        id: createId(),
        type: "paragraph",
        text: "Explain what the reader will be able to do by the end of this guide.",
      },
      { id: createId(), type: "heading", text: "Before you begin" },
      {
        id: createId(),
        type: "bullets",
        items: [
          "First requirement",
          "Second requirement",
          "The result you are aiming for",
        ],
      },
      { id: createId(), type: "image", url: "", alt: "", caption: "" },
      { id: createId(), type: "heading", text: "Put it into practice" },
      {
        id: createId(),
        type: "paragraph",
        text: "Walk through the process and finish with the next best action.",
      },
    ],
  },
};

const emptyPost = (
  templateKey: BlogTemplateKey = "product_update",
): BlogPostInput => ({
  title: "",
  excerpt: "",
  status: "draft",
  templateKey,
  coverImageUrl: "",
  authorName: "Agently Team",
  contentBlocks: TEMPLATE_PRESETS[templateKey].blocks.map((block) => ({
    ...block,
    id: createId(),
  })) as BlogBlock[],
  seoTitle: "",
  seoDescription: "",
});

const money = (value: number) => `$${Number(value || 0).toFixed(2)}`;

const accountStatusInfo = (status: string) => {
  const normalized = String(status || "unknown").toLowerCase();
  if (normalized === "active") {
    return {
      label: "Enabled",
      detail: "The organization can use prepaid credit normally.",
    };
  }
  // "trialing" was the old signup default. New organizations are created
  // "active", and existing rows were migrated, so this now reads as what it
  // means operationally rather than explaining a legacy flag to the reader.
  if (normalized === "trialing") {
    return {
      label: "Enabled",
      detail: "The organization can use prepaid credit normally.",
    };
  }
  if (normalized === "past_due") {
    return {
      label: "Billing hold",
      detail: "The account was marked for billing attention.",
    };
  }
  if (normalized === "canceled") {
    return {
      label: "Disabled",
      detail: "The organization subscription flag is disabled.",
    };
  }
  return {
    label: normalized || "Unknown",
    detail: "No recognized organization status was returned.",
  };
};

const AdminLogin: React.FC<{ onAuthenticated: (email: string) => void }> = ({
  onAuthenticated,
}) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpRequired, setOtpRequired] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    adminApi
      .config()
      .then((config) => {
        setEnabled(config.enabled);
        setOtpRequired(config.otpRequired);
      })
      .catch(() => setEnabled(false));
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await adminApi.login(email, password, otp);
      onAuthenticated(response.email);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ag-workspace ag-admin flex min-h-screen items-center justify-center bg-[#f6f5f1] px-4 py-10 text-[#101216]">
      <div className="w-full max-w-[26rem]">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src="/agently-mark.png" alt="" className="h-7 w-auto" />
            <span className="text-lg font-semibold">Agently</span>
          </div>
          <Link to="/" className="text-xs text-[#5a5b61] hover:text-[#101216]">
            ← Back to Agently
          </Link>
        </div>

        <form onSubmit={submit} className="ag-admin-card p-6 sm:p-8">
          <p className="ag-admin-eyebrow">Super admin</p>
          <h1 className="mt-1.5 text-2xl font-semibold">Owner sign in</h1>
          <p className="mt-2 text-sm leading-6 text-[#5a5b61]">
            Email, password and the 6-digit code from your authenticator app.
            Sessions expire automatically.
          </p>

          {!enabled ? (
            <div className="mt-5 rounded-[10px] border border-[#f3b79c] bg-[#fff6f1] p-3 text-sm text-[#8a2c0a]" role="alert">
              Super-admin access is disabled or not configured on the backend.
            </div>
          ) : null}
          {error ? (
            <div className="mt-5 rounded-[10px] border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">
              {error}
            </div>
          ) : null}

          <div className="mt-6 space-y-4">
            <label className="block">
              <span className="text-[13px] font-medium text-[#2b2d33]">Admin email</span>
              <input
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                type="email"
                autoComplete="username"
                required
                className="ag-admin-input mt-1.5 w-full"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-medium text-[#2b2d33]">Password</span>
              <input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                autoComplete="current-password"
                required
                className="ag-admin-input mt-1.5 w-full"
              />
            </label>
            {otpRequired ? (
              <label className="block">
                <span className="text-[13px] font-medium text-[#2b2d33]">Authenticator or recovery code</span>
                <input
                  value={otp}
                  onChange={(event) =>
                    // 6 digits from the app, or a one-time recovery code (XXXX-XXXX-XXXX).
                    setOtp(event.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 14))
                  }
                  inputMode={/[A-Z]/.test(otp) ? "text" : "numeric"}
                  autoComplete="one-time-code"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="123456"
                  required
                  className="ag-admin-input mt-1.5 w-full font-['IBM_Plex_Mono',monospace] tracking-[0.2em]"
                />
                <span className="mt-1.5 block text-xs leading-5 text-[#76736b]">
                  The current 6-digit code for “Agently Admin” in Google Authenticator. No phone?
                  Use one of your recovery codes instead.
                </span>
              </label>
            ) : null}
            <button
              disabled={loading || !enabled}
              className="ag-admin-btn ag-admin-btn--primary h-11 w-full"
            >
              {loading ? "Verifying…" : "Sign in"}
            </button>
          </div>
        </form>
        <p className="mt-4 text-center text-xs text-[#76736b]">
          This page is not linked from the public site.
        </p>
      </div>
    </div>
  );
};

/**
 * ISSUE - "imagine after populating a very long paragraph, and I have to scroll
 * all the way down to see the next paragraph I am adding. I want each element
 * collapsible."
 *
 * First line of a block's content, for the collapsed summary. A collapsed row
 * has to say what it contains or collapsing just hides your work.
 */
function blockPreview(block: any): string {
  const text =
    block?.text ||
    (Array.isArray(block?.items) ? block.items.join(" · ") : "") ||
    block?.caption ||
    block?.alt ||
    block?.url ||
    "";
  const clean = String(text).replace(/\s+/g, " ").trim();
  if (!clean) return "Empty";
  return clean.length > 84 ? `${clean.slice(0, 84)}…` : clean;
}

const BLOCK_ICONS: Record<string, string> = {
  heading: "fa-heading",
  paragraph: "fa-align-left",
  quote: "fa-quote-left",
  bullets: "fa-list-ul",
  image: "fa-image",
  video: "fa-film",
};

const BlockEditor: React.FC<{
  blocks: BlogBlock[];
  onChange: (blocks: BlogBlock[]) => void;
  onUpload: (file: File) => Promise<string>;
}> = ({ blocks, onChange, onUpload }) => {
  const [newBlockType, setNewBlockType] =
    useState<BlogBlock["type"]>("paragraph");
  const [collapsedBlocks, setCollapsedBlocks] = useState<Set<string>>(
    new Set(),
  );
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(
    blocks[0]?.id || null,
  );

  useEffect(() => {
    if (!blocks.length) {
      setSelectedBlockId(null);
      return;
    }
    if (
      !selectedBlockId ||
      !blocks.some((block) => block.id === selectedBlockId)
    ) {
      setSelectedBlockId(blocks[0].id);
    }
  }, [blocks, selectedBlockId]);

  const update = (index: number, next: BlogBlock) =>
    onChange(
      blocks.map((block, blockIndex) => (blockIndex === index ? next : block)),
    );

  const updateStyle = (
    index: number,
    patch: NonNullable<BlogBlock["style"]>,
  ) => {
    const block = blocks[index];
    update(index, {
      ...block,
      style: { ...(block.style || {}), ...patch },
    } as BlogBlock);
  };

  const remove = (index: number) =>
    onChange(blocks.filter((_, blockIndex) => blockIndex !== index));

  const duplicate = (index: number) => {
    const copy = { ...blocks[index], id: createId() } as BlogBlock;
    onChange([...blocks.slice(0, index + 1), copy, ...blocks.slice(index + 1)]);
  };

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const moveTo = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0) return;
    const next = [...blocks];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };

  const add = (type: BlogBlock["type"]) => {
    const block: BlogBlock =
      type === "image"
        ? {
            id: createId(),
            type,
            url: "",
            alt: "",
            caption: "",
            style: { widthPercent: 100, mediaFit: "cover", borderRadius: 20 },
          }
        : type === "video"
          ? {
              id: createId(),
              type,
              url: "",
              caption: "",
              posterUrl: "",
              style: { widthPercent: 100, mediaFit: "cover", borderRadius: 20 },
            }
          : type === "bullets"
            ? {
                id: createId(),
                type,
                items: [""],
                style: { widthPercent: 100, textAlign: "left" },
              }
            : {
                id: createId(),
                type,
                text: "",
                style: {
                  widthPercent: 100,
                  textAlign: "left",
                  fontSize:
                    type === "heading" ? 34 : type === "quote" ? 26 : 17,
                },
              };
    onChange([...blocks, block]);
  };

  const isTextBlock = (block: BlogBlock) =>
    block.type === "heading" ||
    block.type === "paragraph" ||
    block.type === "quote" ||
    block.type === "bullets";

  const selectedIndex = blocks.findIndex(
    (block) => block.id === selectedBlockId,
  );
  const selectedBlock = selectedIndex >= 0 ? blocks[selectedIndex] : null;
  const selectedStyle = selectedBlock?.style || {};

  return (
    <div>
      <div className="sticky top-0 z-20 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Element to add"
            value={newBlockType}
            onChange={(event) =>
              setNewBlockType(event.target.value as BlogBlock["type"])
            }
            className="h-10 min-w-[10rem] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 outline-none focus:border-amber-400"
          >
            <option value="heading">Heading</option>
            <option value="paragraph">Paragraph</option>
            <option value="image">Image</option>
            <option value="video">Video</option>
            <option value="quote">Quote</option>
            <option value="bullets">Bullets</option>
          </select>
          <button
            type="button"
            onClick={() => add(newBlockType)}
            className="h-10 rounded-xl bg-[#0F172A] px-4 text-xs font-bold text-white"
          >
            + Add element
          </button>
          <span className="ml-auto hidden text-[11px] text-slate-400 lg:block">
            Select a block, edit its style here, or drag ⋮⋮ to reposition it.
          </span>
        </div>

        {selectedBlock && isTextBlock(selectedBlock) ? (
          <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_0.7fr_0.9fr_auto_auto_auto]">
            <label>
              <span className="sr-only">Font family</span>
              <select
                value={selectedStyle.fontFamily || "default"}
                onChange={(event) =>
                  updateStyle(selectedIndex, {
                    fontFamily: event.target.value as NonNullable<
                      BlogBlock["style"]
                    >["fontFamily"],
                  })
                }
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-600"
              >
                <option value="default">Site font</option>
                <option value="sans">Clean sans</option>
                <option value="display">Display</option>
                <option value="serif">Editorial serif</option>
                <option value="mono">Monospace</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Font size</span>
              <input
                type="number"
                min="12"
                max="92"
                value={selectedStyle.fontSize || ""}
                placeholder="Size"
                onChange={(event) =>
                  updateStyle(selectedIndex, {
                    fontSize: Number(event.target.value),
                  })
                }
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-600"
              />
            </label>
            <label>
              <span className="sr-only">Text alignment</span>
              <select
                value={selectedStyle.textAlign || "left"}
                onChange={(event) =>
                  updateStyle(selectedIndex, {
                    textAlign: event.target.value as NonNullable<
                      BlogBlock["style"]
                    >["textAlign"],
                  })
                }
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-600"
              >
                <option value="left">Align left</option>
                <option value="center">Align center</option>
                <option value="right">Align right</option>
              </select>
            </label>
            <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-500">
              Text
              <input
                type="color"
                value={selectedStyle.textColor || "#0f172a"}
                onChange={(event) =>
                  updateStyle(selectedIndex, { textColor: event.target.value })
                }
                className="h-6 w-7 border-0 bg-transparent"
              />
            </label>
            <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-500">
              Fill
              <input
                type="color"
                value={selectedStyle.backgroundColor || "#ffffff"}
                onChange={(event) =>
                  updateStyle(selectedIndex, {
                    backgroundColor: event.target.value,
                  })
                }
                className="h-6 w-7 border-0 bg-transparent"
              />
            </label>
            <label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-500">
              <input
                type="checkbox"
                checked={Boolean(
                  "readAloud" in selectedBlock && selectedBlock.readAloud,
                )}
                onChange={(event) =>
                  update(selectedIndex, {
                    ...selectedBlock,
                    readAloud: event.target.checked,
                  } as BlogBlock)
                }
                className="h-4 w-4 accent-amber-500"
              />
              Listen
            </label>
          </div>
        ) : selectedBlock ? (
          <p className="mt-3 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
            {selectedBlock.type === "image"
              ? "Image selected — use the controls in the block to replace it, add alt text, resize it, or change its fit."
              : "Video selected — paste a lightweight hosted MP4 URL and use the block controls for its poster, size, and fit."}
          </p>
        ) : null}
      </div>

      <div className="mt-4 space-y-3">
        {blocks.length > 1 ? (
          <div className="flex items-center justify-between gap-2 pb-1">
            <span className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">
              {blocks.length} blocks
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setCollapsedBlocks(new Set(blocks.map((b) => b.id)))
                }
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-bold text-slate-500 transition-colors hover:border-amber-300 hover:text-amber-700"
              >
                Collapse all
              </button>
              <button
                type="button"
                onClick={() => setCollapsedBlocks(new Set())}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-bold text-slate-500 transition-colors hover:border-amber-300 hover:text-amber-700"
              >
                Expand all
              </button>
            </div>
          </div>
        ) : null}

        {blocks.map((block, index) => {
          const style = block.style || {};
          const collapsed = collapsedBlocks.has(block.id);
          return (
            <div
              key={block.id}
              onClick={() => setSelectedBlockId(block.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                if (draggedIndex !== null) moveTo(draggedIndex, index);
                setDraggedIndex(null);
              }}
              className={`rounded-2xl border bg-white transition ${collapsed ? "p-2.5" : "p-4"} ${
                draggedIndex === index
                  ? "border-amber-400 opacity-60"
                  : selectedBlockId === block.id
                    ? "border-amber-400 ring-2 ring-amber-400/10"
                    : "border-slate-200"
              }`}
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  draggable
                  onDragStart={() => setDraggedIndex(index)}
                  onDragEnd={() => setDraggedIndex(null)}
                  className="flex h-9 w-9 shrink-0 cursor-grab items-center justify-center rounded-xl bg-slate-100 text-sm font-black text-slate-500 active:cursor-grabbing"
                  aria-label={`Drag ${block.type} block`}
                  title="Drag to reorder"
                >
                  ⋮⋮
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        setCollapsedBlocks((current) => {
                          const next = new Set(current);
                          next.has(block.id)
                            ? next.delete(block.id)
                            : next.add(block.id);
                          return next;
                        });
                      }}
                      className="group flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-1 pr-2 text-left transition-colors hover:bg-slate-50"
                      aria-expanded={!collapsed}
                      title={collapsed ? "Expand" : "Collapse"}
                    >
                      <i
                        className={`fa-solid fa-chevron-right shrink-0 text-[10px] text-slate-400 transition-transform ${collapsed ? "" : "rotate-90"}`}
                      />
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#F59E0B]/12 text-[10px] text-[#D97706]">
                        <i
                          className={`fa-solid ${BLOCK_ICONS[block.type] || "fa-square"}`}
                        />
                      </span>
                      <span className="shrink-0 text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">
                        {index + 1}. {block.type}
                      </span>
                      {collapsed ? (
                        <span className="min-w-0 flex-1 truncate text-xs text-slate-500">
                          {blockPreview(block)}
                        </span>
                      ) : null}
                    </button>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => move(index, -1)}
                        disabled={index === 0}
                        className="h-8 w-8 rounded-lg border border-slate-200 text-xs text-slate-500 disabled:opacity-30"
                        aria-label="Move block up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => move(index, 1)}
                        disabled={index === blocks.length - 1}
                        className="h-8 w-8 rounded-lg border border-slate-200 text-xs text-slate-500 disabled:opacity-30"
                        aria-label="Move block down"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicate(index)}
                        className="h-8 rounded-lg border border-slate-200 px-2 text-[10px] font-bold text-slate-500"
                      >
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="h-8 w-8 rounded-lg border border-red-100 text-xs text-red-500"
                        aria-label="Remove block"
                      >
                        ×
                      </button>
                    </div>
                  </div>

                  {/* Body — hidden when collapsed. Everything below is the
                      block's own editor; only its visibility changes, so
                      collapsing never touches the content. */}
                  <div className={collapsed ? "hidden" : "mt-3"}>
                    {block.type === "image" ? (
                      <div className="space-y-3">
                        {block.url ? (
                          <img
                            src={block.url}
                            alt=""
                            className="max-h-56 w-full rounded-xl object-cover"
                          />
                        ) : null}
                        <label className="inline-flex cursor-pointer items-center rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-bold text-white">
                          {block.url ? "Replace image" : "Upload image"}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={async (event) => {
                              const file = event.target.files?.[0];
                              if (!file) return;
                              const url = await onUpload(file);
                              update(index, { ...block, url });
                              event.currentTarget.value = "";
                            }}
                          />
                        </label>
                        <input
                          value={block.alt || ""}
                          onChange={(event) =>
                            update(index, { ...block, alt: event.target.value })
                          }
                          placeholder="Alternative text"
                          className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-amber-400"
                        />
                        <input
                          value={block.caption || ""}
                          onChange={(event) =>
                            update(index, {
                              ...block,
                              caption: event.target.value,
                            })
                          }
                          placeholder="Optional caption"
                          className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-amber-400"
                        />
                      </div>
                    ) : block.type === "video" ? (
                      <div className="space-y-3">
                        {block.url ? (
                          <video
                            src={block.url}
                            poster={block.posterUrl || undefined}
                            controls
                            preload="metadata"
                            className="max-h-64 w-full rounded-xl bg-slate-950"
                          />
                        ) : null}
                        <input
                          value={block.url}
                          onChange={(event) =>
                            update(index, { ...block, url: event.target.value })
                          }
                          placeholder="Paste a lightweight MP4 or hosted video URL"
                          className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-amber-400"
                        />
                        <div className="grid gap-3 sm:grid-cols-2">
                          <input
                            value={block.posterUrl || ""}
                            onChange={(event) =>
                              update(index, {
                                ...block,
                                posterUrl: event.target.value,
                              })
                            }
                            placeholder="Optional poster image URL"
                            className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-amber-400"
                          />
                          <input
                            value={block.caption || ""}
                            onChange={(event) =>
                              update(index, {
                                ...block,
                                caption: event.target.value,
                              })
                            }
                            placeholder="Optional caption"
                            className="h-10 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-amber-400"
                          />
                        </div>
                      </div>
                    ) : block.type === "bullets" ? (
                      <div className="space-y-2">
                        {block.items.map((item, itemIndex) => (
                          <div key={itemIndex} className="flex gap-2">
                            <input
                              value={item}
                              onChange={(event) =>
                                update(index, {
                                  ...block,
                                  items: block.items.map((entry, entryIndex) =>
                                    entryIndex === itemIndex
                                      ? event.target.value
                                      : entry,
                                  ),
                                })
                              }
                              placeholder={`List item ${itemIndex + 1}`}
                              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-sm outline-none focus:border-amber-400"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                update(index, {
                                  ...block,
                                  items: block.items.filter(
                                    (_, entryIndex) => entryIndex !== itemIndex,
                                  ),
                                })
                              }
                              className="h-10 w-10 rounded-lg border border-slate-200 text-slate-400 hover:text-red-500"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            update(index, {
                              ...block,
                              items: [...block.items, ""],
                            })
                          }
                          className="text-xs font-bold text-amber-700"
                        >
                          + Add list item
                        </button>
                      </div>
                    ) : (
                      <textarea
                        value={block.text}
                        onChange={(event) =>
                          update(index, {
                            ...block,
                            text: event.target.value,
                          } as BlogBlock)
                        }
                        rows={block.type === "heading" ? 2 : 5}
                        placeholder={
                          block.type === "heading"
                            ? "Section heading"
                            : block.type === "quote"
                              ? "Pull quote"
                              : "Write the paragraph"
                        }
                        className="w-full resize-y rounded-xl border border-slate-200 px-3 py-3 text-sm leading-6 outline-none focus:border-amber-400"
                      />
                    )}

                    <details className="mt-4 rounded-xl bg-slate-50 p-3">
                      <summary className="cursor-pointer text-xs font-bold text-slate-600">
                        More block settings: width, spacing, background image,
                        and corners
                      </summary>
                      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {isTextBlock(block) ? (
                          <>
                            <label>
                              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                                Font
                              </span>
                              <select
                                value={style.fontFamily || "default"}
                                onChange={(event) =>
                                  updateStyle(index, {
                                    fontFamily: event.target
                                      .value as NonNullable<
                                      BlogBlock["style"]
                                    >["fontFamily"],
                                  })
                                }
                                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                              >
                                <option value="default">Site default</option>
                                <option value="sans">Clean sans</option>
                                <option value="display">Display</option>
                                <option value="serif">Editorial serif</option>
                                <option value="mono">Monospace</option>
                              </select>
                            </label>
                            <label>
                              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                                Font size
                              </span>
                              <input
                                type="number"
                                min="12"
                                max="92"
                                value={style.fontSize || ""}
                                onChange={(event) =>
                                  updateStyle(index, {
                                    fontSize: Number(event.target.value),
                                  })
                                }
                                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                              />
                            </label>
                            <label>
                              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                                Text color
                              </span>
                              <div className="mt-1 flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2">
                                <input
                                  type="color"
                                  value={style.textColor || "#0f172a"}
                                  onChange={(event) =>
                                    updateStyle(index, {
                                      textColor: event.target.value,
                                    })
                                  }
                                  className="h-7 w-9 border-0 bg-transparent"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateStyle(index, { textColor: undefined })
                                  }
                                  className="text-[10px] font-bold text-slate-400"
                                >
                                  Reset
                                </button>
                              </div>
                            </label>
                            <label>
                              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                                Background
                              </span>
                              <div className="mt-1 flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2">
                                <input
                                  type="color"
                                  value={style.backgroundColor || "#ffffff"}
                                  onChange={(event) =>
                                    updateStyle(index, {
                                      backgroundColor: event.target.value,
                                    })
                                  }
                                  className="h-7 w-9 border-0 bg-transparent"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateStyle(index, {
                                      backgroundColor: undefined,
                                    })
                                  }
                                  className="text-[10px] font-bold text-slate-400"
                                >
                                  Clear
                                </button>
                              </div>
                            </label>
                          </>
                        ) : null}

                        <label>
                          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                            Alignment
                          </span>
                          <select
                            value={style.textAlign || "left"}
                            onChange={(event) =>
                              updateStyle(index, {
                                textAlign: event.target.value as NonNullable<
                                  BlogBlock["style"]
                                >["textAlign"],
                              })
                            }
                            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                          >
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                          </select>
                        </label>

                        <label>
                          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                            Width: {style.widthPercent || 100}%
                          </span>
                          <input
                            type="range"
                            min="35"
                            max="100"
                            step="5"
                            value={style.widthPercent || 100}
                            onChange={(event) =>
                              updateStyle(index, {
                                widthPercent: Number(event.target.value),
                              })
                            }
                            className="mt-3 w-full accent-amber-500"
                          />
                        </label>

                        <label>
                          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                            Rounded corners
                          </span>
                          <input
                            type="number"
                            min="0"
                            max="48"
                            value={style.borderRadius ?? 20}
                            onChange={(event) =>
                              updateStyle(index, {
                                borderRadius: Number(event.target.value),
                              })
                            }
                            className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                          />
                        </label>

                        {isTextBlock(block) ? (
                          <>
                            <label>
                              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                                Vertical padding
                              </span>
                              <input
                                type="number"
                                min="0"
                                max="96"
                                value={style.paddingY || 0}
                                onChange={(event) =>
                                  updateStyle(index, {
                                    paddingY: Number(event.target.value),
                                  })
                                }
                                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                              />
                            </label>
                            <label className="sm:col-span-2 lg:col-span-3">
                              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                                Background image
                              </span>
                              <div className="mt-2 flex flex-wrap items-center gap-2">
                                <label className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-600">
                                  {style.backgroundImageUrl
                                    ? "Replace background"
                                    : "Upload background"}
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    className="hidden"
                                    onChange={async (event) => {
                                      const file = event.target.files?.[0];
                                      if (!file) return;
                                      const url = await onUpload(file);
                                      updateStyle(index, {
                                        backgroundImageUrl: url,
                                      });
                                      event.currentTarget.value = "";
                                    }}
                                  />
                                </label>
                                {style.backgroundImageUrl ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateStyle(index, {
                                        backgroundImageUrl: undefined,
                                      })
                                    }
                                    className="text-[11px] font-bold text-red-500"
                                  >
                                    Remove background
                                  </button>
                                ) : null}
                              </div>
                            </label>
                            {style.backgroundImageUrl ? (
                              <label className="sm:col-span-2 lg:col-span-3">
                                <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                                  Image overlay:{" "}
                                  {Math.round(
                                    (style.overlayOpacity ?? 0.5) * 100,
                                  )}
                                  %
                                </span>
                                <input
                                  type="range"
                                  min="0"
                                  max="0.92"
                                  step="0.05"
                                  value={style.overlayOpacity ?? 0.5}
                                  onChange={(event) =>
                                    updateStyle(index, {
                                      overlayOpacity: Number(
                                        event.target.value,
                                      ),
                                    })
                                  }
                                  className="mt-3 w-full accent-amber-500"
                                />
                              </label>
                            ) : null}
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-600 sm:col-span-2 lg:col-span-3">
                              <input
                                type="checkbox"
                                checked={Boolean(
                                  "readAloud" in block && block.readAloud,
                                )}
                                onChange={(event) =>
                                  update(index, {
                                    ...block,
                                    readAloud: event.target.checked,
                                  } as BlogBlock)
                                }
                                className="h-4 w-4 accent-amber-500"
                              />
                              Show a listen button for this section
                            </label>
                          </>
                        ) : (
                          <label>
                            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                              Media fit
                            </span>
                            <select
                              value={style.mediaFit || "cover"}
                              onChange={(event) =>
                                updateStyle(index, {
                                  mediaFit: event.target.value as NonNullable<
                                    BlogBlock["style"]
                                  >["mediaFit"],
                                })
                              }
                              className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs"
                            >
                              <option value="cover">Fill area</option>
                              <option value="contain">Show full media</option>
                            </select>
                          </label>
                        )}
                      </div>
                    </details>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {!blocks.length ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center">
            <p className="text-sm text-slate-400">
              Add the first content element from the toolbar above.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
};

const BlogPreview: React.FC<{
  draft: BlogPostInput;
  compact?: boolean;
}> = ({ draft, compact = false }) => (
  <article className="overflow-hidden rounded-[1.5rem] border border-slate-900/10 bg-white shadow-sm">
    {draft.coverImageUrl ? (
      <img
        src={draft.coverImageUrl}
        alt=""
        className={`${compact ? "aspect-[16/7]" : "aspect-[16/8]"} w-full object-cover`}
      />
    ) : (
      <div
        className={`${compact ? "h-24" : "h-36"} bg-[linear-gradient(135deg,#0F172A,#F59E0B)]`}
      />
    )}
    <div className={compact ? "p-5" : "p-7 sm:p-9"}>
      <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[#F59E0B]">
        {draft.authorName || "Agently Team"}
      </p>
      <h1
        className={`${compact ? "mt-2 text-2xl" : "mt-3 text-[clamp(2.2rem,5vw,4.8rem)]"} font-medium leading-[0.96] tracking-[-0.06em] text-[#0F172A]`}
      >
        {draft.title || "Your article headline"}
      </h1>
      <p
        className={`${compact ? "mt-3 text-sm" : "mt-5 text-base"} leading-7 text-slate-500`}
      >
        {draft.excerpt || "The article summary will appear here."}
      </p>
      <div className={compact ? "mt-6" : "mt-9"}>
        <BlogContent
          blocks={draft.contentBlocks.filter(
            (block) =>
              (block.type !== "image" && block.type !== "video") ||
              Boolean(block.url),
          )}
          templateKey={draft.templateKey}
        />
      </div>
    </div>
  </article>
);

const FitBlogPreview: React.FC<{ draft: BlogPostInput }> = ({ draft }) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const pageRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.5);
  const sourceWidth = 780;

  useEffect(() => {
    const viewport = viewportRef.current;
    const page = pageRef.current;
    if (!viewport || !page) return;

    let frame = 0;
    const measure = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const availableWidth = Math.max(1, viewport.clientWidth - 16);
        const availableHeight = Math.max(1, viewport.clientHeight - 16);
        const pageHeight = Math.max(1, page.scrollHeight);
        const nextScale = Math.min(
          1,
          availableWidth / sourceWidth,
          availableHeight / pageHeight,
        );
        setScale(Number.isFinite(nextScale) ? Math.max(0.08, nextScale) : 0.5);
      });
    };

    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(page);
    window.addEventListener("resize", measure);
    measure();

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [draft]);

  return (
    <div
      ref={viewportRef}
      className="relative h-full min-h-0 overflow-hidden rounded-[1.4rem] bg-slate-200/70 p-2"
    >
      <div
        ref={pageRef}
        style={{
          width: `${sourceWidth}px`,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
      >
        <BlogPreview draft={draft} />
      </div>
      <span className="absolute bottom-2 right-2 rounded-full bg-[#0F172A]/80 px-2 py-1 text-[9px] font-bold text-white">
        Fit {Math.round(scale * 100)}%
      </span>
    </div>
  );
};

const ADMIN_NAV: Array<{ key: AdminTab; label: string; icon: string }> = [
  { key: "overview", label: "Overview", icon: "fa-gauge" },
  { key: "users", label: "Users & credit", icon: "fa-users" },
  { key: "pricing", label: "Wallet & pricing", icon: "fa-wallet" },
  { key: "economics", label: "Tenant economics", icon: "fa-chart-line" },
  { key: "infrastructure", label: "Infrastructure", icon: "fa-server" },
  { key: "blog", label: "Blog publishing", icon: "fa-pen-nib" },
  { key: "assistant", label: "Agently assistant", icon: "fa-comments" },
  { key: "tour", label: "Product tour", icon: "fa-route" },
  { key: "features", label: "Feature switches", icon: "fa-toggle-on" },
  { key: "countries", label: "Phone countries", icon: "fa-earth-americas" },
];

const ADMIN_TAB_TITLES: Record<AdminTab, string> = {
  overview: "Overview",
  users: "Users & credit",
  pricing: "Wallet & pricing",
  economics: "Tenant economics",
  infrastructure: "Shared infrastructure",
  blog: "Blog publishing",
  assistant: "Agently assistant",
  tour: "Product tour",
  features: "Feature switches",
  countries: "Phone countries",
};

/** Sidebar content, shared by the desktop rail and the phone drawer. */
const AdminNav: React.FC<{
  tab: AdminTab;
  adminEmail: string;
  onSelect: (tab: AdminTab) => void;
  onSignOut: () => void;
}> = ({ tab, adminEmail, onSelect, onSignOut }) => (
  <>
    <div className="flex items-center gap-2 px-2">
      <img src="/agently-mark.png" alt="" className="h-7 w-auto" />
      <span className="text-lg font-semibold text-[#101216]">Agently</span>
    </div>
    <p className="ag-admin-eyebrow mt-7 px-3">Owner workspace</p>
    <nav className="mt-2 space-y-0.5" aria-label="Super admin sections">
      {ADMIN_NAV.map((item) => {
        const active = tab === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onSelect(item.key)}
            aria-current={active ? "page" : undefined}
            className={`relative flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm transition ${
              active
                ? "bg-[#f6f5f1] font-medium text-[#101216]"
                : "text-[#5a5b61] hover:bg-[#faf9f5] hover:text-[#101216]"
            }`}
          >
            {active ? (
              <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-[#f15a24]" aria-hidden="true" />
            ) : null}
            <i
              className={`fa-solid ${item.icon} w-4 text-center text-[13px] ${active ? "text-[#b63a0e]" : "text-[#76736b]"}`}
              aria-hidden="true"
            />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </nav>
    <div className="mt-auto border-t border-[#ece9e1] pt-4">
      <Link to="/" className="mb-2 flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-[#5a5b61] hover:bg-[#faf9f5] hover:text-[#101216] sm:hidden">
        <i className="fa-solid fa-arrow-up-right-from-square w-4 text-center text-[12px]" aria-hidden="true" />
        View website
      </Link>
      <p className="truncate px-3 text-xs text-[#76736b]" title={adminEmail}>{adminEmail}</p>
      <button type="button" onClick={onSignOut} className="ag-admin-btn ag-admin-btn--secondary mt-3 w-full">
        <i className="fa-solid fa-arrow-right-from-bracket text-[11px]" aria-hidden="true" />
        Sign out
      </button>
    </div>
  </>
);

const SuperAdmin: React.FC = () => {
  const [authenticated, setAuthenticated] = useState(Boolean(getAdminToken()));
  const [adminEmail, setAdminEmail] = useState("");
  const [tab, setTab] = useState<AdminTab>("overview");
  const [navOpen, setNavOpen] = useState(false);
  const [metrics, setMetrics] = useState<SuperAdminMetrics | null>(null);
  const [users, setUsers] = useState<SuperAdminUser[]>([]);
  const [userTotal, setUserTotal] = useState(0);
  const [userPage, setUserPage] = useState(1);
  const [userSearch, setUserSearch] = useState("");
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [draft, setDraft] = useState<BlogPostInput>(() => emptyPost());
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  useErrorModal(error, () => setError(""));
  const [previewOpen, setPreviewOpen] = useState(false);

  // Success notices used to stay on screen forever — "The selected account was
  // permanently removed" was still sitting there long after the deletion had
  // finished. A confirmation is only useful for a few seconds; after that it
  // is stale UI that makes it unclear whether something is still happening.
  // Errors are deliberately NOT auto-dismissed: those need reading and acting
  // on, and they clear when the next action starts.
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(""), 6000);
    return () => window.clearTimeout(timer);
  }, [message]);
  const [blogWorkspaceTab, setBlogWorkspaceTab] =
    useState<BlogWorkspaceTab>("build");
  const [autosaveState, setAutosaveState] = useState<
    "idle" | "pending" | "saved" | "local" | "error"
  >("idle");
  const autosaveTimerRef = useRef<number | null>(null);
  const saveBusyRef = useRef(false);
  const lastSavedDraftRef = useRef("");
  const [deleteTarget, setDeleteTarget] = useState<SuperAdminUser | null>(null);
  const [deleteScope, setDeleteScope] = useState<"user" | "organization">(
    "user",
  );
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [topUpTarget, setTopUpTarget] = useState<SuperAdminUser | null>(null);
  const [topUpAmount, setTopUpAmount] = useState("10");
  const [topUpSubmitting, setTopUpSubmitting] = useState(false);
  const [topUpMessage, setTopUpMessage] = useState("");
  // "Skip card requirement" switch in the credit modal. Starts at the
  // workspace's current state each time the modal opens.
  const [skipCard, setSkipCard] = useState(false);
  useEffect(() => {
    if (topUpTarget) setSkipCard(Boolean(topUpTarget.cardRequirementWaived));
  }, [topUpTarget]);
  const [automationStatus, setAutomationStatus] = useState<{
    configured: boolean;
    webhookConfigured: boolean;
    secretConfigured: boolean;
    ingestUrl: string;
  } | null>(null);
  const [automationSubmitting, setAutomationSubmitting] = useState(false);
  const [automationWaitingSince, setAutomationWaitingSince] = useState<
    number | null
  >(null);
  const [automationMessage, setAutomationMessage] = useState("");
  const [automationForm, setAutomationForm] = useState({
    topic: "",
    keywords: "",
    templateKey: "product_update" as BlogTemplateKey,
    tone: "confident, plain-spoken",
    notes: "",
    autoPublish: false,
  });

  const selectedPost = useMemo(
    () => posts.find((post) => post.id === selectedPostId) || null,
    [posts, selectedPostId],
  );

  const handleAuthFailure = (err: unknown) => {
    const status = (err as Error & { status?: number })?.status;
    if (status === 401) {
      adminApi.logout();
      setAuthenticated(false);
    }
  };

  const loadOverview = async () => {
    try {
      setMetrics(await adminApi.overview());
    } catch (err) {
      handleAuthFailure(err);
      setError(err instanceof Error ? err.message : "Unable to load metrics.");
    }
  };

  const loadUsers = async (page = userPage, search = userSearch) => {
    try {
      // ISSUE 2f: "the user table on the admin panel should be paginated after
      // list of 10". Pagination controls already existed; the page size was 25.
      const response = await adminApi.users(search, page, 10);
      setUsers(response.rows);
      setUserTotal(response.total);
      setUserPage(response.page);
    } catch (err) {
      handleAuthFailure(err);
      setError(err instanceof Error ? err.message : "Unable to load users.");
    }
  };

  const loadPosts = async () => {
    try {
      const nextPosts = await adminApi.blogPosts();
      setPosts(nextPosts);
      return nextPosts;
    } catch (err) {
      handleAuthFailure(err);
      setError(
        err instanceof Error ? err.message : "Unable to load blog posts.",
      );
      return [] as BlogPost[];
    }
  };

  const loadAutomationStatus = async () => {
    try {
      setAutomationStatus(await adminApi.blogAutomationStatus());
    } catch (err) {
      handleAuthFailure(err);
      // Non-fatal: the blog tab still works without n8n configured.
    }
  };

  const submitTopUp = async () => {
    if (!topUpTarget?.organizationId) {
      setTopUpMessage("This user has no organization to credit.");
      return;
    }
    const amount = topUpAmount.trim() === "" ? 0 : Number(topUpAmount);
    const waiverChanged =
      skipCard !== Boolean(topUpTarget.cardRequirementWaived);
    if (!Number.isFinite(amount) || amount < 0) {
      setTopUpMessage("Enter an amount of zero or more.");
      return;
    }
    if (amount === 0 && !waiverChanged) {
      setTopUpMessage("Enter an amount, or change the card setting.");
      return;
    }
    setTopUpSubmitting(true);
    setTopUpMessage("");
    const done: string[] = [];
    try {
      // Credit first: it creates the wallet if the workspace has none yet,
      // and the card waiver is stored on that wallet.
      if (amount > 0) {
        await adminApi.topUpWallet(topUpTarget.organizationId, amount);
        done.push(`Added ${money(amount)}.`);
      }
      if (waiverChanged) {
        await adminApi.setCardWaiver(
          topUpTarget.organizationId,
          skipCard,
          "Testing on manual credit",
        );
        done.push(
          skipCard
            ? "Card requirement skipped — this workspace can buy numbers and go live on its credit."
            : "Card requirement restored.",
        );
      }
      setTopUpMessage(done.join(" "));
      await loadUsers(userPage, userSearch);
      setTimeout(() => setTopUpTarget(null), 1400);
    } catch (err) {
      handleAuthFailure(err);
      const reason =
        err instanceof Error ? err.message : "Unable to save the change.";
      setTopUpMessage(done.length ? `${done.join(" ")} ${reason}` : reason);
      if (done.length) await loadUsers(userPage, userSearch);
    } finally {
      setTopUpSubmitting(false);
    }
  };

  const triggerAutomation = async () => {
    if (!automationForm.topic.trim()) {
      setAutomationMessage("Add a topic or brief first.");
      return;
    }
    setAutomationSubmitting(true);
    setAutomationMessage("");
    try {
      const sentAt = Date.now();
      const response = await adminApi.triggerBlogAutomation({
        ...automationForm,
        authorName: draft.authorName || "Agently Team",
      });
      setAutomationWaitingSince(sentAt);
      setAutomationMessage(
        `${response.message} Agently is watching for the returned post.`,
      );
    } catch (err) {
      handleAuthFailure(err);
      setAutomationMessage(
        err instanceof Error ? err.message : "Unable to reach n8n.",
      );
    } finally {
      setAutomationSubmitting(false);
    }
  };

  // The session check above only runs on mount. A 30-minute token that dies
  // mid-task would otherwise leave the panel authenticated-but-broken: every
  // request 401s and the errors surface inside whichever tab happens to be
  // open, with no route back to the sign-in form. adminApi clears the token
  // and fires this the moment any call comes back 401.
  useEffect(() => {
    const onSignedOut = () => setAuthenticated(false);
    window.addEventListener("agently:super-admin-signed-out", onSignedOut);
    return () =>
      window.removeEventListener("agently:super-admin-signed-out", onSignedOut);
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    adminApi
      .session()
      .then((session) => {
        setAdminEmail(session.email);
        void Promise.all([
          loadOverview(),
          loadUsers(1, ""),
          loadPosts(),
          loadAutomationStatus(),
        ]);
      })
      .catch(() => {
        adminApi.logout();
        setAuthenticated(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated]);

  useEffect(() => {
    if (!authenticated || !automationWaitingSince) return;
    let cancelled = false;

    const checkForGeneratedPost = async () => {
      try {
        const nextPosts = await adminApi.blogPosts();
        if (cancelled) return;
        setPosts(nextPosts);
        const generated = nextPosts.find((post) => {
          const timestamp = new Date(
            post.createdAt || post.updatedAt,
          ).getTime();
          return (
            post.createdBy === "n8n-automation" &&
            Number.isFinite(timestamp) &&
            timestamp >= automationWaitingSince - 5000
          );
        });
        if (!generated) return;
        setSelectedPostId(generated.id);
        setBlogWorkspaceTab("build");
        setAutomationWaitingSince(null);
        setAutomationMessage(
          `Received “${generated.title}”. It is now open in Build page and remains editable even when published.`,
        );
      } catch {
        // A temporary database or network outage should not cancel the waiting state.
      }
    };

    void checkForGeneratedPost();
    const interval = window.setInterval(
      () => void checkForGeneratedPost(),
      5000,
    );
    const timeout = window.setTimeout(() => {
      if (cancelled) return;
      setAutomationWaitingSince(null);
      setAutomationMessage(
        "The workflow was triggered, but no returned post was detected yet. Use Refresh posts after n8n finishes.",
      );
    }, 120000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.clearTimeout(timeout);
    };
  }, [authenticated, automationWaitingSince]);

  useEffect(() => {
    if (!selectedPost) return;
    const nextDraft: BlogPostInput = {
      title: selectedPost.title,
      slug: selectedPost.slug,
      excerpt: selectedPost.excerpt,
      status: selectedPost.status || "draft",
      templateKey: selectedPost.templateKey,
      coverImageUrl: selectedPost.coverImageUrl,
      authorName: selectedPost.authorName,
      contentBlocks: selectedPost.contentBlocks || [],
      seoTitle: selectedPost.seoTitle || "",
      seoDescription: selectedPost.seoDescription || "",
    };
    lastSavedDraftRef.current = JSON.stringify(nextDraft);
    setDraft(nextDraft);
    setAutosaveState("saved");
  }, [selectedPost]);

  useEffect(() => {
    if (!authenticated || tab !== "blog" || typeof window === "undefined")
      return;
    const signature = JSON.stringify(draft);
    window.localStorage.setItem("agently:super-admin:blog-recovery", signature);

    if (!draft.title.trim()) {
      setAutosaveState("local");
      return;
    }
    if (signature === lastSavedDraftRef.current) return;
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    setAutosaveState("pending");

    autosaveTimerRef.current = window.setTimeout(async () => {
      if (saveBusyRef.current) return;
      saveBusyRef.current = true;
      try {
        const input: BlogPostInput = {
          ...draft,
          status: draft.status || "draft",
        };
        const saved = selectedPostId
          ? await adminApi.updateBlogPost(selectedPostId, input)
          : await adminApi.createBlogPost(input);
        const nextDraft = { ...input, slug: saved.slug };
        lastSavedDraftRef.current = JSON.stringify(nextDraft);
        setSelectedPostId(saved.id);
        setDraft(nextDraft);
        setPosts((current) => [
          saved,
          ...current.filter((post) => post.id !== saved.id),
        ]);
        setAutosaveState("saved");
      } catch {
        setAutosaveState("error");
      } finally {
        saveBusyRef.current = false;
      }
    }, 2500);

    return () => {
      if (autosaveTimerRef.current)
        window.clearTimeout(autosaveTimerRef.current);
    };
  }, [authenticated, draft, selectedPostId, tab]);

  if (!authenticated)
    return (
      <AdminLogin
        onAuthenticated={(email) => {
          setAdminEmail(email);
          setAuthenticated(true);
        }}
      />
    );

  const savePost = async (status: BlogStatus) => {
    if (saveBusyRef.current) return;
    saveBusyRef.current = true;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const input: BlogPostInput = { ...draft, status };
      const saved = selectedPostId
        ? await adminApi.updateBlogPost(selectedPostId, input)
        : await adminApi.createBlogPost(input);
      const nextDraft = { ...input, slug: saved.slug };
      lastSavedDraftRef.current = JSON.stringify(nextDraft);
      setSelectedPostId(saved.id);
      setDraft(nextDraft);
      setPosts((current) => [
        saved,
        ...current.filter((post) => post.id !== saved.id),
      ]);
      await loadOverview();
      setAutosaveState("saved");
      setMessage(
        status === "published"
          ? "Blog post published to Supabase."
          : "Draft saved to Supabase.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save this post.",
      );
    } finally {
      saveBusyRef.current = false;
      setLoading(false);
    }
  };

  const upload = async (file: File) => {
    setLoading(true);
    setError("");
    try {
      return (await adminApi.uploadBlogImage(file)).url;
    } finally {
      setLoading(false);
    }
  };

  const startNewPost = (templateKey: BlogTemplateKey = "product_update") => {
    lastSavedDraftRef.current = "";
    setSelectedPostId(null);
    setDraft(emptyPost(templateKey));
    setAutosaveState("local");
    setTab("blog");
    setBlogWorkspaceTab("build");
    setMessage("");
    setError("");
  };

  const restoreLocalDraft = () => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(
        "agently:super-admin:blog-recovery",
      );
      if (!raw) return;
      const recovered = JSON.parse(raw) as BlogPostInput;
      if (!Array.isArray(recovered.contentBlocks)) return;
      lastSavedDraftRef.current = "";
      setSelectedPostId(null);
      setDraft(recovered);
      setAutosaveState("local");
      setMessage(
        "Recovered the last browser draft. It will autosave after a headline is present.",
      );
    } catch {
      setError("The browser recovery copy could not be restored.");
    }
  };

  const startFromCurrentTemplate = () => {
    lastSavedDraftRef.current = "";
    setSelectedPostId(null);
    setDraft({
      ...draft,
      title: "",
      slug: undefined,
      excerpt: "",
      status: "draft",
      coverImageUrl: draft.coverImageUrl || "",
      contentBlocks: draft.contentBlocks.map((block) => ({
        ...block,
        id: createId(),
      })) as BlogBlock[],
    });
    setAutosaveState("local");
    setMessage("A new post was created from the current layout.");
  };

  const duplicateCurrentPost = () => {
    lastSavedDraftRef.current = "";
    setSelectedPostId(null);
    setDraft({
      ...draft,
      title: draft.title ? `${draft.title} copy` : "",
      slug: undefined,
      status: "draft",
      contentBlocks: draft.contentBlocks.map((block) => ({
        ...block,
        id: createId(),
      })) as BlogBlock[],
    });
    setAutosaveState("pending");
    setMessage("Duplicated as a new draft.");
  };

  const archiveCurrentPost = async () => {
    if (!selectedPostId) return;
    await savePost("archived");
  };

  const deleteCurrentPost = async () => {
    if (!selectedPostId) return;
    const confirmed = window.confirm(
      "Permanently delete this blog post? This cannot be undone.",
    );
    if (!confirmed) return;
    setLoading(true);
    setError("");
    try {
      await adminApi.deleteBlogPost(selectedPostId);
      setPosts((current) =>
        current.filter((post) => post.id !== selectedPostId),
      );
      startNewPost();
      setMessage("Blog post permanently deleted.");
      await loadOverview();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete this post.",
      );
    } finally {
      setLoading(false);
    }
  };

  const confirmDeleteUser = async () => {
    if (!deleteTarget) return;
    const required =
      deleteScope === "organization"
        ? "DELETE_ORGANIZATION_DATA"
        : "DELETE_USER_DATA";
    if (deleteConfirm !== required) return;
    setLoading(true);
    setError("");
    try {
      await adminApi.previewDeleteUser(deleteTarget.id, deleteScope);
      const result: any = await adminApi.deleteUser(
        deleteTarget.id,
        deleteScope,
        deleteConfirm,
      );

      // FIX (2a): close the modal FIRST, then refresh. Previously the reload
      // happened while the modal was still mounted, so on a slow list load it
      // sat open looking like the delete had not worked.
      setDeleteTarget(null);
      setDeleteConfirm("");

      const released = result?.numbers?.released;
      setMessage(
        typeof released === "number" && released > 0
          ? `Account removed. ${released} phone number${released === 1 ? "" : "s"} returned to the carrier.`
          : "The selected account was permanently removed.",
      );

      await Promise.all([loadUsers(1, userSearch), loadOverview()]);
    } catch (err) {
      // Keep the modal OPEN on failure so the admin can read what happened and
      // retry, rather than losing the confirmation they just typed.
      //
      // This used to rewrite any error containing "ambiguous" into "run
      // sql/003_fix_delete_rpc_and_balance.sql". That file does not exist in
      // this repository, and the deployed RPC already qualifies every
      // table_name reference — so the instruction was impossible to follow and
      // hid whatever actually failed (a Twilio release, a closed subaccount, a
      // permission error). Show the real message.
      const message =
        err instanceof Error ? err.message : "Unable to delete this account.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    /* This page owns its own scrolling rather than scrolling the document.
       position: sticky cannot work here: index.css sets overflow-x: hidden on
       html, body and #root, which makes #root a scroll container and stops any
       descendant sticking to the viewport. So instead of a sticky sidebar in a
       document-scrolled page, the shell is fixed to the viewport height with
       overflow hidden, and only the main column scrolls. The sidebar is then
       simply always on screen — no sticky involved. */
    <div className="ag-workspace ag-admin h-screen overflow-hidden bg-[#f6f5f1] text-[#101216]">
      <div className="flex h-full">
        <aside className="hidden h-full w-60 shrink-0 flex-col overflow-y-auto border-r border-[#d9d7d0] bg-white px-4 py-5 lg:flex">
          <AdminNav
            tab={tab}
            adminEmail={adminEmail}
            onSelect={(next) => setTab(next)}
            onSignOut={() => {
              adminApi.logout();
              setAuthenticated(false);
            }}
          />
        </aside>

        {/* Phone/tablet navigation: a slide-in drawer instead of a bare <select>. */}
        {navOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
            <button
              type="button"
              aria-label="Close menu"
              className="absolute inset-0 bg-[#101216]/40"
              onClick={() => setNavOpen(false)}
            />
            <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto border-r border-[#d9d7d0] bg-white px-4 py-5 shadow-xl">
              <AdminNav
                tab={tab}
                adminEmail={adminEmail}
                onSelect={(next) => {
                  setTab(next);
                  setNavOpen(false);
                }}
                onSignOut={() => {
                  adminApi.logout();
                  setAuthenticated(false);
                }}
              />
            </div>
          </div>
        ) : null}

        {/* The only scrolling region on this page. min-h-0 is required or the
            flex item refuses to shrink below its content and scrolls the
            shell instead. */}
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden">
          <header className="sticky top-0 z-20 border-b border-[#d9d7d0] bg-[#f6f5f1]/95 px-4 py-3.5 backdrop-blur sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setNavOpen(true)}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#d9d7d0] bg-white text-[#101216] lg:hidden"
                  aria-label="Open menu"
                >
                  <i className="fa-solid fa-bars text-sm" aria-hidden="true" />
                </button>
                <div className="min-w-0">
                  <p className="ag-admin-eyebrow">Super admin</p>
                  <h1 className="mt-0.5 truncate text-xl font-semibold text-[#101216] sm:text-2xl">
                    {ADMIN_TAB_TITLES[tab]}
                  </h1>
                </div>
              </div>
              <Link to="/" className="ag-admin-btn ag-admin-btn--secondary ag-admin-hide-phone">
                <i className="fa-solid fa-arrow-up-right-from-square text-[11px]" aria-hidden="true" />
                View website
              </Link>
            </div>
          </header>

          <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            {error ? (
              <div className="mb-5 rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
                {error}
              </div>
            ) : null}
            {message ? (
              <div className="mb-5 rounded-[10px] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
                {message}
              </div>
            ) : null}

            {tab === "overview" ? (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                  {[
                    ["Registered users", metrics?.users ?? 0, "fa-user"],
                    ["Organizations", metrics?.organizations ?? 0, "fa-building"],
                    ["Published posts", metrics?.publishedPosts ?? 0, "fa-newspaper"],
                    ["Below $1 credit", metrics?.lowCreditOrganizations ?? 0, "fa-triangle-exclamation"],
                    ["Customer credit", money(metrics?.totalCustomerCreditUsd ?? 0), "fa-wallet"],
                  ].map(([label, value, icon]) => (
                    <div key={String(label)} className="ag-admin-card min-w-0 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <p className="ag-admin-eyebrow !text-[#5a5b61]">{label}</p>
                        <i className={`fa-solid ${icon} text-xs text-[#b63a0e]`} aria-hidden="true" />
                      </div>
                      <p className="mt-3 truncate text-[1.7rem] font-medium leading-none text-[#101216] [font-variant-numeric:tabular-nums]">
                        {value}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  {[
                    {
                      eyebrow: "Customer operations",
                      title: "Review users and wallet exposure",
                      body: "Search every user, see the organization attached to them and their remaining credit, add credit, or start a protected account deletion.",
                      icon: "fa-users",
                      action: () => setTab("users"),
                    },
                    {
                      eyebrow: "Publishing",
                      title: "Create the next Agently update",
                      body: "Choose a structured template, add images and sections, preview the article, then save or publish it.",
                      icon: "fa-pen-nib",
                      action: () => startNewPost(),
                    },
                  ].map((card) => (
                    <button
                      key={card.title}
                      type="button"
                      onClick={card.action}
                      className="ag-admin-card group flex min-w-0 items-start gap-4 p-5 text-left transition hover:border-[#f15a24]"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#fde7dc] text-[#b63a0e]">
                        <i className={`fa-solid ${card.icon} text-sm`} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="ag-admin-eyebrow block">{card.eyebrow}</span>
                        <span className="mt-1.5 block text-lg font-semibold text-[#101216]">{card.title}</span>
                        <span className="mt-1.5 block text-sm leading-6 text-[#5a5b61]">{card.body}</span>
                        <span className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-[#b63a0e]">
                          Open <i className="fa-solid fa-arrow-right text-[11px] transition group-hover:translate-x-0.5" aria-hidden="true" />
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {tab === "users" ? (
              <div className="space-y-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <label className="relative min-w-0 flex-1">
                    <span className="sr-only">Search users</span>
                    <i className="fa-solid fa-magnifying-glass pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-[#76736b]" aria-hidden="true" />
                    <input
                      value={userSearch}
                      onChange={(event) => setUserSearch(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") void loadUsers(1, userSearch);
                      }}
                      placeholder="Search by name or email"
                      className="ag-admin-input w-full pl-9"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void loadUsers(1, userSearch)}
                    className="ag-admin-btn ag-admin-btn--primary"
                  >
                    Search users
                  </button>
                </div>

                <div className="ag-admin-card overflow-hidden">
                  {/* Desktop / large tablet: a table that fits without sideways scrolling. */}
                  <table className="hidden w-full table-fixed text-left lg:table">
                    <colgroup>
                      <col className="w-[22%]" />
                      <col className="w-[22%]" />
                      <col className="w-[14%]" />
                      <col className="w-[20%]" />
                      <col className="w-[22%]" />
                    </colgroup>
                    <thead className="border-b border-[#d9d7d0] bg-[#faf9f5]">
                      <tr>
                        <th className="ag-admin-th">User</th>
                        <th className="ag-admin-th">Organization</th>
                        <th className="ag-admin-th">Credit</th>
                        <th className="ag-admin-th">Account</th>
                        <th className="ag-admin-th text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ece9e1]">
                      {users.map((user) => {
                        const status = accountStatusInfo(user.subscriptionStatus);
                        return (
                          <tr key={user.id} className="align-top hover:bg-[#faf9f5]">
                            <td className="px-5 py-4">
                              <p className="truncate text-sm font-medium text-[#101216]">{user.name || "Unnamed user"}</p>
                              <p className="mt-0.5 truncate text-xs text-[#5a5b61]" title={user.email}>{user.email}</p>
                              <p className="mt-0.5 text-xs text-[#76736b]">{user.role}</p>
                            </td>
                            <td className="px-5 py-4">
                              <p className="truncate text-sm font-medium text-[#101216]" title={user.organizationName || ""}>
                                {user.organizationName || "—"}
                              </p>
                              <p className="mt-0.5 text-xs text-[#76736b]">
                                {user.onboarded ? "Onboarded" : "Setup incomplete"} · Prepaid credit
                              </p>
                            </td>
                            <td className="px-5 py-4">
                              <p className={`text-sm font-semibold [font-variant-numeric:tabular-nums] ${user.walletBalanceUsd < 1 ? "text-red-700" : "text-emerald-700"}`}>
                                {money(user.walletBalanceUsd)} left
                              </p>
                              <p className="mt-0.5 text-xs text-[#76736b]">{money(user.walletCreditsAddedUsd)} added</p>
                              {user.cardRequirementWaived ? (
                                <p className="mt-0.5 text-xs font-medium text-[#b45309]" title="Super Admin skipped the add-a-card rule for this workspace">Card skipped</p>
                              ) : null}
                            </td>
                            <td className="px-5 py-4">
                              <span className="ag-admin-pill" title={status.detail}>{status.label}</span>
                              <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[#76736b]" title={status.detail}>{status.detail}</p>
                            </td>
                            <td className="px-5 py-4">
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTopUpTarget(user);
                                    setTopUpAmount("10");
                                    setTopUpMessage("");
                                  }}
                                  className="ag-admin-btn ag-admin-btn--secondary ag-admin-btn--sm"
                                >
                                  Add credit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteTarget(user);
                                    setDeleteScope(user.role === "Owner" ? "organization" : "user");
                                    setDeleteConfirm("");
                                  }}
                                  className="ag-admin-btn ag-admin-btn--danger ag-admin-btn--sm"
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {/* Phones and small tablets: one card per user, nothing scrolls sideways. */}
                  <ul className="divide-y divide-[#ece9e1] lg:hidden">
                    {users.map((user) => {
                      const status = accountStatusInfo(user.subscriptionStatus);
                      return (
                        <li key={user.id} className="p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[#101216]">{user.name || "Unnamed user"}</p>
                              <p className="truncate text-xs text-[#5a5b61]">{user.email}</p>
                            </div>
                            <span className="ag-admin-pill shrink-0" title={status.detail}>{status.label}</span>
                          </div>
                          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                            <div className="min-w-0">
                              <dt className="text-[#76736b]">Organization</dt>
                              <dd className="truncate font-medium text-[#101216]">{user.organizationName || "—"}</dd>
                            </div>
                            <div>
                              <dt className="text-[#76736b]">Credit left</dt>
                              <dd className={`font-semibold [font-variant-numeric:tabular-nums] ${user.walletBalanceUsd < 1 ? "text-red-700" : "text-emerald-700"}`}>
                                {money(user.walletBalanceUsd)}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-[#76736b]">Role</dt>
                              <dd className="text-[#101216]">{user.role} · {user.onboarded ? "Onboarded" : "Setup incomplete"}</dd>
                            </div>
                            <div>
                              <dt className="text-[#76736b]">Added</dt>
                              <dd className="text-[#101216] [font-variant-numeric:tabular-nums]">
                                {money(user.walletCreditsAddedUsd)}
                                {user.cardRequirementWaived ? <span className="ml-1 font-medium text-[#b45309]">· Card skipped</span> : null}
                              </dd>
                            </div>
                          </dl>
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setTopUpTarget(user);
                                setTopUpAmount("10");
                                setTopUpMessage("");
                              }}
                              className="ag-admin-btn ag-admin-btn--secondary ag-admin-btn--sm w-full"
                            >
                              Add credit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteTarget(user);
                                setDeleteScope(user.role === "Owner" ? "organization" : "user");
                                setDeleteConfirm("");
                              }}
                              className="ag-admin-btn ag-admin-btn--danger ag-admin-btn--sm w-full"
                            >
                              Delete account
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  {!users.length ? (
                    <p className="px-5 py-12 text-center text-sm text-[#76736b]">No users found.</p>
                  ) : null}

                  <div className="flex items-center justify-between gap-3 border-t border-[#ece9e1] px-5 py-3 text-xs text-[#5a5b61]">
                    <span>{userTotal} users</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={userPage <= 1}
                        onClick={() => void loadUsers(userPage - 1, userSearch)}
                        className="ag-admin-btn ag-admin-btn--secondary ag-admin-btn--sm"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={userPage * 25 >= userTotal}
                        onClick={() => void loadUsers(userPage + 1, userSearch)}
                        className="ag-admin-btn ag-admin-btn--secondary ag-admin-btn--sm"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {tab === "pricing" ? <BillingPricingAdmin /> : null}
            {tab === "economics" ? <TenantEconomicsAdmin /> : null}
            {tab === "infrastructure" ? <SharedInfraAdmin /> : null}
            {tab === "assistant" ? <PlatformAssistantAdmin /> : null}
            {tab === "tour" ? <TourAdmin /> : null}
            {tab === "features" ? <FeatureFlagsAdmin /> : null}
            {tab === "countries" ? <NumberCountriesAdmin /> : null}

            {tab === "blog" ? (
              <div className="space-y-4">
                <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                  {/*
                    ISSUE 7 — was an eyebrow + h2 + explanatory paragraph + three
                    equal-weight buttons, stacked vertically on anything under
                    1280px. Three titles for one panel. Now: one title, one row,
                    secondary actions demoted to icon buttons with tooltips, and
                    the only primary action kept as a button.
                  */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-base font-black tracking-tight text-slate-900">
                      Blog workspace
                    </h2>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void loadPosts()}
                        title="Refresh posts"
                        aria-label="Refresh posts"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-amber-300 hover:text-amber-600"
                      >
                        <i className="fa-solid fa-rotate-right text-xs" />
                      </button>
                      <button
                        type="button"
                        onClick={restoreLocalDraft}
                        title="Restore unsaved browser draft"
                        aria-label="Restore browser draft"
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-amber-300 hover:text-amber-600"
                      >
                        <i className="fa-solid fa-clock-rotate-left text-xs" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startNewPost()}
                        className="h-9 rounded-xl bg-[#F59E0B] px-4 text-[10px] font-black uppercase tracking-[0.1em] text-white transition hover:bg-amber-600"
                      >
                        + New post
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 rounded-2xl bg-slate-50 p-3 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto] sm:items-center">
                    <div className="h-16 overflow-hidden rounded-xl bg-[linear-gradient(135deg,#0F172A,#F59E0B)]">
                      {selectedPost?.coverImageUrl ? (
                        <img
                          src={selectedPost.coverImageUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                    </div>
                    <label className="min-w-0">
                      <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">
                        Open a saved post
                      </span>
                      <select
                        value={selectedPostId || ""}
                        onChange={(event) => {
                          const postId = event.target.value || null;
                          setSelectedPostId(postId);
                          if (postId) setBlogWorkspaceTab("build");
                        }}
                        className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:border-amber-400"
                      >
                        <option value="">Unsaved/new post</option>
                        {posts.map((post) => (
                          <option key={post.id} value={post.id}>
                            {post.createdBy === "n8n-automation"
                              ? "[n8n] "
                              : ""}
                            {post.title || "Untitled"} —{" "}
                            {post.status || "draft"}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                      <span className="rounded-full bg-white px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.12em] text-slate-500">
                        {selectedPost?.status || draft.status || "draft"}
                      </span>
                      <span className="rounded-full bg-white px-3 py-1.5 text-[10px] font-bold text-slate-500">
                        {selectedPost?.createdBy === "n8n-automation"
                          ? "Generated by n8n"
                          : selectedPost
                            ? "Created in dashboard"
                            : "New draft"}
                      </span>
                    </div>
                  </div>
                </section>

                <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
                  <button
                    type="button"
                    onClick={() => setBlogWorkspaceTab("build")}
                    className={`h-10 rounded-xl px-5 text-xs font-black transition ${
                      blogWorkspaceTab === "build"
                        ? "bg-[#0F172A] text-white"
                        : "text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    Build page
                  </button>
                  <button
                    type="button"
                    onClick={() => setBlogWorkspaceTab("automation")}
                    className={`h-10 rounded-xl px-5 text-xs font-black transition ${
                      blogWorkspaceTab === "automation"
                        ? "bg-[#0F172A] text-white"
                        : "text-slate-500 hover:bg-slate-50"
                    }`}
                  >
                    Connect automation
                  </button>
                </div>

                {blogWorkspaceTab === "build" ? (
                  <div className="grid overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm xl:h-[calc(100vh-16rem)] xl:min-h-[640px] xl:max-h-[860px] xl:grid-cols-[minmax(0,1.2fr)_minmax(22rem,0.8fr)]">
                    <div className="min-h-0 bg-slate-50/55 p-4 sm:p-5 xl:overflow-y-auto">
                      <div className="sticky top-0 z-30 mb-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-sm backdrop-blur lg:flex-row lg:items-center lg:justify-between">
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#F59E0B]">
                            {selectedPostId ? "Editing saved post" : "New post"}
                          </p>
                          <p className="mt-1 text-xs font-semibold text-slate-500">
                            {autosaveState === "pending"
                              ? "Saving changes…"
                              : autosaveState === "saved"
                                ? "Saved to Supabase"
                                : autosaveState === "error"
                                  ? "Autosave failed — use Save draft"
                                  : "Browser recovery active"}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {selectedPostId ? (
                            <>
                              <button
                                type="button"
                                onClick={duplicateCurrentPost}
                                className="h-9 rounded-xl border border-slate-200 px-3 text-[11px] font-bold text-slate-600"
                              >
                                Duplicate
                              </button>
                              <button
                                type="button"
                                onClick={startFromCurrentTemplate}
                                className="h-9 rounded-xl border border-slate-200 px-3 text-[11px] font-bold text-slate-600"
                              >
                                Use as template
                              </button>
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => void archiveCurrentPost()}
                                className="h-9 rounded-xl border border-slate-200 px-3 text-[11px] font-bold text-slate-600"
                              >
                                Archive
                              </button>
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => void deleteCurrentPost()}
                                className="h-9 rounded-xl border border-red-100 px-3 text-[11px] font-bold text-red-600"
                              >
                                Delete
                              </button>
                            </>
                          ) : null}
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => void savePost("draft")}
                            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-[11px] font-bold text-slate-700"
                          >
                            Save draft
                          </button>
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => void savePost("published")}
                            className="h-9 rounded-xl bg-[#0F172A] px-4 text-[11px] font-bold text-white"
                          >
                            {draft.status === "published"
                              ? "Update published"
                              : "Publish"}
                          </button>
                        </div>
                      </div>

                      <details
                        open
                        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                      >
                        <summary className="cursor-pointer text-sm font-black text-[#0F172A]">
                          Article setup
                        </summary>
                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          <label className="md:col-span-2">
                            <span className="text-xs font-bold text-slate-600">
                              Headline
                            </span>
                            <input
                              value={draft.title}
                              onChange={(event) =>
                                setDraft({
                                  ...draft,
                                  title: event.target.value,
                                })
                              }
                              className="mt-2 h-12 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-amber-400"
                              placeholder="Write the blog headline"
                            />
                          </label>
                          <label>
                            <span className="text-xs font-bold text-slate-600">
                              Author
                            </span>
                            <input
                              value={draft.authorName}
                              onChange={(event) =>
                                setDraft({
                                  ...draft,
                                  authorName: event.target.value,
                                })
                              }
                              className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-amber-400"
                            />
                          </label>
                          <label>
                            <span className="text-xs font-bold text-slate-600">
                              URL slug
                            </span>
                            <input
                              value={draft.slug || ""}
                              onChange={(event) =>
                                setDraft({ ...draft, slug: event.target.value })
                              }
                              className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-amber-400"
                              placeholder="created-from-the-headline"
                            />
                          </label>
                          <label className="md:col-span-2">
                            <span className="text-xs font-bold text-slate-600">
                              Article summary
                            </span>
                            <textarea
                              value={draft.excerpt}
                              onChange={(event) =>
                                setDraft({
                                  ...draft,
                                  excerpt: event.target.value,
                                })
                              }
                              rows={3}
                              className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm leading-6 outline-none focus:border-amber-400"
                              placeholder="A concise summary shown on the blog archive"
                            />
                          </label>
                          <label>
                            <span className="text-xs font-bold text-slate-600">
                              Layout template
                            </span>
                            <select
                              value={draft.templateKey}
                              onChange={(event) =>
                                setDraft({
                                  ...draft,
                                  templateKey: event.target
                                    .value as BlogTemplateKey,
                                })
                              }
                              className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm outline-none focus:border-amber-400"
                            >
                              {(
                                Object.keys(
                                  TEMPLATE_PRESETS,
                                ) as BlogTemplateKey[]
                              ).map((key) => (
                                <option key={key} value={key}>
                                  {TEMPLATE_PRESETS[key].label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <div className="flex items-end">
                            <button
                              type="button"
                              onClick={() => {
                                const confirmed = window.confirm(
                                  "Replace the current content blocks with this preset?",
                                );
                                if (!confirmed) return;
                                setDraft({
                                  ...draft,
                                  contentBlocks: TEMPLATE_PRESETS[
                                    draft.templateKey
                                  ].blocks.map((block) => ({
                                    ...block,
                                    id: createId(),
                                  })) as BlogBlock[],
                                });
                              }}
                              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-600"
                            >
                              Apply selected preset
                            </button>
                          </div>
                          <div className="md:col-span-2 rounded-xl bg-slate-50 p-3">
                            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                              {draft.coverImageUrl ? (
                                <img
                                  src={draft.coverImageUrl}
                                  alt=""
                                  className="h-20 w-full rounded-xl object-cover sm:w-32"
                                />
                              ) : (
                                <div className="flex h-20 w-full items-center justify-center rounded-xl border border-dashed border-slate-300 text-xs text-slate-400 sm:w-32">
                                  Cover image
                                </div>
                              )}
                              <label className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl bg-[#0F172A] px-4 text-xs font-bold text-white">
                                {draft.coverImageUrl
                                  ? "Replace cover"
                                  : "Upload cover"}
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  className="hidden"
                                  onChange={async (event) => {
                                    const file = event.target.files?.[0];
                                    if (!file) return;
                                    try {
                                      const url = await upload(file);
                                      setDraft((current) => ({
                                        ...current,
                                        coverImageUrl: url,
                                      }));
                                    } catch (err) {
                                      setError(
                                        err instanceof Error
                                          ? err.message
                                          : "Image upload failed.",
                                      );
                                    }
                                    event.currentTarget.value = "";
                                  }}
                                />
                              </label>
                              {draft.coverImageUrl ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraft({ ...draft, coverImageUrl: "" })
                                  }
                                  className="text-xs font-bold text-red-600"
                                >
                                  Remove
                                </button>
                              ) : null}
                            </div>
                          </div>
                          <label>
                            <span className="text-xs font-bold text-slate-600">
                              SEO title
                            </span>
                            <input
                              value={draft.seoTitle || ""}
                              onChange={(event) =>
                                setDraft({
                                  ...draft,
                                  seoTitle: event.target.value,
                                })
                              }
                              className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-amber-400"
                            />
                          </label>
                          <label>
                            <span className="text-xs font-bold text-slate-600">
                              SEO description
                            </span>
                            <input
                              value={draft.seoDescription || ""}
                              onChange={(event) =>
                                setDraft({
                                  ...draft,
                                  seoDescription: event.target.value,
                                })
                              }
                              className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-amber-400"
                            />
                          </label>
                        </div>
                      </details>

                      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="mb-4">
                          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#F59E0B]">
                            Visual page builder
                          </p>
                          <h3 className="mt-2 text-xl font-semibold">
                            Add and reposition content
                          </h3>
                          <p className="mt-1 text-xs leading-5 text-slate-500">
                            The element, font, size, alignment, color, fill, and
                            Listen controls stay visible above the selected
                            block. Drag the ⋮⋮ handle to move a block.
                          </p>
                        </div>
                        <BlockEditor
                          blocks={draft.contentBlocks}
                          onChange={(contentBlocks) =>
                            setDraft({ ...draft, contentBlocks })
                          }
                          onUpload={upload}
                        />
                      </section>
                    </div>

                    <aside className="flex min-h-[420px] flex-col overflow-hidden border-t border-slate-200 bg-[#fbfaf4] p-4 xl:min-h-0 xl:border-l xl:border-t-0">
                      <div className="flex shrink-0 items-center justify-between gap-3 pb-3">
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#F59E0B]">
                            Live preview
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            The complete article is scaled to fit—no preview
                            scrollbar.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPreviewOpen(true)}
                          className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600"
                        >
                          Inspect full size
                        </button>
                      </div>
                      <div className="min-h-0 flex-1">
                        <FitBlogPreview draft={draft} />
                      </div>
                    </aside>
                  </div>
                ) : (
                  <div className="grid h-[calc(100vh-16rem)] min-h-[620px] max-h-[820px] overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-2">
                    <section className="min-h-0 overflow-y-auto border-b border-slate-200 p-5 lg:border-b-0 lg:border-r">
                      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#F59E0B]">
                        n8n connection
                      </p>
                      <h3 className="mt-2 text-2xl font-semibold">
                        Connect the automated blog workflow
                      </h3>
                      <p className="mt-2 text-sm leading-6 text-slate-500">
                        This tab keeps workflow setup separate from the visual
                        builder. n8n returns its finished article to Agently,
                        where it can be opened, edited, republished, archived,
                        duplicated, or deleted.
                      </p>

                      <div className="mt-5 grid gap-3 sm:grid-cols-3">
                        {[
                          ["Webhook", automationStatus?.webhookConfigured],
                          ["Shared secret", automationStatus?.secretConfigured],
                          ["Connection", automationStatus?.configured],
                        ].map(([label, ready]) => (
                          <div
                            key={String(label)}
                            className="rounded-xl bg-slate-50 p-3"
                          >
                            <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">
                              {label}
                            </p>
                            <p
                              className={`mt-2 text-sm font-black ${ready ? "text-emerald-600" : "text-amber-600"}`}
                            >
                              {ready ? "Ready" : "Not configured"}
                            </p>
                          </div>
                        ))}
                      </div>

                      <label className="mt-5 block">
                        <span className="text-xs font-bold text-slate-600">
                          Agently callback URL
                        </span>
                        <div className="mt-2 flex gap-2">
                          <input
                            readOnly
                            value={
                              automationStatus?.ingestUrl ||
                              "Load the connection status first"
                            }
                            className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-600"
                          />
                          <button
                            type="button"
                            disabled={!automationStatus?.ingestUrl}
                            onClick={() => {
                              if (automationStatus?.ingestUrl) {
                                void navigator.clipboard.writeText(
                                  automationStatus.ingestUrl,
                                );
                                setAutomationMessage("Callback URL copied.");
                              }
                            }}
                            className="h-11 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-600 disabled:opacity-40"
                          >
                            Copy
                          </button>
                        </div>
                      </label>

                      <div className="mt-5 rounded-2xl bg-[#0F172A] p-5 text-white">
                        <p className="text-xs font-black text-[#F59E0B]">
                          Backend connection values
                        </p>
                        <div className="mt-3 space-y-2 font-mono text-[11px] leading-5 text-white/70">
                          <p>
                            N8N_BLOG_WEBHOOK_URL = your n8n production webhook
                          </p>
                          <p>
                            N8N_BLOG_INGEST_SECRET = one long random shared
                            secret
                          </p>
                        </div>
                        <ol className="mt-4 space-y-2 text-xs leading-5 text-white/65">
                          <li>
                            1. n8n receives the generation brief from Agently.
                          </li>
                          <li>
                            2. The workflow creates the title, excerpt, cover
                            URL, SEO fields, and content or contentBlocks.
                          </li>
                          <li>
                            3. n8n POSTs the result to the callback URL with
                            header x-agently-automation-secret.
                          </li>
                          <li>
                            4. Agently stores the returned article in blog_posts
                            and opens it in Build page.
                          </li>
                        </ol>
                      </div>
                    </section>

                    <section className="min-h-0 overflow-y-auto p-5">
                      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#F59E0B]">
                        Generate article
                      </p>
                      <h3 className="mt-2 text-2xl font-semibold">
                        Send a structured brief
                      </h3>
                      <div className="mt-5 grid gap-4">
                        <label>
                          <span className="text-xs font-bold text-slate-600">
                            Topic or full brief
                          </span>
                          <textarea
                            value={automationForm.topic}
                            onChange={(event) =>
                              setAutomationForm({
                                ...automationForm,
                                topic: event.target.value,
                              })
                            }
                            rows={5}
                            className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-amber-400"
                            placeholder="Describe the article, audience, goal, and facts the workflow should use"
                          />
                        </label>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <label>
                            <span className="text-xs font-bold text-slate-600">
                              Keywords
                            </span>
                            <input
                              value={automationForm.keywords}
                              onChange={(event) =>
                                setAutomationForm({
                                  ...automationForm,
                                  keywords: event.target.value,
                                })
                              }
                              className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-amber-400"
                              placeholder="voice AI, lead response"
                            />
                          </label>
                          <label>
                            <span className="text-xs font-bold text-slate-600">
                              Tone
                            </span>
                            <input
                              value={automationForm.tone}
                              onChange={(event) =>
                                setAutomationForm({
                                  ...automationForm,
                                  tone: event.target.value,
                                })
                              }
                              className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-amber-400"
                            />
                          </label>
                          <label>
                            <span className="text-xs font-bold text-slate-600">
                              Template
                            </span>
                            <select
                              value={automationForm.templateKey}
                              onChange={(event) =>
                                setAutomationForm({
                                  ...automationForm,
                                  templateKey: event.target
                                    .value as BlogTemplateKey,
                                })
                              }
                              className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-4 text-sm outline-none focus:border-amber-400"
                            >
                              {(
                                Object.keys(
                                  TEMPLATE_PRESETS,
                                ) as BlogTemplateKey[]
                              ).map((key) => (
                                <option key={key} value={key}>
                                  {TEMPLATE_PRESETS[key].label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="flex items-end">
                            <span className="flex h-11 w-full items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600">
                              <input
                                type="checkbox"
                                checked={automationForm.autoPublish}
                                onChange={(event) =>
                                  setAutomationForm({
                                    ...automationForm,
                                    autoPublish: event.target.checked,
                                  })
                                }
                                className="h-4 w-4 accent-amber-500"
                              />
                              Publish automatically after n8n returns it
                            </span>
                          </label>
                        </div>
                        <label>
                          <span className="text-xs font-bold text-slate-600">
                            Additional instructions
                          </span>
                          <textarea
                            value={automationForm.notes}
                            onChange={(event) =>
                              setAutomationForm({
                                ...automationForm,
                                notes: event.target.value,
                              })
                            }
                            rows={3}
                            className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-amber-400"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={
                            automationSubmitting ||
                            !automationStatus?.configured
                          }
                          onClick={() => void triggerAutomation()}
                          className="h-11 rounded-xl bg-[#0F172A] px-5 text-xs font-bold text-white disabled:opacity-40"
                        >
                          {automationSubmitting
                            ? "Sending…"
                            : automationWaitingSince
                              ? "Waiting for returned post…"
                              : "Generate with n8n"}
                        </button>
                        {automationMessage ? (
                          <div className="rounded-xl bg-slate-50 p-3 text-xs font-semibold leading-5 text-slate-600">
                            {automationMessage}
                          </div>
                        ) : null}
                        <p className="text-[11px] leading-5 text-slate-400">
                          Returned posts appear in the saved-post selector with
                          an [n8n] label. Published automation posts remain
                          editable from the same Build page.
                        </p>
                      </div>
                    </section>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </main>
      </div>

      {previewOpen ? (
        <div className="fixed inset-0 z-[70] bg-[#0F172A]/75 p-3 backdrop-blur-sm sm:p-6">
          <div className="mx-auto flex h-full max-w-6xl flex-col overflow-hidden rounded-3xl bg-[#F1F5F9] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#F59E0B]">
                  Full article preview
                </p>
                <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                  {draft.title || "Untitled article"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="h-10 rounded-xl bg-[#0F172A] px-4 text-xs font-bold text-white"
              >
                Close preview
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-7">
              <BlogPreview draft={draft} />
            </div>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 px-4 py-6 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl sm:p-7">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-red-600">
              Permanent deletion
            </p>
            <h2 className="mt-3 text-2xl font-semibold">
              Delete {deleteTarget.name || deleteTarget.email}?
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-500">
              This action uses the backend deletion audit and cannot be undone.
              Owner accounts default to deleting the organization and its tenant
              data.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setDeleteScope("user");
                  setDeleteConfirm("");
                }}
                className={`rounded-xl border p-3 text-left text-xs font-bold ${deleteScope === "user" ? "border-red-400 bg-red-50 text-red-700" : "border-slate-200"}`}
              >
                Delete this user only
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteScope("organization");
                  setDeleteConfirm("");
                }}
                className={`rounded-xl border p-3 text-left text-xs font-bold ${deleteScope === "organization" ? "border-red-400 bg-red-50 text-red-700" : "border-slate-200"}`}
              >
                Delete whole organization
              </button>
            </div>
            <label className="mt-5 block">
              <span className="text-xs font-bold text-slate-600">
                Type{" "}
                {deleteScope === "organization"
                  ? "DELETE_ORGANIZATION_DATA"
                  : "DELETE_USER_DATA"}
              </span>
              <input
                value={deleteConfirm}
                onChange={(event) => setDeleteConfirm(event.target.value)}
                className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-red-400"
              />
            </label>
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setDeleteTarget(null);
                  setDeleteConfirm("");
                }}
                className="h-11 flex-1 rounded-xl border border-slate-200 text-sm font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  loading ||
                  deleteConfirm !==
                    (deleteScope === "organization"
                      ? "DELETE_ORGANIZATION_DATA"
                      : "DELETE_USER_DATA")
                }
                onClick={() => void confirmDeleteUser()}
                className="h-11 flex-1 rounded-xl bg-red-600 text-sm font-bold text-white disabled:opacity-40"
              >
                Delete permanently
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {topUpTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 px-4 py-6 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl sm:p-7">
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-[#F59E0B]">
              Manual credit
            </p>
            <h2 className="mt-3 text-2xl font-semibold">
              Add credit — {topUpTarget.organizationName || topUpTarget.email}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Current balance: {money(topUpTarget.walletBalanceUsd)}
            </p>
            <label className="mt-5 block">
              <span className="text-xs font-bold text-slate-600">
                Amount to add (USD) — leave 0 to only change the card setting
              </span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={topUpAmount}
                onChange={(event) => setTopUpAmount(event.target.value)}
                className="mt-2 h-11 w-full rounded-xl border border-slate-200 px-4 text-sm outline-none focus:border-[#F59E0B]"
              />
            </label>
            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3">
              <input
                type="checkbox"
                checked={skipCard}
                onChange={(event) => setSkipCard(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#0F172A]"
              />
              <span className="text-sm leading-5 text-slate-600">
                <span className="block font-bold text-slate-800">
                  Skip the card requirement
                </span>
                Lets this workspace buy phone numbers and put chatbots live
                without saving a card. Usage still comes out of its credit
                balance. Untick to restore the normal rule.
              </span>
            </label>
            {topUpMessage ? (
              <p className="mt-3 text-xs font-semibold text-slate-600">
                {topUpMessage}
              </p>
            ) : null}
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={() => setTopUpTarget(null)}
                className="h-11 flex-1 rounded-xl border border-slate-200 text-sm font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={topUpSubmitting}
                onClick={() => void submitTopUp()}
                className="h-11 flex-1 rounded-xl bg-[#0F172A] text-sm font-bold text-white disabled:opacity-40"
              >
                {topUpSubmitting ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default SuperAdmin;
