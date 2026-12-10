import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const form = await readFile(new URL("../src/components/user-workspace.tsx", import.meta.url), "utf8");
const migration = await readFile(new URL("../supabase/migrations/202612070001_initial_marketplace.sql", import.meta.url), "utf8");
const submitStart = form.indexOf("async function submit(event:FormEvent<HTMLFormElement>)");
const submitEnd = form.indexOf("return <form className=", submitStart);
const submit = form.slice(submitStart, submitEnd);

test("profile form captures its HTML form before asynchronous work", () => {
  const formDataPosition = submit.indexOf("new FormData(event.currentTarget)");
  const firstAwaitPosition = submit.indexOf("await ");
  assert.ok(formDataPosition >= 0);
  assert.ok(firstAwaitPosition > formDataPosition);
});

test("profile save always resets loading and reports success or errors", () => {
  assert.ok(submit.includes("try{"));
  assert.ok(submit.includes("finally{"));
  assert.ok(submit.includes("setBusy(false)"));
  assert.ok(submit.includes("Profile saved successfully."));
  assert.ok(submit.includes("That public handle is already in use."));
  assert.ok(submit.includes("Profile could not be saved."));
});

test("profile save bounds authentication and database request duration", () => {
  assert.ok(submit.includes("withTimeout(client.auth.getUser(),10000"));
  assert.ok(submit.includes("setTimeout(()=>controller.abort(),15000)"));
  assert.ok(submit.includes("abortSignal(controller.signal)"));
  assert.ok(submit.includes("Saving your profile timed out."));
});

test("profile update is owner-scoped, confirms a changed row, and preserves other columns", () => {
  assert.ok(submit.includes(".eq(\"id\",user.id).select(\"id\").abortSignal(controller.signal).maybeSingle()"));
  assert.ok(submit.includes("handle:"));
  assert.ok(submit.includes("display_name:"));
  assert.ok(submit.includes("bio:"));
  assert.ok(submit.includes("website_url:"));
  assert.ok(submit.includes("github_url:"));
  assert.ok(!submit.includes("avatar_path:"));
  assert.ok(!submit.includes("email:"));
  assert.ok(migration.includes("create policy \"profile owner update\" on public.marketplace_profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid())"));
  assert.ok(migration.includes("grant select, insert, update on public.marketplace_profiles to authenticated"));
});
