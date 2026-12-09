import { speak, useInstantVerdict, VerdictMark } from './gameFx';
import { SceneKey, SCENES } from './gameScenes';
import { Step } from './types';

/**
 * "Associa o número da imagem à palavra": the child is shown a word and taps
 * the matching number in the drawing. Which number is right stays on the
 * server; the tick or cross reacts to its verdict.
 */
export default function NumberMatch({
    step,
    saving,
    onValue,
}: {
    step: Step;
    saving: boolean;
    onValue: (v: string) => void;
}) {
    const scene =
        SCENES[(step.response_config?.scene as SceneKey) ?? 'tree_house'] ??
        SCENES.tree_house;
    const word = step.response_config?.prompt ?? '';
    const chosen = typeof step.value === 'string' ? step.value : null;
    const { verdict, showMark, submit, locked } = useInstantVerdict(
        step,
        saving,
        onValue,
        { speakOnGood: word },
    );

    return (
        <div className="relative">
            <div className="mb-3 flex items-center justify-center gap-3">
                <span className="text-lg text-ink-muted">
                    Qual é o número de
                </span>
                <button
                    type="button"
                    onClick={() => speak(word)}
                    className="rounded-shell border-2 border-accent bg-accent-soft px-4 py-2 text-3xl font-extrabold text-accent"
                    aria-label={`Ouvir a palavra ${word}`}
                >
                    {word}
                </button>
            </div>

            <svg
                viewBox="0 0 800 520"
                role="group"
                aria-label={scene.label}
                className={`relative left-1/2 w-[min(94vw,760px)] -translate-x-1/2 touch-manipulation rounded-shell ${verdict === 'bad' ? 'aet-shake' : ''}`}
            >
                <g dangerouslySetInnerHTML={{ __html: scene.art }} />
                {scene.items.map((item) => {
                    const isChosen = chosen === String(item.n);
                    const fill =
                        isChosen && verdict === 'good'
                            ? '#2e9e5b'
                            : isChosen && verdict === 'bad'
                              ? '#d93838'
                              : '#fff';
                    return (
                        <g
                            key={item.n}
                            role="button"
                            tabIndex={0}
                            aria-label={`Número ${item.n}`}
                            onClick={() => !locked && submit(String(item.n))}
                            onKeyDown={(e) => {
                                if (
                                    (e.key === 'Enter' || e.key === ' ') &&
                                    !locked
                                ) {
                                    e.preventDefault();
                                    submit(String(item.n));
                                }
                            }}
                            className="cursor-pointer focus:outline-none"
                        >
                            <circle
                                cx={item.x}
                                cy={item.y}
                                r={22}
                                fill="transparent"
                            />
                            <circle
                                cx={item.x}
                                cy={item.y}
                                r={19}
                                fill={fill}
                                stroke="#1f2a2e"
                                strokeWidth={2.5}
                            />
                            <text
                                x={item.x}
                                y={item.y}
                                textAnchor="middle"
                                dominantBaseline="central"
                                fontSize={23}
                                fontWeight={700}
                                fill={fill === '#fff' ? '#1f2a2e' : '#fff'}
                                style={{ pointerEvents: 'none' }}
                            >
                                {item.n}
                            </text>
                        </g>
                    );
                })}
            </svg>

            <p
                className="mt-3 min-h-7 text-center text-lg font-semibold"
                role="status"
                aria-live="polite"
            >
                {verdict === 'good' && (
                    <span className="text-success">
                        Muito bem! «{word}» é o {chosen}
                    </span>
                )}
                {verdict === 'bad' && (
                    <span className="text-danger">
                        Esse não é. Tenta outro número!
                    </span>
                )}
            </p>
            {showMark && <VerdictMark verdict={verdict} />}
        </div>
    );
}
