import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Organization, User } from "../types";

const startCall = vi.fn();

vi.mock("../contexts/WebcallContext", () => ({
  useWebcall: () => ({ startCall, status: "idle" }),
}));

vi.mock("../services/api", () => ({
  api: {
    operatorWorkspace: vi.fn().mockResolvedValue({scope:{},calendars:[],senders:[]}),
    operatorChat: vi.fn(),
    confirmOperatorAction: vi.fn(),
    cancelOperatorAction: vi.fn(),
  },
}));

import Operator from "../pages/Operator";
import { api } from "../services/api";

const mimi = { id: "agent-mimi", name: "Mimi" };
const timi = { id: "agent-timi", name: "Timi" };
const org = {
  id: "org-1",
  profile: { name: "Nutra Wellness" },
  voiceAgents: [timi, mimi],
  agent: timi,
  activeVoiceAgentId: "agent-timi",
} as unknown as Organization;
const user = { id: "user-1", role: "Owner" } as unknown as User;

describe("Owner conversation", () => {
  beforeEach(() => {
    startCall.mockClear();
    // setup.ts restores mocks after each test, which drops their default data.
    vi.mocked(api.operatorWorkspace).mockResolvedValue({ scope: {}, calendars: [], senders: [] });
    window.localStorage.clear();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: vi.fn(),
    });
  });

  it("starts an owner voice session for the selected business agent", () => {
    const agentChanged = vi.fn();
    window.addEventListener("agently:operator-agent-changed", agentChanged);
    render(
      <MemoryRouter initialEntries={["/operator"]}>
        <Operator org={org} user={user} />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByRole("combobox", { name: "Choose business agent" }), {
      target: { value: mimi.id },
    });
    fireEvent.click(screen.getByRole("button", { name: "Talk to Mimi by voice" }));

    expect(startCall).toHaveBeenCalledOnce();
    expect(startCall).toHaveBeenCalledWith(mimi, org, "owner");
    expect(window.localStorage.getItem("agently:owner-operator-agent:org-1")).toBe(mimi.id);
    expect(agentChanged).toHaveBeenCalledOnce();
    window.removeEventListener("agently:operator-agent-changed", agentChanged);
  });

  const card = (id: string, state = "pending") => ({
    id, state, type: "send_emails", summary: `Review ${id}`, expiresAt: "2099-01-01T00:00:00Z",
    recipients: [{ name: "Ada", to: `${id}@example.test`, subject: "Hello", body: "Hi" }],
  });
  const open = () => render(<MemoryRouter><Operator org={org} user={user} /></MemoryRouter>);

  it("clears a cancelled email from the review list, and keeps old cancelled ones out", async () => {
    vi.mocked(api.operatorWorkspace).mockImplementation(async (_agent, path) =>
      path === "actions" ? { actions: [card("fresh"), card("old", "cancelled")] } : { scope: {}, calendars: [], senders: [] });
    vi.mocked(api.cancelOperatorAction).mockResolvedValue({ success: true });
    open();
    await screen.findByText("Review fresh");
    expect(screen.queryByText("Review old")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByText("Review fresh")).toBeNull());
  });

  it("scrolls only the conversation, never the page, and sends the owner's time zone", async () => {
    vi.mocked(api.operatorChat).mockResolvedValue({ reply: "All clear.", pendingActions: [] });
    open();
    const box = screen.getByLabelText("Message your operator");
    const conversation = screen.getByTestId("operator-conversation");
    Object.defineProperty(conversation, "scrollHeight", { configurable: true, value: 900 });
    fireEvent.change(box, { target: { value: "Anything tomorrow?" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await screen.findByText("All clear.");
    expect(conversation.scrollTop).toBe(900);
    expect(HTMLElement.prototype.scrollIntoView).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(box));
    expect(vi.mocked(api.operatorChat).mock.calls[0][0].timeZone).toBeTruthy();
  });

  it("follows a long send until it finishes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      let state = "pending";
      vi.mocked(api.operatorWorkspace).mockImplementation(async (_agent, path) =>
        path === "actions" ? { actions: [{ ...card("big", state), result: state === "completed" ? { sent: 30, total: 30 } : null }] } : { scope: {}, calendars: [], senders: [] });
      vi.mocked(api.confirmOperatorAction).mockResolvedValue({ success: true, processing: true, total: 30 });
      open();
      fireEvent.click(await screen.findByRole("button", { name: "Approve & send" }));
      await screen.findByText(/Sending 30 emails/);
      state = "completed";
      await vi.advanceTimersByTimeAsync(4500);
      await screen.findByText("Sent 30 of 30.");
    } finally { vi.useRealTimers(); }
  });
});
