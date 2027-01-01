import type { Metadata } from "next";
import { COMPANY_NAME, CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy policy · LifeCity", description: "What LifeCity collects, why, and how to delete it." };

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p className="text-sm text-muted">Last updated January 1, 2027</p>
      <p>
        LifeCity is made by {COMPANY_NAME} (&ldquo;we&rdquo;). This page covers the LifeCity website and the LifeCity iPhone app. We
        don&apos;t show ads, we don&apos;t sell your data, and we don&apos;t track you across other apps or websites.
      </p>
      <h2>What we collect</h2>
      <ul>
        <li><strong>Your account:</strong> your email address, your password (stored only in scrambled form), your name if you give one, and your time zone.</li>
        <li><strong>What you add:</strong> your tasks, goals, notes, focus sessions and check-offs. You choose what to write, so these can include personal things such as health habits.</li>
        <li><strong>Your game:</strong> your city and its name, coins, achievements, friends, and players you block or report.</li>
        <li><strong>How the app is used:</strong> pages opened and actions such as adding a task or building something, with a random id kept in your browser or app, whether you&apos;re on a phone, and the website that sent you. We use this to find problems and improve LifeCity.</li>
        <li><strong>Reminders:</strong> if you turn on reminders in a web browser, the address your browser gives us for sending them. In the iPhone app, reminders are scheduled on your phone.</li>
        <li><strong>Technical logs:</strong> our hosting providers record things like IP addresses to keep the service running and secure.</li>
      </ul>
      <h2>How we use it</h2>
      <p>To run LifeCity, save your progress, send reminders you turned on, answer you, keep the service safe, and make it better. Nothing else.</p>
      <h2>What other players see</h2>
      <p>
        Your city, its name, its size and population, and your name if you set one. Friends see them, and so does everyone in LifeCity
        if your city is in Top cities. Other players never see your email, tasks, goals or focus sessions.
      </p>
      <h2>Who else handles it</h2>
      <ul>
        <li><strong>Supabase</strong> stores the database and handles sign-in.</li>
        <li><strong>Vercel</strong> hosts the website.</li>
        <li><strong>Your browser&apos;s notification service</strong> (for example Apple or Google) delivers web reminders.</li>
      </ul>
      <p>They work for us, must protect your data, and may not use it for their own purposes. We may also share information if the law requires it.</p>
      <h2>Keeping and deleting it</h2>
      <p>
        We keep your data while you have an account. To delete everything, go to <strong>Settings → Delete account</strong>. That removes
        your account, tasks, goals, city and history right away and can&apos;t be undone. Copies in our providers&apos; backups and logs
        disappear as those expire. You can also email us to delete your account, or to get a copy of your data or correct it.
      </p>
      <h2>Children</h2>
      <p>LifeCity isn&apos;t meant for children under 13, and we don&apos;t knowingly collect their data. If you think a child has an account, email us and we&apos;ll delete it.</p>
      <h2>Changes and contact</h2>
      <p>
        If this policy changes, we&apos;ll update this page and its date. Questions or requests:{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className="link">{CONTACT_EMAIL}</a>.
      </p>
    </>
  );
}
