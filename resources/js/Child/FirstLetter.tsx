import { useEffect, useRef, useState } from 'react';
import { useInstantVerdict, VerdictMark } from './gameFx';
import { Step } from './types';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');

/**
 * "Escreve a primeira letra": a picture (an emoji the staff picked) and a
 * dashed square; the child taps or types the initial. The server alone knows
 * which letter is right.
 */
export default function FirstLetter({
    step,
    saving,
    onValue,
}: {
    step: Step;
    saving: boolean;
    onValue: (v: string) => void;
}) {
    const picture = step.response_config?.picture ?? '❓';
    const savedLetter = typeof step.value === 'string' ? step.value : null;
    const [shown, setShown] = useState<string | null>(
        step.result ? savedLetter : null,
    );
    const { verdict, showMark, submit, locked } = useInstantVerdict(
        step,
        saving,
        onValue,
        { onBad: () => setShown(null) },
    );
    const lockedRef = useRef(locked);
    lockedRef.current = locked;

    const choose = (letter: string) => {
        if (lockedRef.current) return;
        setShown(letter);
        submit(letter);
    };

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.metaKey || e.altKey || !/^[a-z]$/i.test(e.key))
                return;
            const target = e.target as HTMLElement | null;
            if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName))
                return;
            choose(e.key.toLowerCase());
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <div className="relative">
            <div className="flex flex-col items-center gap-3">
                <span
                    className="text-8xl leading-none sm:text-9xl"
                    role="img"
                    aria-label="Imagem"
                >
                    {picture}
                </span>
                <div
                    className={`grid h-20 w-20 place-items-center rounded-shell border-4 text-5xl font-extrabold sm:h-24 sm:w-24 ${
                        verdict === 'good'
                            ? 'border-success bg-success-soft text-success'
                            : verdict === 'bad'
                              ? 'aet-shake border-danger bg-danger-soft text-danger'
                              : 'border-dashed border-accent bg-surface text-accent'
                    }`}
                    aria-live="polite"
                >
                    {shown}
                </div>
            </div>

            <div
                className="mt-5 flex flex-wrap justify-center gap-1.5 sm:gap-2"
                role="group"
                aria-label="Letras"
            >
                {ALPHABET.map((l) => (
                    <button
                        key={l}
                        type="button"
                        disabled={locked}
                        onClick={() => choose(l)}
                        className="h-11 w-10 rounded-shell border-2 border-border bg-surface text-xl font-extrabold text-ink shadow-sm active:translate-y-0.5 disabled:opacity-60 sm:h-12 sm:w-12"
                    >
                        {l}
                    </button>
                ))}
            </div>

            <p
                className="mt-3 min-h-7 text-center text-lg font-semibold"
                role="status"
                aria-live="polite"
            >
                {verdict === 'good' && (
                    <span className="text-success">
                        Certo! Começa por «{savedLetter?.toUpperCase()}»
                    </span>
                )}
                {verdict === 'bad' && (
                    <span className="text-danger">
                        Quase! Tenta outra letra.
                    </span>
                )}
            </p>
            {showMark && <VerdictMark verdict={verdict} />}
        </div>
    );
}
