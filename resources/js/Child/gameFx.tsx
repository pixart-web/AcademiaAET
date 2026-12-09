import { useEffect, useRef, useState } from 'react';
import { Step } from './types';

export type Verdict = 'good' | 'bad' | null;

const CONFETTI_COLORS = [
    'var(--color-accent)',
    '#e8906f',
    '#2f8c93',
    '#fbe9a6',
    '#2e9e5b',
];

/** Short synthesized tones — sound is a bonus, never blocks the game. */
export function tone(
    freqs: number[],
    duration: number,
    type: OscillatorType,
    gap: number,
) {
    try {
        const Ctx =
            window.AudioContext ??
            (window as unknown as { webkitAudioContext: typeof AudioContext })
                .webkitAudioContext;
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
        // No audio support.
    }
}

export function speak(word: string) {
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
 * Shared "save, then let the server say right or wrong" flow of the word
 * games. `submit` saves the answer; once the save settles, the server's own
 * `step.result` drives the tick (with sound and optional speech) or the cross,
 * and `onBad` lets the game reset itself after a wrong try.
 */
export function useInstantVerdict(
    step: Step,
    saving: boolean,
    onValue: (v: never) => void,
    options: { speakOnGood?: string; onBad?: () => void } = {},
) {
    const [verdict, setVerdict] = useState<Verdict>(
        step.result === true && step.answered ? 'good' : null,
    );
    const [showMark, setShowMark] = useState(false);
    const awaiting = useRef<string | null>(null);
    const saved = JSON.stringify(step.value ?? null);

    useEffect(() => {
        if (saving || awaiting.current === null) return;
        const sent = awaiting.current;
        awaiting.current = null;
        if (saved !== sent || step.result === undefined || step.result === null)
            return;
        setShowMark(true);
        if (step.result) {
            setVerdict('good');
            tone([523, 659, 784, 1047], 0.18, 'triangle', 0.1);
            if (options.speakOnGood)
                setTimeout(() => speak(options.speakOnGood as string), 450);
            setTimeout(() => setShowMark(false), 1600);
        } else {
            setVerdict('bad');
            tone([220, 165], 0.22, 'sawtooth', 0.16);
            setTimeout(() => {
                setShowMark(false);
                setVerdict(null);
                options.onBad?.();
            }, 1300);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [saving, saved, step.result]);

    const submit = (value: unknown) => {
        awaiting.current = JSON.stringify(value);
        (onValue as (v: unknown) => void)(value);
    };

    return {
        verdict,
        showMark,
        submit,
        locked: saving || verdict === 'good' || awaiting.current !== null,
    };
}

/** The animated tick (with confetti) or red cross laid over a game card. */
export function VerdictMark({ verdict }: { verdict: Verdict }) {
    return (
        <div
            className="pointer-events-none absolute inset-0 grid place-items-center"
            aria-hidden="true"
        >
            <svg
                viewBox="0 0 120 120"
                className="aet-pop w-36 drop-shadow-lg sm:w-44"
            >
                <circle
                    className="aet-draw"
                    cx="60"
                    cy="60"
                    r="52"
                    fill="#fff"
                    stroke={verdict === 'good' ? '#2e9e5b' : '#d93838'}
                    strokeWidth="8"
                    pathLength={1}
                />
                {verdict === 'good' ? (
                    <path
                        className="aet-draw aet-draw-late"
                        d="M34 62 L52 80 L88 42"
                        fill="none"
                        stroke="#2e9e5b"
                        strokeWidth="12"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        pathLength={1}
                    />
                ) : (
                    <>
                        <path
                            className="aet-draw aet-draw-late"
                            d="M40 40 L80 80"
                            fill="none"
                            stroke="#d93838"
                            strokeWidth="12"
                            strokeLinecap="round"
                            pathLength={1}
                        />
                        <path
                            className="aet-draw aet-draw-later"
                            d="M80 40 L40 80"
                            fill="none"
                            stroke="#d93838"
                            strokeWidth="12"
                            strokeLinecap="round"
                            pathLength={1}
                        />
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
                                background:
                                    CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                                ['--x' as string]: `${Math.cos(a) * dist}px`,
                                ['--y' as string]: `${Math.sin(a) * dist - 50}px`,
                                ['--r' as string]: `${(i * 97) % 720}deg`,
                            }}
                        />
                    );
                })}
        </div>
    );
}
