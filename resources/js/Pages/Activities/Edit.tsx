import ProfessionalLayout from '@/Layouts/ProfessionalLayout';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { FormEventHandler } from 'react';

interface ResponseConfig {
    options?: string[];
    correct?: string | string[];
    letters?: string[];
    scene?: string;
    prompt?: string;
    picture?: string;
    misspelled?: string;
    errors?: number[][];
    required?: boolean;
}

interface StepForm {
    title: string;
    body: string;
    response_type: string;
    response_config: ResponseConfig;
    instruction_media_asset_id: number | null;
}

interface ActivityData {
    id: number;
    title: string;
    description: string | null;
    category: string | null;
    area: string | null;
    difficulty: string | null;
    status: string;
    current_version: {
        instructions: string | null;
        evaluation_criteria: string | null;
        steps: {
            title: string | null;
            body: string | null;
            response_type: string;
            response_config: ResponseConfig | null;
            instruction_media_asset_id: number | null;
        }[];
    };
}

interface AvailableMedia {
    id: number;
    title: string;
    kind: string;
    alt_text: string | null;
}

const MEDIA_KIND_LABEL: Record<string, string> = {
    image: 'Imagem',
    audio: 'Áudio',
    video: 'Vídeo',
    document: 'Documento',
};

const RESPONSE_TYPE_LABEL: Record<string, string> = {
    single_choice: 'Escolha única',
    multiple_choice: 'Escolha múltipla',
    short_text: 'Texto curto',
    drawing: 'Desenho',
    voice_recording: 'Gravação de voz',
    video_recording: 'Gravação de vídeo',
    completion_confirmation: 'Confirmação de realização',
    word_scramble: 'Ordenar letras (jogo)',
    number_match: 'Associar número à palavra (jogo)',
    first_letter: 'Primeira letra (jogo)',
    spelling_fix: 'Corrigir palavra (jogo)',
};

/** Shuffles until the order differs from the word itself (when that's possible). */
function scramble(word: string): string[] {
    const letters = Array.from(word.toLowerCase().trim());
    if (new Set(letters).size < 2) return letters;
    let out = letters;
    for (let i = 0; i < 20 && out.join('') === letters.join(''); i++) {
        out = [...letters].sort(() => Math.random() - 0.5);
    }
    return out;
}

const emptyStep = (): StepForm => ({
    title: '',
    body: '',
    response_type: 'single_choice',
    response_config: { options: ['', ''], required: true },
    instruction_media_asset_id: null,
});

export default function Edit({
    activity,
    responseTypes,
    availableMedia,
}: {
    activity: ActivityData | null;
    responseTypes: { value: string; label: string }[];
    availableMedia: AvailableMedia[];
}) {
    const version = activity?.current_version;

    const { data, setData, post, put, processing, errors } = useForm({
        title: activity?.title ?? '',
        description: activity?.description ?? '',
        category: activity?.category ?? '',
        area: activity?.area ?? '',
        difficulty: activity?.difficulty ?? '',
        instructions: version?.instructions ?? '',
        evaluation_criteria: version?.evaluation_criteria ?? '',
        steps: (version?.steps.map((s) => ({
            title: s.title ?? '',
            body: s.body ?? '',
            response_type: s.response_type,
            response_config: { required: true, ...(s.response_config ?? {}) },
            instruction_media_asset_id: s.instruction_media_asset_id,
        })) ?? [emptyStep()]) as StepForm[],
    });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        if (activity) {
            put(route('activities.update', activity.id));
        } else {
            post(route('activities.store'));
        }
    };

    const updateStep = (index: number, patch: Partial<StepForm>) => {
        const steps = [...data.steps];
        steps[index] = { ...steps[index], ...patch };
        setData('steps', steps);
    };

    const addStep = () => setData('steps', [...data.steps, emptyStep()]);
    const removeStep = (index: number) => setData('steps', data.steps.filter((_, i) => i !== index));

    return (
        <ProfessionalLayout title={activity ? 'Editar atividade' : 'Nova atividade'}>
            <Head title={activity ? 'Editar atividade' : 'Nova atividade'} />

            {activity && (
                <div className="mb-4 flex gap-3">
                    {activity.status !== 'published' && (
                        <button
                            onClick={() => router.post(route('activities.publish', activity.id))}
                            className="rounded-shell bg-accent px-3 py-1.5 text-sm text-accent-ink"
                        >
                            Publicar
                        </button>
                    )}
                    {activity.status !== 'archived' && (
                        <button
                            onClick={() => router.post(route('activities.archive', activity.id))}
                            className="rounded-shell border border-border px-3 py-1.5 text-sm text-ink"
                        >
                            Arquivar
                        </button>
                    )}
                    <Link
                        href={route('activities.preview', activity.id)}
                        className="rounded-shell border border-border px-3 py-1.5 text-sm text-ink"
                    >
                        Pré-visualizar
                    </Link>
                    <button
                        onClick={() => router.post(route('activities.duplicate', activity.id))}
                        className="rounded-shell border border-border px-3 py-1.5 text-sm text-ink"
                    >
                        Duplicar
                    </button>
                </div>
            )}

            <form onSubmit={submit} className="max-w-3xl space-y-6">
                <div className="grid gap-4 rounded-shell border border-border bg-surface p-5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                        <label className="block text-sm font-medium text-ink">Título</label>
                        <input
                            value={data.title}
                            onChange={(e) => setData('title', e.target.value)}
                            className="mt-1 block w-full rounded-shell border-border focus:border-accent focus:ring-accent"
                        />
                        {errors.title && <p className="mt-1 text-sm text-danger">{errors.title}</p>}
                    </div>

                    <div className="sm:col-span-2">
                        <label className="block text-sm font-medium text-ink">Descrição</label>
                        <textarea
                            value={data.description}
                            onChange={(e) => setData('description', e.target.value)}
                            rows={2}
                            className="mt-1 block w-full rounded-shell border-border focus:border-accent focus:ring-accent"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-ink">Categoria</label>
                        <input
                            value={data.category}
                            onChange={(e) => setData('category', e.target.value)}
                            className="mt-1 block w-full rounded-shell border-border focus:border-accent focus:ring-accent"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-ink">Área</label>
                        <input
                            value={data.area}
                            onChange={(e) => setData('area', e.target.value)}
                            className="mt-1 block w-full rounded-shell border-border focus:border-accent focus:ring-accent"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-ink">Dificuldade</label>
                        <select
                            value={data.difficulty}
                            onChange={(e) => setData('difficulty', e.target.value)}
                            className="mt-1 block w-full rounded-shell border-border focus:border-accent focus:ring-accent"
                        >
                            <option value="">—</option>
                            <option value="facil">Fácil</option>
                            <option value="medio">Médio</option>
                            <option value="dificil">Difícil</option>
                        </select>
                    </div>

                    <div className="sm:col-span-2">
                        <label className="block text-sm font-medium text-ink">Instruções gerais</label>
                        <textarea
                            value={data.instructions}
                            onChange={(e) => setData('instructions', e.target.value)}
                            rows={2}
                            className="mt-1 block w-full rounded-shell border-border focus:border-accent focus:ring-accent"
                        />
                    </div>

                    <div className="sm:col-span-2">
                        <label className="block text-sm font-medium text-ink">Critérios de avaliação</label>
                        <textarea
                            value={data.evaluation_criteria}
                            onChange={(e) => setData('evaluation_criteria', e.target.value)}
                            rows={2}
                            className="mt-1 block w-full rounded-shell border-border focus:border-accent focus:ring-accent"
                        />
                    </div>
                </div>

                <div className="space-y-4">
                    <h2 className="font-semibold text-ink">Passos</h2>

                    {data.steps.map((step, index) => (
                        <div key={index} className="rounded-shell border border-border bg-surface p-4">
                            <div className="mb-3 flex items-center justify-between">
                                <span className="text-sm font-medium text-ink-muted">Passo {index + 1}</span>
                                {data.steps.length > 1 && (
                                    <button type="button" onClick={() => removeStep(index)} className="text-sm text-danger">
                                        Remover
                                    </button>
                                )}
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <input
                                    placeholder="Título do passo"
                                    value={step.title}
                                    onChange={(e) => updateStep(index, { title: e.target.value })}
                                    className="rounded-shell border-border focus:border-accent focus:ring-accent"
                                />
                                <select
                                    value={step.response_type}
                                    onChange={(e) => updateStep(index, { response_type: e.target.value, response_config: {} })}
                                    className="rounded-shell border-border focus:border-accent focus:ring-accent"
                                >
                                    {responseTypes.map((rt) => (
                                        <option key={rt.value} value={rt.value}>{RESPONSE_TYPE_LABEL[rt.value] ?? rt.label}</option>
                                    ))}
                                </select>
                                <textarea
                                    placeholder="Instrução para a criança/jovem"
                                    value={step.body}
                                    onChange={(e) => updateStep(index, { body: e.target.value })}
                                    className="rounded-shell border-border sm:col-span-2 focus:border-accent focus:ring-accent"
                                    rows={2}
                                />
                            </div>

                            <div className="mt-3">
                                <label className="block text-sm font-medium text-ink">Conteúdo de apoio (opcional)</label>
                                <div className="mt-1 flex items-center gap-2">
                                    <select
                                        value={step.instruction_media_asset_id ?? ''}
                                        onChange={(e) => updateStep(index, {
                                            instruction_media_asset_id: e.target.value ? Number(e.target.value) : null,
                                        })}
                                        className="flex-1 rounded-shell border-border focus:border-accent focus:ring-accent"
                                    >
                                        <option value="">Nenhum</option>
                                        {availableMedia.map((media) => (
                                            <option key={media.id} value={media.id}>
                                                {MEDIA_KIND_LABEL[media.kind] ?? media.kind} — {media.title}
                                            </option>
                                        ))}
                                    </select>
                                    {step.instruction_media_asset_id !== null && (
                                        <button
                                            type="button"
                                            onClick={() => updateStep(index, { instruction_media_asset_id: null })}
                                            className="text-sm text-danger"
                                        >
                                            Remover
                                        </button>
                                    )}
                                </div>
                                {availableMedia.length === 0 && (
                                    <p className="mt-1 text-sm text-ink-muted">
                                        Sem conteúdo didático disponível — carregue um em{' '}
                                        <Link href={route('media.index')} className="text-accent underline">
                                            Conteúdos
                                        </Link>
                                        .
                                    </p>
                                )}
                            </div>

                            <label className="mt-3 flex items-center gap-2 text-sm text-ink-muted">
                                <input
                                    type="checkbox"
                                    checked={step.response_config.required ?? true}
                                    onChange={(e) => updateStep(index, { response_config: { ...step.response_config, required: e.target.checked } })}
                                />
                                Obrigatório para submeter
                            </label>

                            {step.response_type === 'word_scramble' && (() => {
                                const words = Array.isArray(step.response_config.correct)
                                    ? step.response_config.correct
                                    : step.response_config.correct
                                      ? [step.response_config.correct]
                                      : [];
                                const setConfig = (patch: Partial<ResponseConfig>) =>
                                    updateStep(index, { response_config: { ...step.response_config, ...patch } });
                                return (
                                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                        <label className="block text-sm">
                                            <span className="font-medium text-ink">Palavra correta</span>
                                            <input
                                                value={words[0] ?? ''}
                                                onChange={(e) => setConfig({ correct: [e.target.value, ...words.slice(1)] })}
                                                onBlur={(e) => {
                                                    if (e.target.value && !(step.response_config.letters ?? []).length) {
                                                        setConfig({ letters: scramble(e.target.value) });
                                                    }
                                                }}
                                                placeholder="ex.: urso"
                                                className="mt-1 block w-full rounded-shell border-border focus:border-accent focus:ring-accent"
                                            />
                                        </label>
                                        <label className="block text-sm">
                                            <span className="font-medium text-ink">Letras baralhadas (como a criança as vê)</span>
                                            <div className="mt-1 flex gap-2">
                                                <input
                                                    value={(step.response_config.letters ?? []).join('')}
                                                    onChange={(e) => setConfig({ letters: Array.from(e.target.value.replace(/\s/g, '')) })}
                                                    placeholder="ex.: osru"
                                                    className="block w-full rounded-shell border-border focus:border-accent focus:ring-accent"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => words[0] && setConfig({ letters: scramble(words[0]) })}
                                                    className="shrink-0 rounded-shell border border-border px-3 text-sm text-accent hover:bg-bg-alt"
                                                >
                                                    Baralhar
                                                </button>
                                            </div>
                                        </label>
                                        <label className="block text-sm sm:col-span-2">
                                            <span className="font-medium text-ink">Outras palavras aceites (opcional, separadas por vírgula)</span>
                                            <input
                                                value={words.slice(1).join(', ')}
                                                onChange={(e) => setConfig({
                                                    correct: [words[0] ?? '', ...e.target.value.split(',').map((w) => w.trim())],
                                                })}
                                                onBlur={() => setConfig({ correct: words.filter((w, i) => i === 0 || w !== '') })}
                                                placeholder="ex.: com as letras de «boca» também vale «cabo»"
                                                className="mt-1 block w-full rounded-shell border-border focus:border-accent focus:ring-accent"
                                            />
                                        </label>
                                        {(errors as Record<string, string>)[`steps.${index}.response_config.letters`] && (
                                            <p className="text-sm text-danger sm:col-span-2">{(errors as Record<string, string>)[`steps.${index}.response_config.letters`]}</p>
                                        )}
                                        {(errors as Record<string, string>)[`steps.${index}.response_config.correct`] && (
                                            <p className="text-sm text-danger sm:col-span-2">{(errors as Record<string, string>)[`steps.${index}.response_config.correct`]}</p>
                                        )}
                                    </div>
                                );
                            })()}

                            {['number_match', 'first_letter', 'spelling_fix'].includes(step.response_type) && (() => {
                                const cfg = step.response_config;
                                const correct = Array.isArray(cfg.correct) ? cfg.correct : cfg.correct ? [cfg.correct] : [];
                                const setConfig = (patch: Partial<ResponseConfig>) => updateStep(index, { response_config: { ...cfg, ...patch } });
                                const err = (field: string) => (errors as Record<string, string>)[`steps.${index}.response_config.${field}`];
                                const input = 'mt-1 block w-full rounded-shell border-border focus:border-accent focus:ring-accent';
                                return (
                                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                        {step.response_type === 'number_match' && (
                                            <>
                                                <label className="block text-sm">
                                                    <span className="font-medium text-ink">Imagem</span>
                                                    <select value={cfg.scene ?? ''} onChange={(e) => setConfig({ scene: e.target.value })} className={input}>
                                                        <option value="">— escolher —</option>
                                                        <option value="tree_house">Parque com casa da árvore</option>
                                                        <option value="playground">Parque infantil</option>
                                                    </select>
                                                    {err('scene') && <span className="text-danger">{err('scene')}</span>}
                                                </label>
                                                <label className="block text-sm">
                                                    <span className="font-medium text-ink">Palavra a associar</span>
                                                    <input value={cfg.prompt ?? ''} onChange={(e) => setConfig({ prompt: e.target.value })} placeholder="ex.: pistola" className={input} />
                                                    {err('prompt') && <span className="text-danger">{err('prompt')}</span>}
                                                </label>
                                                <label className="block text-sm">
                                                    <span className="font-medium text-ink">Número certo (1 a 15)</span>
                                                    <input type="number" min={1} max={15} value={correct[0] ?? ''} onChange={(e) => setConfig({ correct: [e.target.value] })} className={input} />
                                                    {err('correct') && <span className="text-danger">{err('correct')}</span>}
                                                </label>
                                            </>
                                        )}
                                        {step.response_type === 'first_letter' && (
                                            <>
                                                <label className="block text-sm">
                                                    <span className="font-medium text-ink">Imagem (emoji)</span>
                                                    <input value={cfg.picture ?? ''} onChange={(e) => setConfig({ picture: e.target.value })} placeholder="ex.: 🐸" className={input} />
                                                    {err('picture') && <span className="text-danger">{err('picture')}</span>}
                                                </label>
                                                <label className="block text-sm">
                                                    <span className="font-medium text-ink">Primeira letra certa (outras aceites separadas por vírgula)</span>
                                                    <input
                                                        value={correct.join(', ')}
                                                        onChange={(e) => setConfig({ correct: e.target.value.split(',').map((l) => l.trim()) })}
                                                        placeholder="ex.: r"
                                                        className={input}
                                                    />
                                                    {err('correct') && <span className="text-danger">{err('correct')}</span>}
                                                </label>
                                            </>
                                        )}
                                        {step.response_type === 'spelling_fix' && (
                                            <>
                                                <label className="block text-sm">
                                                    <span className="font-medium text-ink">Palavra mal escrita</span>
                                                    <input value={cfg.misspelled ?? ''} onChange={(e) => setConfig({ misspelled: e.target.value })} placeholder="ex.: prota" className={input} />
                                                    {err('misspelled') && <span className="text-danger">{err('misspelled')}</span>}
                                                </label>
                                                <label className="block text-sm">
                                                    <span className="font-medium text-ink">Palavra certa</span>
                                                    <input value={correct[0] ?? ''} onChange={(e) => setConfig({ correct: [e.target.value] })} placeholder="ex.: porta" className={input} />
                                                    {err('correct') && <span className="text-danger">{err('correct')}</span>}
                                                </label>
                                                <label className="block text-sm sm:col-span-2">
                                                    <span className="font-medium text-ink">Posições das letras erradas (a 1.ª letra é 1; várias separadas por vírgula)</span>
                                                    <input
                                                        value={(cfg.errors?.[0] ?? []).map((p) => p + 1).join(', ')}
                                                        onChange={(e) =>
                                                            setConfig({
                                                                errors: [
                                                                    e.target.value
                                                                        .split(',')
                                                                        .map((p) => parseInt(p.trim(), 10))
                                                                        .filter((p) => !Number.isNaN(p) && p > 0)
                                                                        .map((p) => p - 1),
                                                                ],
                                                            })
                                                        }
                                                        placeholder="ex.: 2, 3 (para «prota» → «porta»)"
                                                        className={input}
                                                    />
                                                    {err('errors') && <span className="text-danger">{err('errors')}</span>}
                                                </label>
                                            </>
                                        )}
                                    </div>
                                );
                            })()}

                            {(step.response_type === 'single_choice' || step.response_type === 'multiple_choice') && (
                                <div className="mt-3 space-y-2">
                                    <p className="text-sm text-ink-muted">
                                        Opções {step.response_type === 'single_choice' ? '(marque a correta)' : '(marque todas as corretas)'}
                                    </p>
                                    {(step.response_config.options ?? []).map((option, optIndex) => {
                                        const correctList = Array.isArray(step.response_config.correct)
                                            ? step.response_config.correct
                                            : step.response_config.correct
                                              ? [step.response_config.correct]
                                              : [];
                                        const isCorrect = correctList.includes(option);

                                        const toggleCorrect = () => {
                                            if (step.response_type === 'single_choice') {
                                                updateStep(index, { response_config: { ...step.response_config, correct: option } });
                                                return;
                                            }
                                            const next = isCorrect ? correctList.filter((o) => o !== option) : [...correctList, option];
                                            updateStep(index, { response_config: { ...step.response_config, correct: next } });
                                        };

                                        return (
                                            <div key={optIndex} className="flex items-center gap-2">
                                                <input
                                                    value={option}
                                                    onChange={(e) => {
                                                        const options = [...(step.response_config.options ?? [])];
                                                        options[optIndex] = e.target.value;
                                                        updateStep(index, { response_config: { ...step.response_config, options } });
                                                    }}
                                                    className="flex-1 rounded-shell border-border focus:border-accent focus:ring-accent"
                                                />
                                                <label className="flex items-center gap-1 text-sm text-ink-muted">
                                                    <input
                                                        type={step.response_type === 'single_choice' ? 'radio' : 'checkbox'}
                                                        name={`correct-${index}`}
                                                        checked={isCorrect}
                                                        onChange={toggleCorrect}
                                                    />
                                                    correta
                                                </label>
                                            </div>
                                        );
                                    })}
                                    <button
                                        type="button"
                                        onClick={() => updateStep(index, {
                                            response_config: { ...step.response_config, options: [...(step.response_config.options ?? []), ''] },
                                        })}
                                        className="text-sm text-accent"
                                    >
                                        + adicionar opção
                                    </button>
                                </div>
                            )}
                        </div>
                    ))}

                    <button type="button" onClick={addStep} className="w-full rounded-shell border border-dashed border-border py-3 text-sm text-ink-muted hover:text-ink">
                        + Adicionar passo
                    </button>
                </div>

                <button
                    type="submit"
                    disabled={processing}
                    className="rounded-shell bg-accent px-5 py-2.5 text-sm font-medium text-accent-ink disabled:opacity-60"
                >
                    Guardar
                </button>
            </form>
        </ProfessionalLayout>
    );
}
