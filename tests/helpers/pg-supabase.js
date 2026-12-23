// A small stand-in for the Supabase client that runs the same calls against a real
// Postgres (PGlite) loaded with this repository's SQL files. The weekly rehearsal uses it so
// the true database functions (batch limits, jsonb rules, leases) take part in the test.
// Only what server/repository.js and server/personal-repository.js use is supported.
const MAX_ROWS = 1000; // Supabase returns at most 1,000 rows per request by default.
const column = (name) =>
  /^\w+->>\w+$/.test(name)
    ? name.replace(/^(\w+)->>(\w+)$/, `"$1"->>'$2'`)
    : `"${name}"`;
// "latency" mimics the real path (Render's small server, network, PostgREST): a fixed time
// per request plus a time per row returned. Zero by default.
// "maxBodyBytes" mimics the request size the real Supabase accepts: on 23/12/2026 it took a
// 4.5 MB call to commit_content_research_step 14.6 seconds and answered 500, while calls up
// to 0.4 MB passed. The stand-in refuses anything over 1 MB, to keep a safety margin.
export const REAL_BODY_LIMIT = 1_000_000;
export function pgSupabase(
  db,
  schema = "super_content",
  latency = { requestMs: 0, rowMs: 0 },
  { maxBodyBytes = REAL_BODY_LIMIT } = {},
) {
  const signatures = new Map();
  const stats = { requests: 0, rows: 0, rpc: {}, maxBody: 0 };
  const wait = (rows) => {
    const ms = latency.requestMs + rows * latency.rowMs;
    return ms > 0 ? new Promise((done) => setTimeout(done, ms)) : null;
  };
  class Query {
    constructor(table) {
      this.table = table;
      this.columns = "*";
      this.filters = [];
      this.values = [];
      this.orders = [];
      this.count = null;
      this.offset = 0;
      this.mode = "many";
    }
    select(columns = "*") {
      this.columns = columns;
      this.selected = true;
      return this;
    }
    filter(name, operator, value) {
      this.values.push(value);
      this.filters.push(`${column(name)} ${operator} $${this.values.length}`);
      return this;
    }
    eq(name, value) {
      return this.filter(name, "=", value);
    }
    neq(name, value) {
      return this.filter(name, "<>", value);
    }
    gte(name, value) {
      return this.filter(name, ">=", value);
    }
    in(name, list) {
      this.values.push(list);
      this.filters.push(`${column(name)} = any($${this.values.length})`);
      return this;
    }
    is(name, value) {
      if (value !== null)
        throw new Error("pg-supabase: is() supports null only");
      this.filters.push(`${column(name)} is null`);
      return this;
    }
    // Writes used by server/video-brief.js (update one row, insert one row).
    update(values) {
      this.write = { kind: "update", values };
      return this;
    }
    insert(row) {
      this.write = { kind: "insert", values: row };
      return this;
    }
    order(name, { ascending = true } = {}) {
      this.orders.push(`${column(name)} ${ascending ? "asc" : "desc"}`);
      return this;
    }
    limit(n) {
      this.count = n;
      return this;
    }
    range(from, to) {
      this.offset = from;
      this.count = to - from + 1;
      return this;
    }
    maybeSingle() {
      this.mode = "maybe";
      return this;
    }
    single() {
      this.mode = "single";
      return this;
    }
    async runWrite() {
      const { kind, values } = this.write;
      const keys = Object.keys(values),
        params = [...this.values];
      const value = (v) => {
        params.push(
          v !== null && typeof v === "object" ? JSON.stringify(v) : v,
        );
        return `$${params.length}`;
      };
      const where = this.filters.length
        ? ` where ${this.filters.join(" and ")}`
        : "";
      const sql =
        kind === "update"
          ? `update "${schema}"."${this.table}" t set ${keys.map((k) => `"${k}" = ${value(values[k])}`).join(",")}${where} returning to_jsonb(t) as r`
          : `insert into "${schema}"."${this.table}" as t (${keys.map((k) => `"${k}"`).join(",")}) values (${keys.map((k) => value(values[k])).join(",")}) returning to_jsonb(t) as r`;
      try {
        stats.requests++;
        const rows = (await db.query(sql, params)).rows.map((x) => x.r);
        if (this.mode === "many")
          return {
            data: this.columns === "*" && !this.selected ? null : rows,
            error: null,
          };
        return { data: rows[0] ?? null, error: null };
      } catch (error) {
        return { data: null, error: { message: String(error.message) } };
      }
    }
    async run() {
      if (this.write) return this.runWrite();
      const sql = `select to_jsonb(t) as r from (select ${this.columns} from "${schema}"."${this.table}"${
        this.filters.length ? ` where ${this.filters.join(" and ")}` : ""
      }${this.orders.length ? ` order by ${this.orders.join(",")}` : ""} limit ${Math.min(
        this.count ?? MAX_ROWS,
        MAX_ROWS,
      )} offset ${this.offset}) t`;
      try {
        stats.requests++;
        const rows = (await db.query(sql, this.values)).rows.map((x) => x.r);
        stats.rows += rows.length;
        await wait(rows.length);
        if (this.mode === "many") return { data: rows, error: null };
        if (this.mode === "single" && rows.length !== 1)
          return { data: null, error: { message: "Row not found" } };
        return { data: rows[0] ?? null, error: null };
      } catch (error) {
        return { data: null, error: { message: String(error.message) } };
      }
    }
    then(resolve, reject) {
      return this.run().then(resolve, reject);
    }
  }
  async function signature(name) {
    if (!signatures.has(name)) {
      const { rows } = await db.query(
        `select p.proargnames as names, p.proretset as is_set, p.prorettype::regtype::text as returns,
          (select array_agg(format_type(t, null) order by o) from unnest(p.proargtypes) with ordinality x(t, o)) as types
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = $1 and p.proname = $2`,
        [schema, name],
      );
      signatures.set(name, rows[0] || null);
    }
    return signatures.get(name);
  }
  return {
    stats,
    latency,
    from: (table) => new Query(table),
    async rpc(name, args = {}) {
      try {
        const s = await signature(name);
        if (!s)
          return { data: null, error: { message: `No function ${name}` } };
        const names = s.names || [],
          types = s.types || [],
          parts = [],
          values = [];
        for (const [key, value] of Object.entries(args)) {
          const type = types[names.indexOf(key)];
          if (!type)
            return { data: null, error: { message: `No argument ${key}` } };
          // The real client sends JSON; Postgres then parses it (and rejects what jsonb rejects).
          values.push(
            /^jsonb?$/.test(type) && value !== null
              ? JSON.stringify(value)
              : value,
          );
          parts.push(`"${key}" => $${values.length}::${type}`);
        }
        const call = `"${schema}"."${name}"(${parts.join(",")})`;
        const body = Buffer.byteLength(JSON.stringify(args));
        stats.maxBody = Math.max(stats.maxBody, body);
        stats.requests++;
        if (body > maxBodyBytes)
          return {
            data: null,
            error: {
              message: `Request body ${body} bytes is over the ${maxBodyBytes} bytes the real Supabase takes`,
            },
          };
        stats.rpc[name] = (stats.rpc[name] || 0) + 1;
        await wait(0);
        if (s.returns === "void") {
          await db.query(`select ${call}`, values);
          return { data: null, error: null };
        }
        const rows = (
          await db.query(`select to_jsonb(f) as r from ${call} f`, values)
        ).rows.map((x) => x.r);
        return { data: s.is_set ? rows : (rows[0] ?? null), error: null };
      } catch (error) {
        return { data: null, error: { message: String(error.message) } };
      }
    },
  };
}
