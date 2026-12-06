import { ARCANE_LOCK_DC_BONUS } from "../constants.ts";
import { syncArcaneGlowLight } from "../arcane/glow-light.ts";
import { createKeyForDoor } from "../keys/create-key.ts";
import { defaultLockpickDC } from "../settings.ts";
import {
  effectiveLockpickDC,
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

/** Show effective DC in the field (base + 10 when Arcane Lock is on). */
function displayDcFor(wall: WallDocumentLike): string {
  const flags = getDoorFlags(wall);
  if (flags.lockpickDC <= 0 && !flags.arcaneLock) return "";
  return String(effectiveLockpickDC(wall));
}

function buildSectionHtml(wall: WallDocumentLike): string {
  const flags = getDoorFlags(wall);
  const defaultDc = defaultLockpickDC();
  const dcValue = displayDcFor(wall);
  const keyId = flags.keyId || "—";
  const arcaneChecked = flags.arcaneLock ? "checked" : "";
  const knownChecked = flags.arcaneLockPlayerKnown ? "checked" : "";
  const password = flags.arcaneLockPassword.replace(/"/g, "&quot;");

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
          bonus: ARCANE_LOCK_DC_BONUS,
        })}</p>
      </div>
      <div class="form-group">
        <label>${game.i18n.localize("WOLFSKEYS.WallConfig.KeyId")}</label>
        <div class="form-fields">
          <input type="text" value="${keyId}" disabled />
        </div>
      </div>
      <div class="form-group">
        <label>${game.i18n.localize("WOLFSKEYS.WallConfig.ArcaneLock")}</label>
        <div class="form-fields">
          <input type="checkbox" data-wolfs-keys-arcane ${arcaneChecked} />
        </div>
        <p class="hint">${game.i18n.format("WOLFSKEYS.WallConfig.ArcaneLockHint", {
          bonus: ARCANE_LOCK_DC_BONUS,
        })}</p>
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

/**
 * When Arcane Lock is toggled, bump the visible (effective) DC field by ±10.
 */
function applyArcaneDcToInput(root: Element, enabling: boolean, wasEnabled: boolean): void {
  if (enabling === wasEnabled) return;
  const input = root.querySelector<HTMLInputElement>("[data-wolfs-keys-dc]");
  if (!input) return;
  const raw = Number(input.value);
  const baseline =
    input.value !== "" && Number.isFinite(raw) && raw > 0
      ? Math.floor(raw)
      : defaultLockpickDC();
  const next = enabling
    ? baseline + ARCANE_LOCK_DC_BONUS
    : Math.max(1, baseline - ARCANE_LOCK_DC_BONUS);
  input.value = String(next);
}

/**
 * Read form: DC field shows effective value; persist stores BASE only.
 */
function readFormState(root: Element): {
  lockpickDC: number | null;
  arcaneLock: boolean;
  arcaneLockPassword: string;
  arcaneLockPlayerKnown: boolean;
} {
  const dcRaw = root.querySelector<HTMLInputElement>("[data-wolfs-keys-dc]")?.value ?? "";
  const dcNum = Number(dcRaw);
  const arcaneLock = !!root.querySelector<HTMLInputElement>("[data-wolfs-keys-arcane]")?.checked;
  let lockpickDC: number | null =
    dcRaw !== "" && Number.isFinite(dcNum) && dcNum > 0 ? Math.floor(dcNum) : null;

  // Field shows effective DC; strip Arcane bonus before storing the base.
  if (lockpickDC != null && arcaneLock) {
    lockpickDC = Math.max(1, lockpickDC - ARCANE_LOCK_DC_BONUS);
  }

  return {
    lockpickDC,
    arcaneLock,
    arcaneLockPassword:
      root.querySelector<HTMLInputElement>("[data-wolfs-keys-password]")?.value ?? "",
    arcaneLockPlayerKnown: !!root.querySelector<HTMLInputElement>("[data-wolfs-keys-known]")
      ?.checked,
  };
}

async function persistFromForm(wall: WallDocumentLike, root: Element): Promise<void> {
  const live = resolveLiveWall(wall);
  await saveDoorModuleFlags(live, readFormState(root));

  const refreshed = resolveLiveWall(wall);
  const dcInput = root.querySelector<HTMLInputElement>("[data-wolfs-keys-dc]");
  if (dcInput) {
    const flags = getDoorFlags(refreshed);
    if (flags.lockpickDC > 0 || flags.arcaneLock) {
      dcInput.value = String(effectiveLockpickDC(refreshed));
    }
  }

  await syncArcaneGlowLight(refreshed);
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

  let arcaneWasEnabled = !!node.querySelector<HTMLInputElement>("[data-wolfs-keys-arcane]")
    ?.checked;

  const persist = () => {
    void persistFromForm(wall, node);
  };

  node.querySelector("[data-wolfs-keys-arcane]")?.addEventListener("change", (event) => {
    const enabling = !!(event.target as HTMLInputElement).checked;
    applyArcaneDcToInput(node, enabling, arcaneWasEnabled);
    arcaneWasEnabled = enabling;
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
