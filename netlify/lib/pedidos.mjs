/**
 * Pedidos do site (formulário "pedido") guardados no Netlify Blobs, e notificações para o iPhone.
 * Usado por netlify/functions/submission-created.mjs (cada pedido novo) e painel.mjs (a app /painel).
 */
import { getStore } from "@netlify/blobs";
import webpush from "web-push";

export const pedidos = () => getStore({ name: "pedidos", consistency: "strong" });
export const subscricoes = () => getStore({ name: "painel-subscricoes", consistency: "strong" });

export const ESTADOS = ["novo", "orcamento", "sinal", "producao", "pronto", "entregue", "cancelado"];

/** Converte o envio do formulário (payload do Netlify) num pedido. */
export function deEnvio(p) {
  const d = p.data || {};
  const foto = d.foto && typeof d.foto === "object" ? d.foto.url : d.foto || "";
  return {
    id: p.id,
    numero: p.number,
    criado: p.created_at,
    nome: d.nome || p.name || "",
    telefone: d.telefone || "",
    email: d.email || p.email || "",
    produto: d.produto || "",
    quantidade: d.quantidade || "",
    data: d.data || "",
    ideia: d.ideia || "",
    foto,
    entrega: d.entrega || "",
    codigoPostal: d.codigoPostal || "",
    estado: "novo",
    preco: "",
    sinalPago: false,
    fornecedor: "",
    referencia: "",
    notas: "",
  };
}

// Pedidos que chegaram antes de a app existir. Ficam na variável privada PEDIDOS_ANTERIORES do Netlify
// (nunca no código: o repositório é público e são dados de clientes).
function anteriores() {
  try { return JSON.parse(process.env.PEDIDOS_ANTERIORES || "[]"); } catch { return []; }
}

export async function importarAnteriores() {
  const s = pedidos();
  if (await s.get("_importados")) return;
  for (const p of anteriores()) {
    if (!(await s.get(p.id))) await s.setJSON(p.id, deEnvio(p));
  }
  await s.set("_importados", new Date().toISOString());
}

export async function listar() {
  const s = pedidos();
  const { blobs } = await s.list();
  const todos = await Promise.all(blobs.filter(b => !b.key.startsWith("_")).map(b => s.get(b.key, { type: "json" })));
  return todos.filter(Boolean).sort((a, b) => (b.criado || "").localeCompare(a.criado || ""));
}

/** Envia uma notificação a todos os iPhones/telemóveis com a app instalada. */
export async function notificar({ titulo, texto, url = "/painel/" }) {
  const pub = process.env.VAPID_PUBLIC, priv = process.env.VAPID_PRIVATE;
  if (!pub || !priv) return 0;
  webpush.setVapidDetails("mailto:geral.ninhododragao@outlook.com", pub, priv);
  const s = subscricoes();
  const { blobs } = await s.list();
  let enviados = 0;
  for (const b of blobs) {
    const sub = await s.get(b.key, { type: "json" });
    if (!sub) continue;
    try {
      await webpush.sendNotification(sub, JSON.stringify({ titulo, texto, url }));
      enviados++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) await s.delete(b.key); // telemóvel já não aceita
      else console.error("Notificação falhou:", e.statusCode, e.body);
    }
  }
  return enviados;
}

/* ── Lista de produtos (código ND- → fornecedor, referência, preço real) ──
 * Preenchida pela Laila no separador "Produtos" da app. Os que já sabemos (fotos reais da Stamina no site)
 * vêm pré-preenchidos; o que ela guardar substitui estes valores. */
export const infoProdutos = () => getStore({ name: "produtos-info", consistency: "strong" });

const CONHECIDOS = {
  "ND-NA-01": { fornecedor: "Pubeivil / Stamina", referencia: "1301 Noel (vermelha com punho branco)" },
  "ND-NA-02": { fornecedor: "Pubeivil / Stamina", referencia: "1852 Calgary", notas: "Por confirmar: é esta a caneca de Natal que usas?" },
  "ND-NA-08": { fornecedor: "Pubeivil / Stamina", referencia: "1511 Filey (porta-fotos)" },
  "ND-NA-10": { fornecedor: "Pubeivil / Stamina", referencia: "1304 Klaus (íman)" },
  "ND-NA-11": { fornecedor: "Pubeivil / Stamina", referencia: "1300 Santa (vermelho com faixa branca)" },
};
export const CAMPOS_PRODUTO = ["fornecedor", "referencia", "custo", "precoVenda", "notas"];

export async function listarInfoProdutos() {
  const s = infoProdutos();
  const { blobs } = await s.list();
  const guardados = Object.fromEntries(await Promise.all(blobs.map(async b => [b.key, await s.get(b.key, { type: "json" })])));
  const todos = { ...CONHECIDOS };
  for (const [k, v] of Object.entries(guardados)) if (v) todos[k] = v; // o que a Laila guardou manda
  return todos;
}
