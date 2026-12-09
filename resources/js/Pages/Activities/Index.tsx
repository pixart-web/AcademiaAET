import ProfessionalLayout from '@/Layouts/ProfessionalLayout';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { FormEvent, useMemo, useState } from 'react';

interface Audience {
    id: number;
    kind: 'age_band' | 'diagnosis' | 'child';
    age_min: number | null;
    age_max: number | null;
    label: string | null;
    child_name: string | null;
}

interface ActivityRow {
    id: number;
    title: string;
    description: string | null;
    status: string;
    category: string | null;
    is_demo: boolean;
    type: string | null;
    steps_count: number;
    current_version: { version_number: number } | null;
    audiences: Audience[];
}

interface ChildOption {
    id: number;
    name: string;
}

const TYPE_LABELS: Record<string, string> = {
    word_scramble: 'Organiza as letras',
    number_match: 'Associa o número',
    first_letter: 'Primeira letra',
    spelling_fix: 'Corrige a palavra',
};

const typeLabel = (type: string | null) => (type ? (TYPE_LABELS[type] ?? 'Outras atividades') : 'Sem passos');

const STATUS_LABELS: Record<string, string> = { published: 'publicada', draft: 'rascunho', archived: 'arquivada' };

function audienceText(audience: Audience): string {
    if (audience.kind === 'age_band') {
        return `${audience.age_min}–${audience.age_max} anos`;
    }
    if (audience.kind === 'diagnosis') {
        return audience.label ?? '';
    }
    return audience.child_name ?? 'Utente';
}

const KIND_STYLE: Record<Audience['kind'], string> = {
    age_band: 'bg-accent-soft text-accent',
    diagnosis: 'bg-bg text-ink border border-border',
    child: 'bg-accent text-accent-ink',
};

function AssociateForm({ activity, children, diagnoses, onDone }: {
    activity: ActivityRow;
    children: ChildOption[];
    diagnoses: string[];
    onDone: () => void;
}) {
    const form = useForm({ kind: 'age_band', age_min: '', age_max: '', label: '', child_profile_id: '' });

    const submit = (event: FormEvent) => {
        event.preventDefault();
        form.post(route('activities.audiences.store', activity.id), {
            preserveScroll: true,
            onSuccess: () => {
                form.reset();
                onDone();
            },
        });
    };

    const field = 'w-full rounded-shell border border-border bg-bg px-2 py-1.5 text-sm text-ink';

    return (
        <form onSubmit={submit} className="mt-3 space-y-2 border-t border-border pt-3">
            <select value={form.data.kind} onChange={(e) => form.setData('kind', e.target.value)} className={field} aria-label="Tipo de associação">
                <option value="age_band">Faixa etária</option>
                <option value="diagnosis">Diagnóstico</option>
                <option value="child">Utente em especial</option>
            </select>

            {form.data.kind === 'age_band' && (
                <div className="flex items-center gap-2">
                    <input type="number" min={0} max={25} placeholder="De" value={form.data.age_min} onChange={(e) => form.setData('age_min', e.target.value)} className={field} aria-label="Idade mínima" />
                    <span className="text-sm text-ink-muted">a</span>
                    <input type="number" min={0} max={25} placeholder="Até" value={form.data.age_max} onChange={(e) => form.setData('age_max', e.target.value)} className={field} aria-label="Idade máxima" />
                </div>
            )}

            {form.data.kind === 'diagnosis' && (
                <>
                    <input list={`diagnoses-${activity.id}`} placeholder="Ex.: PEA, PHDA, dislexia" value={form.data.label} onChange={(e) => form.setData('label', e.target.value)} className={field} aria-label="Diagnóstico" />
                    <datalist id={`diagnoses-${activity.id}`}>
                        {diagnoses.map((name) => <option key={name} value={name} />)}
                    </datalist>
                </>
            )}

            {form.data.kind === 'child' && (
                <select value={form.data.child_profile_id} onChange={(e) => form.setData('child_profile_id', e.target.value)} className={field} aria-label="Utente">
                    <option value="">Escolher utente…</option>
                    {children.map((child) => <option key={child.id} value={child.id}>{child.name}</option>)}
                </select>
            )}

            {Object.values(form.errors).map((message) => (
                <p key={message} className="text-xs text-red-600">{message}</p>
            ))}

            <div className="flex gap-2">
                <button type="submit" disabled={form.processing} className="rounded-shell bg-accent px-3 py-1.5 text-sm font-medium text-accent-ink disabled:opacity-50">
                    Associar
                </button>
                <button type="button" onClick={onDone} className="rounded-shell px-3 py-1.5 text-sm text-ink-muted">Cancelar</button>
            </div>
        </form>
    );
}

export default function Index({ activities, children, diagnoses }: {
    activities: ActivityRow[];
    children: ChildOption[];
    diagnoses: string[];
}) {
    const [openId, setOpenId] = useState<number | null>(null);
    const [query, setQuery] = useState('');

    const groups = useMemo(() => {
        const needle = query.trim().toLowerCase();
        const visible = needle === '' ? activities : activities.filter((a) => a.title.toLowerCase().includes(needle));
        const byType = new Map<string, ActivityRow[]>();
        visible.forEach((activity) => {
            const key = typeLabel(activity.type);
            byType.set(key, [...(byType.get(key) ?? []), activity]);
        });
        return [...byType.entries()];
    }, [activities, query]);

    const remove = (activity: ActivityRow, audience: Audience) => {
        router.delete(route('activities.audiences.destroy', [activity.id, audience.id]), { preserveScroll: true });
    };

    return (
        <ProfessionalLayout title="Exercícios">
            <Head title="Exercícios" />

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-ink-muted">
                    {activities.length} exercícios. Associe cada um a uma faixa etária, a um diagnóstico ou a um utente.
                </p>
                <div className="flex items-center gap-2">
                    <input
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Procurar exercício"
                        className="rounded-shell border border-border bg-surface px-3 py-2 text-sm"
                        aria-label="Procurar exercício"
                    />
                    <Link href={route('activities.create')} className="rounded-shell bg-accent px-4 py-2 text-sm font-medium text-accent-ink">
                        Novo exercício
                    </Link>
                </div>
            </div>

            {groups.map(([group, items]) => (
                <section key={group} className="mb-8">
                    <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-muted">
                        {group} <span className="font-normal">({items.length})</span>
                    </h2>

                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {items.map((activity) => (
                            <article key={activity.id} className="flex flex-col rounded-shell border border-border bg-surface p-4">
                                <div className="mb-2 flex items-center justify-between">
                                    <span className={`rounded-shell px-2 py-0.5 text-xs ${
                                        activity.status === 'published' ? 'bg-accent-soft text-accent' : 'bg-bg text-ink-muted'
                                    }`}>
                                        {STATUS_LABELS[activity.status] ?? activity.status}
                                    </span>
                                    {activity.is_demo && <span className="text-xs text-ink-muted">demonstração</span>}
                                </div>

                                <p className="font-medium text-ink">{activity.title}</p>
                                <p className="text-sm text-ink-muted">{activity.steps_count} itens</p>

                                <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Associações">
                                    {activity.audiences.map((audience) => (
                                        <li key={audience.id} className={`flex items-center gap-1 rounded-shell px-2 py-0.5 text-xs ${KIND_STYLE[audience.kind]}`}>
                                            {audienceText(audience)}
                                            <button
                                                type="button"
                                                onClick={() => remove(activity, audience)}
                                                className="opacity-70 hover:opacity-100"
                                                aria-label={`Remover ${audienceText(audience)}`}
                                            >
                                                ×
                                            </button>
                                        </li>
                                    ))}
                                    {activity.audiences.length === 0 && <li className="text-xs text-ink-muted">Sem associações</li>}
                                </ul>

                                {openId === activity.id ? (
                                    <AssociateForm activity={activity} children={children} diagnoses={diagnoses} onDone={() => setOpenId(null)} />
                                ) : (
                                    <div className="mt-auto flex gap-3 pt-4 text-sm">
                                        <button type="button" onClick={() => setOpenId(activity.id)} className="font-medium text-accent">
                                            Associar…
                                        </button>
                                        <Link href={route('activities.preview', activity.id)} className="text-ink-muted hover:text-ink">Pré-visualizar</Link>
                                        <Link href={route('activities.edit', activity.id)} className="text-ink-muted hover:text-ink">Editar</Link>
                                    </div>
                                )}
                            </article>
                        ))}
                    </div>
                </section>
            ))}

            {groups.length === 0 && <p className="text-ink-muted">Sem exercícios.</p>}
        </ProfessionalLayout>
    );
}
