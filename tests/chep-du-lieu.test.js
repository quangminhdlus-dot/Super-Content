import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { createVideo } from "../src/model.js";

// Bảng auth giả lập có cột tự sinh như Supabase thật (confirmed_at, email).
const setup = `create role authenticated;create role anon;create role service_role bypassrls;create schema auth;
create table auth.users(id uuid primary key, email text, encrypted_password text, email_confirmed_at timestamptz,
  confirmed_at timestamptz generated always as (email_confirmed_at) stored);
create table auth.identities(id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id), provider text,
  provider_id text, identity_data jsonb, email text generated always as (lower(identity_data->>'email')) stored, unique(provider_id, provider));
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema public,auth to authenticated,anon,service_role;grant execute on function auth.uid() to authenticated,anon;`;

const files = [
  "001_content_videos.sql",
  "002_youtube_research.sql",
  "003_personal_research.sql",
  "004_search_missions.sql",
  "005_super_content_schema.sql",
];
const id = "00000000-0000-0000-0000-0000000000aa";

async function fresh(n) {
  const db = new PGlite();
  await db.exec(setup);
  for (const f of files.slice(0, n))
    await db.exec(readFileSync("supabase/" + f, "utf8"));
  return db;
}
const json = async (db, sql) =>
  JSON.stringify(
    (
      await db.query(
        `select coalesce(jsonb_agg(to_jsonb(x)),'[]') j from (${sql}) x`,
      )
    ).rows[0].j,
  );

test("006 chép tài khoản (giữ mật khẩu đã mã hóa) và dữ liệu cốt lõi sang dự án mới, chạy lại không nhân đôi", async () => {
  // Dự án cũ: như dự án Cá Nhân, mới chạy 001 đến 003, bảng còn ở public.
  const old = await fresh(3);
  await old.query(
    "insert into auth.users(id,email,encrypted_password,email_confirmed_at) values($1,'a@vi.du','$2a$10$hash',now())",
    [id],
  );
  await old.query(
    "insert into auth.identities(user_id,provider,provider_id,identity_data) values($1,'email',$2,jsonb_build_object('email','A@vi.du'))",
    [id, id],
  );
  await old.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  await old.exec("set role authenticated");
  for (const t of ["Ý tưởng 1", "Ý tưởng 2"])
    await old.query("select * from public.save_content_video($1::jsonb,0)", [
      JSON.stringify(createVideo(t, id)),
    ]);
  await old.exec("reset role");
  await old.query(
    "insert into public.content_research_settings(user_id) values($1)",
    [id],
  );
  await old.query(
    "insert into public.content_research_channels(user_id,url,canonical_url,title) values($1,'https://youtube.com/@x','https://youtube.com/@x','X')",
    [id],
  );

  let sql;
  const fill = {
    USERS: "select * from auth.users",
    IDENTITIES: "select * from auth.identities",
    CONTENT_VIDEOS: "select * from public.content_videos",
    CHANNELS: "select * from public.content_research_channels",
    SETTINGS: "select * from public.content_research_settings",
  };
  // Thay chỗ giữ chỗ bằng dữ liệu thật, thoát dấu nháy đơn như lúc chạy thật.
  sql = readFileSync("supabase/006_chep_du_lieu_tu_ca_nhan.sql", "utf8");
  for (const [k, q] of Object.entries(fill)) {
    const j = (await json(old, q)).replaceAll("'", "''");
    sql = sql.replace(`__JSON_${k}__`, () => j);
  }

  const neu = await fresh(5);
  await neu.exec(sql);
  await neu.exec(sql);

  const u = (
    await neu.query(
      "select email, encrypted_password, confirmed_at is not null c from auth.users",
    )
  ).rows;
  assert.deepEqual(u, [
    { email: "a@vi.du", encrypted_password: "$2a$10$hash", c: true },
  ]);
  assert.equal(
    (await neu.query("select email from auth.identities")).rows[0].email,
    "a@vi.du",
  );
  const count = async (t) =>
    (await neu.query(`select count(*)::int n from super_content.${t}`)).rows[0]
      .n;
  assert.equal(await count("content_videos"), 2);
  assert.equal(await count("content_research_channels"), 1);
  assert.equal(await count("content_research_settings"), 1);

  // Ứng dụng đọc và sửa được ý tưởng đã chép, đúng chủ sở hữu.
  await neu.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  await neu.exec("set role authenticated");
  const titles = (
    await neu.query(
      "select title from super_content.content_videos order by title",
    )
  ).rows.map((r) => r.title);
  assert.deepEqual(titles, ["Ý tưởng 1", "Ý tưởng 2"]);
  await neu.exec("reset role");
});
