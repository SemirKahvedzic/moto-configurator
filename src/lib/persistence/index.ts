import type { ConfigurationRepository } from "./ConfigurationRepository";
import { LocalStorageConfigurationRepository } from "./localStorageRepository";

let repository: ConfigurationRepository | undefined;

/**
 * Returns the active configuration repository. The demo uses localStorage;
 * a host application can inject its own implementation (e.g. API-backed)
 * through `setConfigurationRepository` before rendering the configurator.
 */
export function getConfigurationRepository(): ConfigurationRepository {
  if (!repository) repository = new LocalStorageConfigurationRepository();
  return repository;
}

export function setConfigurationRepository(custom: ConfigurationRepository): void {
  repository = custom;
}

export type { ConfigurationRepository, SaveConfigurationInput } from "./ConfigurationRepository";
export { LocalStorageConfigurationRepository } from "./localStorageRepository";
export { readDraft, writeDraft, clearDraft } from "./draftStorage";
