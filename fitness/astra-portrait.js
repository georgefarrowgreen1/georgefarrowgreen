// A light, local preview. Keep the home page independent of the 3D world.
// The palette contract test compares these swatches to the rider shader.
import { svg } from "./ui.js";
import { visibleStyle } from "./astra-identity.js";

const paints = ["#ff410f","#10b7b2","#8552eb","#f4bd22","#1f80ff","#f42e5d","#202534","#d6f524","#e3ecfd","#0891da"];
const skinTones = ["#c58662","#6a3d2d","#d4a086","#9b5f44","#4b2a23","#b37b54"];
const carbon = "#111827", white = "#f5faff";
let serial = 0;

export async function riderPortrait(storage, owner) {
  let saved;
  try {
    if (owner) saved = await storage.get(["alpine-kit", owner]);
  } catch { /* The default kit also works when local storage is unavailable. */ }
  const kit = saved?.kit ?? saved;
  const [colour,tone,pattern,frame,tint,rim,lid,boots] = [10,6,8,7,10,6,3,3].map((limit,i) =>
    Number.isInteger(kit?.[i]) && kit[i] >= 0 && kit[i] < limit ? kit[i] : 0);
  const style = visibleStyle(saved?.style);
  const jersey = style.primary || paints[colour], trim = style.secondary || "#0c1122";
  const accents = [white,carbon,jersey], helmet = style.helmetPaint || accents[lid], shoe = accents[boots];
  const paint = style.framePaint || paints[tint], skin = skinTones[tone];
  const hair = ["#25150f","#9b6d39","#6c6865"][style.hairTint || 0];
  const visor = ["#0c2435","#c73e07","#13151b"][style.glasses || 0];
  const width = [4.9,6.4,3.9,7,5,5.5,4.8][frame], shine = [.8,.46,.18][style.finish || 0];
  const tyre = [25,28,30,32,35,38,42].includes(saved?.parts?.width) ? saved.parts.width : frame === 4 ? 38 : 28;

  // Namespace paint servers so a refreshed preview never inherits another kit.
  const id = "astra-portrait-" + (++serial) + "-";
  const ink = name => `url(#${id}${name})`;
  const gradient = (name, colours, x=0, y=1) =>
    `<linearGradient id="${id}${name}" x2="${x}" y2="${y}">${colours.map((c,i) =>
      `<stop offset="${i/(colours.length-1)}" stop-color="${c}"/>`).join("")}</linearGradient>`;
  const path = (d,fill,opacity=1) => `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
  const line = (d,stroke,w,opacity=1) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" opacity="${opacity}"/>`;
  const metal = ink("metal"), dark = ink("carbon"), bib = ink("bib"), black = "#060913";
  const gloss = ink("light");
  const lit = (d,base,opacity=1) => path(d,base) + path(d,gloss,opacity);

  // Wheelbase 1.01 m. The tyre contact points, hoods, saddle and both
  // pedal spindles are fixed, even when the build or kit changes.
  function wheel(x,rear) {
    const rubber = tyre * .086, depth = [1.9,4.9,5.5,5.5,3.6,1.6][rim], r = 29-rubber;
    const disc = rear && rim === 2;
    const spokes = Array.from({length:10},(_,i)=>
      `<path transform="rotate(${i*18})" d="M-1 -27L1 27"/>`).join("");
    return `<g transform="translate(${x} 96)">
      <ellipse cy="29" rx="18" ry="1.6" fill="${ink("shadow")}"/>
      <circle r="${29-rubber/2}" fill="none" stroke="#070b13" stroke-width="${rubber}"/>
      <circle r="28.8" fill="none" stroke="#8ba6c1" stroke-width=".55" opacity=".89"/>
      ${disc ? `<circle r="${r}" fill="${dark}"/>` :
        `<g stroke="#aec4d8" stroke-width=".21" opacity=".78">${spokes}</g>`}
      <circle r="${r-depth/2}" fill="none" stroke="${dark}" stroke-width="${depth+.25}"/>
      <circle r="${r}" fill="none" stroke="${rim===3 ? "#ffd375" : rim===5 ? "#c7cfd8" : "#67778e"}" stroke-width=".56"/>
      <circle r="${r-depth}" fill="none" stroke="#a2b9d2" stroke-width=".32"/>
      <circle r="${r-depth/2}" fill="none" stroke="${rim===3 ? "#e0ae60" : "#c9d6e8"}" opacity=".86"
        stroke-width="${depth*.53}" pathLength="90" stroke-dasharray="4 1 1 24" transform="rotate(-40)"/>
      <circle r="5.9" fill="none" stroke="${metal}" stroke-width="1.1"/>
      <circle r="4" fill="none" stroke="#7f8da3" stroke-width="3" stroke-dasharray="1.6 2.59"/>
      <circle r="2.1" fill="${black}"/>
    </g>`;
  }

  function bicycle() {
    const fork = "M149 68L154 67Q158 80 165 95L165 97H163Q153 81 149 68Z";
    const tubes = "M76 96L101 66M76 96L111 102M98 59L146 55M98 59L111 102M146 55L151 68M151 66L111 102";
    return `
      ${line("M100 62L94 41",dark,3.5)}
      ${line("M96 43L99 55","#aec7df",.52)}
      ${line("M93 43L97 43L101 41M93 43L89 41","#8b9aab",.65)}
      ${path("M83 40Q85 38 92 39L105 39Q107 41 103 41L92 41.8Q85 43 83 40",dark)}
      ${line("M146 56L144 51L156 50L161 54",dark,3.2)}
      ${line("M145 49.8L156 49","#9cb0cc",.65)}
      ${line("M161 54C169 55 166 65 160 65L154 65",dark,2.55)}
      ${line("M161 54L166 50Q169 54 169 60",dark,1.6)}
      ${line("M165 56Q167 65 155 64M167 52Q169 55 169 59","#aec7df",.45)}
      ${line("M111 102L114 87.5L117 87.5",dark,2.6)}
      ${line("M76 96L101 66M76 96L111 102",paint,2.7)}
      ${line("M98 59L146 55",paint,3.2)}
      ${line("M98 59L111 102M146 55L151 68",paint,width)}
      ${line("M151 66L111 102",paint,width)}
      ${lit("M141 53.7L149 52.7L154 67L148 70Q149 58 137 57.3Z",paint,.6)}
      ${lit(fork,paint,.64)}
      ${line(tubes,gloss,1.9,.65)}
      ${line("M100 57.8L144 54M146 68L114 97M153 68L164 95M77 95L100 67",white,.65,shine)}
      ${line("M149 68.3L154 67",black,.4,.62)}
      ${line("M122 83L132 74",dark,4.4)}
      ${line("M120 82L131 72",metal,4.6)}
      ${line("M130 73L133 70",carbon,3.8)}
      ${line("M125 77L128 80",paint,2)}
      <circle cx="164" cy="96" r="1.4" fill="${carbon}"/>
      <circle cx="76" cy="96" r="5" fill="${metal}"/>
      <circle cx="76" cy="96" r="3.6" fill="none" stroke="${dark}" stroke-width="1.3"/>
      <circle cx="111" cy="102" r="8.2" fill="${dark}" stroke="${metal}" stroke-width=".9"/>
      <circle cx="111" cy="102" r="6.2" fill="none" stroke="#6b7a90" stroke-width=".45"/>
      ${line("M111 93.6L76 91Q71 92 72 98L82 107L111 110.5","#c6d0de",.62)}
      ${line("M75 93Q80 91 86 92",white,.35)}
      ${line("M76 96L73 101L82 106",dark,2.4)}
      ${line("M111 102L108 116.5",dark,2.6)}
      ${line("M110 103L107 116","#a5bad5",.5)}
      <circle cx="111" cy="102" r="1.4" fill="${metal}"/>
      ${line("M105 116.5H111",carbon,1.65)}`;
  }

  function foot(x,y) {
    return `<g transform="translate(${x} ${y})">
      ${lit("M-15 -8Q-12 -6 -7 -8L-3 -5Q6 -3 6 -1L5 0H-3L-15 -3Z",shoe)}
      ${line("M-15 -3L-3 0H5",carbon,1)}
      ${line("M-6 -5L-7 -2M-3 -4L-4 -2",carbon,.76)}
      ${line("M-13 -6L-10 -5",jersey,1.4)}
    </g>`;
  }
  function legs() {
    const thigh = [115,113,116][style.build || 0];
    return `
      ${lit("M101 64L112 63C113 68 109 70 109 76Q110 82 105 92L101 104L94 103Q95 85 98 75Q98 70 101 64Z",skin)}
      ${lit("M96 90L105 91Q101 100 101 110L94 110Z",white)}
      ${line("M96 91L104 92",trim,.95)}
      ${foot(108,116.5)}
      ${path(`M97 22C80 25 82 40 92 45Q96 51 99 66Q107 68 114 64C${thigh} 53 108 46 108 37L110 29Z`,bib)}
      ${line("M99 64Q106 66 114 62","#69788e",.62)}
      ${line("M86 34Q91 40 102 42Q110 49 111 60","#8292ad",.48,.62)}
      ${line("M99 44L103 45",jersey,1.2)}
    `;
  }
  function farLeg() {
    return `
      ${lit("M123 44Q140 46 128 59L108 83L102 77Q108 64 119 53Z",skin)}
      ${path("M97 24Q114 34 127 44L119 56L92 40Z",dark)}
      ${lit("M111 65L118 71L108 82L100 81Z",white)}
      ${foot(114,87.5)}
    `;
  }
  function head() {
    return `
      ${lit("M131 18L142 14L146 20L138 26Z",skin)}
      ${lit("M140 13L159 13L158 19L159 22L157 22L156 24L155 24.3Q155 29 151 27L145 23Q140 20 140 13",skin)}
      ${style.beard ? path("M145 18Q149 26 157 23L154 27Q151 29 145 23Z",hair,style.beard===1?.4:.92) : ""}
      ${path("M138 11L151 12L149 17Q144 14 144 21L139 18Z",hair)}
      ${style.hair ? path(style.hair===2 ? "M141 13Q136 10 132 13Q127 16 117 14Q121 19 131 17L141 17Z" :
        "M141 13Q134 11 136 16Q133 19 138 19Q139 22 143 19Z",hair) : ""}
      ${line("M139 14L146 22L152 27M146 22L150 14",black,1)}
      ${lit("M144 19Q142 15 145 15Q148 15 146 19Q145 21 144 19",skin)}
      ${line("M154 24L156 24",black,.36,.6)}
      ${lit("M148 14L161 16L159 21L155 21L152 17L148 16Z",visor)}
      ${line("M156 16L160 17L158 19","#9ceaff",.82)}
      ${lit("M137 15C135 5 144 2 151 4Q160 6 162 15L150 14Q144 13 141 17Z",helmet)}
      ${line("M138 15Q144 11 161 15",carbon,1.2)}
      ${path("M139 11Q143 6 151 6L144 9ZM146 11Q153 6 158 11L154 10ZM138 9Q139 6 144 5Z",carbon)}
      ${line("M142 6Q150 2 157 8",white,.66,.78)}
    `;
  }
  function upperBody() {
    const back = [19,21,17][style.build || 0];
    const top = `M94 24C104 ${back} 119 10 134 15L139 22Q139 33 124 36L109 41Z`;
    const panels = [
      "",
      path("M108 14L120 40L127 38L116 12Z",trim),
      path("M102 32L141 16L142 40L109 42Z",trim),
      line("M101 19L121 41M108 16L128 38M115 13L135 35M122 10L142 32",trim,3,.84),
      path("M97 13L121 22L117 44H96Z",trim)+line("M104 13L124 20L120 39","#ffa82b",1.5),
      line("M96 20L140 20M96 28L140 28M96 36L140 36",trim,3.2,.9),
      path("M94 33L142 25L142 44H94Z",trim,.9),
      path("M94 14L101 14L103 44H94ZM132 8L142 8L142 44L134 44Z",trim)
    ];
    return `
      ${path("M131 27L140 27L146 44L161 51L160 54L140 49Z",skin)}
      ${path("M131 27L140 27L146 44L161 51L160 54L140 49Z",black,.42)}
      ${path(top,jersey)}
      <clipPath id="${id}kit">${path(top,white)}</clipPath>
      <g clip-path="${ink("kit")}">${panels[pattern]}</g>
      ${path(top,gloss,.73)}
      ${line("M95 24Q119 11 132 15",white,.68,.48)}
      ${line("M99 25L108 21L111 24L103 28",white,.6,.36)}
      ${line("M94 24L109 41",carbon,1.2,.7)}
      ${lit("M134 32L142 28Q146 34 148 41C154 42 156 46 162 50L159 54Q151 52 144 49Q142 49 140 45Z",skin)}
      ${lit("M125 22Q126 13 136 17Q141 19 145 31L135 37Q124 27 125 22",jersey)}
      ${line("M134 35L144 29",trim,1.7)}
      ${lit("M157 49Q163 47 166 50Q168 54 165 56L162 56L157 54Z",carbon)}
      ${line("M158 50Q163 48 165 50",white,.78,.66)}
      ${line("M166 53L165 55M164 53L163 55",skin,1.4)}
    `;
  }
  return svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 130" width="240" height="130"
    role="img" aria-label="Your Astra rider and bike" stroke-linecap="round" stroke-linejoin="round">
    <defs>
      ${gradient("carbon",["#566277","#171f2e","#060913","#273347"])}
      ${gradient("metal",["#ecf5ff","#8794a7","#d0dbe8","#46556d"],.35,1)}
      ${gradient("bib",["#414c64","#222b3e","#0a0e19","#202635"],.9,.43)}
      <linearGradient id="${id}light" x2=".3" y2="1">
        <stop stop-color="#fff" stop-opacity=".43"/>
        <stop offset=".37" stop-color="#fff" stop-opacity="0"/>
        <stop offset="1" stop-color="#06091a" stop-opacity=".55"/>
      </linearGradient>
      <radialGradient id="${id}shadow"><stop stop-opacity=".72"/><stop offset="1" stop-opacity="0"/></radialGradient>
    </defs>
    ${wheel(76,true)}${wheel(164,false)}
    ${farLeg()}${bicycle()}${legs()}${head()}${upperBody()}
  </svg>`);
}
