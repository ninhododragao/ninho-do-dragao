/**
 * Corre sozinha sempre que alguém envia o formulário de pedido do site.
 * Guarda o pedido para a app /painel e manda uma notificação para o iPhone da Laila.
 */
import { pedidos, deEnvio, notificar } from "../lib/pedidos.mjs";

export default async (req) => {
  const { payload } = await req.json();
  if (!payload || payload.form_name !== "pedido") return new Response("ignorado");
  const pedido = deEnvio(payload);
  await pedidos().setJSON(pedido.id, pedido);
  await notificar({
    titulo: `Novo pedido: ${pedido.nome || "cliente"}`,
    texto: `${pedido.produto || "A ideia do cliente"}${pedido.data ? ` · para ${pedido.data.split("-").reverse().join("/")}` : ""}`,
    url: `/painel/#${pedido.id}`,
  });
  return new Response("ok");
};
