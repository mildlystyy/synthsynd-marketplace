import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export function SiteFooter() {
  return <footer className="site-footer">
    <div className="footer-main">
      <div className="footer-brand"><Link href="/" className="brand"><img src="/logo.png" alt="" width="34" height="34" /><span>SYNTHSYND<span className="brand-light"> WORLD</span></span></Link><p>An open world for useful AI systems.<br />Discover, share and build together.</p></div>
      <div className="footer-links"><div><span>Explore</span><Link href="/registry">Marketplace</Link><Link href="/creators">Creators</Link><Link href="/leaderboard">Rankings</Link><Link href="/collections">Collections</Link></div><div><span>Build</span><Link href="/publish">Publish a resource</Link><Link href="/developers">Developer resources</Link><Link href="/api">API reference</Link></div><div><span>About</span><Link href="/about">About Synthsynd World</Link><Link href="/guidelines">Community guidelines</Link><Link href="/privacy">Privacy</Link></div></div>
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} Synthsynd World</span><span>Free to explore. Open to contribute.</span><Link href="/publish">Add to the world <ArrowUpRight size={14} /></Link></div>
  </footer>;
}
