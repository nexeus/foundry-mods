import { MODULE_ID } from "../constants.ts";
import { createKeyForDoor } from "../keys/create-key.ts";
import { getDoorFlags } from "./flags.ts";

function isWallConfig(app: { document?: WallDocumentLike; constructor?: { name?: string } }): boolean {
  return !!app?.document && (app.constructor?.name === "WallConfig" || "door" in (app.document ?? {}));
}

function buildSectionHtml(wall: WallDocumentLike): string {
  const flags = getDoorFlags(wall);
  const dcValue = flags.lockpickDC > 0 ? String(flags.lockpickDC) : "";
  const keyId = flags.keyId || "—";

  return `
    <fieldset class="wolfs-keys-wall-config" data-wolfs-keys>
      <h3>${game.i18n.localize("WOLFSKEYS.WallConfig.Heading")}</h3>
      <div class="form-group">
        <label>${game.i18n.localize("WOLFSKEYS.WallConfig.LockpickDC")}</label>
        <div class="form-fields">
          <input type="number" name="flags.${MODULE_ID}.lockpickDC" value="${dcValue}" min="0" step="1" placeholder="—" />
        </div>
        <p class="hint">${game.i18n.localize("WOLFSKEYS.WallConfig.LockpickDCHint")}</p>
      </div>
      <div class="form-group">
        <label>${game.i18n.localize("WOLFSKEYS.WallConfig.KeyId")}</label>
        <div class="form-fields">
          <input type="text" value="${keyId}" disabled />
        </div>
      </div>
      <div class="wolfs-keys-actions">
        <button type="button" data-action="wolfs-keys-create-key">
          <i class="fas fa-key"></i> ${game.i18n.localize("WOLFSKEYS.WallConfig.CreateKey")}
        </button>
      </div>
    </fieldset>
  `;
}

function injectWallConfig(app: FoundryConfigApp, element: HTMLElement): void {
  const wall = app.document;
  if (!wall?.isDoor) return;
  if (element.querySelector("[data-wolfs-keys]")) return;

  const footer = element.querySelector("footer") ?? element.querySelector(".form-footer");
  const section = document.createElement("div");
  section.innerHTML = buildSectionHtml(wall);
  const node = section.firstElementChild;
  if (!node) return;

  if (footer) footer.parentElement?.insertBefore(node, footer);
  else element.append(node);

  node.querySelector("[data-action='wolfs-keys-create-key']")?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    void createKeyForDoor(wall);
  });
}

export function registerWallConfig(): void {
  Hooks.on("renderWallConfig", (...args: unknown[]) => {
    const app = args[0] as FoundryConfigApp;
    const element = (args[1] as HTMLElement) ?? app.element;
    if (!isWallConfig(app) || !(element instanceof HTMLElement)) return;
    injectWallConfig(app, element);
  });

  // ApplicationV2 generic hook fallback
  Hooks.on("renderApplicationV2", (...args: unknown[]) => {
    const app = args[0] as FoundryConfigApp & { constructor?: { name?: string } };
    if (app?.constructor?.name !== "WallConfig") return;
    const element = (args[1] as HTMLElement) ?? app.element;
    if (!(element instanceof HTMLElement)) return;
    injectWallConfig(app, element);
  });
}
