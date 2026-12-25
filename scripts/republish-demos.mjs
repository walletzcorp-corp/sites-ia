// Republica os sites de demonstração existentes (mesma rota /publish da plataforma).
const API = process.env.API_URL ?? 'http://localhost:3020/v1';
const call = async (p, o = {}) => { const r = await fetch(API + p, { method: o.body !== undefined || o.post ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: o.body ? JSON.stringify(o.body) : undefined }); const j = await r.json(); if (!r.ok) throw new Error(p + ' ' + r.status + JSON.stringify(j)); return j; };
let token = ''; token = (await call('/auth/login', { body: { email: process.env.DEMO_EMAIL ?? 'admin@walletz.test', password: process.env.DEMO_PASSWORD ?? 'Walletz#Dev2026!' } })).token;
const sites = await call('/sites'); 
for (const s of sites.filter((x) => /demonstra/i.test(x.name))) { const r = await call(`/sites/${s.id}/publish`, { post: true }); console.log(s.name, r.status, r.url, r.verifiedStatus); }
