import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
export const metadata: Metadata = { title: "Create an account" };
export default function SignUpPage(){return <section className="auth-layout"><div className="auth-aside"><span className="section-kicker">Your place in the world</span><h1>Good work<br/><em>travels.</em></h1><p>Keep your releases together, follow useful makers and help shape a thoughtful library of AI systems.</p><span className="auth-coordinate">SYNTHSYND WORLD / CREATE YOUR SPACE</span></div><div className="auth-main"><span className="section-kicker">CREATE YOUR SPACE</span><h2>Start with your email.</h2><AuthForm mode="sign-up"/></div></section>;}
