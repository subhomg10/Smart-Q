/* SMART-Q location constants. This prototype operates from the SMC Head Office
   only; borough and satellite-office selectors are intentionally excluded. */

import type { SMCOfficeLocation } from '@/types/domain';
import { demoLocations } from './smc-catalog';

export { demoLocations };

export const LOCATION_SELECTOR_OPTIONS: Array<{
  value: string;
  label: string;
  type: SMCOfficeLocation['type'];
  wards?: number[];
}> = demoLocations.map((location) => ({
  value: location.id,
  label: location.name,
  type: location.type,
  wards: location.wards,
}));

export const HEAD_OFFICE_ID = 'head-office';
export const BOROUGH_IDS: string[] = [];

export function locationById(id: string): SMCOfficeLocation | undefined {
  if (id === HEAD_OFFICE_ID) {
    return demoLocations[0];
  }
  return undefined;
}
