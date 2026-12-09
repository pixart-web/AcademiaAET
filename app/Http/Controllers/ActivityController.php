<?php

namespace App\Http\Controllers;

use App\Enums\MediaPurpose;
use App\Enums\ResponseType;
use App\Models\Activity;
use App\Models\ActivityAudience;
use App\Models\MediaAsset;
use App\Services\ActivityVersioningService;
use App\Services\AuditLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ActivityController extends Controller
{
    public function index(Request $request): Response
    {
        $this->authorize('viewAny', Activity::class);

        $organization = $request->user()->organization;

        $activities = $organization->activities()
            ->with(['currentVersion.steps:id,activity_version_id,response_type', 'audiences.childProfile:id,first_name,preferred_name'])
            ->orderBy('title')
            ->get()
            ->map(fn (Activity $activity) => [
                'id' => $activity->id,
                'title' => $activity->title,
                'description' => $activity->description,
                'status' => $activity->status->value,
                'category' => $activity->category,
                'is_demo' => $activity->is_demo,
                'current_version' => $activity->currentVersion?->only('version_number'),
                'type' => $activity->currentVersion?->steps->first()?->response_type->value,
                'steps_count' => $activity->currentVersion?->steps->count() ?? 0,
                'audiences' => $activity->audiences->map(fn ($audience) => [
                    'id' => $audience->id,
                    'kind' => $audience->kind,
                    'age_min' => $audience->age_min,
                    'age_max' => $audience->age_max,
                    'label' => $audience->label,
                    'child_name' => $audience->childProfile?->preferred_name ?? $audience->childProfile?->first_name,
                ])->all(),
            ]);

        $children = $organization->childProfiles()
            ->orderBy('first_name')
            ->get(['id', 'first_name', 'preferred_name'])
            ->map(fn ($child) => ['id' => $child->id, 'name' => $child->preferred_name ?? $child->first_name]);

        return Inertia::render('Activities/Index', [
            'activities' => $activities,
            'children' => $children,
            'diagnoses' => ActivityAudience::query()
                ->where('kind', ActivityAudience::KIND_DIAGNOSIS)
                ->whereIn('activity_id', $organization->activities()->select('id'))
                ->distinct()->orderBy('label')->pluck('label'),
        ]);
    }

    public function create(Request $request): Response
    {
        $this->authorize('create', Activity::class);

        return Inertia::render('Activities/Edit', [
            'activity' => null,
            'responseTypes' => $this->responseTypeOptions(),
            'availableMedia' => $this->availableInstructionalMedia($request),
        ]);
    }

    public function store(Request $request, ActivityVersioningService $versioning): RedirectResponse
    {
        $this->authorize('create', Activity::class);

        $data = $this->validateActivity($request);

        $activity = Activity::create([
            'organization_id' => $request->user()->organization_id,
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'category' => $data['category'] ?? null,
            'area' => $data['area'] ?? null,
            'difficulty' => $data['difficulty'] ?? null,
            'status' => 'draft',
            'created_by_user_id' => $request->user()->id,
            'is_demo' => $data['is_demo'] ?? false,
        ]);

        $versioning->createInitialVersion(
            $activity,
            $request->user(),
            $data['title'],
            $data['instructions'] ?? null,
            $data['evaluation_criteria'] ?? null,
            $data['steps'],
        );

        return redirect()->route('activities.edit', $activity)->with('status', 'Atividade criada em rascunho.');
    }

    public function edit(Request $request, Activity $activity): Response
    {
        $this->authorize('update', $activity);

        $activity->load('currentVersion.steps.instructionMedia');

        return Inertia::render('Activities/Edit', [
            'activity' => $activity,
            'responseTypes' => $this->responseTypeOptions(),
            'availableMedia' => $this->availableInstructionalMedia($request),
        ]);
    }

    public function update(Request $request, Activity $activity, ActivityVersioningService $versioning): RedirectResponse
    {
        $this->authorize('update', $activity);

        $data = $this->validateActivity($request);

        $previousVersionId = $activity->current_version_id;

        $activity->update([
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'category' => $data['category'] ?? null,
            'area' => $data['area'] ?? null,
            'difficulty' => $data['difficulty'] ?? null,
        ]);

        $newVersion = $versioning->updateOrFork(
            $activity->currentVersion,
            $request->user(),
            $data['title'],
            $data['instructions'] ?? null,
            $data['evaluation_criteria'] ?? null,
            $data['steps'],
        );

        AuditLogger::log('activity.content_updated', $activity, [
            'forked_new_version' => $activity->fresh()->current_version_id !== $previousVersionId,
            'version_id' => $newVersion->id,
        ]);

        return redirect()->route('activities.edit', $activity)->with('status', 'Atividade guardada.');
    }

    public function publish(Request $request, Activity $activity, ActivityVersioningService $versioning): RedirectResponse
    {
        $this->authorize('publish', $activity);

        $versioning->publish($activity->currentVersion);
        AuditLogger::log('activity.published', $activity);

        return back()->with('status', 'Atividade publicada.');
    }

    public function archive(Request $request, Activity $activity): RedirectResponse
    {
        $this->authorize('archive', $activity);

        $activity->update(['status' => 'archived']);
        AuditLogger::log('activity.archived', $activity);

        return back()->with('status', 'Atividade arquivada.');
    }

    public function destroy(Request $request, Activity $activity): RedirectResponse
    {
        $this->authorize('delete', $activity);

        $activity->delete();

        return redirect()->route('activities.index')->with('status', 'Atividade eliminada.');
    }

    /**
     * Duplicates the activity as a brand-new draft (its own Activity +
     * ActivityVersion + steps) — never a new version of the original, so
     * the source keeps its own history untouched.
     */
    public function duplicate(Request $request, Activity $activity, ActivityVersioningService $versioning): RedirectResponse
    {
        $this->authorize('create', Activity::class);
        $this->authorize('view', $activity);

        $activity->loadMissing('currentVersion.steps');

        $copy = DB::transaction(function () use ($activity, $request, $versioning) {
            $newActivity = Activity::create([
                'organization_id' => $activity->organization_id,
                'title' => $activity->title.' (cópia)',
                'description' => $activity->description,
                'category' => $activity->category,
                'area' => $activity->area,
                'difficulty' => $activity->difficulty,
                'status' => 'draft',
                'created_by_user_id' => $request->user()->id,
                'is_demo' => false,
            ]);

            $steps = $activity->currentVersion->steps->map(fn ($step) => [
                'title' => $step->title,
                'body' => $step->body,
                'instruction_media_asset_id' => $step->instruction_media_asset_id,
                'response_type' => $step->response_type->value,
                'response_config' => $step->response_config,
            ])->all();

            $versioning->createInitialVersion(
                $newActivity,
                $request->user(),
                $newActivity->title,
                $activity->currentVersion->instructions,
                $activity->currentVersion->evaluation_criteria,
                $steps,
            );

            return $newActivity;
        });

        return redirect()->route('activities.edit', $copy)->with('status', 'Atividade duplicada como novo rascunho.');
    }

    /**
     * Read-only preview of the current version's steps as each child shell
     * would render them — nothing here is persisted (no Attempt is ever
     * created), so a professional can check an activity before publishing it.
     */
    public function preview(Request $request, Activity $activity): Response
    {
        $this->authorize('view', $activity);

        $activity->loadMissing('currentVersion.steps.instructionMedia');

        $steps = $activity->currentVersion
            ? $activity->currentVersion->steps->map(fn ($step) => [
                'id' => $step->id,
                'position' => $step->position,
                'title' => $step->title,
                'body' => $step->body,
                'response_type' => $step->response_type,
                'response_config' => $step->response_config,
                'required' => $step->isRequired(),
                'instruction_media' => $step->instructionMediaPayload(),
                'answered' => false,
                'value' => null,
            ])->all()
            : [];

        return Inertia::render('Activities/Preview', [
            'activity' => ['id' => $activity->id, 'title' => $activity->title],
            'steps' => $steps,
        ]);
    }

    private function validateActivity(Request $request): array
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            'category' => ['nullable', 'string', 'max:64'],
            'area' => ['nullable', 'string', 'max:64'],
            'difficulty' => ['nullable', 'string', 'max:16'],
            'instructions' => ['nullable', 'string', 'max:5000'],
            'evaluation_criteria' => ['nullable', 'string', 'max:5000'],
            'is_demo' => ['sometimes', 'boolean'],
            'steps' => ['required', 'array', 'min:1'],
            'steps.*.title' => ['nullable', 'string', 'max:255'],
            'steps.*.body' => ['nullable', 'string', 'max:5000'],
            'steps.*.instruction_media_asset_id' => [
                'nullable',
                // AET-RC01 finding 1/5: a global exists() isn't enough — it
                // would happily accept another organization's media, or a
                // child's own clinical recording, as long as the numeric
                // id existed anywhere in the table. Scoped to exactly what
                // MediaAssetController's own library lists: this
                // organization's active, instructional content.
                Rule::exists('media_assets', 'id')
                    ->where('organization_id', $request->user()->organization_id)
                    ->where('purpose', MediaPurpose::Instructional->value)
                    ->where('status', 'active'),
            ],
            'steps.*.response_type' => ['required', Rule::in(array_column(ResponseType::cases(), 'value'))],
            'steps.*.response_config' => ['nullable', 'array'],
            'steps.*.response_config.required' => ['sometimes', 'boolean'],
            'steps.*.response_config.options' => ['sometimes', 'array'],
            'steps.*.response_config.options.*' => ['string', 'max:255'],
            // Single choice stores a string, multiple choice an array —
            // both are accepted here and normalized by ActivityStep at read
            // time (see ActivityStep::correctAnswers()).
            'steps.*.response_config.correct' => ['sometimes'],
            'steps.*.response_config.correct.*' => ['string', 'max:255'],
            'steps.*.response_config.letters' => ['sometimes', 'array', 'max:12'],
            'steps.*.response_config.letters.*' => ['string', 'max:4'],
            'steps.*.response_config.scene' => ['sometimes', 'nullable', Rule::in(['tree_house', 'playground'])],
            'steps.*.response_config.prompt' => ['sometimes', 'nullable', 'string', 'max:60'],
            'steps.*.response_config.picture' => ['sometimes', 'nullable', 'string', 'max:16'],
            'steps.*.response_config.misspelled' => ['sometimes', 'nullable', 'string', 'max:40'],
            'steps.*.response_config.errors' => ['sometimes', 'nullable', 'array', 'max:6'],
            'steps.*.response_config.errors.*' => ['array', 'max:12'],
            'steps.*.response_config.errors.*.*' => ['integer', 'min:0', 'max:39'],
        ]);

        $this->validateWordScrambleSteps($data['steps']);
        $this->validateWordGameSteps($data['steps']);

        return $data;
    }

    /**
     * The three picture/word games need their own settings to be answerable:
     * a scene + word + number, a picture + initial, or a misspelling + its
     * correction and error positions.
     */
    private function validateWordGameSteps(array $steps): void
    {
        $errors = [];

        foreach ($steps as $i => $step) {
            $type = $step['response_type'] ?? null;
            $config = $step['response_config'] ?? [];
            $correct = array_values(array_filter(array_map(fn ($c) => trim((string) $c), (array) ($config['correct'] ?? [])), fn ($c) => $c !== ''));
            $key = fn (string $field) => "steps.{$i}.response_config.{$field}";

            if ($type === ResponseType::NumberMatch->value) {
                if (empty($config['scene'])) {
                    $errors[$key('scene')] = 'Escolha a imagem.';
                }
                if (trim((string) ($config['prompt'] ?? '')) === '') {
                    $errors[$key('prompt')] = 'Indique a palavra a associar.';
                }
                if (count($correct) !== 1 || ! preg_match('/^\d{1,2}$/', $correct[0]) || (int) $correct[0] < 1 || (int) $correct[0] > 15) {
                    $errors[$key('correct')] = 'Indique o número certo (1 a 15).';
                }
            }

            if ($type === ResponseType::FirstLetter->value) {
                if (trim((string) ($config['picture'] ?? '')) === '') {
                    $errors[$key('picture')] = 'Indique a imagem (emoji).';
                }
                if ($correct === [] || collect($correct)->contains(fn ($c) => ! preg_match('/^[A-Za-z]$/', $c))) {
                    $errors[$key('correct')] = 'Indique a letra certa (A a Z).';
                }
            }

            if ($type === ResponseType::SpellingFix->value) {
                $misspelled = trim((string) ($config['misspelled'] ?? ''));
                if ($misspelled === '') {
                    $errors[$key('misspelled')] = 'Indique a palavra mal escrita.';
                }
                if ($correct === []) {
                    $errors[$key('correct')] = 'Indique a palavra correta.';
                }
                $groups = (array) ($config['errors'] ?? []);
                $outOfRange = collect($groups)->flatten()->contains(fn ($p) => (int) $p >= mb_strlen($misspelled));
                if ($groups === [] || $outOfRange) {
                    $errors[$key('errors')] = 'Indique as letras erradas (posições dentro da palavra).';
                }
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    /**
     * A word game step needs its letters and at least one accepted word, and
     * every accepted word must use exactly those letters — otherwise the
     * child could never answer it correctly.
     */
    private function validateWordScrambleSteps(array $steps): void
    {
        $errors = [];

        foreach ($steps as $i => $step) {
            if (($step['response_type'] ?? null) !== ResponseType::WordScramble->value) {
                continue;
            }

            $letters = array_map(fn ($l) => mb_strtolower(trim((string) $l)), $step['response_config']['letters'] ?? []);
            $letters = array_values(array_filter($letters, fn ($l) => $l !== ''));
            $words = array_values(array_filter(array_map(fn ($w) => mb_strtolower(trim((string) $w)), (array) ($step['response_config']['correct'] ?? [])), fn ($w) => $w !== ''));

            if (count($letters) < 2) {
                $errors["steps.{$i}.response_config.letters"] = 'Indique pelo menos duas letras.';

                continue;
            }

            if ($words === []) {
                $errors["steps.{$i}.response_config.correct"] = 'Indique a palavra correta.';

                continue;
            }

            $sorted = $letters;
            sort($sorted);

            foreach ($words as $word) {
                $chars = mb_str_split($word);
                sort($chars);

                if ($chars !== $sorted) {
                    $errors["steps.{$i}.response_config.correct"] = "«{$word}» não usa exatamente as letras indicadas.";
                }
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    private function responseTypeOptions(): array
    {
        return collect(ResponseType::cases())->map(fn ($case) => [
            'value' => $case->value,
            'label' => $case->name,
        ])->all();
    }

    /**
     * AET-RC01 finding 5: the editor had no way to pick instruction media
     * at all — the field existed in the database and was silently dropped
     * on every save. Deliberately the same scope as the
     * instruction_media_asset_id validation rule in validateActivity():
     * this organization's active, instructional content only, so nothing
     * offered here could ever fail that validation.
     */
    private function availableInstructionalMedia(Request $request): array
    {
        return MediaAsset::query()
            ->where('organization_id', $request->user()->organization_id)
            ->where('purpose', MediaPurpose::Instructional)
            ->where('status', 'active')
            ->orderBy('title')
            ->get(['id', 'title', 'kind', 'alt_text'])
            ->map(fn (MediaAsset $media) => [
                'id' => $media->id,
                'title' => $media->title ?? "#{$media->id}",
                'kind' => $media->kind->value,
                'alt_text' => $media->alt_text,
            ])
            ->all();
    }
}
