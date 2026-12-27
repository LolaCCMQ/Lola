// agenda-lola · liga o Portal à Google Agenda (27/12/2026)
// sincronizar: portal -> agenda "Lola Planejamento" (eventos e datas). Não aceita dados de quem chama: lê do banco.
// listar: o que foi criado direto na agenda + QUANTIDADE de reservas por dia (nunca o nome do cliente).
// Segredos (Edge Functions > Secrets): GOOGLE_SA_EMAIL, GOOGLE_SA_KEY, AGENDA_PLANEJAMENTO_ID, AGENDA_RESERVAS_ID
// Publicar com "Verify JWT" desligado, como a agenda-hoje.
const env = (k: string) => Deno.env.get(k) ?? "";
const CORS = { "access-control-allow-origin": "https://equipelola.net", "access-control-allow-headers": "content-type", "content-type": "application/json" };
const API = "https://www.googleapis.com/calendar/v3/calendars/";
const TZ = "America/Sao_Paulo";

const b64 = (b: Uint8Array | string) => btoa(typeof b === "string" ? String.fromCharCode(...new TextEncoder().encode(b)) : String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
let tk = { v: "", ate: 0 };
async function token(): Promise<string> {
  const n = Math.floor(Date.now() / 1000);
  if (tk.ate > n + 60) return tk.v;
  const pem = env("GOOGLE_SA_KEY").replace(/\\n/g, "\n").replace(/-----[^-]+-----/g, "").replace(/\s/g, "");
  const key = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const corpo = b64(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + b64(JSON.stringify({ iss: env("GOOGLE_SA_EMAIL"), scope: "https://www.googleapis.com/auth/calendar.events", aud: "https://oauth2.googleapis.com/token", iat: n, exp: n + 3600 }));
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(corpo)));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=" + corpo + "." + b64(sig) });
  if (!r.ok) throw new Error("login google " + r.status);
  const j = await r.json(); tk = { v: j.access_token, ate: n + j.expires_in }; return tk.v;
}
async function g(cal: string, path = "", init: RequestInit = {}) {
  return await fetch(API + encodeURIComponent(cal) + "/events" + path, { ...init, headers: { authorization: "Bearer " + await token(), "content-type": "application/json" } });
}
async function todos(cal: string, de: string, ate: string) {
  const out: any[] = []; let p = "";
  do {
    const r = await g(cal, `?singleEvents=true&maxResults=250&timeMin=${de}T00:00:00-03:00&timeMax=${ate}T00:00:00-03:00${p ? "&pageToken=" + p : ""}`);
    if (!r.ok) throw new Error("ler agenda " + r.status);
    const j = await r.json(); out.push(...(j.items ?? [])); p = j.nextPageToken ?? "";
  } while (p);
  return out;
}
async function db(q: string) {
  const k = env("SUPABASE_SERVICE_ROLE_KEY");
  const r = await fetch(env("SUPABASE_URL") + "/rest/v1/" + q, { headers: { apikey: k, authorization: "Bearer " + k } });
  if (!r.ok) throw new Error("banco " + r.status);
  return await r.json();
}
export const dia = (n = 0, base?: string) => { const d = base ? new Date(base + "T12:00:00Z") : new Date(Date.now() - 3 * 36e5); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ST: Record<string, string> = { pre: "Pré-reserva", orcamento: "Orçamento enviado", aprovado: "Aprovado", realizado: "Realizado" };
const LOC: Record<string, string> = { ccmq: "Lola CCMQ", mac: "Lola MAC", central: "Lola Central", catering: "Catering" };
const PORTAL = "https://equipelola.net";

// id fixo por item do portal: rodar duas vezes nunca duplica. Google aceita só a-v e 0-9, e UUID sem traço cabe nisso.
export function montar(evs: any[], dts: any[]) {
  const m = new Map<string, any>();
  const poe = (id: string, summary: string, de: string, ate: string, description: string, location = "") =>
    m.set(id, { id, summary, description, location, start: { date: de }, end: { date: dia(1, ate) }, transparency: "transparent" });
  for (const e of evs) {
    if (!e.data || e.status === "cancelado") continue;
    const pax = e.pax_in != null || e.pax_out != null ? (e.pax_in ?? 0) + (e.pax_out ?? 0) : e.pax;
    poe("lolae" + e.id.replace(/-/g, ""), `${e.horario ? e.horario + " " : ""}${e.nome || "Evento"}${e.status === "aprovado" || e.status === "realizado" ? "" : " (a confirmar)"}`, e.data, e.data,
      [ST[e.status], pax ? pax + " pessoas" : "", `${PORTAL}/eventos/?ev=${e.id}`].filter(Boolean).join("\n"), LOC[e.local] ?? "");
  }
  for (const d of dts) {
    const id = d.id.replace(/-/g, "");
    poe("lolad" + id, `${d.tipo === "reuniao" ? (d.hora ? d.hora + " " : "") + "Reunião " : ""}${d.titulo}`, d.data, d.data_fim || d.data, [d.obs, `${PORTAL}/reunioes/?view=agenda`].filter(Boolean).join("\n"), d.unidade ?? "");
    (d.preparos ?? []).forEach((p: any, i: number) => {
      if (p.feito || !p.t) return;
      const q = dia(-(+p.dias || 0), d.data);
      poe("lolap" + id + i, `${p.t}: ${d.titulo}`, q, q, [p.resp ? "Responsável: " + p.resp : "", `${PORTAL}/reunioes/?view=agenda`].filter(Boolean).join("\n"));
    });
  }
  return m;
}
export const igual = (a: any, b: any) => a.summary === b.summary && (a.description ?? "") === b.description && (a.location ?? "") === b.location && a.start?.date === b.start.date && a.end?.date === b.end.date;
export const doPortal = (id: string) => /^lola[edp][0-9a-f]{32}\d*$/.test(id);

let ultima = 0;
async function sincronizar() {
  if (Date.now() - ultima < 15000) return { pulou: true };
  ultima = Date.now();
  const cal = env("AGENDA_PLANEJAMENTO_ID"), de = dia(-30), ate = dia(900);
  const [evs, dts, tem] = await Promise.all([
    db(`lola_eventos?select=id,nome,local,status,data,horario,pax,pax_in,pax_out&arquivado=eq.false&data=gte.${de}`),
    db(`lola_datas?select=id,titulo,tipo,data,data_fim,hora,unidade,obs,preparos&arquivado=eq.false&data=gte.${de}`),
    todos(cal, de, ate)]);
  const quer = montar(evs, dts), ha = new Map(tem.map((x: any) => [x.id, x]));
  const fila: (() => Promise<Response>)[] = [];
  for (const [id, x] of quer) {
    if (x.start.date < de) continue;
    const y: any = ha.get(id);
    if (y && igual(y, x)) continue;
    // PUT também revive um item apagado antes; se nunca existiu (404), cria
    fila.push(async () => { const r = await g(cal, "/" + id, { method: "PUT", body: JSON.stringify({ ...x, status: "confirmed" }) }); return r.status === 404 ? await g(cal, "", { method: "POST", body: JSON.stringify(x) }) : r; });
  }
  for (const id of ha.keys()) if (doPortal(id as string) && !quer.has(id as string)) fila.push(() => g(cal, "/" + id, { method: "DELETE" }));
  let falhas = 0;
  for (let i = 0; i < fila.length; i += 5) for (const r of await Promise.all(fila.slice(i, i + 5).map((f) => f()))) if (!r.ok && r.status !== 410) falhas++;
  return { mudancas: fila.length, falhas };
}
async function listar() {
  const de = dia(), plan = await todos(env("AGENDA_PLANEJAMENTO_ID"), de, dia(400));
  const eventos = plan.filter((x) => !doPortal(x.id)).map((x) => ({ titulo: x.summary ?? "(sem título)", data: (x.start.date ?? x.start.dateTime).slice(0, 10), ate: x.end?.date ? dia(-1, x.end.date) : null, hora: x.start.dateTime ? new Date(x.start.dateTime).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }) : "" }));
  const reservas: Record<string, number> = {};
  if (env("AGENDA_RESERVAS_ID")) for (const x of await todos(env("AGENDA_RESERVAS_ID"), de, dia(15))) { const d = (x.start.date ?? x.start.dateTime).slice(0, 10); reservas[d] = (reservas[d] ?? 0) + 1; }
  return { agenda: "Lola Planejamento", eventos, reservas, limite_reservas: 8 };
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const { acao } = await req.json().catch(() => ({ acao: "" }));
    if (!env("GOOGLE_SA_KEY")) return new Response(JSON.stringify({ erro: "agenda não configurada" }), { headers: CORS });
    const r = acao === "sincronizar" ? await sincronizar() : acao === "listar" ? await listar() : { erro: "ação desconhecida" };
    return new Response(JSON.stringify(r), { headers: CORS });
  } catch (e) { console.error(e); return new Response(JSON.stringify({ erro: "não consegui falar com a agenda" }), { headers: CORS }); }
});
