// Lobi ekranı: oda kodu, paylaşım linki, oyuncu listesi, başlat / ayrıl tuşları.
import { h, show } from "../ui/dom.js";
import { ROOM } from "../core/constants.js";

export class LobbyView {
  #els;
  #handlers;
  #code = "";
  #seenPlayers = new Set(); // sadece yeni katılanlar animasyonla girsin

  /**
   * @param {HTMLElement} root
   * @param {{onLeave:()=>void, onKick:(player)=>void, onStart:()=>void, onCopyLink:(url:string)=>void}} handlers
   */
  constructor(root, handlers) {
    this.#handlers = handlers;
    this.#els = {
      code: root.querySelector("[data-room-code]"),
      copy: root.querySelector("[data-copy-link]"),
      count: root.querySelector("[data-player-count]"),
      players: root.querySelector("[data-players]"),
      start: root.querySelector("[data-start]"),
      startHint: root.querySelector("[data-start-hint]"),
      waiting: root.querySelector("[data-waiting]"),
      leave: root.querySelector("[data-leave]"),
    };
    this.#els.copy.addEventListener("click", () => handlers.onCopyLink(this.joinUrl()));
    this.#els.start.addEventListener("click", () => handlers.onStart());
    this.#els.leave.addEventListener("click", () => handlers.onLeave());
  }

  joinUrl() {
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    url.searchParams.set("oda", this.#code);
    return url.toString();
  }

  /**
   * @param {object} room
   * @param {{myId:string, isHost:boolean, canStart:boolean, startHint:string}} ctx
   */
  render(room, { myId, isHost, canStart, startHint }) {
    this.#els.code.textContent = room.code;
    this.#els.count.textContent = `${room.players.length} / ${ROOM.MAX_PLAYERS}`;
    if (room.code !== this.#code) this.#seenPlayers.clear();
    this.#els.players.replaceChildren(...room.players.map((p) => this.#playerItem(p, room, myId, isHost)));
    this.#seenPlayers = new Set(room.players.map((p) => p.id));
    this.#code = room.code;

    show(this.#els.start, isHost);
    show(this.#els.startHint, isHost);
    show(this.#els.waiting, !isHost);
    this.#els.start.disabled = !canStart;
    this.#els.startHint.textContent = startHint;
    this.#els.leave.textContent = isHost ? "Odayı Kapat" : "Odadan Ayrıl";
  }

  #playerItem(p, room, myId, isHost) {
    const tags = [];
    if (p.id === room.hostId) tags.push(h("span", { class: "tag tag--host", text: "👑 Host" }));
    if (p.id === myId) tags.push(h("span", { class: "tag", text: "Sen" }));
    if (!p.connected) tags.push(h("span", { class: "tag tag--off", text: "Bağlantı yok" }));

    const kick =
      isHost && p.id !== myId
        ? h("button", {
            type: "button",
            class: "btn btn--ghost btn--sm",
            text: "Çıkar",
            "aria-label": `${p.name} oyuncusunu çıkar`,
            onClick: () => this.#handlers.onKick(p),
          })
        : null;

    return h(
      "li",
      {
        class: [
          "player",
          p.connected ? "" : "player--off",
          this.#seenPlayers.has(p.id) ? "" : "player--new",
        ].filter(Boolean).join(" "),
      },
      h("span", { class: "player__avatar", text: (p.name[0] ?? "?").toLocaleUpperCase("tr-TR") }),
      h("span", { class: "player__name", text: p.name }),
      h("span", { class: "player__tags" }, ...tags),
      kick
    );
  }
}
