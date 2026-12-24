import { ALL_APPS_CATEGORIES, PRIMARY_NAV_CATEGORIES } from "@/constants/apps";
import type { NavPreferences } from "@/lib/services/bookmarks-service";

const PRIMARY = new Set(PRIMARY_NAV_CATEGORIES.map((entry) => entry.id));
const RAIL_LABELS = new Map(PRIMARY_NAV_CATEGORIES.map((entry) => [entry.id, entry.railLabel]));

/** Every app in my order, each marked shown or hidden on the rail; unsaved ones keep the default. */
export function navApps(prefs: NavPreferences) {
  const saved = new Map(prefs.apps.map((app, index) => [app.id, { ...app, index }]));
  return ALL_APPS_CATEGORIES.map((category, index) => ({
    category,
    railLabel: RAIL_LABELS.get(category.id) ?? category.label,
    visible: saved.get(category.id)?.visible ?? PRIMARY.has(category.id),
    order: saved.get(category.id)?.index ?? prefs.apps.length + index
  })).sort((a, b) => a.order - b.order);
}
