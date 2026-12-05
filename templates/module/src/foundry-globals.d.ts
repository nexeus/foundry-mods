/**
 * Minimal Foundry globals so TypeScript compiles without a full type package.
 * Replace or extend with community Foundry types when you pin a v14 set.
 */

declare const Hooks: {
  once(hook: string, fn: (...args: unknown[]) => void): number;
  on(hook: string, fn: (...args: unknown[]) => void): number;
  off(hook: string, fn: (...args: unknown[]) => void): void;
  call(hook: string, ...args: unknown[]): boolean;
  callAll(hook: string, ...args: unknown[]): boolean;
};

declare const game: {
  modules: Map<string, { id: string; active: boolean }>;
  settings: {
    register(
      namespace: string,
      key: string,
      data: Record<string, unknown>,
    ): void;
    get(namespace: string, key: string): unknown;
    set(namespace: string, key: string, value: unknown): Promise<unknown>;
  };
  i18n: {
    localize(key: string): string;
    format(key: string, data?: Record<string, unknown>): string;
  };
};

declare const ui: {
  notifications: {
    info(message: string): void;
    warn(message: string): void;
    error(message: string): void;
  };
};

interface FoundryModuleConfig {
  id: string;
  title: string;
}

declare const CONFIG: {
  [key: string]: unknown;
};
