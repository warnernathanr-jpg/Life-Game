import type { Metadata } from "next";
import Link from "next/link";
import { COMPANY_NAME, CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = { title: "Terms of use · LifeCity", description: "The rules for using LifeCity." };

export default function TermsPage() {
  return (
    <>
      <h1>Terms of use</h1>
      <p className="text-sm text-muted">Last updated January 1, 2027</p>
      <p>LifeCity is made by {COMPANY_NAME}. By creating an account you agree to these terms.</p>
      <h2>Your account</h2>
      <p>You must be at least 13. Keep your password to yourself; you&apos;re responsible for what happens in your account. You can delete it any time in Settings.</p>
      <h2>Be decent to other players</h2>
      <p>
        Other players can see your name and your city&apos;s name. There is no tolerance for hateful, sexual, threatening or harassing
        names, or for abusing other players. You can report or block anyone on the Friends page. We look at reports within 24 hours, and we can
        remove names and close accounts that break this rule.
      </p>
      <h2>Coins</h2>
      <p>Coins, buildings and achievements are part of the game. They have no cash value and can&apos;t be exchanged for money.</p>
      <h2>What we promise, and what we don&apos;t</h2>
      <p>
        We work to keep LifeCity running and your city safe, but it comes as it is, without guarantees. LifeCity isn&apos;t medical or
        professional advice, and its reminders shouldn&apos;t be relied on for anything critical, such as taking medication. As far as the
        law allows, we aren&apos;t liable for losses from using it.
      </p>
      <h2>Changes and contact</h2>
      <p>
        If these terms change, we&apos;ll update this page and its date. How we handle your data is in the{" "}
        <Link href="/privacy" className="link">privacy policy</Link>. Questions:{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className="link">{CONTACT_EMAIL}</a>.
      </p>
    </>
  );
}
