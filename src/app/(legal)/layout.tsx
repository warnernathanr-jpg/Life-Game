import { Building2 } from "lucide-react";
import Link from "next/link";

// Privacy, terms and support: public pages (the App Store links to them), readable signed in or out.
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 px-4 pt-[calc(1.5rem+env(safe-area-inset-top,0px))] pb-[calc(3rem+env(safe-area-inset-bottom,0px))]">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="inline-flex min-h-11 items-center gap-2 font-bold text-ink">
          <Building2 className="size-5" aria-hidden /> LifeCity
        </Link>
        <main className="mt-4 space-y-4 leading-relaxed [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:pt-3 [&_h2]:text-lg [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
          {children}
        </main>
        <nav aria-label="Legal" className="mt-10 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-4 text-sm">
          <Link href="/privacy" className="link">Privacy</Link>
          <Link href="/terms" className="link">Terms</Link>
          <Link href="/support" className="link">Support</Link>
        </nav>
      </div>
    </div>
  );
}
