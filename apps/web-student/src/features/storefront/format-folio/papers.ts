/** Structures of the three illustrated HSA templates: HSA_FULL, HSA_PART_MATH and HSA_SUBJECT_LY. */
export const papers = [
  {
    key: "full",
    minutes: 195,
    points: 150,
    rows: [
      { name: "part.title", questions: 50, minutes: 75 },
      { name: "rows.language", questions: 50, minutes: 60 },
      { name: "rows.science", questions: 50, minutes: 60 },
    ],
  },
  {
    key: "part",
    minutes: 75,
    points: 50,
    rows: [
      { name: "rows.choice", questions: 32 },
      { name: "rows.short", questions: 15 },
      { name: "rows.group", questions: 3 },
    ],
  },
  {
    key: "subject",
    minutes: null,
    points: 17,
    rows: [
      { name: "rows.choice", questions: 13 },
      { name: "rows.group", questions: 3 },
      { name: "rows.short", questions: 1 },
    ],
  },
] as const;

export type Paper = (typeof papers)[number];
export type Format = Paper["key"];
