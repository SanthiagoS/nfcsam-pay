import { parsePix } from "./pix.mjs";
import qrcode from "./vendor/qrcode.mjs";

// These two credentials are public client configuration, never server secrets.
const endpoint = "https://unaftrfhpwtynvmqktqy.supabase.co/functions/v1/nfcsam-pay-intent";
const publishableKey = "sb_publishable_nbF0YHShrQ-IqNAJWlciDQ_HLxCWzN0";
const siteKey = "0x4AAAAAAG6wngj9hPj9INgJ";
const maxAmount = 999999999;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const nilUuid = "00000000-0000-0000-0000-000000000000";
const byId = id => document.getElementById(id);

const translations = {
  "pt-BR": {
    title: "Pagamento PIX", prepare: "Valor do PIX", enter: "Informe o valor (R$)",
    generate: "Gerar PIX", retry: "Tentar novamente", recipient: "Recebedor informado",
    key: "Chave PIX", city: "Cidade", copy: "Copiar PIX", manual: "Código PIX completo",
    instructions: "Cole o código no app do banco ou escaneie o QR Code.",
    reviewTitle: "ATENÇÃO — CONFIRA ANTES DE PAGAR",
    reviewBank: "Confira o recebedor e o valor no aplicativo do banco antes de autorizar o PIX.",
    reviewManual: "O NFC Sam não realiza pagamentos nem verifica sua liquidação bancária. O recebedor controla os recebimentos manualmente.",
    loading: "Consultando TAG PIX…", checking: "Aguarde a verificação de segurança.",
    invalidLink: "Link PIX inválido", readAgain: "Leia a TAG novamente.",
    unavailable: "TAG PIX indisponível", unavailableDetail: "Solicite outro meio de pagamento ao recebedor.",
    offline: "Consulta indisponível", tryAgain: "Verifique a conexão e tente novamente.",
    challenge: "Conclua a verificação de segurança e tente novamente.",
    limit: "Limite temporário atingido. Tente mais tarde ou solicite outro meio ao recebedor.",
    invalidAmount: "Informe um valor dentro dos limites indicados.",
    between: (min, max) => "De " + min + " até " + max,
    generating: "Preparando o código PIX…",
    retryIntent: "Não foi possível obter o código. Tente novamente com o mesmo valor.",
    invalidResponse: "Não foi possível validar o código PIX. Não efetue o pagamento por este link.",
    expired: "Intenção expirada", expiredDetail: "Solicite um novo código ao recebedor. Se já pagou, confira no banco.",
    copied: "Código PIX copiado.", fallback: "Selecione e copie o código completo abaixo.",
    qr: "QR Code PIX para escanear com o app do banco"
  },
  en: {
    title: "PIX Payment", prepare: "Payment amount", enter: "Enter the amount (BRL)",
    generate: "Generate PIX", retry: "Try again", recipient: "PIX recipient",
    key: "PIX key", city: "City", copy: "Copy PIX", manual: "Full PIX code",
    instructions: "Paste the code into your banking app or scan the QR code.",
    reviewTitle: "WARNING — VERIFY BEFORE PAYING",
    reviewBank: "Check the recipient and amount in your banking app before authorizing the PIX payment.",
    reviewManual: "NFC Sam does not execute payments or verify bank settlement. The recipient tracks payments manually.",
    loading: "Checking PIX tag…", checking: "Please wait for the security check.",
    invalidLink: "Invalid PIX link", readAgain: "Read the tag again.",
    unavailable: "PIX tag unavailable", unavailableDetail: "Ask the recipient for another payment method.",
    offline: "Lookup unavailable", tryAgain: "Check your connection and try again.",
    challenge: "Complete the security check and try again.",
    limit: "Temporary limit reached. Try later or ask the recipient for another payment method.",
    invalidAmount: "Enter an amount within the displayed limits.",
    between: (min, max) => min + " to " + max,
    generating: "Preparing the PIX code…",
    retryIntent: "The code could not be obtained. Retry with the same amount.",
    invalidResponse: "The PIX code could not be verified. Do not pay using this link.",
    expired: "Payment request expired", expiredDetail: "Ask the recipient for a new code. If you already paid, check your bank.",
    copied: "PIX code copied.", fallback: "Select and copy the full code below.",
    qr: "PIX QR code to scan with your banking app"
  },
  zh: {
    title: "PIX 支付", prepare: "付款金额", enter: "请输入金额（巴西雷亚尔）",
    generate: "生成 PIX", retry: "重试", recipient: "PIX 收款人",
    key: "PIX 密钥", city: "城市", copy: "复制 PIX", manual: "完整 PIX 代码",
    instructions: "请将代码粘贴到银行应用中，或扫描二维码。",
    reviewTitle: "注意 — 付款前请核实",
    reviewBank: "授权 PIX 付款前，请在银行应用中核对收款人和付款金额。",
    reviewManual: "NFC Sam 不执行付款，也不验证银行结算。收款人手动管理收款记录。",
    loading: "正在查询 PIX 标签…", checking: "请等待安全验证。",
    invalidLink: "PIX 链接无效", readAgain: "请重新读取标签。",
    unavailable: "PIX 标签不可用", unavailableDetail: "请向收款人询问其他付款方式。",
    offline: "查询暂不可用", tryAgain: "请检查网络连接后重试。",
    challenge: "请完成安全验证后重试。",
    limit: "已达到临时限制。请稍后重试，或向收款人询问其他付款方式。",
    invalidAmount: "请输入显示范围内的金额。",
    between: (min, max) => min + " 至 " + max,
    generating: "正在生成 PIX 代码…",
    retryIntent: "无法获取代码。请使用相同金额重试。",
    invalidResponse: "无法验证 PIX 代码。请勿通过此链接付款。",
    expired: "付款请求已过期", expiredDetail: "请向收款人索取新代码。如果已付款，请核对银行记录。",
    copied: "已复制 PIX 代码。", fallback: "请选择并复制下方的完整代码。",
    qr: "使用银行应用扫描 PIX 二维码"
  }
};

const preferred = navigator.language.toLowerCase().split("-")[0];
const locale = preferred === "en" || preferred === "zh" ? preferred : "pt-BR";
const labels = translations[locale];
const formatter = new Intl.NumberFormat(locale, { style: "currency", currency: "BRL" });
const money = cents => formatter.format(cents / 100);
document.documentElement.lang = locale;
document.title = labels.title + " · NFC Sam";
for (const element of document.querySelectorAll("[data-label]")) {
  element.textContent = labels[element.dataset.label];
}

const message = byId("message");
const prepare = byId("prepare");
const payment = byId("payment");
const retryLookup = byId("retry-lookup");
const generate = byId("generate");
const input = byId("amount-input");
const prepareStatus = byId("prepare-status");
const canvas = byId("qr");
const manual = byId("manual");
const fullCode = byId("full-code");
const copyStatus = byId("copy-status");
canvas.setAttribute("aria-label", labels.qr);

let config = null;
let attempt = null;
let busy = false;
let currentPayload = "";
let expiresAt = 0;
let expiryTimer = null;

// UUID only: no merchant identity, amount or BR Code from URL parameters.
const tagId = location.hash.startsWith("#t=") ? location.hash.slice(3) : "";
const validUuid = value => typeof value === "string" && uuidPattern.test(value) && value !== nilUuid;
const validAmount = value => Number.isInteger(value) && value >= 1 && value <= maxAmount;

function status(title, detail, { error = false, retry = false } = {}) {
  byId("message-title").textContent = title;
  byId("message-detail").textContent = detail;
  message.classList.toggle("error", error);
  retryLookup.hidden = !retry;
  message.hidden = false;
}

function clearPayment() {
  currentPayload = "";
  expiresAt = 0;
  if (expiryTimer !== null) clearTimeout(expiryTimer);
  expiryTimer = null;
  payment.hidden = true;
  manual.hidden = true;
  fullCode.value = "";
  copyStatus.textContent = "";
  canvas.width = canvas.height = 1;
}

function expirePayment() {
  clearPayment();
  prepare.hidden = true;
  status(labels.expired, labels.expiredDetail, { error: true });
}

function ensureNotExpired() {
  if (!currentPayload) return false;
  if (Date.now() >= expiresAt) {
    expirePayment();
    return false;
  }
  return true;
}

function drawQr(payload) {
  const qr = qrcode(0, "M");
  qr.addData(payload, "Byte");
  qr.make();
  const modules = qr.getModuleCount();
  const quietZone = 4;
  const scale = 8;
  canvas.width = canvas.height = (modules + quietZone * 2) * scale;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#000";
  for (let row = 0; row < modules; row++) {
    for (let column = 0; column < modules; column++) {
      if (qr.isDark(row, column)) {
        context.fillRect((column + quietZone) * scale, (row + quietZone) * scale, scale, scale);
      }
    }
  }
}

class FlowError extends Error {
  constructor(code) { super(code); this.code = code; }
}

async function turnstileToken(action) {
  const deadline = Date.now() + 15000;
  while (!window.turnstile?.render && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!window.turnstile?.render) throw new FlowError("challenge");
  return new Promise((resolve, reject) => {
    let widget = null;
    let settled = false;
    const finish = (error, token) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      // Wait for render() to return its handle even if a callback is synchronous.
      queueMicrotask(() => {
        if (widget !== null) {
          try { window.turnstile.remove(widget); } catch { /* no retry here */ }
        }
        byId("challenge").replaceChildren();
        if (error) reject(error); else resolve(token);
      });
    };
    const fail = () => finish(new FlowError("challenge"));
    const timer = setTimeout(fail, 120000);
    try {
      widget = window.turnstile.render("#challenge", {
        sitekey: siteKey,
        action,
        theme: "dark",
        size: "flexible",
        appearance: "interaction-only",
        retry: "never",
        callback: token => finish(null, token),
        "error-callback": () => { fail(); return true; },
        "expired-callback": fail,
        "timeout-callback": fail
      });
    } catch { fail(); }
  });
}

async function callEdge(operation, fields) {
  const token = await turnstileToken(operation === "lookup" ? "nfcsam_lookup" : "nfcsam_intent");
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: publishableKey },
      body: JSON.stringify({ operation, public_tag_id: tagId, ...fields, turnstile_token: token }),
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(20000)
    });
  } catch { throw new FlowError("network"); }
  let data;
  try { data = await response.json(); }
  catch { throw new FlowError("network"); }
  if (!response.ok) {
    if (response.status === 429) throw new FlowError("limit");
    if (response.status === 403 && data?.error === "challenge_failed") throw new FlowError("challenge");
    if (response.status === 404 && data?.error === "tag_unavailable") throw new FlowError("unavailable");
    throw new FlowError("network");
  }
  return data;
}

function readConfig(data) {
  if (data?.amount_mode === "fixed" && validAmount(data.amount_cents)
      && data.min_amount_cents === null && data.max_amount_cents === null) {
    return { mode: "fixed", amount: data.amount_cents };
  }
  if (data?.amount_mode === "free" && data.amount_cents === null
      && validAmount(data.min_amount_cents) && validAmount(data.max_amount_cents)
      && data.min_amount_cents <= data.max_amount_cents) {
    return { mode: "free", min: data.min_amount_cents, max: data.max_amount_cents };
  }
  throw new FlowError("invalid");
}

async function lookup() {
  if (busy) return;
  clearPayment();
  prepare.hidden = true;
  config = null;
  if (!validUuid(tagId)) {
    status(labels.invalidLink, labels.readAgain, { error: true });
    return;
  }
  busy = true;
  status(labels.loading, labels.checking);
  try {
    config = readConfig(await callEdge("lookup", {}));
    byId("fixed-amount").hidden = config.mode !== "fixed";
    byId("free-amount").hidden = config.mode !== "free";
    if (config.mode === "fixed") byId("fixed-amount").textContent = money(config.amount);
    else byId("amount-range").textContent = labels.between(money(config.min), money(config.max));
    message.hidden = true;
    prepare.hidden = false;
    prepareStatus.textContent = "";
    generate.disabled = false;
  } catch (error) {
    const code = error?.code;
    if (code === "unavailable" || code === "invalid") {
      status(labels.unavailable, labels.unavailableDetail, { error: true });
    } else {
      const detail = code === "challenge" ? labels.challenge : code === "limit" ? labels.limit : labels.tryAgain;
      status(labels.offline, detail, { error: true, retry: true });
    }
  } finally { busy = false; }
}

function parseAmount(text) {
  const match = /^([0-9]{1,7})(?:[.,]([0-9]{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return validAmount(cents) ? cents : null;
}

function showPayment(data, expectedAmount) {
  if (!validUuid(data?.charge_id) || data.status !== "pending" || data.amount_cents !== expectedAmount)
    throw new FlowError("invalid");
  if (typeof data.expires_at !== "string") throw new FlowError("invalid");
  const expiration = Date.parse(data.expires_at);
  if (!Number.isFinite(expiration) || expiration <= Date.now()) throw new FlowError("expired");
  let pix;
  try { pix = parsePix(data.pix_payload); } catch { throw new FlowError("invalid"); }
  if (pix.amountCents !== expectedAmount) throw new FlowError("invalid");
  drawQr(pix.payload);
  byId("recipient").textContent = pix.recipient;
  byId("key").textContent = pix.key;
  byId("city").textContent = pix.city;
  byId("amount").textContent = money(pix.amountCents);
  currentPayload = pix.payload;
  expiresAt = expiration;
  prepare.hidden = true;
  message.hidden = true;
  payment.hidden = false;
  expiryTimer = setTimeout(expirePayment, Math.min(expiresAt - Date.now(), 2147483647));
}

async function createIntent() {
  if (busy || !config || currentPayload) return;
  const selectedAmount = config.mode === "fixed" ? config.amount : parseAmount(input.value);
  if (!validAmount(selectedAmount) ||
      (config.mode === "free" && (selectedAmount < config.min || selectedAmount > config.max))) {
    prepareStatus.textContent = labels.invalidAmount;
    return;
  }

  // Keep the same UUID and amount for all retries in this page instance.
  if (!attempt) {
    attempt = { id: crypto.randomUUID(), amount: selectedAmount };
  }
  if (attempt.amount !== selectedAmount) {
    prepareStatus.textContent = labels.retryIntent;
    return;
  }

  busy = true;
  generate.disabled = true;
  input.disabled = true;
  prepareStatus.textContent = labels.generating;
  let terminal = false;
  try {
    const data = await callEdge("intent", {
      request_id: attempt.id,
      amount_cents: config.mode === "fixed" ? null : attempt.amount
    });
    showPayment(data, attempt.amount);
  } catch (error) {
    const code = error?.code;
    if (code === "expired" || code === "invalid") {
      terminal = true;
      clearPayment();
      prepare.hidden = true;
      if (code === "expired") status(labels.expired, labels.expiredDetail, { error: true });
      else status(labels.unavailable, labels.invalidResponse, { error: true });
    } else {
      prepareStatus.textContent = code === "limit" ? labels.limit :
        code === "challenge" ? labels.challenge : labels.retryIntent;
      generate.textContent = labels.retry;
    }
  } finally {
    busy = false;
    // The amount stays locked for the same request ID after uncertain responses.
    generate.disabled = terminal || Boolean(currentPayload);
  }
}

retryLookup.addEventListener("click", lookup);
generate.addEventListener("click", createIntent);

byId("copy").addEventListener("click", async () => {
  if (!ensureNotExpired()) return;
  const payload = currentPayload;
  try {
    await navigator.clipboard.writeText(payload);
    if (payload !== currentPayload || !ensureNotExpired()) return;
    manual.hidden = true;
    fullCode.value = "";
    copyStatus.textContent = labels.copied;
  } catch {
    if (payload !== currentPayload || !ensureNotExpired()) return;
    fullCode.value = payload;
    manual.hidden = false;
    copyStatus.textContent = labels.fallback;
    fullCode.focus();
    fullCode.select();
  }
});

document.addEventListener("visibilitychange", () => {
  if (currentPayload) ensureNotExpired();
});
window.addEventListener("hashchange", () => location.reload());
window.addEventListener("pagehide", clearPayment);
window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});
lookup();
