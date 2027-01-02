export type UnitCategoryId =
  | "length"
  | "mass"
  | "time"
  | "speed"
  | "energy"
  | "pressure"
  | "temperature"
  | "angle";

export interface UnitDef {
  id: string;
  label: string;
  symbol: string;
  toBase: (v: number) => number;
  fromBase: (v: number) => number;
}

export interface UnitCategoryDef {
  id: UnitCategoryId;
  name: string;
  defaultFrom: string;
  defaultTo: string;
  units: UnitDef[];
}

function linearUnit(id: string, label: string, symbol: string, factorToBase: number): UnitDef {
  return {
    id,
    label,
    symbol,
    toBase: (v) => v * factorToBase,
    fromBase: (v) => v / factorToBase,
  };
}

export const UNIT_CATEGORIES: UnitCategoryDef[] = [
  {
    id: "length",
    name: "Độ dài",
    defaultFrom: "m",
    defaultTo: "cm",
    units: [
      linearUnit("mm", "Milimét", "mm", 0.001),
      linearUnit("cm", "Xentimét", "cm", 0.01),
      linearUnit("dm", "Đềximét", "dm", 0.1),
      linearUnit("m", "Mét", "m", 1),
      linearUnit("km", "Kilômét", "km", 1000),
      linearUnit("inch", "Inch", "in", 0.0254),
      linearUnit("ft", "Foot", "ft", 0.3048),
    ],
  },
  {
    id: "mass",
    name: "Khối lượng",
    defaultFrom: "kg",
    defaultTo: "g",
    units: [
      linearUnit("mg", "Miligam", "mg", 1e-6),
      linearUnit("g", "Gam", "g", 0.001),
      linearUnit("kg", "Kilôgam", "kg", 1),
      linearUnit("tan", "Tấn", "tấn", 1000),
      linearUnit("lb", "Pound", "lb", 0.45359237),
    ],
  },
  {
    id: "time",
    name: "Thời gian",
    defaultFrom: "h",
    defaultTo: "s",
    units: [
      linearUnit("ms", "Miligiây", "ms", 0.001),
      linearUnit("s", "Giây", "s", 1),
      linearUnit("min", "Phút", "phút", 60),
      linearUnit("h", "Giờ", "giờ", 3600),
      linearUnit("day", "Ngày", "ngày", 86400),
    ],
  },
  {
    id: "speed",
    name: "Vận tốc",
    defaultFrom: "km/h",
    defaultTo: "m/s",
    units: [
      linearUnit("m/s", "Mét/giây", "m/s", 1),
      linearUnit("km/h", "Kilômét/giờ", "km/h", 1 / 3.6),
      linearUnit("cm/s", "Xentimét/giây", "cm/s", 0.01),
      linearUnit("mph", "Dặm/giờ", "mph", 0.44704),
    ],
  },
  {
    id: "energy",
    name: "Năng lượng",
    defaultFrom: "kJ",
    defaultTo: "J",
    units: [
      linearUnit("J", "Joule", "J", 1),
      linearUnit("kJ", "Kilôjoule", "kJ", 1000),
      linearUnit("cal", "Calo", "cal", 4.184),
      linearUnit("kcal", "Kilôcalo", "kcal", 4184),
      linearUnit("eV", "Electron-volt", "eV", 1.602176634e-19),
      linearUnit("kWh", "Kilôwatt-giờ", "kWh", 3_600_000),
    ],
  },
  {
    id: "pressure",
    name: "Áp suất",
    defaultFrom: "atm",
    defaultTo: "mmHg",
    units: [
      linearUnit("Pa", "Pascal", "Pa", 1),
      linearUnit("kPa", "Kilôpascal", "kPa", 1000),
      linearUnit("bar", "Bar", "bar", 100_000),
      linearUnit("atm", "Atmosphere", "atm", 101_325),
      linearUnit("mmHg", "mmHg (Torr)", "mmHg", 101_325 / 760),
    ],
  },
  {
    id: "temperature",
    name: "Nhiệt độ",
    defaultFrom: "C",
    defaultTo: "K",
    units: [
      { id: "C", label: "Độ C (Celsius)", symbol: "°C", toBase: (v) => v, fromBase: (v) => v },
      {
        id: "K",
        label: "Kelvin",
        symbol: "K",
        toBase: (v) => v - 273.15,
        fromBase: (v) => v + 273.15,
      },
      {
        id: "F",
        label: "Độ F (Fahrenheit)",
        symbol: "°F",
        toBase: (v) => ((v - 32) * 5) / 9,
        fromBase: (v) => (v * 9) / 5 + 32,
      },
    ],
  },
  {
    id: "angle",
    name: "Góc",
    defaultFrom: "deg",
    defaultTo: "rad",
    units: [
      linearUnit("deg", "Độ", "°", 1),
      linearUnit("rad", "Radian", "rad", 180 / Math.PI),
      linearUnit("grad", "Gradian", "grad", 0.9),
    ],
  },
];

export function convertUnit(
  categoryId: UnitCategoryId,
  value: number,
  fromUnit: string,
  toUnit: string
): number {
  const cat = UNIT_CATEGORIES.find((c) => c.id === categoryId);
  if (!cat || !Number.isFinite(value)) return NaN;
  const from = cat.units.find((u) => u.id === fromUnit);
  const to = cat.units.find((u) => u.id === toUnit);
  if (!from || !to) return NaN;
  return to.fromBase(from.toBase(value));
}

export function formatConvertedValue(val: number): string {
  if (!Number.isFinite(val)) return "-";
  if (val === 0) return "0";
  const abs = Math.abs(val);
  if (abs >= 1e9 || abs < 1e-5) {
    return val.toExponential(4).replace(/\.?0+e/, "e");
  }
  const rounded = Number(val.toPrecision(7));
  return String(rounded);
}
