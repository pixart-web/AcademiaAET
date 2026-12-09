<?php

namespace Tests\Feature;

use App\Models\Activity;
use App\Models\ActivityAudience;
use App\Models\ChildProfile;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ActivityAudienceTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array{0: Organization, 1: User, 2: Activity}
     */
    private function setUpActivity(): array
    {
        $org = Organization::factory()->create();
        $pro = User::factory()->for($org)->create();
        $activity = Activity::factory()->for($org)->create(['created_by_user_id' => $pro->id]);

        return [$org, $pro, $activity];
    }

    public function test_professional_associates_age_band_diagnosis_and_child(): void
    {
        [$org, $pro, $activity] = $this->setUpActivity();
        $child = ChildProfile::factory()->for($org)->create();
        $pro->professionalAssignments()->create(['child_profile_id' => $child->id, 'status' => 'active']);

        $this->actingAs($pro)->post(route('activities.audiences.store', $activity), ['kind' => 'age_band', 'age_min' => 3, 'age_max' => 6])->assertSessionHasNoErrors();
        $this->actingAs($pro)->post(route('activities.audiences.store', $activity), ['kind' => 'diagnosis', 'label' => ' PEA '])->assertSessionHasNoErrors();
        $this->actingAs($pro)->post(route('activities.audiences.store', $activity), ['kind' => 'child', 'child_profile_id' => $child->id])->assertSessionHasNoErrors();

        $this->assertSame(3, $activity->audiences()->count());
        $this->assertSame('PEA', $activity->audiences()->where('kind', 'diagnosis')->value('label'));
    }

    public function test_validation_and_duplicates(): void
    {
        [, $pro, $activity] = $this->setUpActivity();

        $this->actingAs($pro)->post(route('activities.audiences.store', $activity), ['kind' => 'age_band', 'age_min' => 8, 'age_max' => 4])->assertSessionHasErrors('age_max');
        $this->actingAs($pro)->post(route('activities.audiences.store', $activity), ['kind' => 'diagnosis'])->assertSessionHasErrors('label');

        $payload = ['kind' => 'age_band', 'age_min' => 3, 'age_max' => 6];
        $this->actingAs($pro)->post(route('activities.audiences.store', $activity), $payload);
        $this->actingAs($pro)->post(route('activities.audiences.store', $activity), $payload);
        $this->assertSame(1, $activity->audiences()->count());
    }

    public function test_cannot_cross_organisations(): void
    {
        [, $pro, $activity] = $this->setUpActivity();
        $otherChild = ChildProfile::factory()->for(Organization::factory())->create();
        $outsider = User::factory()->for(Organization::factory())->create();

        $this->actingAs($pro)->post(route('activities.audiences.store', $activity), ['kind' => 'child', 'child_profile_id' => $otherChild->id])->assertNotFound();
        $this->actingAs($outsider)->post(route('activities.audiences.store', $activity), ['kind' => 'diagnosis', 'label' => 'X'])->assertForbidden();
    }

    public function test_remove_and_listing(): void
    {
        [, $pro, $activity] = $this->setUpActivity();
        $audience = ActivityAudience::create(['activity_id' => $activity->id, 'kind' => 'diagnosis', 'label' => 'PHDA']);

        $this->actingAs($pro)->get(route('activities.index'))->assertInertia(
            fn ($page) => $page->component('Activities/Index')->where('activities.0.audiences.0.label', 'PHDA')
        );

        $this->actingAs($pro)->delete(route('activities.audiences.destroy', [$activity, $audience]))->assertRedirect();
        $this->assertSame(0, $activity->audiences()->count());
    }
}
