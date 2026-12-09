import { useState } from 'react';
import { useInstantVerdict, VerdictMark } from './gameFx';
import { Step } from './types';

/**
 * "Ajuda a Júlia": circle the wrong letters of a misspelled word and write it
 * correctly. Both parts are saved together and checked by the server, which
 * alone knows which letters are wrong and what the right word is.
 */
export default function SpellingFix({
    step,
    saving,
    onValue,
}: {
    step: Step;
    saving: boolean;
    onValue: (v: { circled: number[]; word: string }) => void;
}) {
    const misspelled = step.response_config?.misspelled ?? '';
    const saved = (step.value ?? null) as {
        circled?: number[];
        word?: string;
    } | null;
    const solved = step.result === true && saved !== null;
    const [circled, setCircled] = useState<number[]>(
        solved ? (saved?.circled ?? []) : [],
    );
    const [word, setWord] = useState(solved ? (saved?.word ?? '') : '');
    const { verdict, showMark, submit, locked } = useInstantVerdict(
        step,
        saving,
        onValue as (v: never) => void,
        {
            speakOnGood: saved?.word ?? undefined,
            onBad: () => {
                setCircled([]);
                setWord('');
            },
        },
    );

    const toggle = (i: number) => {
        if (locked) return;
        setCircled((c) =>
            c.includes(i) ? c.filter((x) => x !== i) : [...c, i],
        );
    };

    const ready = circled.length > 0 && word.trim() !== '';
    const send = () => {
        if (!ready || locked) return;
        submit({
            circled: [...circled].sort((a, b) => a - b),
            word: word.trim().toLowerCase(),
        });
    };

    return (
        <div className="relative">
            <p className="text-center text-lg text-ink-muted">
                1. Toca nas letras erradas para as rodear.
            </p>
            <div
                className={`mt-3 flex flex-wrap justify-center gap-1 ${verdict === 'bad' ? 'aet-shake' : ''}`}
                role="group"
                aria-label={`Palavra mal escrita: ${misspelled}`}
            >
                {Array.from(misspelled).map((ch, i) => (
                    <button
                        key={i}
                        type="button"
                        aria-pressed={circled.includes(i)}
                        disabled={locked}
                        onClick={() => toggle(i)}
                        className={`h-14 w-11 rounded-full text-4xl font-extrabold sm:h-16 sm:w-14 ${
                            circled.includes(i)
                                ? 'bg-danger-soft text-danger ring-4 ring-danger'
                                : 'text-ink hover:bg-accent-soft'
                        }`}
                    >
                        {ch}
                    </button>
                ))}
            </div>

            <p className="mt-5 text-center text-lg text-ink-muted">
                2. Escreve a palavra certa.
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                <input
                    value={word}
                    disabled={locked}
                    onChange={(e) => setWord(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && send()}
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    aria-label="Palavra certa"
                    placeholder="escreve aqui"
                    className="w-56 rounded-shell border-2 border-accent bg-surface px-4 py-3 text-center text-2xl font-bold focus:ring-accent"
                />
                <button
                    type="button"
                    disabled={!ready || locked}
                    onClick={send}
                    className="rounded-shell bg-accent px-6 py-3 text-xl font-extrabold text-accent-ink disabled:opacity-50"
                >
                    Verificar
                </button>
            </div>

            <p
                className="mt-3 min-h-7 text-center text-lg font-semibold"
                role="status"
                aria-live="polite"
            >
                {verdict === 'good' && (
                    <span className="text-success">
                        Muito bem! «{saved?.word}»
                    </span>
                )}
                {verdict === 'bad' && (
                    <span className="text-danger">
                        Ainda não está certo. Olha outra vez!
                    </span>
                )}
            </p>
            {showMark && <VerdictMark verdict={verdict} />}
        </div>
    );
}
