/**
 * Geographic region classification for Israeli areas.
 * Uses lat/lng from AREA_COORDS to group ~1400 areas into ~15 regions.
 */

const REGION_DEFS = [
  { name: 'רמת הגולן',        color: '#7e57c2', center: [32.95, 35.75] },
  { name: 'גליל עליון',       color: '#5c6bc0', center: [33.10, 35.50] },
  { name: 'גליל מערבי',       color: '#42a5f5', center: [32.95, 35.15] },
  { name: 'חיפה והקריות',     color: '#26a69a', center: [32.78, 35.00] },
  { name: 'עמק יזרעאל',      color: '#66bb6a', center: [32.65, 35.30] },
  { name: 'חוף הכרמל',       color: '#26c6da', center: [32.50, 34.92] },
  { name: 'השרון',            color: '#29b6f6', center: [32.30, 34.85] },
  { name: 'גוש דן',          color: '#ef5350', center: [32.07, 34.82] },
  { name: 'יהודה ושומרון',    color: '#8d6e63', center: [32.10, 35.25] },
  { name: 'שפלה ומישור החוף', color: '#ffa726', center: [31.80, 34.80] },
  { name: 'ירושלים',          color: '#ab47bc', center: [31.78, 35.20] },
  { name: 'עוטף עזה',        color: '#ec407a', center: [31.40, 34.45] },
  { name: 'נגב צפוני',       color: '#ffca28', center: [31.25, 34.80] },
  { name: 'נגב דרומי / אילת', color: '#ff7043', center: [30.30, 34.90] },
];

function classifyRegion(lat, lng) {
  if (lng >= 35.55 && lat >= 32.70) return 'רמת הגולן';
  if (lat >= 33.00) return 'גליל עליון';
  if (lat >= 32.85 && lng < 35.55) return 'גליל מערבי';
  if (lat >= 32.70 && lat < 32.88 && lng < 35.15) return 'חיפה והקריות';
  if (lat >= 32.50 && lat < 32.85 && lng >= 35.10) return 'עמק יזרעאל';
  if (lat >= 32.35 && lat < 32.70 && lng < 35.10) return 'חוף הכרמל';
  if (lat >= 32.15 && lat < 32.50 && lng < 35.00) return 'השרון';
  if (lat >= 31.93 && lat < 32.18 && lng < 34.95) return 'גוש דן';
  if (lat >= 31.70 && lat < 32.55 && lng >= 35.00) return 'יהודה ושומרון';
  if (lat >= 31.70 && lat < 31.90 && lng >= 35.10 && lng < 35.35) return 'ירושלים';
  if (lat >= 31.55 && lat < 31.95 && lng < 35.00) return 'שפלה ומישור החוף';
  if (lat >= 31.20 && lat < 31.60 && lng < 34.65) return 'עוטף עזה';
  if (lat >= 31.00 && lat < 31.70) return 'נגב צפוני';
  return 'נגב דרומי / אילת';
}

function getAlertRegion(areaName) {
  const coords = getAreaCoords(areaName);
  if (!coords) return 'לא מזוהה';
  return classifyRegion(coords[0], coords[1]);
}

function getRegionDef(regionName) {
  return REGION_DEFS.find(r => r.name === regionName) || { name: regionName, color: '#999', center: [31.5, 35.0] };
}
