import { applyDrop, findCarriedLightForToken, syncCarriedLightToToken } from "./actions.ts";
import { MODULE_ID } from "./constants.ts";
import { getLightFlags } from "./flags.ts";
import { emitLightRequest } from "./socket.ts";

function tokenDocFromHud(app: {
  object?: { document?: TokenDocumentLike };
  document?: TokenDocumentLike;
}): TokenDocumentLike | null {
  return app.object?.document ?? app.document ?? null;
}

function asHtml(root: unknown): HTMLElement | null {
  if (root instanceof HTMLElement) return root;
  if (root && typeof root === "object" && "root" in (root as object)) {
    const r = (root as { root?: unknown }).root;
    if (r instanceof HTMLElement) return r;
  }
  // jQuery-like
  if (root && typeof root === "object" && 0 in (root as object)) {
    const el = (root as { [key: number]: unknown })[0];
    if (el instanceof HTMLElement) return el;
  }
  return null;
}

export function registerCarryHooks(): void {
  // Follow token while carried
  Hooks.on("updateToken", (...args: unknown[]) => {
    if (!game.user.isGM) return;
    const token = args[0] as TokenDocumentLike;
    const changes = (args[1] ?? {}) as Record<string, unknown>;
    if (!token?.uuid) return;

    const moved =
      "x" in changes ||
      "y" in changes ||
      "elevation" in changes ||
      "level" in changes ||
      "width" in changes ||
      "height" in changes;
    if (!moved) return;

    const light = findCarriedLightForToken(token.uuid);
    if (!light) return;
    void syncCarriedLightToToken(light, token);
  });

  // Token HUD: Drop Light
  Hooks.on("renderTokenHUD", (...args: unknown[]) => {
    const app = args[0] as {
      object?: { document?: TokenDocumentLike };
      document?: TokenDocumentLike;
    };
    const html = asHtml(args[1]) ?? asHtml(app);
    const token = tokenDocFromHud(app);
    if (!html || !token?.uuid) return;

    if (html.querySelector("[data-action='wolfs-player-lights-drop']")) return;

    const light = findCarriedLightForToken(token.uuid);
    if (!light) return;
    if (!getLightFlags(light).carriedByTokenUuid) return;

    // Only show for owners / controllers / GMs
    const canDrop =
      game.user.isGM ||
      token.isOwner ||
      game.canvas?.tokens?.controlled.some((t) => t.document?.uuid === token.uuid);
    if (!canDrop) return;

    const col = html.querySelector(".col.right") ?? html.querySelector(".col.left") ?? html;
    const btn = document.createElement("div");
    btn.className = "control-icon";
    btn.dataset.action = "wolfs-player-lights-drop";
    btn.title = game.i18n.localize("WOLFPLIGHTS.HUD.Drop");
    btn.innerHTML = `<i class="fas fa-street-view"></i>`;
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (game.user.isGM) {
        void applyDrop(light, token);
      } else {
        emitLightRequest({
          action: "drop",
          lightUuid: light.uuid,
          tokenUuid: token.uuid,
        });
      }
    });
    col.append(btn);
  });

  // Safety: if token is deleted, drop the light in place (GM)
  Hooks.on("deleteToken", (...args: unknown[]) => {
    if (!game.user.isGM) return;
    const token = args[0] as TokenDocumentLike;
    if (!token?.uuid) return;
    const light = findCarriedLightForToken(token.uuid);
    if (!light) return;
    void light.update({
      [`flags.${MODULE_ID}.-=carriedByTokenUuid`]: null,
    });
  });
}
