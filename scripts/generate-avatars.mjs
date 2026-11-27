import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync("public/avatars", { recursive: true });
for (let i = 0; i < 30; i++) {
  const bg = ["#dceaff", "#e6e0f5", "#dcefe8", "#f2e8db", "#dfe9ef"][i % 5],
    shirt = ["#1b4378", "#385572", "#526488", "#245e70", "#5b4e75"][i % 5],
    skin = ["#ecc2a4", "#d6a182", "#f2d1b7", "#dcb899"][i % 4],
    hair = ["#4b3b35", "#675448", "#c1aaa0", "#302d31", "#a17b50"][i % 5],
    female = i % 2 === 1,
    glasses = i % 4 === 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 280"><rect width="240" height="280" fill="${bg}"/><circle cx="182" cy="48" r="87" fill="white" opacity=".25"/><path d="M30 280v-32q5-61 90-63 85 2 90 63v32" fill="${shirt}"/>${female ? `<path d="M60 157V85Q57 25 121 26q62 1 61 65v98l-30 12-63-1z" fill="${hair}"/>` : ""}<path d="M99 164v33q21 19 42 0v-33" fill="${skin}"/><ellipse cx="73" cy="115" rx="10" ry="18" fill="${skin}"/><ellipse cx="167" cy="115" rx="10" ry="18" fill="${skin}"/><path d="M73 83q2-45 48-45 47 0 47 45v48q-2 47-48 49-45-6-47-49z" fill="${skin}"/><path d="M70 99V76q1-49 49-47 54-3 54 50v22l-14-23q-40 3-59-20-6 27-30 41" fill="${hair}"/><path d="M88 101q10-5 19 0m27 0q10-5 19 0" stroke="${hair}" stroke-width="4" fill="none" stroke-linecap="round"/><ellipse cx="99" cy="114" rx="3" ry="4" fill="#263444"/><ellipse cx="143" cy="114" rx="3" ry="4" fill="#263444"/><path d="m120 117-4 16h8" fill="none" stroke="#bd8b72" stroke-width="2" stroke-linecap="round"/><path d="M105 147q15 12 30 0" fill="none" stroke="#a66b61" stroke-width="3" stroke-linecap="round"/>${glasses ? '<g fill="none" stroke="#354258" stroke-width="3"><rect x="82" y="105" width="31" height="23" rx="8"/><rect x="129" y="105" width="31" height="23" rx="8"/><path d="M113 112h16m-55-3 8 3m78 0 8-4"/></g>' : ""}<path d="m98 190 22 19-24 23-15-31m61-11-22 19 24 23 15-31" fill="#fff" opacity=".92"/><path d="m120 209-8 13 8 48 8-48z" fill="${female ? "#a2bddb" : "#316daa"}"/><path d="M64 280v-43m112 43v-43" stroke="white" opacity=".13" stroke-width="2"/><text x="220" y="267" text-anchor="end" fill="white" opacity=".7" font-family="sans-serif" font-size="11">ДЕМО</text></svg>`;
  const accessory =
    i < 20
      ? ""
      : i % 2 === 0
        ? '<path d="M81 95q38-24 78 0V70q-37-22-78 0z" fill="#1d2d45"/><path d="M85 141q35 44 71 0-9 49-36 49-27-1-35-49" fill="#6a5140" opacity=".85"/>'
        : '<circle cx="70" cy="139" r="6" fill="#d8ab53"/><circle cx="169" cy="139" r="6" fill="#d8ab53"/><path d="M68 80q54-70 105 0-12-60-56-59-45 0-49 59" fill="#814e42"/>';
  writeFileSync(
    `public/avatars/person-${i + 1}.svg`,
    svg.replace('<text x="220"', accessory + '<text x="220"'),
  );
}
