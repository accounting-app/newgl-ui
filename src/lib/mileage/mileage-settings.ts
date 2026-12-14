import { useCompanyData } from "@/lib/local-store/use-company-data";
import { DEFAULT_MILEAGE_RATE } from "@/lib/local-store/expenses-bills-types";
import { useCompany } from "@/lib/company/company-provider";
import { companyScopedKey } from "@/lib/local-store/use-local-collection";

export type Vehicle = { id: string; name: string };
export type MileageSettings = { vehicles: Vehicle[]; primaryVehicleId: string; favoriteLocations: string[]; ratePerMile: number };

export const DEFAULT_MILEAGE_SETTINGS: MileageSettings = { vehicles: [{ id: "default", name: "My vehicle" }], primaryVehicleId: "default", favoriteLocations: [], ratePerMile: DEFAULT_MILEAGE_RATE };

/** The primary vehicle, falling back to the first one (or the default name) so there is always something to show. */
export function primaryVehicle(settings: MileageSettings): Vehicle {
  return settings.vehicles.find((v) => v.id === settings.primaryVehicleId) ?? settings.vehicles[0] ?? DEFAULT_MILEAGE_SETTINGS.vehicles[0];
}

/** Removes a vehicle; the last one can't go, and the primary moves to the first left when it is removed. */
export function removeVehicle(settings: MileageSettings, id: string): MileageSettings {
  if (settings.vehicles.length <= 1) return settings;
  const vehicles = settings.vehicles.filter((v) => v.id !== id);
  return { ...settings, vehicles, primaryVehicleId: settings.primaryVehicleId === id ? vehicles[0].id : settings.primaryVehicleId };
}

/** Adds a favorite place once (case-insensitive), ignoring blanks. */
export function addFavorite(settings: MileageSettings, place: string): MileageSettings {
  const text = place.trim();
  if (!text || settings.favoriteLocations.some((p) => p.toLowerCase() === text.toLowerCase())) return settings;
  return { ...settings, favoriteLocations: [...settings.favoriteLocations, text] };
}

/** Mileage settings (vehicles, favorite places, rate), kept per company on the server. */
export function useMileageSettings() {
  const { activeCompany } = useCompany();
  const key = activeCompany ? companyScopedKey(activeCompany.name, "mileage-settings") : "newgl:phase1:pending:mileage-settings";
  const [stored, setStored] = useCompanyData<MileageSettings>(key, DEFAULT_MILEAGE_SETTINGS);
  // A file saved by an older version may miss fields.
  const settings: MileageSettings = { ...DEFAULT_MILEAGE_SETTINGS, ...stored };
  return [settings, setStored] as const;
}
