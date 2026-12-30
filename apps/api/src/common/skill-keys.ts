/** 잘 다루는 것(skills)의 이름을 검색용으로 바꾼다. 화면에는 원래 표기를 그대로 보여준다. */
export const toSkillKeys = (skills: string[]) => [
  ...new Set(skills.map((skill) => skill.toLowerCase())),
];
