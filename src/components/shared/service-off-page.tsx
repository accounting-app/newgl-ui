import Link from "next/link";

/** Shown instead of a screen that only works with an outside service that isn't switched on yet. */
export function ServiceOffPage({ title, reason, backHref, backLabel }: { title: string; reason: string; backHref: string; backLabel: string }) {
  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-3xl font-semibold text-[var(--color-text-global)]">{title}</h1>
      <p role="status" className="mt-4 text-lg text-[var(--color-text-primary)]">{reason} Everything else in the app keeps working, and your books aren&apos;t affected.</p>
      <Link href={backHref} className="mt-6 inline-block text-lg text-[var(--color-link-action)] hover:underline">{backLabel}</Link>
    </div>
  );
}
