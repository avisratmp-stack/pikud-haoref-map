/**
 * Israeli drone no-fly zones.
 * Sources: CAAI regulations, ICD (icd.org.il), public airport data.
 * Types: airport (2km buffer), military (3km), nuclear (5km),
 *        government (1km), prison (1km), border (zone).
 */
const NO_FLY_ZONES = [
  // ===== Civilian Airports =====
  { name: "נתב\"ג - Ben Gurion", type: "airport", lat: 32.0114, lng: 34.8867, radius: 5000 },
  { name: "שדה תעופה רמון", type: "airport", lat: 29.7268, lng: 35.0186, radius: 4000 },
  { name: "שדה תעופה חיפה", type: "airport", lat: 32.8094, lng: 35.0431, radius: 3000 },
  { name: "שדה דב (אזור סגור)", type: "airport", lat: 32.1147, lng: 34.7822, radius: 2500 },
  { name: "הרצליה שדה תעופה", type: "airport", lat: 32.1808, lng: 34.8347, radius: 2000 },
  { name: "שדה תעופה ראש פינה", type: "airport", lat: 32.9810, lng: 35.5718, radius: 2000 },
  { name: "שדה תעופה אילת (ישן)", type: "airport", lat: 29.5613, lng: 34.9600, radius: 2000 },
  { name: "שדה תעופה בר יהודה", type: "airport", lat: 31.7640, lng: 35.3889, radius: 2000 },
  { name: "מנחת הרצליה", type: "airport", lat: 32.1808, lng: 34.8347, radius: 2000 },
  { name: "שדה תעופה מגידו", type: "airport", lat: 32.5973, lng: 35.2286, radius: 2000 },

  // ===== Military Airfields =====
  { name: "בסיס רמת דוד", type: "military", lat: 32.6651, lng: 35.1795, radius: 4000 },
  { name: "בסיס חצור", type: "military", lat: 31.7625, lng: 34.7272, radius: 4000 },
  { name: "בסיס נבטים", type: "military", lat: 31.2083, lng: 35.0123, radius: 5000 },
  { name: "בסיס חצרים", type: "military", lat: 31.2347, lng: 34.6622, radius: 4000 },
  { name: "בסיס פלמחים", type: "military", lat: 31.8981, lng: 34.6908, radius: 5000 },
  { name: "בסיס תל נוף", type: "military", lat: 31.8394, lng: 34.8194, radius: 4000 },
  { name: "בסיס עובדה", type: "military", lat: 29.9403, lng: 34.9358, radius: 4000 },
  { name: "בסיס סדה דב (צבאי)", type: "military", lat: 32.1150, lng: 34.7825, radius: 3000 },
  { name: "מחנה רבין", type: "military", lat: 32.0750, lng: 34.7900, radius: 2000 },
  { name: "בסיס צאלים", type: "military", lat: 31.1350, lng: 34.5950, radius: 4000 },

  // ===== Nuclear / High-Security =====
  { name: "הכור בדימונה", type: "nuclear", lat: 31.0014, lng: 35.1447, radius: 6000 },
  { name: "מרכז מחקר נחל שורק", type: "nuclear", lat: 31.7083, lng: 34.7250, radius: 4000 },

  // ===== Government / Sensitive Sites =====
  { name: "הכנסת", type: "government", lat: 31.7764, lng: 35.2053, radius: 1500 },
  { name: "בית ראש הממשלה", type: "government", lat: 31.7717, lng: 35.2219, radius: 1000 },
  { name: "הקריה - מטה צה\"ל", type: "government", lat: 32.0747, lng: 34.7893, radius: 2000 },
  { name: "משרד הביטחון", type: "government", lat: 32.0740, lng: 34.7870, radius: 1500 },
  { name: "בית הנשיא", type: "government", lat: 31.7747, lng: 35.2128, radius: 1000 },
  { name: "מתחם משרד רוה\"מ ירושלים", type: "government", lat: 31.7800, lng: 35.2025, radius: 1000 },

  // ===== Prisons =====
  { name: "כלא שאטה", type: "prison", lat: 32.4850, lng: 35.4950, radius: 1000 },
  { name: "כלא גלבוע", type: "prison", lat: 32.4690, lng: 35.4230, radius: 1000 },
  { name: "כלא מגידו", type: "prison", lat: 32.5850, lng: 35.1870, radius: 1000 },
  { name: "כלא רמון", type: "prison", lat: 30.6150, lng: 34.7920, radius: 1000 },
  { name: "כלא נפחא", type: "prison", lat: 30.9550, lng: 34.7300, radius: 1000 },
  { name: "כלא קציעות", type: "prison", lat: 31.0970, lng: 34.5190, radius: 1000 },
  { name: "כלא איילון (רמלה)", type: "prison", lat: 31.9253, lng: 34.8664, radius: 1000 },
  { name: "כלא אופר", type: "prison", lat: 31.8900, lng: 35.1700, radius: 1000 },
  { name: "כלא השרון", type: "prison", lat: 32.2900, lng: 34.9100, radius: 1000 },
  { name: "כלא דמון", type: "prison", lat: 32.7200, lng: 35.0500, radius: 1000 },
  { name: "כלא צלמון", type: "prison", lat: 32.8150, lng: 35.2900, radius: 1000 },

  // ===== Power Stations =====
  { name: "תחנת כוח אורות רבין (חדרה)", type: "power", lat: 32.4750, lng: 34.8750, radius: 1500 },
  { name: "תחנת כוח רוטנברג (אשקלון)", type: "power", lat: 31.6428, lng: 34.5328, radius: 1500 },
  { name: "תחנת כוח רידינג (ת\"א)", type: "power", lat: 32.1020, lng: 34.7640, radius: 1500 },
  { name: "תחנת כוח אשכול (אשדוד)", type: "power", lat: 31.7820, lng: 34.6230, radius: 1500 },
  { name: "תחנת כוח חגית", type: "power", lat: 32.5450, lng: 34.9600, radius: 1500 },

  // ===== Border Buffer Zones (representative points along borders) =====
  // Gaza border
  { name: "אזור חיץ גבול עזה צפון", type: "border", lat: 31.5500, lng: 34.5000, radius: 8000 },
  { name: "אזור חיץ גבול עזה מרכז", type: "border", lat: 31.4200, lng: 34.4000, radius: 8000 },
  { name: "אזור חיץ גבול עזה דרום", type: "border", lat: 31.2500, lng: 34.3000, radius: 8000 },
  // Lebanon border
  { name: "אזור חיץ גבול לבנון מערב", type: "border", lat: 33.0900, lng: 35.1500, radius: 8000 },
  { name: "אזור חיץ גבול לבנון מרכז", type: "border", lat: 33.1500, lng: 35.4000, radius: 8000 },
  { name: "אזור חיץ גבול לבנון מזרח", type: "border", lat: 33.2500, lng: 35.6500, radius: 8000 },
  // Syria border (Golan)
  { name: "אזור חיץ גבול סוריה צפון", type: "border", lat: 33.1500, lng: 35.8000, radius: 8000 },
  { name: "אזור חיץ גבול סוריה מרכז", type: "border", lat: 32.9500, lng: 35.8500, radius: 8000 },
  { name: "אזור חיץ גבול סוריה דרום", type: "border", lat: 32.7500, lng: 35.8000, radius: 8000 },
];

const NFZ_TYPE_STYLES = {
  airport:    { color: '#1565c0', fillColor: '#42a5f5', label: 'שדה תעופה' },
  military:   { color: '#b71c1c', fillColor: '#ef5350', label: 'בסיס צבאי' },
  nuclear:    { color: '#f57f17', fillColor: '#ffee58', label: 'אתר גרעיני' },
  government: { color: '#4a148c', fillColor: '#ab47bc', label: 'אתר ממשלתי' },
  prison:     { color: '#37474f', fillColor: '#78909c', label: 'כלא' },
  power:      { color: '#e65100', fillColor: '#ff9800', label: 'תחנת כוח' },
  border:     { color: '#880e4f', fillColor: '#e91e63', label: 'אזור גבול' },
};
