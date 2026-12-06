import { ARCANE_LOCK_DC_BONUS } from "../constants.ts";
import { syncArcaneGlowLight } from "../arcane/glow-light.ts";
import { createKeyForDoor } from "../keys/create-key.ts";
import { defaultLockpickDC } from "../settings.ts";
import {
  getDoorFlags,
  resolveLiveWall,
  saveDoorModuleFlags,
} from "./flags.ts";

function isWallConfig(app: {
  document?: WallDocumentLike;
  constructor?: { name?: string };
}): boolean {
  return (
    !!app?.document &&
    (app.constructor?.name === "WallConfig" || "door" in (app.document ?? {}))
  );
}

function buildSectionHtml(wall: WallDocumentLike): string {
  const live = resolveLiveWall(wall);
  const flags = getDoorFlags(live);
  const defaultDc = defaultLockpickDC();
  const dcValue = flags.lockpickDC > 0 ? String(flags.lockpickDC) : "";
  const keyId = flags.keyId || "—";
  const arcaneChecked = flags.arcaneLock ? "checked" : "";
  const knownChecked = flags.arcaneLockPlayerKnown ? "checked" : "";
  const password = flags.arcaneLockPassword.replace(/"/g, "&quot;");
  const arcaneTip = game.i18n.format("WOLFSKEYS.WallConfig.ArcaneLockTooltip", {
    bonus: ARCANE_LOCK_DC_BONUS,
  });

  return `
    <fieldset class="wolfs-keys-wall-config" data-wolfs-keys>
      <h3>${game.i18n.localize("WOLFSKEYS.WallConfig.Heading")}</h3>
      <div class="form-group">
        <label>${game.i18n.localize("WOLFSKEYS.WallConfig.LockpickDC")}</label>
        <div class="form-fields">
          <input type="number" data-wolfs-keys-dc value="${dcValue}" min="0" step="1" placeholder="${defaultDc}" />
        </div>
        <p class="hint">${game.i18n.format("WOLFSKEYS.WallConfig.LockpickDCHint", {
          default: defaultDc,
        })}</p>
      </div>
      <div class="form-group">
        <label>${game.i18n.localize("WOLFSKEYS.WallConfig.KeyId")}</label>
        <div class="form-fields">
          <input type="text" value="${keyId}" disabled />
        </div>
      </div>
      <div class="form-group">
        <label title="${arcaneTip}">${game.i18n.localize("WOLFSKEYS.WallConfig.ArcaneLock")}</label>
        <div class="form-fields">
          <input type="checkbox" data-wolfs-keys-arcane title="${arcaneTip}" ${arcaneChecked} />
        </div>
        <p class="hint">${arcaneTip}</p>
      </div>
      <div class="form-group wolfs-keys-arcane-fields">
        <label>${game.i18n.localize("WOLFSKEYS.WallConfig.ArcanePassword")}</label>
        <div class="form-fields">
          <input type="text" data-wolfs-keys-password value="${password}" autocomplete="off" />
        </div>
        <p class="hint">${game.i18n.localize("WOLFSKEYS.WallConfig.ArcanePasswordHint")}</p>
      </div>
      <div class="form-group wolfs-keys-arcane-fields">
        <label>${game.i18n.localize("WOLFSKEYS.WallConfig.ArcanePlayerKnown")}</label>
        <div class="form-fields">
          <input type="checkbox" data-wolfs-keys-known ${knownChecked} />
        </div>
        <p class="hint">${game.i18n.localize("WOLFSKEYS.WallConfig.ArcanePlayerKnownHint")}</p>
      </div>
      <div class="wolfs-keys-actions">
        <button type="button" data-action="wolfs-keys-create-key">
          <i class="fas fa-key"></i> ${game.i18n.localize("WOLFSKEYS.WallConfig.CreateKey")}
        </button>
      </div>
    </fieldset>
  `;
}

function syncArcaneFieldVisibility(root: Element): void {
  const checked = root.querySelector<HTMLInputElement>("[data-wolfs-keys-arcane]")?.checked;
  root.querySelectorAll<HTMLElement>(".wolfs-keys-arcane-fields").forEach((el) => {
    el.style.display = checked ? "" : "none";
  });
}

function readFormState(root: Element): {
  lockpickDC: number | null;
  arcaneLock: boolean;
  arcaneLockPassword: string;
  arcaneLockPlayerKnown: boolean;
} {
  const dcRaw = root.querySelector<HTMLInputElement>("[data-wolfs-keys-dc]")?.value ?? "";
  const dcNum = Number(dcRaw);
  return {
    lockpickDC: dcRaw !== "" && Number.isFinite(dcNum) && dcNum > 0 ? Math.floor(dcNum) : null,
    arcaneLock: !!root.querySelector<HTMLInputElement>("[data-wolfs-keys-arcane]")?.checked,
    arcaneLockPassword:
      root.querySelector<HTMLInputElement>("[data-wolfs-keys-password]")?.value ?? "",
    arcaneLockPlayerKnown: !!root.querySelector<HTMLInputElement>("[data-wolfs-keys-known]")
      ?.checked,
  };
}

async function persistFromForm(wall: WallDocumentLike, root: Element): Promise<void> {
  const live = resolveLiveWall(wall);
  const state = readFormState(root);
  await saveDoorModuleFlags(live, state);
  // Use the form intent directly so unchecking "players know" always removes the light.
  await syncArcaneGlowLight(resolveLiveWall(wall), {
    arcaneLock: state.arcaneLock,
    known: state.arcaneLockPlayerKnown,
  });
}

function injectWallConfig(app: FoundryConfigApp, element: HTMLElement): void {
  const wall = app.document;
  if (!wall?.isDoor) return;
  if (element.querySelector("[data-wolfs-keys]")) return;

  const form =
    element.matches("form")
      ? element
      : (element.querySelector("form") ?? element);

  const footer =
    form.querySelector("footer") ??
    form.querySelector(".form-footer") ??
    element.querySelector("footer");

  const section = document.createElement("div");
  section.innerHTML = buildSectionHtml(wall);
  const node = section.firstElementChild;
  if (!node) return;

  if (footer) footer.parentElement?.insertBefore(node, footer);
  else form.append(node);

  syncArcaneFieldVisibility(node);

  const persist = () => {
    void persistFromForm(wall, node);
  };

  node.querySelector("[data-wolfs-keys-arcane]")?.addEventListener("change", () => {
    syncArcaneFieldVisibility(node);
    persist();
  });
  node.querySelector("[data-wolfs-keys-known]")?.addEventListener("change", persist);
  node.querySelector("[data-wolfs-keys-dc]")?.addEventListener("change", persist);
  node.querySelector("[data-wolfs-keys-password]")?.addEventListener("change", persist);

  form.addEventListener(
    "submit",
    () => {
      void persistFromForm(wall, node);
    },
    { capture: true },
  );

  node.querySelector("[data-action='wolfs-keys-create-key']")?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    void createKeyForDoor(wall);
  });

  Hooks.once("closeWallConfig", () => {
    void persistFromForm(wall, node);
  });
}

export function registerWallConfig(): void {
  Hooks.on("renderWallConfig", (...args: unknown[]) => {
    const app = args[0] as FoundryConfigApp;
    const element = (args[1] as HTMLElement) ?? app.element;
    if (!isWallConfig(app) || !(element instanceof HTMLElement)) return;
    injectWallConfig(app, element);
  });

  Hooks.on("renderApplicationV2", (...args: unknown[]) => {
    const app = args[0] as FoundryConfigApp & { constructor?: { name?: string } };
    if (app?.constructor?.name !== "WallConfig") return;
    const element = (args[1] as HTMLElement) ?? app.element;
    if (!(element instanceof HTMLElement)) return;
    injectWallConfig(app, element);
  });
}
