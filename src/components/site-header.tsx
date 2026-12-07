"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Menu, Search, X } from "lucide-react";
import { getMarketplaceBrowserClient } from "@/lib/supabase/browser";
import { SignOutButton } from "@/components/sign-out";

const links = [
  ["Marketplace", "/registry"],
  ["Creators", "/creators"],
  ["Rankings", "/leaderboard"],
  ["Collections", "/collections"],
  ["Developers", "/developers"],
] as const;

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const client = getMarketplaceBrowserClient();
    if (!client) return;
    void client.auth.getUser().then(({ data }) => setSignedIn(Boolean(data.user)));
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => setSignedIn(Boolean(session?.user)));
    return () => listener.subscription.unsubscribe();
  }, []);
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link href="/" className="brand" aria-label="Synthsynd World home" onClick={() => setOpen(false)}>
          <img src="/logo.png" alt="" width="36" height="36" />
          <span>SYNTHSYND<span className="brand-light"> WORLD</span></span>
        </Link>
        <nav className="desktop-nav" aria-label="Main navigation">
          {links.map(([label, href]) => <Link href={href} key={href}>{label}</Link>)}
        </nav>
        <div className="header-actions">
          <Link href="/registry" className="icon-link" aria-label="Search the marketplace"><Search size={18} /></Link>
          <Link href="/publish" className="publish-link">Publish <ArrowUpRight size={15} /></Link>
          {signedIn ? <><Link href="/dashboard" className="signin-link">Workspace</Link><SignOutButton /></> : <Link href="/sign-in" className="signin-link">Sign in</Link>}
          <button className="mobile-menu-button" onClick={() => setOpen(!open)} aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}>
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      {open && <nav className="mobile-nav" aria-label="Mobile navigation">
        <form action="/registry" className="mobile-search"><Search size={17} /><input name="q" placeholder="Search the world" /><button aria-label="Submit search"><ArrowUpRight size={17} /></button></form>
        {links.map(([label, href]) => <Link href={href} key={href} onClick={() => setOpen(false)}>{label}<ArrowUpRight size={16} /></Link>)}
        <div className="mobile-nav-bottom"><Link href="/publish" onClick={() => setOpen(false)}>Publish a resource</Link>{signedIn ? <Link href="/dashboard" onClick={() => setOpen(false)}>Open workspace</Link> : <Link href="/sign-in" onClick={() => setOpen(false)}>Sign in</Link>}</div>
      </nav>}
    </header>
  );
}
