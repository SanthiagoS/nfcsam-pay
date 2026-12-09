import { PixError, pixFromFragment } from "./pix.mjs";
import qrcode from "./vendor/qrcode.mjs";
import { merchantFromQuery, paymentLanguage } from "./merchant.mjs";

const byId = (id) => document.getElementById(id);
const message = byId("message");
const payment = byId("payment");
const canvas = byId("qr");
const copyStatus = byId("copy-status");
const manual = byId("manual");
const fullCode = byId("full-code");
const merchant = byId("merchant");
const merchantName = byId("merchant-name");
const merchantLogo = byId("merchant-logo");
const showLogoButton = byId("show-merchant-logo");
const branding = merchantFromQuery(location.search);
const language = paymentLanguage(branding, navigator.language);
const formatter = new Intl.NumberFormat(language, { style: "currency", currency: "BRL" });
const text = {
  "pt-BR": {
    title: "Pagamento PIX", recipient: "Recebedor informado", key: "Chave PIX", city: "Cidade", copy: "Copiar PIX",
    manual: "Código PIX completo", instructions: "Cole o código no app do banco ou escaneie o QR Code.",
    review: "Confira o recebedor no app do banco antes de confirmar.",
    reviewTitle: "ATENÇÃO — CONFIRA ANTES DE PAGAR",
    reviewIdentity: "O nome e o logotipo apresentados nesta página são informações fornecidas por quem criou a cobrança e não comprovam a identidade do beneficiário.",
    reviewBank: "Confira o nome do recebedor e o valor no aplicativo do seu banco antes de autorizar o PIX.",
    qr: "QR Code PIX para escanear com o app do banco", logo: "Logotipo da empresa",
    open: "Cliente INFORMA valor", fixed: "Cliente PAGA valor",
    copied: "Código PIX copiado.", fallback: "Selecione e copie o código completo abaixo.",
    // pt-BR
    showLogo: "Exibir logotipo da empresa",
  },
  en: {
    title: "PIX Payment", recipient: "PIX recipient", key: "PIX key", city: "City", copy: "Copy PIX",
    manual: "Full PIX code", instructions: "Paste the code into your banking app or scan the QR code.",
    review: "Verify the recipient in your banking app before confirming.",
    reviewTitle: "WARNING — VERIFY BEFORE PAYING",
    reviewIdentity: "The name and logo displayed on this page are provided by the person who created the payment request and do not verify the beneficiary’s identity.",
    reviewBank: "Check the recipient’s name and the amount in your banking app before authorizing the PIX payment.",
    qr: "PIX QR code to scan with your banking app", logo: "Company logo",
    open: "Enter the payment amount", fixed: "Payment amount",
    copied: "PIX code copied.", fallback: "Select and copy the full code below.",
    // en
    showLogo: "Show company logo",
  },
  zh: {
    title: "PIX 支付", recipient: "PIX 收款人", key: "PIX 密钥", city: "城市", copy: "复制 PIX",
    manual: "完整 PIX 代码", instructions: "请将代码粘贴到银行应用中，或扫描二维码。",
    review: "确认付款前，请在银行应用中核对收款人。",
    reviewTitle: "注意 — 付款前请核实",
    reviewIdentity: "本页面显示的名称和标志由付款请求创建者提供，不能作为收款人身份的证明。",
    reviewBank: "授权 PIX 付款前，请在银行应用中核对收款人姓名和付款金额。",
    qr: "使用银行应用扫描 PIX 二维码", logo: "公司标志",
    open: "请输入付款金额", fixed: "付款金额",
    copied: "已复制 PIX 代码。", fallback: "请选择并复制下方的完整代码。",
    // zh
    showLogo: "显示公司标志",
  },
};
let labels = text["pt-BR"];
const errors = {
  missing: ["Aguardando código PIX", "Abra o link da TAG para exibir os dados do PIX."],
  fragment: ["Link PIX inválido", "O link está incompleto ou fora do formato esperado. Leia a TAG novamente."],
  checksum: ["Código PIX inconsistente", "A verificação de integridade falhou. Solicite um novo link ao recebedor."],
  profile: ["Tipo de PIX indisponível", "Este protótipo aceita o BR Code PIX estático da NFC Sam."],
  format: ["Código PIX inválido", "Os campos do BR Code estão incompletos ou inválidos. Leia a TAG novamente."],
  display: ["Falha ao exibir o QR Code", "Recarregue a página para tentar novamente."],
};
let currentPayload = "";


function showMerchant() {
  merchantName.textContent = branding.name;
  merchantName.hidden = !branding.name;

  merchantLogo.hidden = true;
  merchantLogo.alt = branding.name ? "" : labels.logo;

  showLogoButton.hidden = !branding.logo;
  merchant.hidden = !branding.name && !branding.logo;
}

showLogoButton.addEventListener("click", () => {
  if (!branding.logo) return;

  showLogoButton.hidden = true;
  merchantLogo.src = branding.logo;
});

merchantLogo.addEventListener("load", () => {
  merchantLogo.hidden = false;
});

merchantLogo.addEventListener("error", () => {
  merchantLogo.hidden = true;
  showLogoButton.hidden = false;
});
  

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

function setTitle(locale) {
  document.documentElement.lang = locale;
  byId("page-title").textContent = text[locale].title;
  document.title = text[locale].title + " · NFC Sam";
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
    labels = text[language];
    setTitle(language);
    for (const element of payment.querySelectorAll("[data-text]")) {
      element.textContent = labels[element.dataset.text];
    }
    canvas.setAttribute("aria-label", labels.qr);
    byId("recipient").textContent = pix.recipient;
    byId("key").textContent = pix.key;
    byId("city").textContent = pix.city;
    byId("amount").textContent = pix.amountCents === null
      ? labels.open : labels.fixed + " · " + formatter.format(pix.amountCents / 100);
    if (branding.name || branding.logo) showMerchant();
    currentPayload = pix.payload;
    message.hidden = true;
    payment.hidden = false;
  } catch (error) {
    setTitle("pt-BR");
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
    copyStatus.textContent = labels.copied;
  } catch {
    if (payload !== currentPayload) return;
    fullCode.value = payload;
    manual.hidden = false;
    copyStatus.textContent = labels.fallback;
    fullCode.focus();
    fullCode.select();
  }
});

window.addEventListener("hashchange", render);
render();
