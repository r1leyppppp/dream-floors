export const FEATURED_BUILDING_ID = "8a7955b5-d7fb-41c2-b903-8f0327a8c925";

export function isFeaturedBuildingId(buildingId: string): boolean {
  return buildingId === FEATURED_BUILDING_ID;
}