import { getLightFlags, resolveLiveLight, saveLightModuleFlags } from "./flags.ts";

function isLightConfig(app: {
  document?: AmbientLightDocumentLike;
  constructor?: { name?: string };
}): boolean {
  const name = app?.constructor?.name;
  return (
    !!app?.document &&
    (name === "AmbientLightConfig" || name === "LightConfig")
  );
}

function playerUsers(): Array<{ id: string; name: string }> {
  return game.users.contents
    .filter((u) => !u.isGM)
    .map((u) => ({ id: u.id, name: u.name ?? u.id }));
}

function buildSectionHtml(light: AmbientLightDocumentLike): string {
  const flags = getLightFlags(light);
  const toggleChecked = flags.playerToggle ? "checked" : "";
  const portableChecked = flags.portable ? "checked" : "";
  const users = playerUsers();

  const viewerChecks = users.length
    ? users
        .map((u) => {
          const checked = flags.viewerUserIds.includes(u.id) ? "checked" : "";
          const safeName = u.name.replace(/</g, "&lt;").replace(/"/g, "&quot;");
          return `<label class="checkbox wolfs-player-lights-viewer">
            <input type="checkbox" data-wpl-viewer value="${u.id}" ${checked} />
            <span>${safeName}</span>
          </label>`;
        })
        .join("")
    : `<p class="hint">${game.i18n.localize("WOLFPLIGHTS.Config.NoPlayers")}</p>`;

  return `
    <fieldset class="wolfs-player-lights-config" data-wolfs-player-lights>
      <h3>${game.i18n.localize("WOLFPLIGHTS.Config.Heading")}</h3>
      <div class="form-group">
        <label>${game.i18n.localize("WOLFPLIGHTS.Config.PlayerToggle")}</label>
        <div class="form-fields">
          <input type="checkbox" data-wpl-toggle ${toggleChecked} />
        </div>
        <p class="hint">${game.i18n.localize("WOLFPLIGHTS.Config.PlayerToggleHint")}</p>
      </div>
      <div class="form-group">
        <label>${game.i18n.localize("WOLFPLIGHTS.Config.Portable")}</label>
        <div class="form-fields">
          <input type="checkbox" data-wpl-portable ${portableChecked} />
        </div>
        <p class="hint">${game.i18n.localize("WOLFPLIGHTS.Config.PortableHint")}</p>
      </div>
      <div class="form-group stacked">
        <label>${game.i18n.localize("WOLFPLIGHTS.Config.Viewers")}</label>
        <div class="form-fields wolfs-player-lights-viewers" data-wpl-viewers>
          ${viewerChecks}
        </div>
        <p class="hint">${game.i18n.localize("WOLFPLIGHTS.Config.ViewersHint")}</p>
      </div>
    </fieldset>
  `;
}

function readFormState(root: Element): {
  playerToggle: boolean;
  portable: boolean;
  viewerUserIds: string[];
} {
  const viewerUserIds = Array.from(
    root.querySelectorAll<HTMLInputElement>("[data-wpl-viewer]:checked"),
  ).map((el) => el.value);
  return {
    playerToggle: !!root.querySelector<HTMLInputElement>("[data-wpl-toggle]")?.checked,
    portable: !!root.querySelector<HTMLInputElement>("[data-wpl-portable]")?.checked,
    viewerUserIds,
  };
}

async function persistFromForm(
  light: AmbientLightDocumentLike,
  root: Element,
): Promise<void> {
  const live = resolveLiveLight(light);
  await saveLightModuleFlags(live, readFormState(root));
}

function injectLightConfig(app: FoundryConfigApp, element: HTMLElement): void {
  const light = app.document as AmbientLightDocumentLike;
  if (!light) return;
  if (element.querySelector("[data-wolfs-player-lights]")) return;

  const form =
    element.matches("form")
      ? element
      : (element.querySelector("form") ?? element);

  const footer =
    form.querySelector("footer") ??
    form.querySelector(".form-footer") ??
    element.querySelector("footer");

  const section = document.createElement("div");
  section.innerHTML = buildSectionHtml(light);
  const node = section.firstElementChild;
  if (!node) return;

  if (footer) footer.parentElement?.insertBefore(node, footer);
  else form.append(node);

  const persist = () => {
    void persistFromForm(light, node);
  };

  node.querySelector("[data-wpl-toggle]")?.addEventListener("change", persist);
  node.querySelector("[data-wpl-portable]")?.addEventListener("change", persist);
  node.querySelectorAll("[data-wpl-viewer]").forEach((el) => {
    el.addEventListener("change", persist);
  });

  form.addEventListener(
    "submit",
    () => {
      void persistFromForm(light, node);
    },
    { capture: true },
  );

  Hooks.once("closeAmbientLightConfig", () => {
    void persistFromForm(light, node);
  });
  Hooks.once("closeLightConfig", () => {
    void persistFromForm(light, node);
  });
}

export function registerLightConfig(): void {
  const handler = (...args: unknown[]) => {
    const app = args[0] as FoundryConfigApp & { constructor?: { name?: string } };
    const element = (args[1] as HTMLElement) ?? app.element;
    if (!isLightConfig(app) || !(element instanceof HTMLElement)) return;
    injectLightConfig(app, element);
  };

  Hooks.on("renderAmbientLightConfig", handler);
  Hooks.on("renderLightConfig", handler);
  Hooks.on("renderApplicationV2", (...args: unknown[]) => {
    const app = args[0] as { constructor?: { name?: string } };
    const name = app?.constructor?.name;
    if (name !== "AmbientLightConfig" && name !== "LightConfig") return;
    handler(...args);
  });
}
