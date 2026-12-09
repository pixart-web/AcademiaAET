/**
 * Hand-drawn SVG scenes for the "Associa o número" game. Only each number's
 * position lives here — which word belongs to which number is the answer key
 * and stays on the server.
 */
export interface SceneItem {
    n: number;
    x: number;
    y: number;
}

interface KidOptions {
    x: number;
    y: number;
    skin?: string;
    hair?: string;
    top?: string;
    bottom?: string;
    shoe?: string;
    arms?: 'down' | 'up' | 'gun';
    cap?: string | null;
    stripe?: boolean;
    dress?: boolean;
    pig?: boolean;
    s?: number;
}

function kid(o: KidOptions): string {
    const {
        x,
        y,
        skin = '#f6c9a0',
        hair = '#8b4a2b',
        top = '#e4504a',
        bottom = '#2a6fb0',
        shoe = '#2a2a2a',
        arms = 'down',
        cap = null,
        stripe = false,
        dress = false,
        pig = false,
        s = 1,
    } = o;
    const arm = (side: number): string => {
        const sx = side * 15;
        if (arms === 'up')
            return `<path d="M${sx} -80 L${side * 30} -112" stroke="${skin}" stroke-width="8" stroke-linecap="round"/>`;
        if (arms === 'gun' && side === 1)
            return `<path d="M${sx} -78 L38 -78" stroke="${skin}" stroke-width="8" stroke-linecap="round"/>`;
        return `<path d="M${sx} -80 L${side * 25} -54" stroke="${skin}" stroke-width="8" stroke-linecap="round"/>`;
    };
    let g = `<g transform="translate(${x} ${y}) scale(${s})">`;
    g += `<rect x="-11" y="-38" width="9" height="36" rx="3" fill="${skin}"/><rect x="2" y="-38" width="9" height="36" rx="3" fill="${skin}"/>`;
    g += `<ellipse cx="-7" cy="0" rx="10" ry="5" fill="${shoe}"/><ellipse cx="9" cy="0" rx="10" ry="5" fill="${shoe}"/>`;
    g += dress
        ? `<path d="M-16 -52 L16 -52 L24 -26 L-24 -26Z" fill="${bottom}"/>`
        : `<rect x="-14" y="-54" width="28" height="22" rx="4" fill="${bottom}"/>`;
    g += arm(-1) + arm(1);
    g += `<rect x="-15" y="-88" width="30" height="38" rx="9" fill="${top}"/>`;
    if (stripe)
        for (let i = 0; i < 4; i++)
            g += `<rect x="-14" y="${-84 + i * 9}" width="28" height="4" fill="#fff" opacity=".9"/>`;
    g += `<circle cx="0" cy="-106" r="17" fill="${skin}"/>`;
    if (pig)
        g += `<circle cx="-19" cy="-92" r="7" fill="${hair}"/><circle cx="19" cy="-92" r="7" fill="${hair}"/>`;
    g += `<path d="M-17 -108 a17 17 0 0 1 34 0 Q4 -121 -17 -108Z" fill="${hair}"/>`;
    if (cap)
        g += `<path d="M-18 -111 a18 18 0 0 1 36 0Z" fill="${cap}"/><rect x="2" y="-113" width="24" height="5" rx="2.5" fill="${cap}"/>`;
    g += `<circle cx="-6" cy="-104" r="2" fill="#1f2a2e"/><circle cx="6" cy="-104" r="2" fill="#1f2a2e"/><path d="M-6 -97 q6 6 12 0" fill="none" stroke="#1f2a2e" stroke-width="2" stroke-linecap="round"/>`;
    return g + '</g>';
}
const leaf = (cx: number, cy: number, r: number, c = '#4aa83a'): string =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}"/><circle cx="${cx - r * 0.3}" cy="${cy - r * 0.3}" r="${r * 0.6}" fill="#63c24f" opacity=".7"/>`;

function scene1(): string {
    let s = `<rect width="800" height="520" fill="#bfe6f2"/>`;
    s += `<rect x="0" y="175" width="800" height="185" fill="#b9824a"/>`;
    for (let x = 270; x < 800; x += 22)
        s += `<path d="M${x} 175 V360" stroke="#946033" stroke-width="2"/>`;
    s += `<rect x="0" y="195" width="275" height="165" fill="#c4574a"/>`;
    for (let y = 205; y < 360; y += 20)
        for (let x = (y / 20) % 2 ? -10 : 5; x < 275; x += 40)
            s += `<rect x="${x}" y="${y}" width="36" height="16" rx="2" fill="#a84438"/>`;
    s += `<rect x="0" y="350" width="800" height="170" fill="#d8a672"/><ellipse cx="400" cy="500" rx="480" ry="46" fill="#a5d65f"/><rect x="0" y="500" width="800" height="20" fill="#a5d65f"/>`;
    // árvores
    s +=
        `<rect x="362" y="190" width="56" height="170" rx="10" fill="#8a5a3c"/>` +
        leaf(390, 125, 82) +
        leaf(325, 170, 56) +
        leaf(455, 170, 56);
    s +=
        `<rect x="650" y="180" width="38" height="180" rx="8" fill="#8a5a3c"/>` +
        leaf(650, 100, 70) +
        leaf(715, 140, 55) +
        leaf(590, 140, 52, '#3f9a33');
    s +=
        `<rect x="98" y="220" width="34" height="140" rx="8" fill="#8a5a3c"/>` +
        leaf(100, 120, 70) +
        leaf(35, 175, 48);
    // casa da árvore
    s += `<rect x="130" y="205" width="130" height="80" fill="#c98a4b"/>`;
    for (let x = 130; x < 260; x += 16)
        s += `<path d="M${x} 205V285" stroke="#a96d33" stroke-width="2"/>`;
    s += `<path d="M118 208 L195 148 L272 208Z" fill="#d9572e"/><rect x="166" y="222" width="38" height="38" rx="3" fill="#2a3a46"/><path d="M185 222V260M166 241H204" stroke="#c98a4b" stroke-width="3"/><rect x="120" y="283" width="150" height="9" fill="#946033"/>`;
    // casinha azul + escada
    s += `<rect x="560" y="228" width="100" height="62" fill="#3a9aa6"/><path d="M545 230 L610 178 L675 230Z" fill="#2d6f78"/><rect x="590" y="248" width="26" height="42" fill="#1f4f57"/><rect x="552" y="288" width="116" height="9" fill="#946033"/>`;
    s += `<path d="M515 360 L535 296 M545 360 L560 296" stroke="#7a4a2a" stroke-width="6" stroke-linecap="round"/>`;
    for (let i = 0; i < 5; i++) {
        const t = 0.15 + i * 0.18,
            y = 360 - t * 64 * 1.0;
        s += `<path d="M${516 + t * 20} ${y} H${546 + t * 14}" stroke="#7a4a2a" stroke-width="5" stroke-linecap="round"/>`;
    }
    // ponte de corda
    s += `<path d="M262 252 Q400 290 560 252" fill="none" stroke="#8a6a3c" stroke-width="5"/><path d="M262 214 Q400 232 560 214" fill="none" stroke="#8a6a3c" stroke-width="4"/>`;
    for (let x = 280; x < 560; x += 28)
        s += `<path d="M${x} 222 L${x + 14} 262 M${x + 14} 222 L${x} 262" stroke="#a88a58" stroke-width="2"/>`;
    // tronco: madeira
    s += `<rect x="212" y="440" width="96" height="34" rx="14" fill="#9a6a3a"/><ellipse cx="214" cy="457" rx="12" ry="17" fill="#d9b27a"/><ellipse cx="214" cy="457" rx="6" ry="9" fill="#b98c52"/>`;
    // crianças
    s += kid({
        x: 110,
        y: 470,
        hair: '#d9441c',
        top: '#8a5fd1',
        bottom: '#f2c230',
        arms: 'gun',
    });
    s += `<rect x="146" y="383" width="32" height="14" rx="5" fill="#2b9aa8"/><rect x="170" y="379" width="12" height="22" rx="3" fill="#e4504a"/>`;
    s += `<path d="M184 392 q20 -8 36 4 q-14 4 -18 14 q-6 -12 -18 -4Z" fill="#7fd0ee"/><circle cx="226" cy="388" r="5" fill="#7fd0ee"/><circle cx="214" cy="414" r="4" fill="#7fd0ee"/>`;
    s += kid({
        x: 400,
        y: 480,
        hair: '#2a1a12',
        top: '#3a9aa6',
        bottom: '#2f8c93',
        cap: '#d93838',
        stripe: true,
        arms: 'up',
    });
    s += kid({
        x: 560,
        y: 470,
        hair: '#f0932b',
        top: '#f27aa8',
        bottom: '#f27aa8',
        dress: true,
        arms: 'up',
        pig: true,
        stripe: true,
    });
    s += kid({
        x: 690,
        y: 490,
        hair: '#c43a2a',
        top: '#e4504a',
        bottom: '#4a8a3a',
        shoe: '#2f6fd0',
        arms: 'up',
    });
    return s;
}
const ITEMS_TREE_HOUSE: SceneItem[] = [
    { n: 1, x: 530, y: 330 },
    { n: 2, x: 390, y: 318 },
    { n: 3, x: 300, y: 506 },
    { n: 4, x: 650, y: 96 },
    { n: 5, x: 163, y: 389 },
    { n: 6, x: 214, y: 396 },
    { n: 7, x: 420, y: 352 },
    { n: 8, x: 765, y: 300 },
    { n: 9, x: 722, y: 484 },
    { n: 10, x: 400, y: 410 },
    { n: 11, x: 268, y: 457 },
    { n: 12, x: 185, y: 241 },
    { n: 13, x: 110, y: 430 },
    { n: 14, x: 410, y: 244 },
    { n: 15, x: 195, y: 190 },
];

function scene2(): string {
    let s = `<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#52c7f5"/><stop offset="1" stop-color="#bfeaf8"/></linearGradient></defs><rect width="800" height="520" fill="url(#sk)"/>`;
    const cloud = (x: number, y: number): string =>
        `<g fill="#fff"><ellipse cx="${x}" cy="${y}" rx="60" ry="22"/><ellipse cx="${x - 26}" cy="${y - 14}" rx="30" ry="22"/><ellipse cx="${x + 18}" cy="${y - 20}" rx="34" ry="26"/></g>`;
    s += cloud(250, 70) + cloud(620, 50) + cloud(60, 110);
    s += `<path d="M700 330 l30 -80 l30 80Z M740 340 l30 -100 l30 100Z M670 340 l24 -64 l24 64Z" fill="#2c6b3a"/>`;
    s += `<ellipse cx="400" cy="600" rx="640" ry="270" fill="#9fcf2a"/><ellipse cx="560" cy="470" rx="300" ry="70" fill="#8cc01e"/><ellipse cx="480" cy="410" rx="140" ry="32" fill="#2a9ad6"/>`;
    // torre
    s += `<rect x="108" y="290" width="12" height="160" fill="#2f6fb5"/><rect x="222" y="290" width="12" height="160" fill="#2f6fb5"/><rect x="118" y="215" width="106" height="78" fill="#4bb34b"/><circle cx="171" cy="250" r="20" fill="#e3f3f3" stroke="#2f6fb5" stroke-width="5"/>`;
    s += `<path d="M96 218 L171 148 L246 218Z" fill="#d93838"/><path d="M96 218 L171 148 L171 218Z" fill="#b82626"/><rect x="100" y="290" width="136" height="9" fill="#8a8f96"/>`;
    s += `<path d="M236 300 L292 450 M258 296 L312 440" stroke="#d93838" stroke-width="7" stroke-linecap="round"/>`;
    for (let i = 0; i < 6; i++) {
        const t = 0.12 + i * 0.16;
        s += `<path d="M${240 + t * 54} ${302 + t * 140} H${262 + t * 54}" stroke="#8a8f96" stroke-width="5" stroke-linecap="round"/>`;
    }
    // escorrega
    s += `<path d="M118 296 C58 304 24 366 34 452 L92 452 C90 392 110 352 140 322Z" fill="#fbc02d"/><path d="M118 296 C70 306 40 366 48 452" fill="none" stroke="#e29a00" stroke-width="5"/>`;
    // pirâmide de corda
    s += `<path d="M470 150 L350 440 M470 150 L590 440 M470 150 L470 440" stroke="#8a4a2a" stroke-width="5" fill="none"/><ellipse cx="470" cy="440" rx="124" ry="22" fill="none" stroke="#8a4a2a" stroke-width="5"/>`;
    for (const y of [220, 290, 360]) {
        const w = ((y - 150) / 290) * 120;
        s += `<path d="M${470 - w} ${y} Q470 ${y + 14} ${470 + w} ${y}" fill="none" stroke="#a8683a" stroke-width="3"/>`;
    }
    s += `<rect x="466" y="120" width="8" height="40" fill="#d93838"/><path d="M474 118 h34 l-8 12 l8 12 h-34Z" fill="#fbc02d"/>`;
    // bancos
    s += `<rect x="318" y="446" width="52" height="52" rx="6" fill="#d93838"/><rect x="376" y="456" width="52" height="44" rx="6" fill="#2f6fb5"/><rect x="434" y="446" width="56" height="54" rx="6" fill="#fbc02d"/><rect x="496" y="462" width="46" height="38" rx="6" fill="#4bb34b"/>`;
    // trave
    s += `<rect x="600" y="446" width="12" height="50" fill="#d93838"/><rect x="770" y="446" width="12" height="50" fill="#d93838"/><rect x="590" y="430" width="204" height="20" rx="4" fill="#7a4a2a"/><rect x="588" y="428" width="14" height="24" rx="3" fill="#8a8f96"/><rect x="784" y="428" width="14" height="24" rx="3" fill="#8a8f96"/>`;
    // crianças
    s += kid({
        x: 150,
        y: 490,
        hair: '#6b3a1a',
        top: '#e4504a',
        bottom: '#4aa84a',
        shoe: '#2f6fd0',
        arms: 'down',
    });
    s += kid({
        x: 505,
        y: 400,
        hair: '#f0932b',
        top: '#6fb7f0',
        bottom: '#f27aa8',
        dress: true,
        arms: 'up',
        s: 0.9,
    });
    s += `<g><rect x="396" y="396" width="30" height="40" rx="9" fill="#e4504a"/><circle cx="410" cy="378" r="17" fill="#f6c9a0"/><path d="M393 376 a17 17 0 0 1 34 0 Q412 366 393 376Z" fill="#1f1a14"/><circle cx="404" cy="380" r="2" fill="#1f2a2e"/><circle cx="416" cy="380" r="2" fill="#1f2a2e"/><path d="M404 387 q6 5 12 0" fill="none" stroke="#1f2a2e" stroke-width="2" stroke-linecap="round"/><rect x="396" y="430" width="44" height="12" rx="5" fill="#2f6fb5"/><rect x="432" y="432" width="10" height="24" rx="4" fill="#f6c9a0"/><ellipse cx="440" cy="458" rx="10" ry="5" fill="#2a2a2a"/></g>`;
    s += kid({
        x: 650,
        y: 430,
        hair: '#e07b1a',
        top: '#f2d12a',
        bottom: '#8a5fd1',
        arms: 'up',
    });
    s += kid({
        x: 735,
        y: 430,
        hair: '#f2c230',
        top: '#fff',
        bottom: '#e4504a',
        dress: true,
        stripe: true,
        arms: 'up',
        pig: true,
    });
    return s;
}
const ITEMS_PLAYGROUND: SceneItem[] = [
    { n: 1, x: 171, y: 195 },
    { n: 2, x: 250, y: 72 },
    { n: 3, x: 346, y: 472 },
    { n: 4, x: 500, y: 124 },
    { n: 5, x: 690, y: 440 },
    { n: 6, x: 58, y: 420 },
    { n: 7, x: 735, y: 338 },
    { n: 8, x: 762, y: 296 },
    { n: 9, x: 650, y: 338 },
    { n: 10, x: 275, y: 380 },
    { n: 11, x: 410, y: 410 },
    { n: 12, x: 560, y: 498 },
    { n: 13, x: 172, y: 482 },
    { n: 14, x: 520, y: 335 },
    { n: 15, x: 392, y: 300 },
];

export type SceneKey = 'tree_house' | 'playground';

export const SCENES: Record<
    SceneKey,
    { art: string; items: SceneItem[]; label: string }
> = {
    tree_house: {
        art: scene1(),
        items: ITEMS_TREE_HOUSE,
        label: 'Parque com casa da árvore',
    },
    playground: {
        art: scene2(),
        items: ITEMS_PLAYGROUND,
        label: 'Parque infantil',
    },
};
