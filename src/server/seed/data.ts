export const SEED_KEY = "seed:20261009";

export const LOCATIONS = [
  { code: "DCT", name: "Durban Container Terminal", kind: "port", lng: 31.0262, lat: -29.8717, corridorIdx: 0 },
  { code: "BAY", name: "Bayhead Container Depot", kind: "depot", lng: 31.01, lat: -29.889, corridorIdx: 1 },
  { code: "RCB", name: "Richards Bay Port", kind: "port", lng: 32.038, lat: -28.795, corridorIdx: null },
  { code: "PIN", name: "Pinetown Distribution Park", kind: "site", lng: 30.857, lat: -29.815, corridorIdx: 3 },
  { code: "PMB", name: "Willowton Industrial, Pietermaritzburg", kind: "site", lng: 30.379, lat: -29.6, corridorIdx: 6 },
  { code: "HSM", name: "Harrismith Logistics Hub", kind: "site", lng: 29.129, lat: -28.273, corridorIdx: 12 },
  { code: "CDP", name: "City Deep Container Depot", kind: "depot", lng: 28.075, lat: -26.222, corridorIdx: 17 },
  { code: "KPK", name: "Kempton Park Warehouse", kind: "site", lng: 28.23, lat: -26.1, corridorIdx: 18 },
  { code: "MID", name: "Midrand Distribution Centre", kind: "site", lng: 28.128, lat: -25.996, corridorIdx: 19 },
] as const;

/** [name, contact first name, email slug] */
export const CUSTOMERS = [
  ["Umgeni Fresh Produce", "Thandi", "umgeni-fresh"],
  ["Highveld Steel Traders", "Pieter", "highveld-steel"],
  ["Karoo Wine Exports", "Annelie", "karoo-wine"],
  ["Zulu Coast Textiles", "Sipho", "zulu-coast"],
  ["Gauteng Auto Components", "Naledi", "gauteng-auto"],
  ["Drakensberg Paper Mills", "Johan", "drakensberg-paper"],
  ["Mzansi Electronics Distribution", "Lerato", "mzansi-electronics"],
  ["Bluegum Furniture Co", "Kagiso", "bluegum-furniture"],
] as const;

export const DRIVERS = [
  "Sibusiso Dlamini", "Pieter van Wyk", "Thabo Mokoena", "Nomsa Khumalo", "Andile Zulu", "Johan Botha", "Lindiwe Ndlovu",
  "Mpho Sithole", "Riaan Pretorius", "Zanele Mthembu", "Kobus Venter", "Bongani Cele", "Themba Nkosi", "Fatima Patel",
] as const;

export const VEHICLE_MODELS = [
  ["Mercedes-Benz", "Actros 2645"],
  ["Scania", "R 460"],
  ["Volvo", "FH 440"],
  ["MAN", "TGS 26.440"],
  ["UD", "Quon GW 26.460"],
  ["FAW", "JH6 28.500"],
] as const;

/** 14 fictional SA registrations: KZN (ND 123-456) and Gauteng (HJK 482 GP). */
export const REGISTRATIONS = [
  "ND 482-173", "ND 215-904", "ND 731-558", "ND 360-127", "ND 894-016", "ND 127-649", "ND 553-802",
  "HJK 482 GP", "BTR 217 GP", "LMN 905 GP", "CXW 631 GP", "FDG 348 GP", "KZP 776 GP", "NRS 159 GP",
] as const;

export const CONTAINER_PREFIXES = ["MSCU", "MAEU", "CMAU", "HLXU", "ONEU"] as const;

export const INSTRUCTIONS = [
  "",
  "Call the consignee 30 minutes before arrival.",
  "Gate pass required at the terminal. Bring the release letter.",
  "Reefer: keep the unit running and check the set-point on collection.",
  "Deliver to Gate 3, not the main entrance.",
  "Fragile cargo. Avoid sharp braking on the N3.",
] as const;
