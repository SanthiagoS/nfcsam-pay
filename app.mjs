import { PixError, pixFromFragment } from "./pix.mjs";
import qrcode from "./vendor/qrcode.mjs";

const byId = (id) => document.getElementById(id);
const message = byId("message");
const payment = byId("payment");
const canvas = byId("qr");
const copyStatus = byId("copy-status");
const manual = byId("manual");
const fullCode = byId("full-code");
const formatter = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const errors = {
  missing: ["Aguardando código PIX", "Abra o link da TAG para exibir os dados do PIX."],
  fragment: ["Link PIX inválido", "O link está incompleto ou fora do formato esperado. Leia a TAG novamente."],
  checksum: ["Código PIX inconsistente", "A verificação de integridade falhou. Solicite um novo link ao recebedor."],
  profile: ["Tipo de PIX indisponível", "Este protótipo aceita o BR Code PIX estático da NFC Sam."],
  format: ["Código PIX inválido", "Os campos do BR Code estão incompletos ou inválidos. Leia a TAG novamente."],
  display: ["Falha ao exibir o QR Code", "Recarregue a página para tentar novamente."],
};
let currentPayload = "";

function drawQr(payload) {
  const qr = qrcode(0, "M");
  qr.addData(payload, "Byte");
  qr.make();

  const modules = qr.getModuleCount();
  const quietZone = 4;
  const scale = 8;
  canvas.width = canvas.height = (modules + quietZone * 2) * scale;
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#000";
  for (let row = 0; row < modules; row += 1) {
    for (let column = 0; column < modules; column += 1) {
      if (qr.isDark(row, column)) {
        context.fillRect((column + quietZone) * scale, (row + quietZone) * scale, scale, scale);
      }
    }
  }
}

function render() {
  currentPayload = "";
  payment.hidden = true;
  manual.hidden = true;
  fullCode.value = "";
  copyStatus.textContent = "";

  try {
    const pix = pixFromFragment(location.hash);
    drawQr(pix.payload);
    byId("recipient").textContent = pix.recipient;
    byId("key").textContent = pix.key;
    byId("city").textContent = pix.city;
    byId("txid").textContent = pix.txid ?? "Sem TXID";
    byId("amount").textContent = pix.amountCents === null
      ? "Valor aberto" : "Valor fixo · " + formatter.format(pix.amountCents / 100);
    currentPayload = pix.payload;
    message.hidden = true;
    payment.hidden = false;
  } catch (error) {
    const code = error instanceof PixError ? error.code : "display";
    const [title, detail] = errors[code];
    byId("message-title").textContent = title;
    byId("message-detail").textContent = detail;
    message.classList.toggle("error", code !== "missing");
    message.hidden = false;
  }
}

byId("copy").addEventListener("click", async () => {
  const payload = currentPayload;
  if (payload === "") return;
  try {
    await navigator.clipboard.writeText(payload);
    if (payload !== currentPayload) return;
    manual.hidden = true;
    fullCode.value = "";
    copyStatus.textContent = "Código PIX copiado.";
  } catch {
    if (payload !== currentPayload) return;
    fullCode.value = payload;
    manual.hidden = false;
    copyStatus.textContent = "Selecione e copie o código completo abaixo.";
    fullCode.focus();
    fullCode.select();
  }
});

window.addEventListener("hashchange", render);
render();
