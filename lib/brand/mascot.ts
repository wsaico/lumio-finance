/**
 * Kolqi, la mascota, en vector. Una sola función arma cada pose para la web,
 * la app y los archivos exportados (public/brand/mascot).
 *
 * Partes: cabeza azul con pantalla y cara celeste, auriculares naranja con los
 * corchetes del logo, cuerpo blanco con la "k", brazos que cambian según la pose.
 */

export type MascotPose = "wave" | "mic" | "scan" | "chat" | "coin" | "card" | "approve" | "point"
export type MascotFace = "smile" | "happy" | "wink" | "focus"

const C = {
    navy: "#14327E",
    navyDeep: "#0B1F55",
    screen: "#071334",
    cyan: "#9BEFFF",
    orange: "#FF5A1F",
    orangeDeep: "#E2400C",
    brand: "#0032A8",
    white: "#FFFFFF",
    shell: "#EEF1F7",
}

const FACE: Record<MascotFace, string> = {
    smile: `
      <circle cx="166" cy="122" r="16" fill="none" stroke="${C.cyan}" stroke-width="9"/>
      <circle cx="234" cy="122" r="16" fill="none" stroke="${C.cyan}" stroke-width="9"/>
      <path d="M180 156 Q200 172 220 156" fill="none" stroke="${C.cyan}" stroke-width="8" stroke-linecap="round"/>`,
    happy: `
      <path d="M150 128 Q166 106 182 128" fill="none" stroke="${C.cyan}" stroke-width="9" stroke-linecap="round"/>
      <path d="M218 128 Q234 106 250 128" fill="none" stroke="${C.cyan}" stroke-width="9" stroke-linecap="round"/>
      <path d="M178 152 Q200 176 222 152" fill="none" stroke="${C.cyan}" stroke-width="8" stroke-linecap="round"/>`,
    wink: `
      <circle cx="166" cy="122" r="16" fill="none" stroke="${C.cyan}" stroke-width="9"/>
      <path d="M218 124 Q234 112 250 124" fill="none" stroke="${C.cyan}" stroke-width="9" stroke-linecap="round"/>
      <path d="M180 156 Q200 172 220 156" fill="none" stroke="${C.cyan}" stroke-width="8" stroke-linecap="round"/>`,
    focus: `
      <circle cx="166" cy="124" r="13" fill="${C.cyan}"/>
      <circle cx="234" cy="124" r="13" fill="${C.cyan}"/>
      <path d="M186 158 H214" fill="none" stroke="${C.cyan}" stroke-width="8" stroke-linecap="round"/>`,
}

/** Corchete del logo: naranja con la tapa azul arriba */
const bracket = (x: number, flip: boolean) => {
    const s = flip ? -1 : 1
    const t = (dx: number) => x + s * dx
    return `
    <path d="M${t(22)} 64 L${t(0)} 64 Q${t(-12)} 64 ${t(-14)} 78 L${t(-30)} 176 Q${t(-32)} 190 ${t(-18)} 190 L${t(2)} 190 L${t(5)} 176 L${t(-8)} 176 Q${t(-14)} 176 ${t(-13)} 170 L${t(1)} 84 Q${t(2)} 78 ${t(8)} 78 L${t(19)} 78 Z" fill="${C.orange}"/>
    <path d="M${t(22)} 64 L${t(0)} 64 Q${t(-12)} 64 ${t(-14)} 78 L${t(-15)} 84 Q${t(-2)} 76 ${t(19)} 78 Z" fill="${C.brand}"/>`
}

const K = (cx: number, cy: number, scale = 1, fill = C.navyDeep) =>
    `<path transform="translate(${cx} ${cy}) scale(${scale})" fill="${fill}" d="M-9 -20 h9 l-3.4 16 l14 -12 h12 l-16 14 l10 20 h-11 l-7 -14 l-4 3.4 l-2.2 10.6 h-9 z"/>`

/** Brazo blanco con puño azul; `angle` gira desde el hombro (0 = abajo) */
const arm = (sx: number, sy: number, angle: number, length = 62) => `
    <g transform="translate(${sx} ${sy}) rotate(${angle})">
      <rect x="-13" y="-4" width="26" height="${length}" rx="13" fill="${C.white}" stroke="#D3DAE6" stroke-width="2.5"/>
      <rect x="-14" y="${length - 18}" width="28" height="12" rx="6" fill="${C.brand}"/>
      <circle cx="0" cy="${length + 6}" r="17" fill="${C.navy}"/>
    </g>`

/** Punta del brazo (donde queda la mano) para ubicar lo que sostiene */
const hand = (sx: number, sy: number, angle: number, length = 62) => {
    const r = ((angle + 90) * Math.PI) / 180
    return { x: sx + Math.cos(r) * (length + 6), y: sy + Math.sin(r) * (length + 6) }
}

const PROPS = {
    coin: (x: number, y: number) => `
      <g transform="translate(${x} ${y})">
        <rect x="40" y="-38" width="12" height="46" rx="3" fill="${C.orange}"/>
        <rect x="24" y="-18" width="12" height="26" rx="3" fill="${C.brand}"/>
        <circle cx="0" cy="-6" r="36" fill="${C.orangeDeep}"/>
        <circle cx="-3" cy="-8" r="34" fill="${C.orange}"/>
        <circle cx="-3" cy="-8" r="25" fill="none" stroke="#FFFFFF" stroke-opacity=".35" stroke-width="3"/>
        ${K(-3, -8, 1, "#FFFFFF")}
      </g>`,
    mic: (x: number, y: number) => `
      <g transform="translate(${x} ${y}) rotate(-12)">
        <rect x="-7" y="-8" width="14" height="44" rx="7" fill="${C.navyDeep}"/>
        <rect x="-21" y="-62" width="42" height="58" rx="21" fill="${C.orange}"/>
        <path d="M-14 -44 H14 M-14 -32 H14 M-14 -20 H14" stroke="#FFFFFF" stroke-opacity=".45" stroke-width="3" stroke-linecap="round"/>
        <path d="M-30 -30 Q-30 4 0 4 Q30 4 30 -30" fill="none" stroke="${C.brand}" stroke-width="5" stroke-linecap="round"/>
      </g>
      <g fill="none" stroke="${C.orange}" stroke-width="5" stroke-linecap="round" opacity=".9">
        <path d="M${x + 44} ${y - 58} q10 14 0 28"/>
        <path d="M${x + 58} ${y - 68} q16 24 0 48"/>
      </g>`,
    scan: (x: number, y: number) => `
      <g transform="translate(${x} ${y}) rotate(8)">
        <rect x="-34" y="-74" width="68" height="120" rx="14" fill="${C.navyDeep}"/>
        <rect x="-27" y="-64" width="54" height="100" rx="8" fill="#FFFFFF"/>
        <path d="M-18 -50 H18 M-18 -38 H8 M-18 -26 H14 M-18 -14 H4" stroke="#CBD5E1" stroke-width="5" stroke-linecap="round"/>
        <path d="M-18 4 H18" stroke="${C.navy}" stroke-width="6" stroke-linecap="round"/>
        <rect x="-30" y="-22" width="60" height="5" rx="2.5" fill="${C.orange}"/>
        <path d="M-30 -62 v-8 h8 M30 -62 v-8 h-8 M-30 32 v8 h8 M30 32 v8 h-8" fill="none" stroke="${C.orange}" stroke-width="4" stroke-linecap="round"/>
      </g>`,
    card: (x: number, y: number) => `
      <g transform="translate(${x} ${y}) rotate(-14)">
        <rect x="-58" y="-38" width="116" height="74" rx="12" fill="${C.brand}"/>
        <path d="M-58 10 Q0 -14 58 18 V24 Q58 36 46 36 H-46 Q-58 36 -58 24 Z" fill="${C.orange}"/>
        <rect x="-44" y="-22" width="22" height="16" rx="4" fill="#FFD27A"/>
        <path d="M-44 -2 H-4" stroke="#FFFFFF" stroke-opacity=".7" stroke-width="4" stroke-linecap="round"/>
      </g>`,
    // El globo va fijo arriba a la derecha, sin tapar la cara
    chat: (_x: number, _y: number) => `
      <g transform="translate(336 76) scale(.74)">
        <path d="M-58 -96 H58 Q72 -96 72 -82 V-34 Q72 -20 58 -20 H-14 L-34 -2 L-30 -20 H-58 Q-72 -20 -72 -34 V-82 Q-72 -96 -58 -96 Z" fill="#FFFFFF" stroke="${C.shell}" stroke-width="3"/>
        <circle cx="-28" cy="-58" r="8" fill="${C.brand}"/>
        <circle cx="0" cy="-58" r="8" fill="${C.brand}" opacity=".6"/>
        <circle cx="28" cy="-58" r="8" fill="${C.brand}" opacity=".3"/>
      </g>`,
    approve: (x: number, y: number) => `
      <g transform="translate(${x} ${y})">
        <circle cx="0" cy="-8" r="30" fill="${C.orange}"/>
        <path d="M-13 -8 L-4 2 L14 -16" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      </g>`,
}

interface PoseSpec {
    left: number
    right: number
    face: MascotFace
    prop?: { kind: keyof typeof PROPS; side: "left" | "right"; dx?: number; dy?: number }
}

// Ángulos desde el hombro: 0 = colgando, 90 = horizontal hacia afuera, 180 = arriba
const HANG = 28
const POSES: Record<MascotPose, PoseSpec> = {
    wave: { left: 150, right: 52, face: "smile", prop: { kind: "coin", side: "right", dx: 14, dy: 10 } },
    mic: { left: HANG, right: 150, face: "happy", prop: { kind: "mic", side: "right", dx: 4, dy: 6 } },
    scan: { left: HANG, right: 140, face: "focus", prop: { kind: "scan", side: "right", dx: 4, dy: 10 } },
    chat: { left: HANG, right: 112, face: "smile", prop: { kind: "chat", side: "right" } },
    coin: { left: HANG, right: 120, face: "happy", prop: { kind: "coin", side: "right", dx: 10, dy: 8 } },
    card: { left: HANG, right: 128, face: "wink", prop: { kind: "card", side: "right", dx: -6, dy: 4 } },
    approve: { left: HANG, right: 160, face: "happy", prop: { kind: "approve", side: "right", dx: 0, dy: -10 } },
    point: { left: HANG, right: 100, face: "smile" },
}

export const MASCOT_VIEWBOX = "0 0 400 440"

/** SVG de la mascota en una pose. `title` describe la imagen para lectores de pantalla. */
export function mascotSvg(pose: MascotPose = "wave", title = "Kolqi, la mascota de Kolqi"): string {
    const p = POSES[pose]
    const L = { x: 130, y: 268 }
    const R = { x: 270, y: 268 }
    const leftArm = arm(L.x, L.y, p.left)
    const rightArm = arm(R.x, R.y, -p.right)
    let prop = ""
    if (p.prop) {
        const shoulder = p.prop.side === "left" ? L : R
        const angle = p.prop.side === "left" ? p.left : -p.right
        const h = hand(shoulder.x, shoulder.y, angle)
        prop = PROPS[p.prop.kind](h.x + (p.prop.dx || 0), h.y + (p.prop.dy || 0))
    }
    // Los brazos van delante del cuerpo para que siempre se vean
    const behind = ""
    const front = leftArm + rightArm

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MASCOT_VIEWBOX}" role="img" aria-label="${title}">
  <title>${title}</title>
  <defs>
    <linearGradient id="kq-head" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2447A6"/><stop offset="1" stop-color="${C.navyDeep}"/>
    </linearGradient>
    <linearGradient id="kq-body" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#E3E8F2"/>
    </linearGradient>
    <clipPath id="kq-body-clip"><path d="M200 222 C268 222 292 270 290 318 C288 370 252 392 200 392 C148 392 112 370 110 318 C108 270 132 222 200 222 Z"/></clipPath>
  </defs>
  <ellipse cx="200" cy="424" rx="92" ry="10" fill="#0B1F55" opacity=".10"/>
  ${behind}
  <rect x="166" y="380" width="68" height="22" rx="11" fill="${C.navy}"/>
  <path d="M200 222 C268 222 292 270 290 318 C288 370 252 392 200 392 C148 392 112 370 110 318 C108 270 132 222 200 222 Z" fill="url(#kq-body)"/>
  <g clip-path="url(#kq-body-clip)">
    <ellipse cx="114" cy="352" rx="34" ry="58" fill="${C.navy}"/>
    <ellipse cx="286" cy="352" rx="34" ry="58" fill="${C.navy}"/>
    <path d="M110 330 Q200 356 290 330" fill="none" stroke="${C.shell}" stroke-width="3"/>
  </g>
  <circle cx="200" cy="296" r="33" fill="${C.orange}"/>
  ${K(200, 296, 1.12)}
  <rect x="178" y="206" width="44" height="22" rx="10" fill="${C.navyDeep}"/>
  ${bracket(78, false)}
  ${bracket(322, true)}
  <circle cx="98" cy="128" r="27" fill="${C.orange}"/>
  <circle cx="98" cy="128" r="13" fill="${C.brand}"/>
  <circle cx="302" cy="128" r="27" fill="${C.orange}"/>
  <circle cx="302" cy="128" r="13" fill="${C.brand}"/>
  <rect x="98" y="38" width="204" height="180" rx="78" fill="url(#kq-head)"/>
  <rect x="120" y="62" width="160" height="132" rx="54" fill="${C.screen}"/>
  <path d="M236 70 Q268 74 272 104" fill="none" stroke="#FFFFFF" stroke-opacity=".14" stroke-width="10" stroke-linecap="round"/>
  <g opacity=".35" filter="none">${FACE[p.face].replace(/stroke-width="(\d+)"/g, (_m, w) => `stroke-width="${Number(w) + 8}"`)}</g>
  ${FACE[p.face]}
  ${front}
  ${prop}
</svg>`
}

export const MASCOT_POSES: MascotPose[] = ["wave", "mic", "scan", "chat", "coin", "card", "approve", "point"]
