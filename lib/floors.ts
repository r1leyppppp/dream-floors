import type { FloorRecord, FloorStatus } from "./types";

export const SLOT_LIMIT = 400;
export const ELEVATOR_PAGE_SIZE = 9;
export const DIRECTORY_BATCH = 6;
export const VACANT_BATCH = 12;

export function openedFloorCount(floors: FloorRecord[]): number {
  return floors.filter((floor) => floor.status !== "draft").length;
}

export function draftFloorCount(floors: FloorRecord[]): number {
  return floors.filter((floor) => floor.status === "draft").length;
}

export function displaySlots(floors: FloorRecord[]): number[] {
  const occupied = Array.from(new Set(floors.map((floor) => floor.slot))).sort((a, b) => a - b);
  const occupiedSet = new Set(occupied);
  const last = occupied[occupied.length - 1] ?? 0;
  const vacantTarget = Math.max(0, openedFloorCount(floors) + 6 - draftFloorCount(floors));
  const slots = new Set(occupied);
  let vacancies = 0;
  // Freed slots inside the building stay writable instead of being skipped.
  for (let slot = 1; slot <= last && vacancies < vacantTarget; slot += 1) {
    if (occupiedSet.has(slot)) continue;
    slots.add(slot);
    vacancies += 1;
  }
  let next = last + 1;
  while (next <= SLOT_LIMIT && vacancies < vacantTarget) {
    slots.add(next);
    vacancies += 1;
    next += 1;
  }
  return Array.from(slots).sort((a, b) => a - b);
}

export function vacantSlots(floors: FloorRecord[]): number[] {
  const occupied = new Set(floors.map((floor) => floor.slot));
  return displaySlots(floors).filter((slot) => !occupied.has(slot));
}

export function buildingStatus(floors: FloorRecord[]): FloorStatus {
  if (floors.some((floor) => floor.status === "submitted")) return "submitted";
  if (floors.some((floor) => floor.status === "approved")) return "approved";
  if (floors.some((floor) => floor.status === "rejected")) return "rejected";
  if (floors.some((floor) => floor.status === "open")) return "open";
  return "draft";
}

export function slotLabel(slot: number): string {
  return String(slot).padStart(2, "0");
}
