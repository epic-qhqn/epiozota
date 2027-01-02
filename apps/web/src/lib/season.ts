export type Season = "winter" | "tet" | "national";

export const SEASON_LABELS: Record<Season, string> = {
  winter: "Giáng sinh và Năm mới",
  tet: "Tết Nguyên đán",
  national: "Quốc lễ",
};

/** Mùng 1 Tết theo lịch Việt Nam (năm 2030 lệch một ngày so với lịch Trung Quốc). */
const TET_DATES = [
  "2026-02-17", "2027-02-06", "2028-01-26", "2029-02-13", "2030-02-02",
  "2031-01-23", "2032-02-11", "2033-01-31", "2034-02-19", "2035-02-08",
  "2036-01-28", "2037-02-15", "2038-02-04", "2039-01-24", "2040-02-12",
];

const DAY_MS = 86_400_000;

/** Dịp lễ đang diễn ra: Tết (trước 14 ngày, sau 9 ngày), 1/12 đến 10/1, 28/4 đến 1/5, 31/8 đến 3/9. */
export function getSeason(now: Date): Season | null {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const nearTet = TET_DATES.some((d) => {
    const days = (today - Date.parse(d)) / DAY_MS;
    return days >= -14 && days <= 9;
  });
  if (nearTet) return "tet";

  const md = (now.getMonth() + 1) * 100 + now.getDate();
  if (md >= 1201 || md <= 110) return "winter";
  if ((md >= 428 && md <= 501) || (md >= 831 && md <= 903)) return "national";
  return null;
}
