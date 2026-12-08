"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { SignedIn, SignedOut, SignInButton } from "@clerk/nextjs";
import { Wrench, ArrowRight, ShieldCheck } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { CATEGORY_LABELS } from "@/lib/constants";

function PublicToolsBoard() {
  const tools = useQuery(api.tools.listPublicAvailableTools);

  if (tools === undefined) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-20 animate-pulse rounded-xl border border-stone-200 bg-white p-4"
          />
        ))}
      </div>
    );
  }

  if (tools.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
        No tools are currently available. Sign in to list the first tool in your neighborhood!
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool) => (
        <div
          key={tool._id}
          className="flex items-center justify-between rounded-xl border border-stone-200 bg-white p-4 shadow-xs"
        >
          <span className="font-medium text-stone-900">{tool.name}</span>
          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-200">
            {CATEGORY_LABELS[tool.category] ?? tool.category}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function HomePage() {
  const hasClerk = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-600 text-white">
            <Wrench className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-stone-900">
              LendLoop
            </h1>
            <p className="text-sm text-stone-500">
              Borrow what you need. Lend what you don&apos;t.
            </p>
          </div>
        </div>

        <div>
          {hasClerk ? (
            <>
              <SignedOut>
                <SignInButton mode="modal" forceRedirectUrl="/dashboard">
                  <button className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-stone-800 transition cursor-pointer">
                    Sign in to lend or borrow
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </SignInButton>
              </SignedOut>
              <SignedIn>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-amber-700 transition"
                >
                  Open Neighborhood Board
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </SignedIn>
            </>
          ) : (
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2.5 text-sm font-medium text-white"
            >
              Sign in to lend or borrow
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      </header>

      <section className="mt-10">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-stone-900">
              Available Tools in the Neighborhood
            </h2>
            <p className="text-sm text-stone-500">
              Read-only public board — owner details are hidden until you sign in.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs text-stone-500">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Privacy-first listing
          </span>
        </div>

        {hasClerk ? (
          <PublicToolsBoard />
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Configure Clerk &amp; Convex environment variables (see <code>.env.example</code>) to load live tools.
          </div>
        )}
      </section>
    </main>
  );
}
