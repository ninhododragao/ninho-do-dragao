/**
 * API da app /painel (pedidos do site). Protegida pela palavra-passe PAINEL_SENHA (variável do Netlify).
 *   GET    /api/painel                     → { pedidos, vapid }
 *   PATCH  /api/painel   { id, ...campos }  → guarda estado, preço, notas, fornecedor…
 *   PATCH  /api/painel?acao=produto { codigo, fornecedor, referencia, custo, precoVenda, notas } → lista de produtos
 *   POST   /api/painel?acao=subscrever { subscription }  → ativa notificações neste telemóvel
 *   POST   /api/painel?acao=testar          → envia uma notificação de teste
 */
import { CAMPOS_PRODUTO, ESTADOS, importarAnteriores, infoProdutos, listar, listarInfoProdutos, notificar, pedidos, subscricoes } from "../lib/pedidos.mjs";
import { createHash } from "node:crypto";

const json = (d, status = 200) => Response.json(d, { status, headers: { "Cache-Control": "no-store" } });
const EDITAVEIS = ["estado", "preco", "sinalPago", "fornecedor", "referencia", "notas"];

export default async (req) => {
  const senha = process.env.PAINEL_SENHA;
  if (!senha || req.headers.get("x-senha") !== senha) return json({ erro: "Palavra-passe errada" }, 401);

  const url = new URL(req.url);
  if (req.method === "GET") {
    await importarAnteriores();
    const [lista, produtosInfo] = await Promise.all([listar(), listarInfoProdutos()]);
    return json({ pedidos: lista, produtosInfo, vapid: process.env.VAPID_PUBLIC || "" });
  }

  if (req.method === "PATCH" && url.searchParams.get("acao") === "produto") {
    const corpo = await req.json();
    if (!/^ND-[A-Z0-9-]+$/.test(corpo.codigo || "")) return json({ erro: "Código inválido" }, 400);
    const info = {};
    for (const k of CAMPOS_PRODUTO) info[k] = String(corpo[k] ?? "").slice(0, 500);
    info.atualizado = new Date().toISOString();
    await infoProdutos().setJSON(corpo.codigo, info);
    return json({ codigo: corpo.codigo, info });
  }

  if (req.method === "PATCH") {
    const corpo = await req.json();
    const s = pedidos();
    const atual = corpo.id && (await s.get(corpo.id, { type: "json" }));
    if (!atual) return json({ erro: "Pedido não encontrado" }, 404);
    for (const k of EDITAVEIS) if (k in corpo) atual[k] = corpo[k];
    if (!ESTADOS.includes(atual.estado)) atual.estado = "novo";
    atual.atualizado = new Date().toISOString();
    await s.setJSON(atual.id, atual);
    return json({ pedido: atual });
  }

  if (req.method === "POST" && url.searchParams.get("acao") === "subscrever") {
    const { subscription } = await req.json();
    if (!subscription?.endpoint) return json({ erro: "Sem subscrição" }, 400);
    const chave = createHash("sha256").update(subscription.endpoint).digest("hex").slice(0, 32);
    await subscricoes().setJSON(chave, subscription);
    return json({ ok: true });
  }

  if (req.method === "POST" && url.searchParams.get("acao") === "testar") {
    const n = await notificar({ titulo: "Ninho do Dragão", texto: "As notificações estão a funcionar 🐉" });
    return json({ enviados: n });
  }

  return json({ erro: "Pedido inválido" }, 400);
};

export const config = { path: "/api/painel" };
