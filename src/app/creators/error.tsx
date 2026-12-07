"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";

export default function CreatorsError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="page-shell registry-empty" role="alert">
    <span className="section-kicker"><AlertTriangle size={13} /> CREATOR INDEX</span>
    <h2>The creator pages could not be displayed.</h2>
    <p>Try loading the marketplace creator data again.</p>
    <button className="button-light" type="button" onClick={reset}><RotateCcw size={14} /> Try again</button>
  </main>;
}
