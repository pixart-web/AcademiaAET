<?php

namespace Tests\Feature;

use App\Enums\ResponseType;
use App\Models\Activity;
use App\Models\Assignment;
use App\Models\Attempt;
use App\Models\ChildProfile;
use App\Models\Organization;
use App\Models\StepResponse;
use App\Models\User;
use App\Services\ActivityVersioningService;
use App\Services\AttemptService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The three picture/word games — "Associa o número", "Primeira letra" and
 * "Ajuda a Júlia". Like the letter game, the server alone holds the answer
 * key and tells the child only whether their own answer was right.
 */
class WordGamesTest extends TestCase
{
    use RefreshDatabase;

    private function makeAttempt(string $type, array $config): Attempt
    {
        $org = Organization::factory()->create();
        $pro = User::factory()->for($org)->create();
        $child = ChildProfile::factory()->for($org)->create();
        $activity = Activity::factory()->for($org)->create(['created_by_user_id' => $pro->id]);

        $versioning = app(ActivityVersioningService::class);
        $version = $versioning->createInitialVersion($activity, $pro, 'Jogo', null, null, [
            ['response_type' => $type, 'response_config' => $config],
        ]);
        $versioning->publish($version);

        $assignment = Assignment::factory()->create([
            'child_profile_id' => $child->id,
            'activity_version_id' => $version->id,
            'assigned_by_user_id' => $pro->id,
        ]);

        return app(AttemptService::class)->startOrResume($assignment);
    }

    private function answer(Attempt $attempt, mixed $value)
    {
        $step = $attempt->assignment->activityVersion->steps()->firstOrFail();

        return $this->actingAsChild($attempt->assignment->childProfile)
            ->post(route('child.attempts.save-step', [$attempt, $step]), ['value' => $value]);
    }

    private function stored(Attempt $attempt): StepResponse
    {
        return StepResponse::where('attempt_id', $attempt->id)->firstOrFail();
    }

    public function test_number_match_scores_the_picked_number_and_keeps_the_key_secret(): void
    {
        $attempt = $this->makeAttempt('number_match', ['scene' => 'tree_house', 'prompt' => 'pistola', 'correct' => ['5']]);

        $this->actingAsChild($attempt->assignment->childProfile)
            ->get(route('child.attempts.show', $attempt))
            ->assertInertia(fn ($page) => $page
                ->where('steps.0.response_config.prompt', 'pistola')
                ->missing('steps.0.response_config.correct')
                ->where('steps.0.result', null));

        $this->answer($attempt, '3');
        $this->assertFalse($this->stored($attempt)->is_correct);

        $this->answer($attempt, '5');
        $this->assertTrue($this->stored($attempt)->is_correct);
        $this->assertSame(1, StepResponse::where('attempt_id', $attempt->id)->count());

        $this->actingAsChild($attempt->assignment->childProfile)
            ->get(route('child.attempts.show', $attempt))
            ->assertInertia(fn ($page) => $page->where('steps.0.result', true));
    }

    public function test_number_match_rejects_anything_that_is_not_a_small_number(): void
    {
        $attempt = $this->makeAttempt('number_match', ['scene' => 'tree_house', 'prompt' => 'casa', 'correct' => ['15']]);

        foreach (['abc', '123', '-1', '1.5'] as $bad) {
            $this->answer($attempt, $bad)->assertSessionHasErrors('value');
        }

        $this->assertDatabaseMissing('step_responses', ['attempt_id' => $attempt->id]);
    }

    public function test_first_letter_is_case_insensitive_and_accepts_only_one_letter(): void
    {
        $attempt = $this->makeAttempt('first_letter', ['picture' => '🐸', 'correct' => ['r']]);

        $this->answer($attempt, 'rr')->assertSessionHasErrors('value');
        $this->answer($attempt, '1')->assertSessionHasErrors('value');

        $this->answer($attempt, 'g');
        $this->assertFalse($this->stored($attempt)->is_correct);

        $this->answer($attempt, 'R');
        $this->assertTrue($this->stored($attempt)->is_correct);
        $this->assertSame('r', $this->stored($attempt)->value);
    }

    public function test_spelling_fix_needs_both_the_circled_letters_and_the_word(): void
    {
        $attempt = $this->makeAttempt('spelling_fix', ['misspelled' => 'prota', 'correct' => ['porta'], 'errors' => [[1, 2]]]);

        $this->actingAsChild($attempt->assignment->childProfile)
            ->get(route('child.attempts.show', $attempt))
            ->assertInertia(fn ($page) => $page
                ->where('steps.0.response_config.misspelled', 'prota')
                ->missing('steps.0.response_config.correct')
                ->missing('steps.0.response_config.errors'));

        $this->answer($attempt, ['circled' => [0], 'word' => 'porta']);
        $this->assertFalse($this->stored($attempt)->is_correct, 'right word, wrong letters circled');

        $this->answer($attempt, ['circled' => [2, 1], 'word' => 'prota']);
        $this->assertFalse($this->stored($attempt)->is_correct, 'right letters circled, wrong word');

        $this->answer($attempt, ['circled' => [2, 1], 'word' => 'Porta']);
        $this->assertTrue($this->stored($attempt)->is_correct);
        $this->assertSame(['circled' => [1, 2], 'word' => 'porta'], $this->stored($attempt)->value);
    }

    public function test_spelling_fix_rejects_a_malformed_answer(): void
    {
        $attempt = $this->makeAttempt('spelling_fix', ['misspelled' => 'meza', 'correct' => ['mesa'], 'errors' => [[2]]]);

        $this->answer($attempt, 'mesa')->assertSessionHasErrors('value');
        $this->answer($attempt, ['circled' => [9], 'word' => 'mesa'])->assertSessionHasErrors('value');
        $this->answer($attempt, ['circled' => ['x'], 'word' => 'mesa'])->assertSessionHasErrors('value');

        $this->assertDatabaseMissing('step_responses', ['attempt_id' => $attempt->id]);
    }

    public function test_the_editor_checks_each_games_own_settings(): void
    {
        $org = Organization::factory()->create();
        $pro = User::factory()->for($org)->create();

        $store = fn (string $type, array $config) => $this->actingAs($pro, 'web')->post(route('activities.store'), [
            'title' => 'Jogo',
            'steps' => [['response_type' => $type, 'response_config' => $config]],
        ]);

        $store('number_match', ['scene' => 'playground', 'prompt' => 'nuvem', 'correct' => ['20']])
            ->assertSessionHasErrors('steps.0.response_config.correct');
        $store('first_letter', ['picture' => '🐸', 'correct' => ['rã']])
            ->assertSessionHasErrors('steps.0.response_config.correct');
        $store('spelling_fix', ['misspelled' => 'meza', 'correct' => ['mesa'], 'errors' => [[7]]])
            ->assertSessionHasErrors('steps.0.response_config.errors');

        $store('number_match', ['scene' => 'playground', 'prompt' => 'nuvem', 'correct' => ['2']])->assertSessionHasNoErrors();
        $store('first_letter', ['picture' => '🐸', 'correct' => ['r']])->assertSessionHasNoErrors();
        $store('spelling_fix', ['misspelled' => 'meza', 'correct' => ['mesa'], 'errors' => [[2]]])->assertSessionHasNoErrors();
    }

    public function test_every_game_type_is_auto_scored_with_instant_feedback(): void
    {
        foreach ([ResponseType::NumberMatch, ResponseType::FirstLetter, ResponseType::SpellingFix, ResponseType::WordScramble] as $type) {
            $this->assertTrue($type->isAutoScorable());
            $this->assertTrue($type->hasInstantFeedback());
        }
    }
}
