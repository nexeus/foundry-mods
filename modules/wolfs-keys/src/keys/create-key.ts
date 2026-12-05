import {
  FLAG_DOOR_LABEL,
  FLAG_KEY_ID,
  FLAG_SCENE_ID,
  FLAG_WALL_ID,
  KEY_ITEM_IMG,
  MODULE_ID,
} from "../constants.ts";
import { doorLabelFor, ensureDoorKeyId } from "../doors/flags.ts";

export async function createKeyForDoor(wall: WallDocumentLike): Promise<ItemDocumentLike | null> {
  if (!wall.isDoor) {
    ui.notifications.warn(game.i18n.localize("WOLFSKEYS.WallConfig.NotADoor"));
    return null;
  }

  const keyId = await ensureDoorKeyId(wall);
  const label = doorLabelFor(wall);
  const name = game.i18n.format("WOLFSKEYS.Key.DefaultName", { label });
  const sceneId = wall.parent?.id ?? game.canvas?.scene?.id ?? "";
  const wallId = wall.id;

  const data: Record<string, unknown> = {
    name,
    type: "loot",
    img: KEY_ITEM_IMG,
    system: {
      description: {
        value: `<p>Opens: <strong>${label}</strong></p>`,
      },
      quantity: 1,
      weight: { value: 0.1, units: "lb" },
      price: { value: 0, denomination: "gp" },
      rarity: "",
      identified: true,
    },
    flags: {
      [MODULE_ID]: {
        [FLAG_KEY_ID]: keyId,
        [FLAG_SCENE_ID]: sceneId,
        [FLAG_WALL_ID]: wallId,
        [FLAG_DOOR_LABEL]: label,
      },
    },
  };

  const created = await Item.create(data, { renderSheet: true });
  const item = Array.isArray(created) ? created[0] : created;
  if (item) {
    ui.notifications.info(
      game.i18n.format("WOLFSKEYS.Key.Created", { name: item.name }),
    );
  }
  return item ?? null;
}
