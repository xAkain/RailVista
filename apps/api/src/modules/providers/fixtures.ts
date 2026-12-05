import type {
  Coordinate,
  GeoFeature,
  GeoJsonLineString,
  JourneyStop,
  TrainIdentity,
  TrainSearchResult,
} from "@railvista/contracts";

export interface TrainFixture {
  identity: TrainIdentity;
  totalDistanceKm: number;
  runningDays: string[];
  stops: JourneyStop[];
  route: GeoJsonLineString;
  liveDefaults: {
    status: "running" | "diverted" | "completed";
    delayMinutes: number;
    coveredKm: number;
    speedKmh: number;
    bearingDegrees: number;
    currentStopSequence: number;
    nextStopSequence: number;
    positionSource: "provider_gps" | "provider_progress" | "station_fallback";
    positionQuality: "high" | "estimated" | "station_only";
    staleMinutesAgo?: number;
    exceptionMessage?: string;
  };
}

function isoOffsetHours(hoursFromStart: number, baseDate = "2026-12-05"): string {
  const start = Date.parse(`${baseDate}T16:55:00+05:30`);
  return new Date(start + hoursFromStart * 3600_000).toISOString();
}

export const TRAIN_FIXTURES: Record<string, TrainFixture> = {
  "12952": {
    identity: {
      number: "12952",
      name: "Mumbai Tejas Rajdhani Express",
      category: "Rajdhani",
      type: "Superfast AC",
      origin: {
        code: "NDLS",
        name: "New Delhi",
        city: "New Delhi",
        coordinate: { lat: 28.6428, lng: 77.2194 },
      },
      destination: {
        code: "MMCT",
        name: "Mumbai Central",
        city: "Mumbai",
        coordinate: { lat: 18.9696, lng: 72.8193 },
      },
    },
    totalDistanceKm: 1386,
    runningDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    stops: [
      {
        station: {
          code: "NDLS",
          name: "New Delhi",
          city: "New Delhi",
          coordinate: { lat: 28.6428, lng: 77.2194 },
        },
        sequence: 1,
        isHalt: true,
        distanceFromOriginKm: 0,
        scheduledDeparture: isoOffsetHours(0),
        actualDeparture: isoOffsetHours(0.05),
        platform: "3",
        status: "departed",
        provenance: "provider_actual",
        delayDepartureMinutes: 3,
      },
      {
        station: {
          code: "MTJ",
          name: "Mathura Jn",
          city: "Mathura",
          coordinate: { lat: 27.4765, lng: 77.6736 },
        },
        sequence: 2,
        isHalt: false,
        distanceFromOriginKm: 141,
        scheduledArrival: isoOffsetHours(1.5),
        status: "passed",
        provenance: "estimated",
      },
      {
        station: {
          code: "BTE",
          name: "Bharatpur Jn",
          city: "Bharatpur",
          coordinate: { lat: 27.2248, lng: 77.4901 },
        },
        sequence: 3,
        isHalt: false,
        distanceFromOriginKm: 175,
        scheduledArrival: isoOffsetHours(1.9),
        status: "passed",
        provenance: "estimated",
      },
      {
        station: {
          code: "SWM",
          name: "Sawai Madhopur Jn",
          city: "Sawai Madhopur",
          coordinate: { lat: 26.0173, lng: 76.3556 },
        },
        sequence: 4,
        isHalt: true,
        distanceFromOriginKm: 358,
        scheduledArrival: isoOffsetHours(3.8),
        actualArrival: isoOffsetHours(4.05),
        scheduledDeparture: isoOffsetHours(3.85),
        actualDeparture: isoOffsetHours(4.1),
        platform: "1",
        status: "departed",
        provenance: "provider_actual",
        delayArrivalMinutes: 15,
        delayDepartureMinutes: 15,
      },
      {
        station: {
          code: "KOTA",
          name: "Kota Jn",
          city: "Kota",
          coordinate: { lat: 25.2237, lng: 75.8819 },
        },
        sequence: 5,
        isHalt: true,
        distanceFromOriginKm: 465,
        scheduledArrival: isoOffsetHours(4.9),
        actualArrival: isoOffsetHours(5.25),
        scheduledDeparture: isoOffsetHours(5.0),
        actualDeparture: isoOffsetHours(5.32),
        platform: "2",
        status: "departed",
        provenance: "provider_actual",
        delayArrivalMinutes: 21,
        delayDepartureMinutes: 19,
      },
      {
        station: {
          code: "NAD",
          name: "Nagda Jn",
          city: "Nagda",
          coordinate: { lat: 23.4581, lng: 75.4175 },
        },
        sequence: 6,
        isHalt: true,
        distanceFromOriginKm: 690,
        scheduledArrival: isoOffsetHours(7.35),
        actualArrival: isoOffsetHours(7.62),
        scheduledDeparture: isoOffsetHours(7.38),
        actualDeparture: isoOffsetHours(7.65),
        platform: "2",
        status: "departed",
        provenance: "provider_actual",
        delayArrivalMinutes: 16,
        delayDepartureMinutes: 16,
      },
      {
        station: {
          code: "RTM",
          name: "Ratlam Jn",
          city: "Ratlam",
          coordinate: { lat: 23.3372, lng: 75.0488 },
        },
        sequence: 7,
        isHalt: true,
        distanceFromOriginKm: 731,
        scheduledArrival: isoOffsetHours(7.85),
        actualArrival: isoOffsetHours(8.08),
        scheduledDeparture: isoOffsetHours(7.9),
        actualDeparture: isoOffsetHours(8.13),
        platform: "4",
        status: "departed",
        provenance: "provider_actual",
        delayArrivalMinutes: 14,
        delayDepartureMinutes: 14,
      },
      {
        station: {
          code: "BRC",
          name: "Vadodara Jn",
          city: "Vadodara",
          coordinate: { lat: 22.3106, lng: 73.1809 },
        },
        sequence: 8,
        isHalt: true,
        distanceFromOriginKm: 992,
        scheduledArrival: isoOffsetHours(10.55),
        estimatedArrival: isoOffsetHours(10.75),
        scheduledDeparture: isoOffsetHours(10.72),
        estimatedDeparture: isoOffsetHours(10.92),
        platform: "1",
        status: "approaching",
        provenance: "estimated",
        delayArrivalMinutes: 12,
      },
      {
        station: {
          code: "ST",
          name: "Surat",
          city: "Surat",
          coordinate: { lat: 21.205, lng: 72.8409 },
        },
        sequence: 9,
        isHalt: true,
        distanceFromOriginKm: 1122,
        scheduledArrival: isoOffsetHours(12.1),
        estimatedArrival: isoOffsetHours(12.28),
        scheduledDeparture: isoOffsetHours(12.18),
        estimatedDeparture: isoOffsetHours(12.35),
        platform: "1",
        status: "upcoming",
        provenance: "scheduled",
        delayArrivalMinutes: 11,
      },
      {
        station: {
          code: "BVI",
          name: "Borivali",
          city: "Mumbai",
          coordinate: { lat: 19.229, lng: 72.8573 },
        },
        sequence: 10,
        isHalt: true,
        distanceFromOriginKm: 1356,
        scheduledArrival: isoOffsetHours(15.05),
        estimatedArrival: isoOffsetHours(15.22),
        platform: "6",
        status: "upcoming",
        provenance: "scheduled",
      },
      {
        station: {
          code: "MMCT",
          name: "Mumbai Central",
          city: "Mumbai",
          coordinate: { lat: 18.9696, lng: 72.8193 },
        },
        sequence: 11,
        isHalt: true,
        distanceFromOriginKm: 1386,
        scheduledArrival: isoOffsetHours(15.67),
        estimatedArrival: isoOffsetHours(15.83),
        platform: "1",
        status: "upcoming",
        provenance: "scheduled",
      },
    ],
    route: {
      type: "LineString",
      coordinates: [
        [77.2194, 28.6428],
        [77.6736, 27.4765],
        [77.4901, 27.2248],
        [76.3556, 26.0173],
        [75.8819, 25.2237],
        [75.4175, 23.4581],
        [75.0488, 23.3372],
        [74.262, 22.835],
        [73.1809, 22.3106],
        [72.8409, 21.205],
        [72.8573, 19.229],
        [72.8193, 18.9696],
      ],
    },
    liveDefaults: {
      status: "running",
      delayMinutes: 12,
      coveredKm: 942,
      speedKmh: 94,
      bearingDegrees: 218,
      currentStopSequence: 7,
      nextStopSequence: 8,
      positionSource: "provider_gps",
      positionQuality: "high",
    },
  },
  "12002": {
    identity: {
      number: "12002",
      name: "Bhopal Shatabdi Express",
      category: "Shatabdi",
      type: "Superfast Chair Car",
      origin: {
        code: "NDLS",
        name: "New Delhi",
        city: "New Delhi",
        coordinate: { lat: 28.6428, lng: 77.2194 },
      },
      destination: {
        code: "RKMP",
        name: "Rani Kamalapati",
        city: "Bhopal",
        coordinate: { lat: 23.2292, lng: 77.4384 },
      },
    },
    totalDistanceKm: 707,
    runningDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    stops: [
      {
        station: {
          code: "NDLS",
          name: "New Delhi",
          city: "New Delhi",
          coordinate: { lat: 28.6428, lng: 77.2194 },
        },
        sequence: 1,
        isHalt: true,
        distanceFromOriginKm: 0,
        scheduledDeparture: isoOffsetHours(0),
        actualDeparture: isoOffsetHours(0),
        platform: "1",
        status: "departed",
        provenance: "provider_actual",
        delayDepartureMinutes: 0,
      },
      {
        station: {
          code: "AGC",
          name: "Agra Cantt",
          city: "Agra",
          coordinate: { lat: 27.1578, lng: 77.9895 },
        },
        sequence: 2,
        isHalt: true,
        distanceFromOriginKm: 195,
        scheduledArrival: isoOffsetHours(1.9),
        actualArrival: isoOffsetHours(1.93),
        platform: "1",
        status: "departed",
        provenance: "provider_actual",
        delayArrivalMinutes: 2,
      },
      {
        station: {
          code: "GWL",
          name: "Gwalior Jn",
          city: "Gwalior",
          coordinate: { lat: 26.2143, lng: 78.1795 },
        },
        sequence: 3,
        isHalt: true,
        distanceFromOriginKm: 313,
        scheduledArrival: isoOffsetHours(3.2),
        estimatedArrival: isoOffsetHours(3.22),
        platform: "2",
        status: "approaching",
        provenance: "estimated",
        delayArrivalMinutes: 1,
      },
      {
        station: {
          code: "VGLJ",
          name: "Virangana Lakshmibai Jhansi",
          city: "Jhansi",
          coordinate: { lat: 25.4414, lng: 78.5517 },
        },
        sequence: 4,
        isHalt: true,
        distanceFromOriginKm: 410,
        scheduledArrival: isoOffsetHours(4.5),
        status: "upcoming",
        provenance: "scheduled",
      },
      {
        station: {
          code: "RKMP",
          name: "Rani Kamalapati",
          city: "Bhopal",
          coordinate: { lat: 23.2292, lng: 77.4384 },
        },
        sequence: 5,
        isHalt: true,
        distanceFromOriginKm: 707,
        scheduledArrival: isoOffsetHours(8.4),
        status: "upcoming",
        provenance: "scheduled",
      },
    ],
    route: {
      type: "LineString",
      coordinates: [
        [77.2194, 28.6428],
        [77.9895, 27.1578],
        [78.1795, 26.2143],
        [78.5517, 25.4414],
        [77.4384, 23.2292],
      ],
    },
    liveDefaults: {
      status: "running",
      delayMinutes: 2,
      coveredKm: 284,
      speedKmh: 112,
      bearingDegrees: 168,
      currentStopSequence: 2,
      nextStopSequence: 3,
      positionSource: "provider_gps",
      positionQuality: "high",
    },
  },
  "22436": {
    identity: {
      number: "22436",
      name: "Vande Bharat Express",
      category: "Vande Bharat",
      type: "Semi-High Speed",
      origin: {
        code: "NDLS",
        name: "New Delhi",
        city: "New Delhi",
        coordinate: { lat: 28.6428, lng: 77.2194 },
      },
      destination: {
        code: "BSB",
        name: "Varanasi Jn",
        city: "Varanasi",
        coordinate: { lat: 25.3266, lng: 82.9854 },
      },
    },
    totalDistanceKm: 759,
    runningDays: ["Mon", "Tue", "Wed", "Fri", "Sat", "Sun"],
    stops: [
      {
        station: {
          code: "NDLS",
          name: "New Delhi",
          city: "New Delhi",
          coordinate: { lat: 28.6428, lng: 77.2194 },
        },
        sequence: 1,
        isHalt: true,
        distanceFromOriginKm: 0,
        scheduledDeparture: isoOffsetHours(0),
        actualDeparture: isoOffsetHours(0),
        status: "departed",
        provenance: "provider_actual",
      },
      {
        station: {
          code: "CNB",
          name: "Kanpur Central",
          city: "Kanpur",
          coordinate: { lat: 26.4534, lng: 80.3514 },
        },
        sequence: 2,
        isHalt: true,
        distanceFromOriginKm: 440,
        scheduledArrival: isoOffsetHours(4.15),
        actualArrival: isoOffsetHours(4.15),
        status: "at_station",
        provenance: "provider_actual",
      },
      {
        station: {
          code: "PRYJ",
          name: "Prayagraj Jn",
          city: "Prayagraj",
          coordinate: { lat: 25.4461, lng: 81.8328 },
        },
        sequence: 3,
        isHalt: true,
        distanceFromOriginKm: 635,
        scheduledArrival: isoOffsetHours(6.15),
        status: "upcoming",
        provenance: "scheduled",
      },
      {
        station: {
          code: "BSB",
          name: "Varanasi Jn",
          city: "Varanasi",
          coordinate: { lat: 25.3266, lng: 82.9854 },
        },
        sequence: 4,
        isHalt: true,
        distanceFromOriginKm: 759,
        scheduledArrival: isoOffsetHours(8.0),
        status: "upcoming",
        provenance: "scheduled",
      },
    ],
    route: {
      type: "LineString",
      coordinates: [
        [77.2194, 28.6428],
        [80.3514, 26.4534],
        [81.8328, 25.4461],
        [82.9854, 25.3266],
      ],
    },
    liveDefaults: {
      status: "running",
      delayMinutes: 0,
      coveredKm: 440,
      speedKmh: 0,
      bearingDegrees: 112,
      currentStopSequence: 2,
      nextStopSequence: 3,
      positionSource: "station_fallback",
      positionQuality: "station_only",
    },
  },
  "12622": {
    identity: {
      number: "12622",
      name: "Tamil Nadu Express",
      category: "Superfast",
      type: "Mail/Express",
      origin: {
        code: "NDLS",
        name: "New Delhi",
        city: "New Delhi",
        coordinate: { lat: 28.6428, lng: 77.2194 },
      },
      destination: {
        code: "MAS",
        name: "MGR Chennai Central",
        city: "Chennai",
        coordinate: { lat: 13.0827, lng: 80.275 },
      },
    },
    totalDistanceKm: 2182,
    runningDays: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    stops: [
      {
        station: {
          code: "NDLS",
          name: "New Delhi",
          city: "New Delhi",
          coordinate: { lat: 28.6428, lng: 77.2194 },
        },
        sequence: 1,
        isHalt: true,
        distanceFromOriginKm: 0,
        scheduledDeparture: isoOffsetHours(0),
        actualDeparture: isoOffsetHours(0.1),
        status: "departed",
        provenance: "provider_actual",
      },
      {
        station: {
          code: "BPL",
          name: "Bhopal Jn",
          city: "Bhopal",
          coordinate: { lat: 23.2683, lng: 77.413 },
        },
        sequence: 2,
        isHalt: true,
        distanceFromOriginKm: 701,
        scheduledArrival: isoOffsetHours(9.5),
        actualArrival: isoOffsetHours(10.1),
        status: "departed",
        provenance: "provider_actual",
        delayArrivalMinutes: 36,
      },
      {
        station: {
          code: "NGP",
          name: "Nagpur Jn",
          city: "Nagpur",
          coordinate: { lat: 21.1526, lng: 79.0888 },
        },
        sequence: 3,
        isHalt: true,
        distanceFromOriginKm: 1091,
        scheduledArrival: isoOffsetHours(15.0),
        estimatedArrival: isoOffsetHours(15.63),
        status: "approaching",
        provenance: "estimated",
        delayArrivalMinutes: 38,
      },
      {
        station: {
          code: "MAS",
          name: "MGR Chennai Central",
          city: "Chennai",
          coordinate: { lat: 13.0827, lng: 80.275 },
        },
        sequence: 4,
        isHalt: true,
        distanceFromOriginKm: 2182,
        scheduledArrival: isoOffsetHours(32.5),
        status: "upcoming",
        provenance: "scheduled",
      },
    ],
    route: {
      type: "LineString",
      coordinates: [
        [77.2194, 28.6428],
        [77.413, 23.2683],
        [79.0888, 21.1526],
        [80.275, 13.0827],
      ],
    },
    liveDefaults: {
      status: "diverted",
      delayMinutes: 38,
      coveredKm: 980,
      speedKmh: 76,
      bearingDegrees: 154,
      currentStopSequence: 2,
      nextStopSequence: 3,
      positionSource: "provider_progress",
      positionQuality: "estimated",
      staleMinutesAgo: 6,
      exceptionMessage:
        "Diverted via Itarsi–Betul corridor due to track maintenance. Arrival estimates may vary.",
    },
  },
};

export function searchTrainFixtures(
  query: string,
  limit = 10
): TrainSearchResult[] {
  const needle = query.trim().toLowerCase();
  const all = Object.values(TRAIN_FIXTURES).map((f) => ({
    trainNumber: f.identity.number,
    trainName: f.identity.name,
    origin: f.identity.origin,
    destination: f.identity.destination,
    category: f.identity.category ?? null,
    runningDays: f.runningDays,
  }));

  if (!needle) return all.slice(0, limit);
  return all
    .filter(
      (item) =>
        item.trainNumber.toLowerCase().includes(needle) ||
        item.trainName.toLowerCase().includes(needle) ||
        item.origin.code.toLowerCase().includes(needle) ||
        item.destination.code.toLowerCase().includes(needle)
    )
    .slice(0, limit);
}

export const FIXTURE_GEO_FEATURES: GeoFeature[] = [
  {
    source: "openstreetmap",
    osmType: "way",
    osmId: 24918201,
    name: "Mahi River",
    category: "water",
    coordinate: { lat: 22.463, lng: 73.112 },
    distanceFromRouteKm: 0.4,
    tags: { waterway: "river", name: "Mahi River" },
    attribution: "© OpenStreetMap contributors",
  },
  {
    source: "openstreetmap",
    osmType: "way",
    osmId: 88210451,
    name: "Narmada Railway Bridge",
    category: "bridge",
    coordinate: { lat: 21.703, lng: 72.976 },
    distanceFromRouteKm: 0.1,
    tags: { railway: "rail", bridge: "yes", name: "Narmada Railway Bridge" },
    attribution: "© OpenStreetMap contributors",
  },
  {
    source: "openstreetmap",
    osmType: "node",
    osmId: 410992341,
    name: "Champaner-Pavagadh Archaeological Park",
    category: "attraction",
    coordinate: { lat: 22.485, lng: 73.532 },
    distanceFromRouteKm: 2.6,
    tags: { historic: "monument", tourism: "attraction" },
    attribution: "© OpenStreetMap contributors",
  },
  {
    source: "openstreetmap",
    osmType: "way",
    osmId: 31029412,
    name: "Chambal River Gorge",
    category: "water",
    coordinate: { lat: 25.195, lng: 75.833 },
    distanceFromRouteKm: 0.8,
    tags: { waterway: "river", name: "Chambal River" },
    attribution: "© OpenStreetMap contributors",
  },
  {
    source: "openstreetmap",
    osmType: "node",
    osmId: 59011245,
    name: "Vindhya Range Escarpment",
    category: "terrain",
    coordinate: { lat: 23.091, lng: 74.614 },
    distanceFromRouteKm: 1.9,
    tags: { natural: "ridge", name: "Vindhya Range" },
    attribution: "© OpenStreetMap contributors",
  },
  {
    source: "openstreetmap",
    osmType: "node",
    osmId: 192837465,
    name: "Vadodara",
    category: "settlement",
    coordinate: { lat: 22.3072, lng: 73.1812 },
    distanceFromRouteKm: 0.3,
    tags: { place: "city", name: "Vadodara" },
    attribution: "© OpenStreetMap contributors",
  },
];

export function computeFixtureElevation(coord: Coordinate, distanceKm: number): number {
  const wave = Math.sin(distanceKm / 120) * 140 + Math.cos(coord.lat * 1.4) * 90;
  return Math.max(12, Math.round(240 + wave));
}
