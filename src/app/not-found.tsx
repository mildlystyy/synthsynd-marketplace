import Link from "next/link";
import { ArrowLeft } from "lucide-react";
export default function NotFound(){return <section className="not-found"><span className="section-kicker">404 / OFF THE MAP</span><h1>This path hasn’t<br/>been charted.</h1><p>That address does not lead to a published page in this world.</p><Link href="/" className="text-action"><ArrowLeft size={15}/> Return to the world</Link></section>;}
