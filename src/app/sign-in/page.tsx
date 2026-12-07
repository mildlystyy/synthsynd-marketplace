import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
export const metadata: Metadata = { title: "Sign in" };
export default function SignInPage(){return <AuthPage mode="sign-in"/>;}
function AuthPage({mode}:{mode:"sign-in"|"sign-up"|"recover"}){return <section className="auth-layout"><div className="auth-aside"><span className="section-kicker">Your place in the world</span><h1>Good work<br/><em>travels.</em></h1><p>Keep your releases together, follow useful makers and help shape a thoughtful library of AI systems.</p><span className="auth-coordinate">SYNTHSYND WORLD / MEMBER ACCESS</span></div><div className="auth-main"><span className="section-kicker">{mode === "sign-in" ? "MEMBER ACCESS" : "CREATE YOUR SPACE"}</span><h2>{mode === "sign-in" ? "Welcome back." : "Create your account."}</h2><AuthForm mode={mode}/></div></section>;}
