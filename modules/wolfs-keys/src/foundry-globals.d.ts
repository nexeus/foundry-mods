declare const Hooks: {
  once(hook: string, fn: (...args: unknown[]) => void): number;
  on(hook: string, fn: (...args: unknown[]) => void): number;
  off(hook: string, fn: (...args: unknown[]) => void): void;
  call(hook: string, ...args: unknown[]): boolean;
  callAll(hook: string, ...args: unknown[]): boolean;
};

declare const CONST: {
  WALL_DOOR_STATES: { CLOSED: 0; OPEN: 1; LOCKED: 2 };
  WALL_DOOR_TYPES: { NONE: 0; DOOR: 1; SECRET: 2 };
};

declare const foundry: {
  utils: {
    randomID(length?: number): string;
    deepClone<T>(obj: T): T;
    getProperty(obj: object, path: string): unknown;
    setProperty(obj: object, path: string, value: unknown): boolean;
    expandObject(obj: object): object;
  };
  canvas: {
    containers: {
      DoorControl: {
        prototype: {
          _onMouseDown(event: unknown): unknown;
          _onRightDown(event: unknown): unknown;
          wall: {
            document: WallDocumentLike;
            center: { x: number; y: number };
          };
        };
      };
    };
  };
  applications: {
    api: {
      DialogV2: {
        wait(config: Record<string, unknown>): Promise<unknown>;
        confirm(config: Record<string, unknown>): Promise<boolean>;
        prompt(config: Record<string, unknown>): Promise<unknown>;
      };
    };
  };
};

interface WallDocumentLike {
  id: string;
  uuid: string;
  door: number;
  ds: number;
  isDoor: boolean;
  c?: number[];
  levels?: unknown;
  elevation?: number;
  parent: { id: string; name: string } | null;
  object?: { center?: { x: number; y: number } } | null;
  getFlag(scope: string, key: string): unknown;
  setFlag(scope: string, key: string, value: unknown): Promise<WallDocumentLike>;
  unsetFlag?(scope: string, key: string): Promise<WallDocumentLike>;
  update(data: Record<string, unknown>): Promise<WallDocumentLike | undefined>;
}

interface ItemDocumentLike {
  id: string;
  uuid: string;
  name: string;
  type: string;
  img: string;
  actor: ActorDocumentLike | null;
  getFlag(scope: string, key: string): unknown;
  setFlag(scope: string, key: string, value: unknown): Promise<ItemDocumentLike>;
  toObject(): Record<string, unknown>;
  use?(
    config?: Record<string, unknown>,
    dialog?: Record<string, unknown>,
    message?: Record<string, unknown>,
  ): Promise<unknown>;
}

interface ActorDocumentLike {
  id: string;
  uuid: string;
  name: string;
  items: CollectionLike<ItemDocumentLike>;
  system: {
    tools?: Record<string, { value?: number; prof?: { hasProficiency?: boolean } }>;
  };
  getActiveTokens(linked?: boolean, document?: boolean): TokenDocumentLike[];
  rollToolCheck?(
    config?: Record<string, unknown>,
    dialog?: Record<string, unknown>,
    message?: Record<string, unknown>,
  ): Promise<Array<{ total: number }> | null>;
}

interface TokenDocumentLike {
  id: string;
  uuid: string;
  name: string;
  actor: ActorDocumentLike | null;
  center: { x: number; y: number };
  level?: string | null;
  elevation?: number;
  document?: { level?: string | null; elevation?: number } | null;
  object?: { center: { x: number; y: number } } | null;
}

interface CollectionLike<T> {
  contents: T[];
  get(id: string): T | undefined;
  find(predicate: (item: T) => boolean): T | undefined;
  filter(predicate: (item: T) => boolean): T[];
  [Symbol.iterator](): Iterator<T>;
}

interface UserLike {
  id: string;
  isGM: boolean;
  active: boolean;
  character: ActorDocumentLike | null;
}

interface GameLike {
  modules: {
    get(id: string): { active: boolean; api?: unknown } | undefined;
  };
  system: { id: string };
  user: UserLike;
  users: CollectionLike<UserLike>;
  actors: CollectionLike<ActorDocumentLike>;
  scenes: CollectionLike<{
    id: string;
    name: string;
    walls: CollectionLike<WallDocumentLike>;
    lights?: CollectionLike<{ id: string }>;
    createEmbeddedDocuments?(
      type: string,
      data: object[],
      options?: object,
    ): Promise<Array<{ id: string }>>;
    deleteEmbeddedDocuments?(
      type: string,
      ids: string[],
      options?: object,
    ): Promise<unknown>;
  }>;
  time?: { worldTime: number };
  canvas: {
    ready: boolean;
    scene: {
      id: string;
      name: string;
      walls: CollectionLike<WallDocumentLike>;
      grid: { size: number };
      lights?: CollectionLike<{ id: string }>;
      createEmbeddedDocuments?(
        type: string,
        data: object[],
        options?: object,
      ): Promise<Array<{ id: string }>>;
      deleteEmbeddedDocuments?(
        type: string,
        ids: string[],
        options?: object,
      ): Promise<unknown>;
    } | null;
    grid: { size: number; distance: number };
    level?: { id?: string } | null;
    inferLevelFromElevation?(
      elevation: number,
      options?: { levels?: Set<string> },
    ): { id?: string } | null;
    controls?: { doors?: { children?: unknown[] } };
    tokens: {
      controlled: Array<{
        document: TokenDocumentLike;
        center: { x: number; y: number };
        actor: ActorDocumentLike | null;
        level?: string | null;
        elevation?: number;
      }>;
    };
  };
  i18n: {
    localize(key: string): string;
    format(key: string, data?: Record<string, unknown>): string;
  };
  socket: {
    on(event: string, handler: (data: unknown, userId?: string) => void): void;
    emit(event: string, data: unknown): void;
  };
  settings: {
    register(namespace: string, key: string, data: Record<string, unknown>): void;
    get(namespace: string, key: string): unknown;
  };
}

declare const game: GameLike;

declare const ui: {
  notifications: {
    info(message: string, options?: object): void;
    warn(message: string, options?: object): void;
    error(message: string, options?: object): void;
  };
};

declare const CONFIG: Record<string, unknown>;

declare const Item: {
  create(
    data: Record<string, unknown> | Array<Record<string, unknown>>,
    options?: Record<string, unknown>,
  ): Promise<ItemDocumentLike | ItemDocumentLike[] | undefined>;
};

declare const ChatMessage: {
  create(data: Record<string, unknown>): Promise<unknown>;
  getSpeaker(options?: { actor?: ActorDocumentLike }): Record<string, unknown>;
};

interface FoundryConfigApp {
  document: WallDocumentLike;
  element: HTMLElement;
}
