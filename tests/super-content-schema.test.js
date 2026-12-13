import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { createVideo } from "../src/model.js";

const setup = `create role authenticated;create role anon;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema public,auth to authenticated,anon,service_role;grant execute on function auth.uid() to authenticated,anon;
create table public.other_app(id int primary key, name text);insert into public.other_app values(1,'Ứng dụng khác');
create function public.other_app_fn() returns int language sql as $$select 1$$;`;

test("005 moves Super Content into its own super_content schema, keeps data and access rules, leaves other apps untouched", async () => {
  const db = new PGlite();
  await db.exec(setup);
  for (const file of [
    "001_content_videos.sql",
    "002_youtube_research.sql",
    "003_personal_research.sql",
    "004_search_missions.sql",
  ])
    await db.exec(readFileSync("supabase/" + file, "utf8"));
  const a = "00000000-0000-0000-0000-000000000001",
    b = "00000000-0000-0000-0000-000000000002";
  await db.query("insert into auth.users values($1),($2)", [a, b]);
  const as = async (role, id = a) => {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec("set role " + role);
  };
  await as("authenticated");
  await db.query("select * from public.save_content_video($1::jsonb,0)", [
    JSON.stringify(createVideo("Trước khi chuyển", a)),
  ]);
  await db.exec("reset role");

  const migration = readFileSync(
    "supabase/005_super_content_schema.sql",
    "utf8",
  );
  await db.exec(migration);
  await db.exec(migration);

  const leftover = await db.query(
    `select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like 'content\\_%' and c.relkind='r'
     union all select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname ~ 'content'
     union all select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='super_content' and p.prosrc ~ 'public\\.content_'`,
  );
  assert.deepEqual(leftover.rows, []);
  assert.equal(
    (await db.query("select name from public.other_app")).rows[0].name,
    "Ứng dụng khác",
  );
  assert.equal((await db.query("select public.other_app_fn() v")).rows[0].v, 1);

  await as("authenticated");
  assert.deepEqual(
    (await db.query("select title from super_content.content_videos")).rows.map(
      (r) => r.title,
    ),
    ["Trước khi chuyển"],
  );
  const saved = (
    await db.query(
      "select * from super_content.save_content_video($1::jsonb,0)",
      [JSON.stringify(createVideo("Sau khi chuyển", a))],
    )
  ).rows[0];
  assert.equal(saved.revision, 1);
  await as("service_role");
  assert.equal(
    (await db.query("select super_content.content_search_capabilities() v"))
      .rows[0].v,
    4,
  );
  await as("authenticated", b);
  assert.equal(
    (await db.query("select count(*)::int n from super_content.content_videos"))
      .rows[0].n,
    0,
  );
  await as("anon");
  await assert.rejects(
    db.query("select * from super_content.save_content_video($1::jsonb,0)", [
      JSON.stringify(createVideo("x", a)),
    ]),
    /permission denied/,
  );
  await as("authenticated");
  await assert.rejects(
    db.query(
      "select super_content.begin_content_research_scan($1::uuid,'{}'::jsonb)",
      [a],
    ),
    /permission denied/,
  );
  await db.exec("reset role");
});
