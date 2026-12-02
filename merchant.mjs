const maxNameCharacters = 80;
const maxLogoLength = 512;
const unsafeName = /[\p{Cc}\p{Bidi_Control}\uFFFD]/u;
const dnsName = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/i;

export function merchantFromQuery(search) {
  const params = new URLSearchParams(search);
  const names = params.getAll("n");
  const logos = params.getAll("l");
  const rawName = names.length === 1 ? names[0] : "";
  const name = !unsafeName.test(rawName) && [...rawName].length <= maxNameCharacters
    ? rawName.trim() : "";

  const rawLogo = logos.length === 1 ? logos[0] : "";
  let logo = "";
  if (rawLogo.length <= maxLogoLength &&
      /^https:\/\/[^/?#]/i.test(rawLogo) &&
      !/[\s\p{Cc}\\\uFFFD]|%(?![\da-f]{2})/iu.test(rawLogo)) {
    let url;
    try {
      url = new URL(rawLogo);
    } catch {
      return { name, logo };
    }
    if (url && url.protocol === "https:" && !url.username && !url.password &&
        dnsName.test(url.hostname) && !/\.(?:localhost|local|internal|test|invalid|example|onion)$/i.test(url.hostname) &&
        url.href.length <= maxLogoLength) {
      logo = url.href;
    }
  }

  return { name, logo };
}

export function paymentLanguage(merchant, preferredLanguage) {
  if (merchant.name || merchant.logo) {
    const primary = preferredLanguage.toLowerCase().split("-")[0];
    if (primary === "en" || primary === "zh") return primary;
  }
  return "pt-BR";
}
