// Güvenli DOM yardımcıları.
// KURAL: Kullanıcı/veritabanı verisi asla innerHTML ile basılmaz; hep textContent kullanılır (XSS koruması).

/**
 * Element oluşturur.
 * h("button", { class: "btn", onClick: fn, text: "Kaydet" })
 * h("div", { class: "card" }, h("span", { text: name }))
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);

  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;

    if (key === "class") el.className = value;
    else if (key === "text") el.textContent = value;
    else if (key === "dataset") Object.assign(el.dataset, value);
    else if (key.startsWith("on") && typeof value === "function") {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === "src" || key === "href") {
      throw new Error("src/href için setSafeImage kullan."); // yanlışlıkla güvensiz URL basılmasın
    } else {
      el.setAttribute(key, value === true ? "" : String(value));
    }
  }

  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

/** Resim kaynağını sadece doğrulayıcıdan geçerse atar. */
export function setSafeImage(img, dataUrl, isSafe) {
  if (isSafe(dataUrl)) img.src = dataUrl;
  else img.removeAttribute("src");
}

export function byId(id) {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} bulunamadı`);
  return el;
}

export function show(el, visible = true) {
  el.hidden = !visible;
}
