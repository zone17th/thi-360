/** The hero, the interactive FULL paper and the exam journey show the same question. */
export const sequenceAnswer = { letter: "C", value: 17 } as const;
export const sequenceChoices = [
  { letter: "A", value: 12 },
  { letter: "B", value: 15 },
  sequenceAnswer,
  { letter: "D", value: 20 },
] as const;
