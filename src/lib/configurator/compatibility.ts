import type { CompatibilityRule, OptionGroup, Vehicle } from "@/types/vehicle";
import type { ConfigurationAdjustment, SelectionValue } from "@/types/configuration";
import { findOption, getAllSelectedIds, getSelectedIds } from "./lookup";
import { getDefaultSelection } from "./defaults";

export interface RuleApplicationResult {
  selections: Record<string, SelectionValue>;
  adjustments: ConfigurationAdjustment[];
}

const MAX_ITERATIONS = 20;

function optionName(vehicle: Vehicle, optionId: string): string {
  return findOption(vehicle, optionId)?.option.name ?? optionId;
}

function describeRule(vehicle: Vehicle, rule: CompatibilityRule): string {
  if (rule.message) return rule.message;
  if (rule.type === "requires") {
    return `${optionName(vehicle, rule.optionId)} requires ${optionName(vehicle, rule.requires)}.`;
  }
  return `${optionName(vehicle, rule.optionId)} is not compatible with ${optionName(vehicle, rule.excludes)}.`;
}

/** Human-readable constraints for an option, used for tooltips / hints in the UI. */
export function getOptionConstraints(vehicle: Vehicle, optionId: string): string[] {
  const hints: string[] = [];
  for (const rule of vehicle.rules) {
    if (rule.type === "requires" && rule.optionId === optionId) {
      hints.push(`Requires ${optionName(vehicle, rule.requires)}`);
    } else if (rule.type === "excludes") {
      if (rule.optionId === optionId) hints.push(`Not available with ${optionName(vehicle, rule.excludes)}`);
      else if (rule.excludes === optionId) hints.push(`Not available with ${optionName(vehicle, rule.optionId)}`);
    }
  }
  return hints;
}

/**
 * `true` when nothing in the current selections rules the option out: every
 * option it `requires` is selected (or belongs to the option's own group) and
 * no selected option `excludes` it.
 */
export function isOptionCompatible(
  vehicle: Vehicle,
  selections: Record<string, SelectionValue>,
  optionId: string,
  ignoreGroupId?: string,
): boolean {
  const selected = getAllSelectedIds(selections);
  for (const rule of vehicle.rules) {
    if (rule.type === "requires") {
      if (rule.optionId !== optionId || selected.has(rule.requires)) continue;
      const requirementGroup = findOption(vehicle, rule.requires)?.group.id;
      if (requirementGroup && requirementGroup !== ignoreGroupId) return false;
    } else if (rule.optionId === optionId && selected.has(rule.excludes)) {
      return false;
    } else if (rule.excludes === optionId && selected.has(rule.optionId)) {
      return false;
    }
  }
  return true;
}

/**
 * Picks a replacement for a required single-select group after one of its
 * options was removed: the group default when allowed and compatible with the
 * other selections, else the first compatible option, else the first option
 * that is not blocked.
 */
function pickFallback(
  vehicle: Vehicle,
  group: OptionGroup,
  blocked: Set<string>,
  selections: Record<string, SelectionValue>,
): string | undefined {
  const def = getDefaultSelection(vehicle, group);
  const defaultId = Array.isArray(def) ? def[0] : def;
  const usable = (id: string) => !blocked.has(id) && isOptionCompatible(vehicle, selections, id, group.id);
  if (defaultId && usable(defaultId)) return defaultId;
  return (group.options.find((o) => usable(o.id)) ?? group.options.find((o) => !blocked.has(o.id)))?.id;
}

/**
 * Applies the vehicle's compatibility rules to a set of selections until it is
 * stable. `pinnedOptionId` is the option the user just chose — it is never
 * removed automatically; conflicting selections are adjusted instead.
 */
export function applyRules(
  vehicle: Vehicle,
  input: Record<string, SelectionValue>,
  pinnedOptionId?: string,
): RuleApplicationResult {
  const selections: Record<string, SelectionValue> = { ...input };
  const adjustments: ConfigurationAdjustment[] = [];
  /** Options removed by a rule in this run; they must not be re-added or used as fallback. */
  const blocked = new Set<string>();

  const select = (optionId: string, reason: string): boolean => {
    const location = findOption(vehicle, optionId);
    if (!location) return false;
    const { group } = location;
    if (group.selection === "multiple") {
      const current = getSelectedIds(selections, group.id);
      if (current.includes(optionId)) return false;
      selections[group.id] = [...current, optionId];
    } else {
      const previous = selections[group.id];
      if (previous === optionId) return false;
      if (typeof previous === "string") {
        blocked.add(previous);
        adjustments.push({
          type: "auto-deselected",
          groupId: group.id,
          optionId: previous,
          optionName: optionName(vehicle, previous),
          reason,
        });
      }
      selections[group.id] = optionId;
    }
    adjustments.push({ type: "auto-selected", groupId: group.id, optionId, optionName: optionName(vehicle, optionId), reason });
    return true;
  };

  const deselect = (optionId: string, reason: string): boolean => {
    const location = findOption(vehicle, optionId);
    if (!location) return false;
    const { group } = location;
    const current = getSelectedIds(selections, group.id);
    if (!current.includes(optionId)) return false;
    blocked.add(optionId);
    adjustments.push({ type: "auto-deselected", groupId: group.id, optionId, optionName: optionName(vehicle, optionId), reason });

    if (group.selection === "multiple") {
      selections[group.id] = current.filter((id) => id !== optionId);
      return true;
    }
    if (!group.required) {
      delete selections[group.id];
      return true;
    }
    const fallback = pickFallback(vehicle, group, blocked, selections);
    if (fallback) {
      selections[group.id] = fallback;
      adjustments.push({ type: "auto-selected", groupId: group.id, optionId: fallback, optionName: optionName(vehicle, fallback), reason });
    } else {
      delete selections[group.id];
    }
    return true;
  };

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    let changed = false;
    for (const rule of vehicle.rules) {
      const selected = getAllSelectedIds(selections);
      const reason = describeRule(vehicle, rule);

      if (rule.type === "requires") {
        if (!selected.has(rule.optionId) || selected.has(rule.requires)) continue;
        const requirementLocation = findOption(vehicle, rule.requires);
        const requirementGroupIds = requirementLocation
          ? getSelectedIds(selections, requirementLocation.group.id)
          : [];
        const userReplacedRequirement = pinnedOptionId !== undefined && requirementGroupIds.includes(pinnedOptionId);
        const dependentIsPinned = pinnedOptionId === rule.optionId;

        if (blocked.has(rule.requires) || (userReplacedRequirement && !dependentIsPinned)) {
          changed = deselect(rule.optionId, reason) || changed;
        } else {
          changed = select(rule.requires, reason) || changed;
        }
        continue;
      }

      // excludes
      if (!selected.has(rule.optionId) || !selected.has(rule.excludes)) continue;
      const victim = pinnedOptionId === rule.excludes ? rule.optionId : rule.excludes;
      changed = deselect(victim, reason) || changed;
    }
    if (!changed) break;
  }

  return { selections, adjustments };
}
