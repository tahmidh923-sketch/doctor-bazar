export interface BdDistrict {
  id: string;
  nameBn: string;
  nameEn: string;
  divisionBn: string;
  divisionEn: string;
  lat: number;
  lng: number;
}

export interface SavedLocation {
  districtId: string;
  labelBn: string;
  labelEn: string;
  source: 'gps' | 'manual';
  lat?: number;
  lng?: number;
  updatedAt: string;
}

export const SAVED_LOCATION_KEY = 'bk_selected_location_v1';

export const BD_DISTRICTS: BdDistrict[] = [
  // Dhaka Division (13)
  { id: 'dhaka', nameBn: 'ঢাকা', nameEn: 'Dhaka', divisionBn: 'ঢাকা বিভাগ', divisionEn: 'Dhaka', lat: 23.8103, lng: 90.4125 },
  { id: 'gazipur', nameBn: 'গাজীপুর', nameEn: 'Gazipur', divisionBn: 'ঢাকা বিভাগ', divisionEn: 'Dhaka', lat: 23.9999, lng: 90.4203 },
  { id: 'narayanganj', nameBn: 'নারায়ণগঞ্জ', nameEn: 'Narayanganj', divisionBn: 'ঢাকা বিভাগ', divisionEn: 'Dhaka', lat: 23.6238, lng: 90.5 },
  { id: 'tangail', nameBn: 'টাঙ্গাইল', nameEn: 'Tangail', divisionBn: 'ঢাকা বিভাগ', divisionEn: 'Dhaka', lat: 24.2513, lng: 89.9167 },
  { id: 'manikganj', nameBn: 'মানিকগঞ্জ', nameEn: 'Manikganj', divisionBn: 'ঢাকা বিভাগ', divisionEn: 'Dhaka', lat: 23.8617, lng: 90.0003 },
  { id: 'munshiganj', nameBn: 'মুন্সীগঞ্জ', nameEn: 'Munshiganj', divisionBn: 'ঢাকা বিভাগ', divisionEn: 'Dhaka', lat: 23.5422, lng: 90.5305 },
  { id: 'narsingdi', nameBn: 'নরসিংদী', nameEn: 'Narsingdi', divisionBn: 'ঢাকা বিভাগ', divisionEn: 'Dhaka', lat: 23.9322, lng: 90.7154 },
  { id: 'faridpur', nameBn: 'ফরিদপুর', nameEn: 'Faridpur', divisionBn: 'ঢাকা বিভাগ', divisionEn: 'Dhaka', lat: 23.6071, lng: 89.8429 },
  { id: 'gopalganj', nameBn: 'গোপালগঞ্জ', nameEn: 'Gopalganj', divisionBn: 'ঢাকা বিভাগ', divisionEn: 'Dhaka', lat: 23.0051, lng: 89.8266 },
  { id: 'madaripur', nameBn: 'মাদারীপুর', nameEn: 'Madaripur', divisionBn: 'ঢাকা বিভাগ', divisionEn: 'Dhaka', lat: 23.1641, lng: 90.1897 },
  { id: 'rajbari', nameBn: 'রাজবাড়ী', nameEn: 'Rajbari', divisionBn: 'ঢাকা বিভাগ', divisionEn: 'Dhaka', lat: 23.7574, lng: 89.6445 },
  { id: 'shariatpur', nameBn: 'শরীয়তপুর', nameEn: 'Shariatpur', divisionBn: 'ঢাকা বিভাগ', divisionEn: 'Dhaka', lat: 23.2423, lng: 90.4348 },
  { id: 'kishoreganj', nameBn: 'কিশোরগঞ্জ', nameEn: 'Kishoreganj', divisionBn: 'ঢাকা বিভাগ', divisionEn: 'Dhaka', lat: 24.4449, lng: 90.7766 },

  // Barishal Division (6)
  { id: 'barishal', nameBn: 'বরিশাল', nameEn: 'Barishal', divisionBn: 'বরিশাল বিভাগ', divisionEn: 'Barishal', lat: 22.701, lng: 90.3535 },
  { id: 'bhola', nameBn: 'ভোলা', nameEn: 'Bhola', divisionBn: 'বরিশাল বিভাগ', divisionEn: 'Barishal', lat: 22.6859, lng: 90.6482 },
  { id: 'patuakhali', nameBn: 'পটুয়াখালী', nameEn: 'Patuakhali', divisionBn: 'বরিশাল বিভাগ', divisionEn: 'Barishal', lat: 22.3596, lng: 90.3299 },
  { id: 'pirojpur', nameBn: 'পিরোজপুর', nameEn: 'Pirojpur', divisionBn: 'বরিশাল বিভাগ', divisionEn: 'Barishal', lat: 22.5841, lng: 89.972 },
  { id: 'jhalokati', nameBn: 'ঝালকাঠি', nameEn: 'Jhalokati', divisionBn: 'বরিশাল বিভাগ', divisionEn: 'Barishal', lat: 22.6406, lng: 90.1987 },
  { id: 'barguna', nameBn: 'বরগুনা', nameEn: 'Barguna', divisionBn: 'বরিশাল বিভাগ', divisionEn: 'Barishal', lat: 22.1592, lng: 90.1256 },

  // Chattogram Division (11)
  { id: 'chattogram', nameBn: 'চট্টগ্রাম', nameEn: 'Chattogram', divisionBn: 'চট্টগ্রাম বিভাগ', divisionEn: 'Chattogram', lat: 22.3569, lng: 91.7832 },
  { id: 'coxsbazar', nameBn: 'কক্সবাজার', nameEn: "Cox's Bazar", divisionBn: 'চট্টগ্রাম বিভাগ', divisionEn: 'Chattogram', lat: 21.4272, lng: 92.0058 },
  { id: 'cumilla', nameBn: 'কুমিল্লা', nameEn: 'Cumilla', divisionBn: 'চট্টগ্রাম বিভাগ', divisionEn: 'Chattogram', lat: 23.4607, lng: 91.1809 },
  { id: 'brahmanbaria', nameBn: 'ব্রাহ্মণবাড়িয়া', nameEn: 'Brahmanbaria', divisionBn: 'চট্টগ্রাম বিভাগ', divisionEn: 'Chattogram', lat: 23.9571, lng: 91.1119 },
  { id: 'chandpur', nameBn: 'চাঁদপুর', nameEn: 'Chandpur', divisionBn: 'চট্টগ্রাম বিভাগ', divisionEn: 'Chattogram', lat: 23.2333, lng: 90.6713 },
  { id: 'noakhali', nameBn: 'নোয়াখালী', nameEn: 'Noakhali', divisionBn: 'চট্টগ্রাম বিভাগ', divisionEn: 'Chattogram', lat: 22.8696, lng: 91.0994 },
  { id: 'feni', nameBn: 'ফেনী', nameEn: 'Feni', divisionBn: 'চট্টগ্রাম বিভাগ', divisionEn: 'Chattogram', lat: 23.0159, lng: 91.3976 },
  { id: 'lakshmipur', nameBn: 'লক্ষ্মীপুর', nameEn: 'Lakshmipur', divisionBn: 'চট্টগ্রাম বিভাগ', divisionEn: 'Chattogram', lat: 22.9425, lng: 90.8412 },
  { id: 'rangamati', nameBn: 'রাঙ্গামাটি', nameEn: 'Rangamati', divisionBn: 'চট্টগ্রাম বিভাগ', divisionEn: 'Chattogram', lat: 22.6533, lng: 92.1789 },
  { id: 'khagrachhari', nameBn: 'খাগড়াছড়ি', nameEn: 'Khagrachhari', divisionBn: 'চট্টগ্রাম বিভাগ', divisionEn: 'Chattogram', lat: 23.1193, lng: 91.9847 },
  { id: 'bandarban', nameBn: 'বান্দরবান', nameEn: 'Bandarban', divisionBn: 'চট্টগ্রাম বিভাগ', divisionEn: 'Chattogram', lat: 22.1953, lng: 92.2184 },

  // Khulna Division (10)
  { id: 'khulna', nameBn: 'খুলনা', nameEn: 'Khulna', divisionBn: 'খুলনা বিভাগ', divisionEn: 'Khulna', lat: 22.8456, lng: 89.5403 },
  { id: 'jashore', nameBn: 'যশোর', nameEn: 'Jashore', divisionBn: 'খুলনা বিভাগ', divisionEn: 'Khulna', lat: 23.1664, lng: 89.2081 },
  { id: 'satkhira', nameBn: 'সাতক্ষীরা', nameEn: 'Satkhira', divisionBn: 'খুলনা বিভাগ', divisionEn: 'Khulna', lat: 22.7185, lng: 89.0705 },
  { id: 'bagerhat', nameBn: 'বাগেরহাট', nameEn: 'Bagerhat', divisionBn: 'খুলনা বিভাগ', divisionEn: 'Khulna', lat: 22.6516, lng: 89.7859 },
  { id: 'kushtia', nameBn: 'কুষ্টিয়া', nameEn: 'Kushtia', divisionBn: 'খুলনা বিভাগ', divisionEn: 'Khulna', lat: 23.9013, lng: 89.1205 },
  { id: 'jhenaidah', nameBn: 'ঝিনাইদহ', nameEn: 'Jhenaidah', divisionBn: 'খুলনা বিভাগ', divisionEn: 'Khulna', lat: 23.5448, lng: 89.1539 },
  { id: 'magura', nameBn: 'মাগুরা', nameEn: 'Magura', divisionBn: 'খুলনা বিভাগ', divisionEn: 'Khulna', lat: 23.4873, lng: 89.4199 },
  { id: 'narail', nameBn: 'নড়াইল', nameEn: 'Narail', divisionBn: 'খুলনা বিভাগ', divisionEn: 'Khulna', lat: 23.1725, lng: 89.5127 },
  { id: 'chuadanga', nameBn: 'চুয়াডাঙ্গা', nameEn: 'Chuadanga', divisionBn: 'খুলনা বিভাগ', divisionEn: 'Khulna', lat: 23.6402, lng: 88.8418 },
  { id: 'meherpur', nameBn: 'মেহেরপুর', nameEn: 'Meherpur', divisionBn: 'খুলনা বিভাগ', divisionEn: 'Khulna', lat: 23.7622, lng: 88.6318 },

  // Rajshahi Division (8)
  { id: 'rajshahi', nameBn: 'রাজশাহী', nameEn: 'Rajshahi', divisionBn: 'রাজশাহী বিভাগ', divisionEn: 'Rajshahi', lat: 24.3745, lng: 88.6042 },
  { id: 'bogura', nameBn: 'বগুড়া', nameEn: 'Bogura', divisionBn: 'রাজশাহী বিভাগ', divisionEn: 'Rajshahi', lat: 24.8465, lng: 89.3778 },
  { id: 'pabna', nameBn: 'পাবনা', nameEn: 'Pabna', divisionBn: 'রাজশাহী বিভাগ', divisionEn: 'Rajshahi', lat: 24.0064, lng: 89.2372 },
  { id: 'sirajganj', nameBn: 'সিরাজগঞ্জ', nameEn: 'Sirajganj', divisionBn: 'রাজশাহী বিভাগ', divisionEn: 'Rajshahi', lat: 24.4534, lng: 89.7007 },
  { id: 'natore', nameBn: 'নাটোর', nameEn: 'Natore', divisionBn: 'রাজশাহী বিভাগ', divisionEn: 'Rajshahi', lat: 24.4206, lng: 89.0003 },
  { id: 'naogaon', nameBn: 'নওগাঁ', nameEn: 'Naogaon', divisionBn: 'রাজশাহী বিভাগ', divisionEn: 'Rajshahi', lat: 24.7936, lng: 88.9318 },
  { id: 'chapainawabganj', nameBn: 'চাঁপাইনবাবগঞ্জ', nameEn: 'Chapainawabganj', divisionBn: 'রাজশাহী বিভাগ', divisionEn: 'Rajshahi', lat: 24.5965, lng: 88.2775 },
  { id: 'joypurhat', nameBn: 'জয়পুরহাট', nameEn: 'Joypurhat', divisionBn: 'রাজশাহী বিভাগ', divisionEn: 'Rajshahi', lat: 25.0968, lng: 89.0227 },

  // Rangpur Division (8)
  { id: 'rangpur', nameBn: 'রংপুর', nameEn: 'Rangpur', divisionBn: 'রংপুর বিভাগ', divisionEn: 'Rangpur', lat: 25.7439, lng: 89.2752 },
  { id: 'dinajpur', nameBn: 'দিনাজপুর', nameEn: 'Dinajpur', divisionBn: 'রংপুর বিভাগ', divisionEn: 'Rangpur', lat: 25.6217, lng: 88.6355 },
  { id: 'gaibandha', nameBn: 'গাইবান্ধা', nameEn: 'Gaibandha', divisionBn: 'রংপুর বিভাগ', divisionEn: 'Rangpur', lat: 25.3288, lng: 89.5281 },
  { id: 'kurigram', nameBn: 'কুড়িগ্রাম', nameEn: 'Kurigram', divisionBn: 'রংপুর বিভাগ', divisionEn: 'Rangpur', lat: 25.8054, lng: 89.6362 },
  { id: 'lalmonirhat', nameBn: 'লালমনিরহাট', nameEn: 'Lalmonirhat', divisionBn: 'রংপুর বিভাগ', divisionEn: 'Rangpur', lat: 25.9923, lng: 89.2847 },
  { id: 'nilphamari', nameBn: 'নীলফামারী', nameEn: 'Nilphamari', divisionBn: 'রংপুর বিভাগ', divisionEn: 'Rangpur', lat: 25.9318, lng: 88.856 },
  { id: 'panchagarh', nameBn: 'পঞ্চগড়', nameEn: 'Panchagarh', divisionBn: 'রংপুর বিভাগ', divisionEn: 'Rangpur', lat: 26.3411, lng: 88.5542 },
  { id: 'thakurgaon', nameBn: 'ঠাকুরগাঁও', nameEn: 'Thakurgaon', divisionBn: 'রংপুর বিভাগ', divisionEn: 'Rangpur', lat: 26.0337, lng: 88.4617 },

  // Sylhet Division (4)
  { id: 'sylhet', nameBn: 'সিলেট', nameEn: 'Sylhet', divisionBn: 'সিলেট বিভাগ', divisionEn: 'Sylhet', lat: 24.8949, lng: 91.8687 },
  { id: 'moulvibazar', nameBn: 'মৌলভীবাজার', nameEn: 'Moulvibazar', divisionBn: 'সিলেট বিভাগ', divisionEn: 'Sylhet', lat: 24.4829, lng: 91.7774 },
  { id: 'habiganj', nameBn: 'হবিগঞ্জ', nameEn: 'Habiganj', divisionBn: 'সিলেট বিভাগ', divisionEn: 'Sylhet', lat: 24.3749, lng: 91.4155 },
  { id: 'sunamganj', nameBn: 'সুনামগঞ্জ', nameEn: 'Sunamganj', divisionBn: 'সিলেট বিভাগ', divisionEn: 'Sylhet', lat: 25.0658, lng: 91.395 },

  // Mymensingh Division (4)
  { id: 'mymensingh', nameBn: 'ময়মনসিংহ', nameEn: 'Mymensingh', divisionBn: 'ময়মনসিংহ বিভাগ', divisionEn: 'Mymensingh', lat: 24.7471, lng: 90.4203 },
  { id: 'jamalpur', nameBn: 'জামালপুর', nameEn: 'Jamalpur', divisionBn: 'ময়মনসিংহ বিভাগ', divisionEn: 'Mymensingh', lat: 24.9375, lng: 89.9378 },
  { id: 'netrokona', nameBn: 'নেত্রকোণা', nameEn: 'Netrokona', divisionBn: 'ময়মনসিংহ বিভাগ', divisionEn: 'Mymensingh', lat: 24.8709, lng: 90.7279 },
  { id: 'sherpur', nameBn: 'শেরপুর', nameEn: 'Sherpur', divisionBn: 'ময়মনসিংহ বিভাগ', divisionEn: 'Mymensingh', lat: 25.0205, lng: 90.0153 },
];

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted storage environments
  }
  return null;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearestDistrict(lat: number, lng: number): BdDistrict {
  let closest = BD_DISTRICTS[0];
  let bestDist = Infinity;
  for (const district of BD_DISTRICTS) {
    const d = haversineKm(lat, lng, district.lat, district.lng);
    if (d < bestDist) {
      bestDist = d;
      closest = district;
    }
  }
  return closest;
}

const SORTED_BD_DISTRICTS: BdDistrict[] = [...BD_DISTRICTS].sort((a, b) =>
  a.nameBn.localeCompare(b.nameBn, 'bn'),
);

export function filterDistricts(query: string): BdDistrict[] {
  const q = query.trim().toLowerCase();
  if (!q) return SORTED_BD_DISTRICTS;
  return SORTED_BD_DISTRICTS.filter(
    (d) =>
      d.nameBn.toLowerCase().includes(q) ||
      d.nameEn.toLowerCase().includes(q) ||
      d.divisionBn.toLowerCase().includes(q) ||
      d.divisionEn.toLowerCase().includes(q),
  );
}

export function buildSavedLocation(
  district: BdDistrict,
  source: 'gps' | 'manual',
  coords?: { lat: number; lng: number },
): SavedLocation {
  return {
    districtId: district.id,
    labelBn: `${district.nameBn}, বাংলাদেশ`,
    labelEn: `${district.nameEn}, Bangladesh`,
    source,
    lat: coords?.lat,
    lng: coords?.lng,
    updatedAt: new Date().toISOString(),
  };
}

export function buildDetailedSavedLocation(
  district: BdDistrict,
  areaBn: string,
  areaEn: string,
  source: 'gps' | 'manual',
  coords?: { lat: number; lng: number },
): SavedLocation {
  const cleanBn = areaBn.trim();
  const cleanEn = areaEn.trim();
  if (!cleanBn && !cleanEn) {
    return buildSavedLocation(district, source, coords);
  }
  const finalBn = cleanBn
    ? cleanBn.includes(district.nameBn)
      ? cleanBn
      : `${cleanBn}, ${district.nameBn}`
    : `${cleanEn}, ${district.nameBn}`;
  const finalEn = cleanEn
    ? cleanEn.toLowerCase().includes(district.nameEn.toLowerCase())
      ? cleanEn
      : `${cleanEn}, ${district.nameEn}`
    : `${cleanBn}, ${district.nameEn}`;

  return {
    districtId: district.id,
    labelBn: finalBn,
    labelEn: finalEn,
    source,
    lat: coords?.lat,
    lng: coords?.lng,
    updatedAt: new Date().toISOString(),
  };
}

export function loadSavedLocation(
  storage: StorageLike | null = getDefaultStorage(),
): SavedLocation | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(SAVED_LOCATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedLocation>;
    if (!parsed || typeof parsed.districtId !== 'string' || typeof parsed.labelBn !== 'string') {
      return null;
    }
    return {
      districtId: parsed.districtId,
      labelBn: parsed.labelBn,
      labelEn: typeof parsed.labelEn === 'string' ? parsed.labelEn : parsed.labelBn,
      source: parsed.source === 'gps' ? 'gps' : 'manual',
      lat: typeof parsed.lat === 'number' ? parsed.lat : undefined,
      lng: typeof parsed.lng === 'number' ? parsed.lng : undefined,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return null;
  }
}

export function saveSavedLocation(
  location: SavedLocation,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVED_LOCATION_KEY, JSON.stringify(location));
    return true;
  } catch {
    return false;
  }
}
