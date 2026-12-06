import { MODULE_ID } from "./constants.ts";

export const SETTING_SHOW_LOCKPICK_DC = "showLockpickDC";
export const SETTING_DEFAULT_LOCKPICK_DC = "defaultLockpickDC";

export function registerSettings(): void {
  game.settings.register(MODULE_ID, SETTING_DEFAULT_LOCKPICK_DC, {
    name: "WOLFSKEYS.Setting.DefaultLockpickDC.Name",
    hint: "WOLFSKEYS.Setting.DefaultLockpickDC.Hint",
    scope: "world",
    config: true,
    type: Number,
    default: 10,
  });

  game.settings.register(MODULE_ID, SETTING_SHOW_LOCKPICK_DC, {
    name: "WOLFSKEYS.Setting.ShowLockpickDC.Name",
    hint: "WOLFSKEYS.Setting.ShowLockpickDC.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
  });
}

export function defaultLockpickDC(): number {
  const value = Number(game.settings.get(MODULE_ID, SETTING_DEFAULT_LOCKPICK_DC));
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 10;
}

export function showLockpickDC(): boolean {
  return Boolean(game.settings.get(MODULE_ID, SETTING_SHOW_LOCKPICK_DC));
}

export function lockpickButtonLabel(dc: number): string {
  if (showLockpickDC()) {
    return game.i18n.format("WOLFSKEYS.Door.PickLockWithDC", { dc });
  }
  return game.i18n.localize("WOLFSKEYS.Door.PickLock");
}

export function lockpickResultMessage(
  kind: "success" | "failure",
  name: string,
  dc: number,
): string {
  if (showLockpickDC()) {
    return game.i18n.format(
      kind === "success"
        ? "WOLFSKEYS.Lockpick.SuccessWithDC"
        : "WOLFSKEYS.Lockpick.FailureWithDC",
      { name, dc },
    );
  }
  return game.i18n.format(
    kind === "success" ? "WOLFSKEYS.Lockpick.Success" : "WOLFSKEYS.Lockpick.Failure",
    { name },
  );
}
