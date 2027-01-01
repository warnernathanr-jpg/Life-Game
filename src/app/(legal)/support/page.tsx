import type { Metadata } from "next";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = { title: "Support · LifeCity", description: "Get help with LifeCity." };

export default function SupportPage() {
  return (
    <>
      <h1>Support</h1>
      <p>
        Something broken, or a question? Email <a href={`mailto:${CONTACT_EMAIL}`} className="link">{CONTACT_EMAIL}</a>. Tell us which
        phone or browser you use and what you were doing.
      </p>
      <h2>I forgot my password</h2>
      <p>Email us from the address you signed up with and we&apos;ll help you back in.</p>
      <h2>My building has a red &ldquo;!&rdquo;</h2>
      <p>It needs to touch a road that joins the rest of your town. Lay a road beside it, or move it next to one.</p>
      <h2>Changing or stopping reminders</h2>
      <p>Open Settings → Reminders to pick another time or turn them off.</p>
      <h2>Another player is being offensive</h2>
      <p>On the Friends page, tap the flag beside their city to report or block them.</p>
      <h2>Deleting my account</h2>
      <p>Open Settings, scroll to Delete account, type DELETE and confirm. Everything is removed right away.</p>
    </>
  );
}
