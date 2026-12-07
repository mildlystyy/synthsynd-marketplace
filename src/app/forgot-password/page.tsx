import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
export const metadata: Metadata = { title: "Recover your account" };
export default function RecoverPage(){return <section className="auth-layout"><div className="auth-aside"><span className="section-kicker">Account recovery</span><h1>Back to<br/><em>building.</em></h1><p>Enter the address you use for Synthsynd World. If it belongs to an account, we’ll send a secure recovery link.</p><span className="auth-coordinate">SYNTHSYND WORLD / ACCOUNT RECOVERY</span></div><div className="auth-main"><span className="section-kicker">RECOVER ACCESS</span><h2>Reset your password.</h2><AuthForm mode="recover"/></div></section>;}
