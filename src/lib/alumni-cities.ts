import { normaliseCity } from '@/lib/city-format';

// =====================================================================
// THE ALUMNI GLOBE'S CITIES (Step 120), on /people/alumni.
// ---------------------------------------------------------------------
// The globe draws an arc from Milan to every city where at least two
// alumni work (the rule it has always followed), and since Step 120 the
// cities come from the directory itself (public_alumni_city_stats,
// figures only, never a name), so a city joins the globe the day its
// second alumnus is added, and leaves it when it no longer has two.
// Pressed, a city shows how many alumni work there, where most of them
// work and in which fields, from the whole directory.
//
// The directory's cities were typed by many hands, so each is read
// through normaliseCity ("milano" and "Milan" are one city) before it is
// counted. A city needs a place on the map: CITY_COORDS holds the cities
// the formatter knows and the ones the directory uses; a city missing
// from it is simply not drawn (and is listed by the Step 120 test).
// No network and no browser access here, so the tests run it as it is.
// =====================================================================

/** Where Bocconi and the Society are: the arcs start here. */
export const ORIGIN_CITY = 'Milan, Italy';

/** At least this many alumni for a city to be drawn. */
export const MIN_ALUMNI_FOR_A_CITY = 2;

/** [longitude, latitude] of every city the directory or the formatter knows. */
export const CITY_COORDS: Record<string, [number, number]> = {
  // Italy
  'Milan, Italy': [9.19, 45.4642],
  'Rome, Italy': [12.4964, 41.9028],
  'Turin, Italy': [7.6869, 45.0703],
  'Bologna, Italy': [11.3426, 44.4949],
  'Florence, Italy': [11.2558, 43.7696],
  'Naples, Italy': [14.2681, 40.8518],
  'Genoa, Italy': [8.9463, 44.4056],
  'Venice, Italy': [12.3155, 45.4408],
  'Verona, Italy': [10.9916, 45.4384],
  'Padua, Italy': [11.8768, 45.4064],
  'Brescia, Italy': [10.2118, 45.5416],
  'Bergamo, Italy': [9.6773, 45.6983],
  'Bari, Italy': [16.8719, 41.1171],
  'Palermo, Italy': [13.3615, 38.1157],
  'Catania, Italy': [15.0873, 37.5079],
  'Trieste, Italy': [13.7768, 45.6495],
  'Parma, Italy': [10.3279, 44.8015],
  'Modena, Italy': [10.9252, 44.6471],
  'Treviso, Italy': [12.2430, 45.6669],
  'Vicenza, Italy': [11.5354, 45.5455],
  'Ancona, Italy': [13.5189, 43.6158],
  'Pisa, Italy': [10.4017, 43.7228],
  'Perugia, Italy': [12.3908, 43.1107],
  'Cagliari, Italy': [9.1217, 39.2238],
  'Lecce, Italy': [18.1718, 40.3515],
  // United Kingdom and Ireland
  'London, United Kingdom': [-0.1278, 51.5074],
  'Edinburgh, United Kingdom': [-3.1883, 55.9533],
  'Manchester, United Kingdom': [-2.2426, 53.4808],
  'Cambridge, United Kingdom': [0.1218, 52.2053],
  'Oxford, United Kingdom': [-1.2577, 51.752],
  'Glasgow, United Kingdom': [-4.2518, 55.8642],
  'Birmingham, United Kingdom': [-1.8904, 52.4862],
  'Bristol, United Kingdom': [-2.5879, 51.4545],
  'Leeds, United Kingdom': [-1.5491, 53.8008],
  'Dublin, Ireland': [-6.2603, 53.3498],
  // Western and Northern Europe
  'Paris, France': [2.3522, 48.8566],
  'Lyon, France': [4.8357, 45.764],
  'Marseille, France': [5.3698, 43.2965],
  'Nice, France': [7.262, 43.7102],
  'Bordeaux, France': [-0.5792, 44.8378],
  'Toulouse, France': [1.4442, 43.6047],
  'Monaco, Monaco': [7.4246, 43.7384],
  'Zurich, Switzerland': [8.5417, 47.3769],
  'Geneva, Switzerland': [6.1432, 46.2044],
  'Lugano, Switzerland': [8.9511, 46.0037],
  'Basel, Switzerland': [7.5886, 47.5596],
  'Bern, Switzerland': [7.4474, 46.948],
  'Lausanne, Switzerland': [6.6323, 46.5197],
  'Frankfurt, Germany': [8.6821, 50.1109],
  'Munich, Germany': [11.582, 48.1351],
  'Berlin, Germany': [13.405, 52.52],
  'Hamburg, Germany': [9.9937, 53.5511],
  'Cologne, Germany': [6.9603, 50.9375],
  'Dusseldorf, Germany': [6.7735, 51.2277],
  'Stuttgart, Germany': [9.1829, 48.7758],
  'Mannheim, Germany': [8.4660, 49.4875],
  'Essen, Germany': [7.0116, 51.4556],
  'Augsburg, Germany': [10.8978, 48.3705],
  'Luxembourg, Luxembourg': [6.1319, 49.6116],
  'Brussels, Belgium': [4.3517, 50.8503],
  'Antwerp, Belgium': [4.4025, 51.2194],
  'Overijse, Belgium': [4.5333, 50.7667],
  'Amsterdam, Netherlands': [4.9041, 52.3676],
  'Rotterdam, Netherlands': [4.4777, 51.9244],
  'The Hague, Netherlands': [4.3007, 52.0705],
  'Utrecht, Netherlands': [5.1214, 52.0907],
  'Madrid, Spain': [-3.7038, 40.4168],
  'Barcelona, Spain': [2.1734, 41.3851],
  'Lisbon, Portugal': [-9.1393, 38.7223],
  'Porto, Portugal': [-8.6291, 41.1579],
  'Vienna, Austria': [16.3738, 48.2082],
  'Copenhagen, Denmark': [12.5683, 55.6761],
  'Stockholm, Sweden': [18.0686, 59.3293],
  'Oslo, Norway': [10.7522, 59.9139],
  'Helsinki, Finland': [24.9384, 60.1699],
  'Valletta, Malta': [14.5146, 35.8989],
  // Central and Eastern Europe
  'Warsaw, Poland': [21.0122, 52.2297],
  'Krakow, Poland': [19.945, 50.0647],
  'Cracow, Poland': [19.945, 50.0647],
  'Prague, Czech Republic': [14.4378, 50.0755],
  'Budapest, Hungary': [19.0402, 47.4979],
  'Bucharest, Romania': [26.1025, 44.4268],
  'Sofia, Bulgaria': [23.3219, 42.6977],
  'Belgrade, Serbia': [20.4489, 44.7866],
  'Zagreb, Croatia': [15.9819, 45.815],
  'Ljubljana, Slovenia': [14.5058, 46.0569],
  'Athens, Greece': [23.7275, 37.9838],
  'Riga, Latvia': [24.1052, 56.9496],
  'Kyiv, Ukraine': [30.5234, 50.4501],
  'Moscow, Russia': [37.6173, 55.7558],
  'Istanbul, Turkey': [28.9784, 41.0082],
  'Ankara, Turkey': [32.8597, 39.9334],
  'Nicosia, Cyprus': [33.3823, 35.1856],
  // Middle East and Africa
  'Dubai, United Arab Emirates': [55.2708, 25.2048],
  'Abu Dhabi, United Arab Emirates': [54.3773, 24.4539],
  'Doha, Qatar': [51.531, 25.2854],
  'Riyadh, Saudi Arabia': [46.6753, 24.7136],
  'Tel Aviv, Israel': [34.7818, 32.0853],
  'Cairo, Egypt': [31.2357, 30.0444],
  'Lagos, Nigeria': [3.3792, 6.5244],
  'Nairobi, Kenya': [36.8219, -1.2921],
  'Johannesburg, South Africa': [28.0473, -26.2041],
  'Cape Town, South Africa': [18.4241, -33.9249],
  // Americas
  'New York, United States': [-74.006, 40.7128],
  'Boston, United States': [-71.0589, 42.3601],
  'Chicago, United States': [-87.6298, 41.8781],
  'San Francisco, United States': [-122.4194, 37.7749],
  'Los Angeles, United States': [-118.2437, 34.0522],
  'Houston, United States': [-95.3698, 29.7604],
  'Miami, United States': [-80.1918, 25.7617],
  'Seattle, United States': [-122.3321, 47.6062],
  'Atlanta, United States': [-84.388, 33.749],
  'Philadelphia, United States': [-75.1652, 39.9526],
  'Washington, United States': [-77.0369, 38.9072],
  'Austin, United States': [-97.7431, 30.2672],
  'Dallas, United States': [-96.797, 32.7767],
  'Denver, United States': [-104.9903, 39.7392],
  'Charlotte, United States': [-80.8431, 35.2271],
  'Berkeley, United States': [-122.2727, 37.8715],
  'Palo Alto, United States': [-122.143, 37.4419],
  'Stanford, United States': [-122.1697, 37.4275],
  'Princeton, United States': [-74.6672, 40.3573],
  'New Jersey, United States': [-74.4057, 40.0583],
  'Pittsburgh, United States': [-79.9959, 40.4406],
  'Juno Beach, United States': [-80.0531, 26.8798],
  'Ithaca, New York': [-76.5019, 42.444],
  'Durham, North Carolina': [-78.8986, 35.994],
  'Mclean, Virginia': [-77.1773, 38.9339],
  'McLean, Virginia': [-77.1773, 38.9339],
  'Toronto, Canada': [-79.3832, 43.6532],
  'Montreal, Canada': [-73.5673, 45.5017],
  'Vancouver, Canada': [-123.1207, 49.2827],
  'Mexico City, Mexico': [-99.1332, 19.4326],
  'Sao Paulo, Brazil': [-46.6333, -23.5505],
  'Rio de Janeiro, Brazil': [-43.1729, -22.9068],
  'Buenos Aires, Argentina': [-58.3816, -34.6037],
  'Santiago, Chile': [-70.6693, -33.4489],
  'Lima, Peru': [-77.0428, -12.0464],
  'Bogota, Colombia': [-74.0721, 4.711],
  // Asia and Oceania
  'Tokyo, Japan': [139.6503, 35.6762],
  'Singapore, Singapore': [103.8198, 1.3521],
  'Hong Kong, Hong Kong': [114.1694, 22.3193],
  'Shanghai, China': [121.4737, 31.2304],
  'Beijing, China': [116.4074, 39.9042],
  'Shenzhen, China': [114.0579, 22.5431],
  'Seoul, South Korea': [126.978, 37.5665],
  'Mumbai, India': [72.8777, 19.076],
  'Delhi, India': [77.1025, 28.7041],
  'Bangalore, India': [77.5946, 12.9716],
  'Ho Chi Minh City, Vietnam': [106.6297, 10.8231],
  'Astana, Kazakhstan': [71.4491, 51.1694],
  'Sydney, Australia': [151.2093, -33.8688],
  'Melbourne, Australia': [144.9631, -37.8136],
};

/** One city's figures, as the database gives them (one row per city as typed). */
export interface CityStatsRow {
  city: string;
  alumni: number;
  first_class: number | null;
  last_class: number | null;
  companies: { name: string; alumni: number }[];
  areas: { key: string; alumni: number }[];
}

/** One city on the globe, its spellings merged. */
export interface GlobeCity {
  /** "London, United Kingdom". */
  key: string;
  /** "London". */
  name: string;
  /** "United Kingdom", when known. */
  country: string;
  coord: [number, number] | null;
  alumni: number;
  firstClass: number | null;
  lastClass: number | null;
  /** Where most of them work, most first (five at most). */
  companies: { name: string; alumni: number }[];
  /** Their fields, most first (three at most). */
  areas: { key: string; alumni: number }[];
}

const top = <T extends { alumni: number }>(m: Map<string, number>, n: number, make: (k: string, v: number) => T): T[] =>
  [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([k, v]) => make(k, v));

/** Every city of the directory, its spellings merged, most alumni first. */
export function mergeCityStats(rows: CityStatsRow[] | null | undefined): GlobeCity[] {
  const acc = new Map<string, { alumni: number; first: number | null; last: number | null; companies: Map<string, number>; areas: Map<string, number> }>();
  for (const r of rows ?? []) {
    const key = normaliseCity(r?.city);
    if (!key || !Number.isFinite(r?.alumni)) continue;
    const a = acc.get(key) ?? { alumni: 0, first: null, last: null, companies: new Map(), areas: new Map() };
    a.alumni += Math.max(0, Math.round(r.alumni));
    if (Number.isFinite(r.first_class as number)) a.first = a.first == null ? r.first_class! : Math.min(a.first, r.first_class!);
    if (Number.isFinite(r.last_class as number)) a.last = a.last == null ? r.last_class! : Math.max(a.last, r.last_class!);
    for (const c of r.companies ?? []) {
      const name = (c?.name ?? '').trim();
      if (name) a.companies.set(name, (a.companies.get(name) ?? 0) + (c.alumni || 0));
    }
    for (const x of r.areas ?? []) if (x?.key) a.areas.set(x.key, (a.areas.get(x.key) ?? 0) + (x.alumni || 0));
    acc.set(key, a);
  }
  return [...acc.entries()].map(([key, a]) => {
    const [name, ...rest] = key.split(',').map((s) => s.trim());
    return {
      key, name, country: rest.join(', '),
      coord: CITY_COORDS[key] ?? null,
      alumni: a.alumni, firstClass: a.first, lastClass: a.last,
      companies: top(a.companies, 5, (k, v) => ({ name: k, alumni: v })),
      areas: top(a.areas, 3, (k, v) => ({ key: k, alumni: v })),
    };
  }).sort((x, y) => y.alumni - x.alumni || x.key.localeCompare(y.key));
}

/** The cities the globe draws an arc to: two alumni or more, on the map, not Milan itself. */
export function globeDestinations(cities: GlobeCity[]): GlobeCity[] {
  return cities.filter((c) => c.key !== ORIGIN_CITY && c.coord && c.alumni >= MIN_ALUMNI_FOR_A_CITY);
}

/** The globe before the figures arrive: the cities with two alumni or more as of Step 120. */
export const STEP120_DESTINATIONS: string[] = [
  'London, United Kingdom', 'Paris, France', 'Zurich, Switzerland', 'New York, United States', 'Frankfurt, Germany',
  'Rome, Italy', 'Geneva, Switzerland', 'Berlin, Germany', 'Brussels, Belgium', 'Istanbul, Turkey',
  'Luxembourg, Luxembourg', 'Dubai, United Arab Emirates', 'Helsinki, Finland', 'Lugano, Switzerland',
  'Munich, Germany', 'Tokyo, Japan', 'Warsaw, Poland',
];

/** "Classes of 2019 to 2026", "The class of 2024", or nothing. */
export function classesLine(c: Pick<GlobeCity, 'firstClass' | 'lastClass'>): string {
  if (c.firstClass == null || c.lastClass == null) return '';
  return c.firstClass === c.lastClass ? `The class of ${c.firstClass}` : `Classes of ${c.firstClass} to ${c.lastClass}`;
}
