import { canAttemptPassword, isLockedDoor, passwordsMatch } from "../doors/flags.ts";
import { isTokenNearDoor } from "../doors/proximity.ts";
import { emitDoorRequest, setDoorStateAsGm } from "../socket.ts";

export async function promptForPassword(): Promise<string | null> {
  const result = await foundry.applications.api.DialogV2.prompt({
    window: { title: game.i18n.localize("WOLFSKEYS.Password.Title") },
    content: `
      <div class="wolfs-keys-dialog">
        <p>${game.i18n.localize("WOLFSKEYS.Password.Hint")}</p>
        <input type="text" name="password" value="" placeholder="${game.i18n.localize("WOLFSKEYS.Password.Placeholder")}" autofocus style="width:100%" />
      </div>
    `,
    ok: {
      label: game.i18n.localize("WOLFSKEYS.Password.Submit"),
      callback: (_event: unknown, button: { form: HTMLFormElement }) => {
        const input = button.form.querySelector<HTMLInputElement>('input[name="password"]');
        return input?.value ?? "";
      },
    },
    cancel: {
      label: game.i18n.localize("WOLFSKEYS.Door.Cancel"),
    },
  });

  return typeof result === "string" ? result : null;
}

export async function attemptPasswordUnlock(
  wall: WallDocumentLike,
  actor: ActorDocumentLike,
  tokenCenter: { x: number; y: number },
): Promise<void> {
  if (!isLockedDoor(wall) || !canAttemptPassword(wall)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Password.NotAvailable"));
    return;
  }

  if (!isTokenNearDoor(tokenCenter, wall)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Key.TooFar"));
    return;
  }

  const attempt = await promptForPassword();
  if (attempt === null) return;

  if (!passwordsMatch(wall, attempt)) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.Password.Wrong"));
    await ChatMessage.create({
      content: `<p>${game.i18n.format("WOLFSKEYS.Password.WrongChat", { name: actor.name })}</p>`,
      speaker: ChatMessage.getSpeaker({ actor }),
    });
    return;
  }

  if (game.user.isGM) {
    await setDoorStateAsGm(wall, "unlock");
    await ChatMessage.create({
      content: `<p>${game.i18n.format("WOLFSKEYS.Password.Success", { name: actor.name })}</p>`,
      speaker: ChatMessage.getSpeaker({ actor }),
    });
    return;
  }

  emitDoorRequest({
    action: "setDoor",
    mode: "unlock",
    wallUuid: wall.uuid,
    actorUuid: actor.uuid,
    reason: "password",
    passwordAttempt: attempt,
  });
}
