"use client";
import { ErrorPanel } from "@/components/errors/error-panel";

// Public pages (intake form, proposal, report) and sign-in. No link into the hub: clients see this too.
export default function PublicError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="px-6">
      <ErrorPanel error={error} retry={retry} home={false} />
    </main>
  );
}
