import { PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react';
import { Step } from './types';

type Verdict = 'good' | 'bad' | null;

const CONFETTI_COLORS = ['var(--color-accent)', '#e8906f', '#2f8c93', '#fbe9a6', '#2e9e5b'];

function tone(freqs: number[], duration: number, type: OscillatorType, gap: number) {
    try {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const audio = new Ctx();
        freqs.forEach((f, i) => {
            const o = audio.createOscillator();
            const g = audio.createGain();
            const t = audio.currentTime + i * gap;
            o.type = type;
            o.frequency.value = f;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
            o.connect(g).connect(audio.destination);
            o.start(t);
            o.stop(t + duration + 0.02);
        });
    } catch {
        // Sound is a bonus — never block the game on it.
    }
}

function speak(word: string) {
    try {
        const u = new SpeechSynthesisUtterance(word);
        u.lang = 'pt-PT';
        u.rate = 0.85;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
    } catch {
        // No speech support — the tick is enough.
    }
}

/**
 * "Organiza as letras": the child drags (or taps) the scrambled letters into
 * the squares below. When every square is filled the word is saved and the
 * server — which alone holds the accepted words — says right or wrong; the
 * tick or red cross reacts to that `step.result`. A wrong word clears the
 * squares so the child can try again; each new try overwrites the response.
 */
export default function WordScramble({ step, saving, onValue }: { step: Step; saving: boolean; onValue: (v: string) => void }) {
    const letters = step.response_config?.letters ?? [];
    const savedWord = typeof step.value === 'string' ? step.value : null;

    // Restore a previously correct answer in place; otherwise start scrambled.
    const initialSlots = (): (number | null)[] => {
        if (savedWord && step.result) {
            const pool = letters.map((l, i) => ({ l, i }));
            return Array.from(savedWord).map((ch) => {
                const k = pool.findIndex((p) => p.l === ch);
                return k === -1 ? null : pool.splice(k, 1)[0].i;
            });
        }
        return letters.map(() => null);
    };

    const [slots, setSlots] = useState<(number | null)[]>(initialSlots);
    const [verdict, setVerdict] = useState<Verdict>(savedWord && step.result ? 'good' : null);
    const [showMark, setShowMark] = useState(false);
    const [over, setOver] = useState<string | null>(null);
    const awaiting = useRef<string | null>(null);
    const justDragged = useRef(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const drag = useRef<{ id: number } | null>(null);

    const locked = saving || verdict === 'good' || awaiting.current !== null;
    const placed = new Set(slots.filter((s): s is number => s !== null));

    // React to the server's verdict once the saved word comes back.
    useEffect(() => {
        if (saving || awaiting.current === null) return;
        const word = awaiting.current;
        awaiting.current = null;
        if (savedWord !== word || step.result === undefined || step.result === null) {
            // Not checked (preview, or no accepted words configured) — keep it as an answer.
            return;
        }
        setShowMark(true);
        if (step.result) {
            setVerdict('good');
            tone([523, 659, 784, 1047], 0.18, 'triangle', 0.1);
            setTimeout(() => speak(word), 450);
            setTimeout(() => setShowMark(false), 1600);
        } else {
            setVerdict('bad');
            tone([220, 165], 0.22, 'sawtooth', 0.16);
            setTimeout(() => {
                setShowMark(false);
                setVerdict(null);
                setSlots(letters.map(() => null));
            }, 1300);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [saving, savedWord, step.result]);

    const commit = (next: (number | null)[]) => {
        setSlots(next);
        tone([520], 0.07, 'triangle', 0);
        if (next.every((s) => s !== null)) {
            const word = next.map((i) => letters[i as number]).join('');
            awaiting.current = word;
            onValue(word);
        }
    };

    const place = (id: number, slotIndex: number) => {
        const next = [...slots];
        const from = next.indexOf(id);
        if (from === slotIndex) return;
        if (from !== -1) next[from] = next[slotIndex]; // swap between squares
        next[slotIndex] = id;
        commit(next);
    };

    const unplace = (id: number) => {
        const from = slots.indexOf(id);
        if (from === -1) return;
        const next = [...slots];
        next[from] = null;
        setSlots(next);
    };

    const tap = (id: number) => {
        if (locked) return;
        if (placed.has(id)) return unplace(id);
        const free = slots.indexOf(null);
        if (free !== -1) place(id, free);
    };

    /**
     * Where a letter released at (x, y) goes: the square under it, else the
     * nearest free square when it lands in or near the word area, else back
     * to the letters box. Null leaves it where it was.
     */
    const dropTarget = (x: number, y: number, draggedId: number): string | null => {
        const root = rootRef.current;
        if (!root) return null;
        const inside = (r: DOMRect, pad = 0) => x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
        const slotEls = Array.from(root.querySelectorAll<HTMLElement>('[data-ws-slot]'));
        const direct = slotEls.find((el) => inside(el.getBoundingClientRect()));
        if (direct) return direct.dataset.wsSlot!;
        const trayEl = root.querySelector<HTMLElement>('[data-ws-tray]');
        if (trayEl && inside(trayEl.getBoundingClientRect())) return 'tray';
        const wordEl = root.querySelector<HTMLElement>('[data-ws-word]');
        if (!wordEl || !inside(wordEl.getBoundingClientRect(), 60)) return null;
        const own = slots.indexOf(draggedId);
        const free = slotEls.filter((el) => {
            const k = Number(el.dataset.wsSlot);
            return slots[k] === null || k === own;
        });
        const dist = (el: HTMLElement) => {
            const r = el.getBoundingClientRect();
            return Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y);
        };
        return (free.length ? free : slotEls).sort((a, b) => dist(a) - dist(b))[0].dataset.wsSlot!;
    };

    // Move/up listeners live on window, not on the tile: if the browser gives
    // no pointer capture the release still ends the drag, so no floating copy
    // of a letter is ever left behind.
    const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>, id: number) => {
        justDragged.current = false;
        if (locked || e.button > 0 || drag.current) return;
        const el = e.currentTarget;
        const r = el.getBoundingClientRect();
        const clone = el.cloneNode(true) as HTMLElement;
        Object.assign(clone.style, {
            position: 'fixed', zIndex: '60', pointerEvents: 'none', width: `${r.width}px`, height: `${r.height}px`,
            transform: 'scale(1.1) rotate(-4deg)', boxShadow: '0 14px 28px rgba(0,0,0,.22)', left: `${r.left}px`, top: `${r.top}px`,
        });
        const d = { id, el, clone, dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY, moved: false };
        drag.current = d;
        try {
            el.setPointerCapture(e.pointerId);
        } catch {
            // No capture available — window listeners below still see the release.
        }

        const move = (ev: PointerEvent) => {
            if (!d.moved && Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) < 6) return;
            if (!d.moved) {
                d.moved = true;
                document.body.appendChild(clone);
                el.style.opacity = '0.25';
            }
            clone.style.left = `${ev.clientX - d.dx}px`;
            clone.style.top = `${ev.clientY - d.dy}px`;
            setOver(dropTarget(ev.clientX, ev.clientY, id));
        };
        const stop = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
            window.removeEventListener('blur', cancel);
            drag.current = null;
            setOver(null);
        };
        const cancel = () => {
            stop();
            clone.remove();
            el.style.opacity = '';
        };
        const up = (ev: PointerEvent) => {
            stop();
            if (!d.moved) {
                clone.remove();
                return; // a plain tap is handled by onClick
            }
            justDragged.current = true; // swallow the click the browser fires after a drag
            const t = ev.type === 'pointercancel' ? null : dropTarget(ev.clientX, ev.clientY, id);
            const destEl = t !== null && t !== 'tray' ? rootRef.current?.querySelector<HTMLElement>(`[data-ws-slot="${t}"]`) : null;
            // Glide into the square (or back), then commit.
            const dest = (destEl ?? el).getBoundingClientRect();
            clone.style.transition = 'left .14s ease-out, top .14s ease-out, transform .14s ease-out';
            clone.style.left = `${dest.left}px`;
            clone.style.top = `${dest.top}px`;
            clone.style.transform = 'none';
            window.setTimeout(() => {
                clone.remove();
                el.style.opacity = '';
                if (t === 'tray') unplace(id);
                else if (t !== null) place(id, Number(t));
            }, 150);
        };

        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
        window.addEventListener('blur', cancel);
    };

    const tileClass = (state: Verdict) =>
        `grid h-14 w-12 select-none place-items-center rounded-shell border-2 font-display text-3xl leading-none shadow-[0_4px_0_var(--tw-shadow-color)] transition-transform sm:h-20 sm:w-16 sm:text-5xl ${
            state === 'good'
                ? 'border-success bg-success-soft text-success shadow-success'
                : state === 'bad'
                  ? 'border-danger bg-danger-soft text-danger shadow-danger'
                  : 'cursor-grab border-border bg-surface text-ink shadow-border hover:-translate-y-0.5'
        }`;

    const tile = (id: number) => (
        <button
            key={id}
            type="button"
            disabled={saving}
            aria-label={`Letra ${letters[id]}${placed.has(id) ? ', tocar para tirar' : ''}`}
            onClick={() => {
                if (justDragged.current) {
                    justDragged.current = false;
                    return;
                }
                tap(id);
            }}
            onPointerDown={(e) => onPointerDown(e, id)}
            style={{ touchAction: 'none' }}
            className={tileClass(placed.has(id) ? verdict : null)}
        >
            {letters[id]}
        </button>
    );

    return (
        <div ref={rootRef} className="relative">
            <div
                data-ws-tray
                aria-label="Letras baralhadas"
                className={`flex min-h-24 flex-wrap items-center justify-center gap-1.5 rounded-t-shell border-2 border-b-0 border-dashed border-accent px-2 py-4 sm:gap-3 sm:p-4 ${over === 'tray' ? 'bg-accent-soft' : ''}`}
            >
                {letters.map((_, id) => (placed.has(id) ? null : tile(id)))}
            </div>
            <div
                data-ws-word
                aria-label="Quadrados da palavra"
                className={`flex min-h-24 flex-wrap items-center justify-center gap-1.5 rounded-b-shell border-2 border-dashed border-accent px-2 py-4 sm:gap-3 sm:p-4 ${verdict === 'bad' ? 'aet-shake' : ''}`}
            >
                {slots.map((id, k) => (
                    <div
                        key={k}
                        data-ws-slot={k}
                        aria-label={`Quadrado ${k + 1}`}
                        className={`grid h-14 w-12 place-items-center rounded-shell border-2 border-dashed sm:h-20 sm:w-16 ${over === String(k) ? 'border-accent bg-accent-soft' : 'border-border'}`}
                    >
                        {id !== null && tile(id)}
                    </div>
                ))}
            </div>

            <p className="mt-3 min-h-7 text-center text-lg font-semibold" role="status" aria-live="polite">
                {verdict === 'good' && <span className="text-success">Muito bem! «{savedWord?.toUpperCase()}»</span>}
                {verdict === 'bad' && <span className="text-danger">Ainda não. Tenta outra vez!</span>}
            </p>

            {showMark && (
                <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden="true">
                    <svg viewBox="0 0 120 120" className="aet-pop w-36 drop-shadow-lg sm:w-44">
                        <circle className="aet-draw" cx="60" cy="60" r="52" fill="#fff" stroke={verdict === 'good' ? '#2e9e5b' : '#d93838'} strokeWidth="8" pathLength={1} />
                        {verdict === 'good' ? (
                            <path className="aet-draw aet-draw-late" d="M34 62 L52 80 L88 42" fill="none" stroke="#2e9e5b" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
                        ) : (
                            <>
                                <path className="aet-draw aet-draw-late" d="M40 40 L80 80" fill="none" stroke="#d93838" strokeWidth="12" strokeLinecap="round" pathLength={1} />
                                <path className="aet-draw aet-draw-later" d="M80 40 L40 80" fill="none" stroke="#d93838" strokeWidth="12" strokeLinecap="round" pathLength={1} />
                            </>
                        )}
                    </svg>
                    {verdict === 'good' &&
                        Array.from({ length: 30 }, (_, i) => {
                            const a = (i / 30) * Math.PI * 2;
                            const dist = 110 + (i % 5) * 35;
                            return (
                                <span
                                    key={i}
                                    className="aet-confetti absolute left-1/2 top-1/2 h-3.5 w-2.5 rounded-sm"
                                    style={{
                                        background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                                        ['--x' as string]: `${Math.cos(a) * dist}px`,
                                        ['--y' as string]: `${Math.sin(a) * dist - 50}px`,
                                        ['--r' as string]: `${(i * 97) % 720}deg`,
                                    }}
                                />
                            );
                        })}
                </div>
            )}
        </div>
    );
}
