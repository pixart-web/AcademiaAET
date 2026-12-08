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
 * "Organiza as letras": the child arranges scrambled letters into a word,
 * the server alone holds the accepted words and checks the arrangement.
 */
class WordScrambleTest extends TestCase
{
    use RefreshDatabase;

    private function makeAttempt(array $letters, array $correct): Attempt
    {
        $org = Organization::factory()->create();
        $pro = User::factory()->for($org)->create();
        $child = ChildProfile::factory()->for($org)->create();
        $activity = Activity::factory()->for($org)->create(['created_by_user_id' => $pro->id]);

        $versioning = app(ActivityVersioningService::class);
        $version = $versioning->createInitialVersion($activity, $pro, 'Jogo', null, null, [
            ['response_type' => ResponseType::WordScramble->value, 'response_config' => ['letters' => $letters, 'correct' => $correct]],
        ]);
        $versioning->publish($version);

        $assignment = Assignment::factory()->create([
            'child_profile_id' => $child->id,
            'activity_version_id' => $version->id,
            'assigned_by_user_id' => $pro->id,
        ]);

        return app(AttemptService::class)->startOrResume($assignment);
    }

    private function answer(Attempt $attempt, string $word)
    {
        $step = $attempt->assignment->activityVersion->steps()->firstOrFail();

        return $this->actingAsChild($attempt->assignment->childProfile)
            ->post(route('child.attempts.save-step', [$attempt, $step]), ['value' => $word]);
    }

    public function test_child_sees_the_letters_but_never_the_accepted_words(): void
    {
        $attempt = $this->makeAttempt(['o', 's', 'r', 'u'], ['urso']);

        $this->actingAsChild($attempt->assignment->childProfile)
            ->get(route('child.attempts.show', $attempt))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('steps.0.response_config.letters', ['o', 's', 'r', 'u'])
                ->missing('steps.0.response_config.correct')
                ->where('steps.0.result', null)
            );
    }

    public function test_the_right_word_is_scored_correct_and_the_child_is_told_so(): void
    {
        $attempt = $this->makeAttempt(['m', 'ç', 'a', 'ã'], ['maçã']);

        $this->answer($attempt, 'maçã')->assertRedirect();

        $this->assertTrue(StepResponse::where('attempt_id', $attempt->id)->first()->is_correct);
        $this->actingAsChild($attempt->assignment->childProfile)
            ->get(route('child.attempts.show', $attempt))
            ->assertInertia(fn ($page) => $page->where('steps.0.result', true));
    }

    public function test_an_alternative_real_word_from_the_same_letters_also_counts(): void
    {
        $attempt = $this->makeAttempt(['b', 'c', 'o', 'a'], ['boca', 'cabo']);

        $this->answer($attempt, 'cabo');

        $this->assertTrue(StepResponse::where('attempt_id', $attempt->id)->first()->is_correct);
    }

    public function test_a_wrong_arrangement_is_scored_incorrect_and_a_retry_overwrites_it(): void
    {
        $attempt = $this->makeAttempt(['t', 'o', 'g', 'a'], ['gato']);

        $this->answer($attempt, 'toga');
        $this->assertFalse(StepResponse::where('attempt_id', $attempt->id)->first()->is_correct);

        $this->answer($attempt, 'gato');
        $this->assertSame(1, StepResponse::where('attempt_id', $attempt->id)->count());
        $this->assertTrue(StepResponse::where('attempt_id', $attempt->id)->first()->is_correct);
    }

    public function test_a_word_that_does_not_use_exactly_the_given_letters_is_rejected(): void
    {
        $attempt = $this->makeAttempt(['a', 'l', 'u'], ['lua']);

        $this->answer($attempt, 'luas')->assertSessionHasErrors('value');
        $this->answer($attempt, 'rua')->assertSessionHasErrors('value');

        $this->assertDatabaseMissing('step_responses', ['attempt_id' => $attempt->id]);
    }

    public function test_the_editor_rejects_an_accepted_word_that_does_not_match_the_letters(): void
    {
        $org = Organization::factory()->create();
        $pro = User::factory()->for($org)->create();

        $this->actingAs($pro, 'web')
            ->post(route('activities.store'), [
                'title' => 'Jogo de letras',
                'steps' => [[
                    'response_type' => 'word_scramble',
                    'response_config' => ['letters' => ['o', 's', 'r', 'u'], 'correct' => ['ursa']],
                ]],
            ])
            ->assertSessionHasErrors('steps.0.response_config.correct');

        $this->actingAs($pro, 'web')
            ->post(route('activities.store'), [
                'title' => 'Jogo de letras',
                'steps' => [[
                    'response_type' => 'word_scramble',
                    'response_config' => ['letters' => ['o', 's', 'r', 'u'], 'correct' => ['urso']],
                ]],
            ])
            ->assertSessionHasNoErrors();
    }
}
