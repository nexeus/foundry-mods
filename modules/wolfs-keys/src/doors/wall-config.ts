import { ARCANE_LOCK_DC_BONUS } from "../constants.ts";
import { createKeyForDoor } from "../keys/create-key.ts";
import { defaultLockpickDC } from "../settings.ts";
import { refreshArcaneGlows } from "../arcane/glow.ts";
import {
  baseLockpickDC,
  effectiveLockpickDC,
  getDoorFlags,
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
  const flags = getDoorFlags(wall);
  const defaultDc = defaultLockpickDC();
  const dcValue = flags.lockpickDC > 0 ? String(flags.lockpickDC) : "";
  const keyId = flags.keyId || "—";
  const arcaneChecked = flags.arcaneLock ? "checked" : "";
  const knownChecked = flags.arcaneLockPlayerKnown ? "checked" : "";
  const password = flags.arcaneLockPassword.replace(/"/g, "&quot;");
  const effective = effectiveLockpickDC(wall);
  const base = baseLockpickDC(wall);

  return `
    <fieldset class="wolfs-keys-wall-config" data-wolfs-keys>
      <h3>${game.i18n.localize("WOLFSKEYS.WallConfig.Heading")}</h3>
      <div class="form-group">
        <label>${game.i18n.localize("WOLFSKEYS.WallConfig.LockpickDC")}</label>
        <div class="form-fields">
          <input type="number" data-wolfs-keys-dc value="${dcValue}" min="0" step="1" placeholder="${defaultDc}" />
        </div>
        <p class="hint">${game.i18n.format("WOLFSKEYS.WallConfig.LockpickDCHint", { default: defaultDc })}</p>
      </div>
      <div class="form-group">
        <label>${game.i18n.localize("WOLFSKEYS.WallConfig.EffectiveDC")}</label>
        <div class="form-fields">
          <input type="text" data-wolfs-keys-effective value="${effective}" disabled />
        </div>
        <p class="hint" data-wolfs-keys-effective-hint>${
          flags.arcaneLock
            ? game.i18n.format("WOLFSKEYS.WallConfig.EffectiveDCArcane", {
                base,
                bonus: ARCANE_LOCK_DC_BONUS,
                effective,
              })
            : game.i18n.format("WOLFSKEYS.WallConfig.EffectiveDCPlain", { effective })
        }</p>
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
        <p class="hint">${game.i18n.localize("WOLFSKEYS.WallConfig.ArcaneLockHint")}</p>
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

function updateEffectivePreview(root: Element): void {
  const dcInput = root.querySelector<HTMLInputElement>("[data-wolfs-keys-dc]");
  const arcane = root.querySelector<HTMLInputElement>("[data-wolfs-keys-arcane]")?.checked;
  const raw = Number(dcInput?.value);
  const base = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : defaultLockpickDC();
  const effective = base + (arcane ? ARCANE_LOCK_DC_BONUS : 0);

  const out = root.querySelector<HTMLInputElement>("[data-wolfs-keys-effective]");
  if (out) out.value = String(effective);

  const hint = root.querySelector<HTMLElement>("[data-wolfs-keys-effective-hint]");
  if (hint) {
    hint.textContent = arcane
      ? game.i18n.format("WOLFSKEYS.WallConfig.EffectiveDCArcane", {
          base,
          bonus: ARCANE_LOCK_DC_BONUS,
          effective,
        })
      : game.i18n.format("WOLFSKEYS.WallConfig.EffectiveDCPlain", { effective });
  }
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
  const state = readFormState(root);
  await saveDoorModuleFlags(wall, state);
  refreshArcaneGlows();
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
  updateEffectivePreview(node);

  const persist = () => {
    void persistFromForm(wall, node);
  };

  node.querySelector("[data-wolfs-keys-arcane]")?.addEventListener("change", () => {
    syncArcaneFieldVisibility(node);
    updateEffectivePreview(node);
    persist();
  });
  node.querySelector("[data-wolfs-keys-known]")?.addEventListener("change", persist);
  node.querySelector("[data-wolfs-keys-dc]")?.addEventListener("change", () => {
    updateEffectivePreview(node);
    persist();
  });
  node.querySelector("[data-wolfs-keys-password]")?.addEventListener("change", persist);

  node.querySelector("[data-action='wolfs-keys-create-key']")?.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    void createKeyForDoor(wall);
  });

  // Also flush on close in case the last edit didn't blur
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
