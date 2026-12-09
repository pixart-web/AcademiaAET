<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\ActivityAudience;
use App\Models\ChildProfile;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ActivityAudienceController extends Controller
{
    public function store(Request $request, Activity $activity): RedirectResponse
    {
        $this->authorize('view', $activity);

        $data = $request->validate([
            'kind' => ['required', Rule::in([
                ActivityAudience::KIND_AGE_BAND,
                ActivityAudience::KIND_DIAGNOSIS,
                ActivityAudience::KIND_CHILD,
            ])],
            'age_min' => ['required_if:kind,age_band', 'nullable', 'integer', 'min:0', 'max:25'],
            'age_max' => ['required_if:kind,age_band', 'nullable', 'integer', 'min:0', 'max:25', 'gte:age_min'],
            'label' => ['required_if:kind,diagnosis', 'nullable', 'string', 'max:120'],
            'child_profile_id' => ['required_if:kind,child', 'nullable', 'integer'],
        ]);

        $attributes = ['activity_id' => $activity->id, 'kind' => $data['kind'], 'created_by_user_id' => $request->user()->id];

        if ($data['kind'] === ActivityAudience::KIND_AGE_BAND) {
            $attributes += ['age_min' => $data['age_min'], 'age_max' => $data['age_max']];
        } elseif ($data['kind'] === ActivityAudience::KIND_DIAGNOSIS) {
            $attributes += ['label' => trim($data['label'])];
        } else {
            $child = ChildProfile::query()
                ->where('organization_id', $activity->organization_id)
                ->findOrFail($data['child_profile_id']);
            $this->authorize('manageClinicalData', $child);
            $attributes += ['child_profile_id' => $child->id];
        }

        ActivityAudience::firstOrCreate($attributes);

        return back()->with('status', 'Associação guardada.');
    }

    public function destroy(Request $request, Activity $activity, ActivityAudience $audience): RedirectResponse
    {
        $this->authorize('view', $activity);
        abort_unless($audience->activity_id === $activity->id, 404);

        $audience->delete();

        return back()->with('status', 'Associação removida.');
    }
}
