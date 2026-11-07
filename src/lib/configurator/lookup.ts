import type {
  ConfigurationCategory,
  ConfigurationOption,
  OptionGroup,
  Vehicle,
} from "@/types/vehicle";
import type { SelectionValue } from "@/types/configuration";

export interface OptionLocation {
  category: ConfigurationCategory;
  group: OptionGroup;
  option: ConfigurationOption;
}

export interface GroupLocation {
  category: ConfigurationCategory;
  group: OptionGroup;
}

export function findGroup(vehicle: Vehicle, groupId: string): GroupLocation | undefined {
  for (const category of vehicle.categories) {
    const group = category.groups.find((g) => g.id === groupId);
    if (group) return { category, group };
  }
  return undefined;
}

/** Option IDs are unique within a vehicle, so a lookup by option ID is unambiguous. */
export function findOption(vehicle: Vehicle, optionId: string): OptionLocation | undefined {
  for (const category of vehicle.categories) {
    for (const group of category.groups) {
      const option = group.options.find((o) => o.id === optionId);
      if (option) return { category, group, option };
    }
  }
  return undefined;
}

export function listGroups(vehicle: Vehicle): GroupLocation[] {
  return vehicle.categories.flatMap((category) =>
    category.groups.map((group) => ({ category, group })),
  );
}

/** Returns the selected option IDs of a group as an array (empty when nothing is selected). */
export function getSelectedIds(selections: Record<string, SelectionValue>, groupId: string): string[] {
  const value = selections[groupId];
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

export function getAllSelectedIds(selections: Record<string, SelectionValue>): Set<string> {
  const ids = new Set<string>();
  for (const value of Object.values(selections)) {
    if (Array.isArray(value)) value.forEach((id) => ids.add(id));
    else if (value) ids.add(value);
  }
  return ids;
}

export function isOptionSelected(
  selections: Record<string, SelectionValue>,
  groupId: string,
  optionId: string,
): boolean {
  return getSelectedIds(selections, groupId).includes(optionId);
}
