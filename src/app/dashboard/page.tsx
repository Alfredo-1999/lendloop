"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { UserButton, useUser } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import {
  Wrench,
  Plus,
  Check,
  X,
  RotateCcw,
  Trash2,
  Shield,
  BadgeCheck,
  Clock,
} from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";
import {
  CATEGORY_LABELS,
  CONDITION_LABELS,
  formatRelativeTime,
} from "@/lib/constants";

type Tab = "all" | "listings" | "requests" | "incoming" | "admin";
type Category =
  | "power_tools"
  | "garden"
  | "kitchen"
  | "camping"
  | "hand_tools"
  | "other";
type Condition = "like_new" | "good" | "fair";

function DashboardContent() {
  const { isSignedIn } = useUser();
  const syncUser = useMutation(api.users.syncCurrentUser);
  const me = useQuery(api.users.getMe);

  const [tab, setTab] = useState<Tab>("all");
  const [categoryFilter, setCategoryFilter] = useState<Category | "all">("all");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Borrow modal state
  const [borrowToolId, setBorrowToolId] = useState<Id<"tools"> | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [borrowNotes, setBorrowNotes] = useState("");

  // New/Edit tool state
  const [toolName, setToolName] = useState("");
  const [toolCategory, setToolCategory] = useState<Category>("power_tools");
  const [toolCondition, setToolCondition] = useState<Condition>("good");
  const [toolDesc, setToolDesc] = useState("");
  const [editingToolId, setEditingToolId] = useState<Id<"tools"> | null>(null);

  useEffect(() => {
    if (isSignedIn) {
      syncUser().catch(() => {});
    }
  }, [isSignedIn, syncUser]);

  const allTools = useQuery(
    api.tools.listAllTools,
    me ? { category: categoryFilter === "all" ? undefined : categoryFilter } : "skip"
  );
  const myListings = useQuery(api.tools.listMyListings, me ? {} : "skip");
  const myRequests = useQuery(api.loans.listMyRequests, me ? {} : "skip");
  const incomingRequests = useQuery(api.loans.listIncomingRequests, me ? {} : "skip");
  const allLoans = useQuery(
    api.loans.listAllLoans,
    me?.role === "admin" ? {} : "skip"
  );
  const allUsers = useQuery(
    api.users.listAllUsers,
    me?.role === "admin" ? {} : "skip"
  );

  const createTool = useMutation(api.tools.createTool);
  const updateTool = useMutation(api.tools.updateTool);
  const deleteTool = useMutation(api.tools.deleteTool);
  const requestBorrow = useMutation(api.loans.requestBorrow);
  const approveLoan = useMutation(api.loans.approveLoan);
  const declineLoan = useMutation(api.loans.declineLoan);
  const markReturned = useMutation(api.loans.markReturned);
  const setTrustedLender = useMutation(api.users.setTrustedLender);

  const runAction = async (fn: () => Promise<unknown>) => {
    setErrorMsg(null);
    try {
      await fn();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Action failed.");
    }
  };

  const handleSaveTool = async (e: React.FormEvent) => {
    e.preventDefault();
    await runAction(async () => {
      if (editingToolId) {
        await updateTool({
          toolId: editingToolId,
          name: toolName,
          category: toolCategory,
          condition: toolCondition,
          description: toolDesc,
        });
        setEditingToolId(null);
      } else {
        await createTool({
          name: toolName,
          category: toolCategory,
          condition: toolCondition,
          description: toolDesc,
        });
      }
      setToolName("");
      setToolDesc("");
    });
  };

  const handleBorrowSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!borrowToolId) return;
    await runAction(async () => {
      await requestBorrow({
        toolId: borrowToolId,
        startDate,
        endDate,
        notes: borrowNotes || undefined,
      });
      setBorrowToolId(null);
      setStartDate("");
      setEndDate("");
      setBorrowNotes("");
      setTab("requests");
    });
  };

  if (me === undefined) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-16 text-sm text-stone-500">
        Loading your neighborhood board...
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-5">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-600 text-white"
          >
            <Wrench className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-stone-900">LendLoop</h1>
            <p className="text-xs text-stone-500">
              Signed in as {me?.name ?? "Neighbor"} ({me?.role ?? "user"})
            </p>
          </div>
        </div>
        <UserButton />
      </header>

      {errorMsg && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      <nav className="mt-6 flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {(
          [
            ["all", "All Tools"],
            ["listings", "My Listings"],
            ["requests", "My Requests"],
            ["incoming", "Incoming Requests"],
            ...(me?.role === "admin" ? ([["admin", "Admin"]] as const) : []),
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition cursor-pointer ${
              tab === key
                ? "bg-stone-900 text-white"
                : "bg-white text-stone-600 border border-stone-200 hover:bg-stone-50"
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === "all" && (
        <section className="mt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-stone-900">
              Neighborhood Tools
            </h2>
            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as Category | "all")
              }
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="all">All Categories</option>
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {(allTools ?? []).map((tool) => (
              <div
                key={tool._id}
                className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-4 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-stone-900">{tool.name}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        tool.isAvailable
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-stone-100 text-stone-600"
                      }`}
                    >
                      {tool.isAvailable ? "Available" : "On Loan"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-stone-500">
                    {CATEGORY_LABELS[tool.category]} ·{" "}
                    {CONDITION_LABELS[tool.condition]} · Owner: {tool.ownerName}
                    {tool.ownerTrusted && (
                      <span className="ml-1.5 inline-flex items-center gap-0.5 text-amber-700 font-medium">
                        <BadgeCheck className="h-3.5 w-3.5" /> Trusted Lender
                      </span>
                    )}
                  </p>
                  <p className="mt-2 text-sm text-stone-600">{tool.description}</p>
                </div>

                <div className="mt-4 flex items-center justify-end gap-2">
                  {tool.isAvailable && tool.ownerId !== me?._id && (
                    <button
                      onClick={() => setBorrowToolId(tool._id)}
                      className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-amber-700 cursor-pointer"
                    >
                      Request Borrow
                    </button>
                  )}
                  {me?.role === "admin" && (
                    <button
                      onClick={() =>
                        runAction(() => deleteTool({ toolId: tool._id }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "listings" && (
        <section className="mt-6 grid gap-6 lg:grid-cols-5">
          <form
            onSubmit={handleSaveTool}
            className="lg:col-span-2 rounded-xl border border-stone-200 bg-white p-5 space-y-3 h-fit"
          >
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
              <Plus className="h-4 w-4 text-amber-600" />
              {editingToolId ? "Edit Tool" : "List a Tool"}
            </h2>
            <input
              required
              placeholder="Tool name (e.g. Cordless Drill)"
              value={toolName}
              onChange={(e) => setToolName(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={toolCategory}
                onChange={(e) => setToolCategory(e.target.value as Category)}
                className="rounded-lg border border-stone-300 px-2.5 py-2 text-sm"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={toolCondition}
                onChange={(e) => setToolCondition(e.target.value as Condition)}
                className="rounded-lg border border-stone-300 px-2.5 py-2 text-sm"
              >
                {Object.entries(CONDITION_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              required
              rows={3}
              placeholder="Short description & pickup notes"
              value={toolDesc}
              onChange={(e) => setToolDesc(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800 cursor-pointer"
              >
                {editingToolId ? "Save Changes" : "Publish Tool"}
              </button>
              {editingToolId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingToolId(null);
                    setToolName("");
                    setToolDesc("");
                  }}
                  className="rounded-lg border border-stone-300 px-3 py-2 text-sm cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-3 space-y-3">
            <h2 className="text-base font-semibold text-stone-900">
              My Listed Tools
            </h2>
            {(myListings ?? []).map((tool) => (
              <div
                key={tool._id}
                className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-4"
              >
                <div>
                  <p className="font-medium text-stone-900">{tool.name}</p>
                  <p className="text-xs text-stone-500">
                    {CATEGORY_LABELS[tool.category]} ·{" "}
                    {CONDITION_LABELS[tool.condition]} ·{" "}
                    {tool.isAvailable ? "Available" : "Currently on loan"}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setEditingToolId(tool._id);
                      setToolName(tool.name);
                      setToolCategory(tool.category as Category);
                      setToolCondition(tool.condition as Condition);
                      setToolDesc(tool.description);
                    }}
                    className="rounded-lg border border-stone-200 px-2.5 py-1 text-xs hover:bg-stone-50 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() =>
                      runAction(() => deleteTool({ toolId: tool._id }))
                    }
                    className="rounded-lg border border-red-200 px-2.5 py-1 text-xs text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "requests" && (
        <section className="mt-6 space-y-3">
          <h2 className="text-base font-semibold text-stone-900">My Requests</h2>
          {(myRequests ?? []).map((loan) => {
            const reminderRel = formatRelativeTime(loan.lastReminderSentAt);
            return (
              <div
                key={loan._id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4"
              >
                <div>
                  <p className="font-medium text-stone-900">
                    {loan.toolName}{" "}
                    <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-xs uppercase text-stone-700">
                      {loan.status}
                    </span>
                  </p>
                  <p className="text-xs text-stone-500">
                    Owner: {loan.ownerName} · {loan.startDate} to {loan.endDate}
                  </p>
                  {(reminderRel || loan.lastAutomationEvent) && (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-amber-700">
                      <Clock className="h-3.5 w-3.5" />
                      {reminderRel
                        ? `Reminder sent ${reminderRel}`
                        : loan.lastAutomationEvent}
                    </p>
                  )}
                </div>
                {loan.status === "approved" && (
                  <button
                    onClick={() =>
                      runAction(() => markReturned({ loanId: loan._id }))
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Mark Returned
                  </button>
                )}
              </div>
            );
          })}
        </section>
      )}

      {tab === "incoming" && (
        <section className="mt-6 space-y-3">
          <h2 className="text-base font-semibold text-stone-900">
            Incoming Requests
          </h2>
          {(incomingRequests ?? []).map((loan) => (
            <div
              key={loan._id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4"
            >
              <div>
                <p className="font-medium text-stone-900">
                  {loan.toolName} —{" "}
                  <span className="text-stone-600">{loan.borrowerName}</span>
                </p>
                <p className="text-xs text-stone-500">
                  {loan.startDate} to {loan.endDate} · Status:{" "}
                  <strong className="uppercase">{loan.status}</strong>
                </p>
                {loan.lastAutomationEvent && (
                  <p className="mt-1 text-xs text-amber-700">
                    Automation: {loan.lastAutomationEvent}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                {loan.status === "pending" && (
                  <>
                    <button
                      onClick={() =>
                        runAction(() => approveLoan({ loanId: loan._id }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" /> Approve
                    </button>
                    <button
                      onClick={() =>
                        runAction(() => declineLoan({ loanId: loan._id }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" /> Decline
                    </button>
                  </>
                )}
                {loan.status === "approved" && (
                  <button
                    onClick={() =>
                      runAction(() => markReturned({ loanId: loan._id }))
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-medium text-white cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Mark Returned
                  </button>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {tab === "admin" && me?.role === "admin" && (
        <section className="mt-6 space-y-6">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900 mb-3">
              <Shield className="h-4 w-4 text-amber-600" /> Manage Trusted Lenders
            </h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {(allUsers ?? []).map((u) => (
                <div
                  key={u._id}
                  className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-3"
                >
                  <div>
                    <p className="text-sm font-medium text-stone-900">{u.name}</p>
                    <p className="text-xs text-stone-500">{u.role}</p>
                  </div>
                  <button
                    onClick={() =>
                      runAction(() =>
                        setTrustedLender({
                          userId: u._id,
                          trustedLender: !u.trustedLender,
                        })
                      )
                    }
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                      u.trustedLender
                        ? "bg-amber-100 text-amber-900 border border-amber-300"
                        : "bg-stone-100 text-stone-700"
                    }`}
                  >
                    {u.trustedLender ? "Trusted Lender" : "Mark Trusted"}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-base font-semibold text-stone-900 mb-3">
              All Platform Loans
            </h2>
            <div className="space-y-2">
              {(allLoans ?? []).map((l) => (
                <div
                  key={l._id}
                  className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-3 text-sm"
                >
                  <span>
                    <strong>{l.toolName}</strong> ({l.ownerName} →{" "}
                    {l.borrowerName}) · {l.startDate} to {l.endDate}
                  </span>
                  <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs uppercase">
                    {l.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {borrowToolId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleBorrowSubmit}
            className="w-full max-w-md rounded-xl bg-white p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-semibold text-stone-900">
              Request to Borrow Tool
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-stone-600">
                Start Date
                <input
                  required
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="text-xs text-stone-600">
                End Date
                <input
                  required
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm"
                />
              </label>
            </div>
            <textarea
              placeholder="Optional pickup note"
              value={borrowNotes}
              onChange={(e) => setBorrowNotes(e.target.value)}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
              rows={2}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBorrowToolId(null)}
                className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-amber-600 px-4 py-1.5 text-sm font-medium text-white cursor-pointer"
              >
                Send Request
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

export default function DashboardPage() {
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-12 text-sm text-stone-700">
        Configure <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and{" "}
        <code>NEXT_PUBLIC_CONVEX_URL</code> in <code>.env.local</code> to use the
        authenticated dashboard.
      </main>
    );
  }
  return <DashboardContent />;
}
