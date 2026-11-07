import type { SavedConfiguration } from "@/types/configuration";
import { savedConfigurationListSchema } from "@/lib/configurator/validation";
import type { ConfigurationRepository, SaveConfigurationInput } from "./ConfigurationRepository";

const STORAGE_KEY = "apex:saved-configurations:v1";

function generateId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `cfg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function getStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function readAll(): SavedConfiguration[] {
  const storage = getStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = savedConfigurationListSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

function writeAll(items: SavedConfiguration[]): void {
  const storage = getStorage();
  if (!storage) throw new Error("Browser storage is not available.");
  storage.setItem(STORAGE_KEY, JSON.stringify(items));
}

/**
 * DEMO persistence: configurations are stored in the browser's localStorage
 * only. They are not synced to a server and are lost when site data is cleared.
 */
export class LocalStorageConfigurationRepository implements ConfigurationRepository {
  readonly storageLabel = "this browser";
  readonly isServerBacked = false;

  async list(vehicleId?: string): Promise<SavedConfiguration[]> {
    const all = readAll().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return vehicleId ? all.filter((item) => item.configuration.vehicleId === vehicleId) : all;
  }

  async get(id: string): Promise<SavedConfiguration | undefined> {
    return readAll().find((item) => item.id === id);
  }

  async save(input: SaveConfigurationInput): Promise<SavedConfiguration> {
    const saved: SavedConfiguration = {
      id: generateId(),
      name: input.name.trim() || "Untitled configuration",
      createdAt: new Date().toISOString(),
      configuration: input.configuration,
      totalPrice: input.totalPrice,
      currency: input.currency,
    };
    writeAll([saved, ...readAll()]);
    return saved;
  }

  async delete(id: string): Promise<void> {
    writeAll(readAll().filter((item) => item.id !== id));
  }
}
